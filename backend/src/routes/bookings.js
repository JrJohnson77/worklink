const router = require("express").Router();
const { z } = require("zod");
const db = require("../db");
const config = require("../config");
const { asyncHandler, requireAuth, requireRole, validate, HttpError } = require("../middleware");
const { recalculateTrustScore } = require("../services/trust");
const { notify } = require("../services/notify");

const ONE_HOUR_MS = 60 * 60 * 1000;
const ONE_MINUTE_MS = 60 * 1000;

const ALLOWED_STATUS_CHANGES = {
  worker: {
    requested: ["accepted", "declined"],
    accepted: ["arrived"],
    arrived: ["in_progress"],
  },
  hirer: {
    requested: ["cancelled"],
    accepted: ["cancelled"],
    arrived: ["completed"],
    in_progress: ["completed"],
  },
};

const NOT_CONFIRMED_STATUSES = ["requested", "declined", "cancelled"];

function nowIso() {
  return new Date().toISOString();
}

function getAllowedNextStatuses(role, currentStatus) {
  const changesForRole = ALLOWED_STATUS_CHANGES[role];
  if (!changesForRole) {
    return [];
  }
  return changesForRole[currentStatus] || [];
}

function calculateAmounts(booking) {
  const durationMs = new Date(booking.end_time) - new Date(booking.start_time);
  let hours = Math.round(durationMs / ONE_HOUR_MS);
  if (hours < 1) {
    hours = 1;
  }

  const subtotal = booking.rate * hours;
  const fee = Math.round((subtotal * config.serviceFeePercent) / 100);
  const total = subtotal + fee;

  return { hours, subtotal, fee, total };
}

async function loadBooking(bookingId, user) {
  const booking = await db("bookings as b")
    .join("jobs as j", "j.id", "b.job_id")
    .where("b.id", Number(bookingId))
    .select(
      "b.*",
      "j.hirer_id",
      "j.title",
      "j.location",
      "j.address",
      "j.payment_method",
      "j.onsite_contact",
      "j.category_id",
    )
    .first();

  if (!booking) {
    throw new HttpError(404, "Booking not found.");
  }

  let myRole = null;
  if (booking.hirer_id === user.id) {
    myRole = "hirer";
  } else if (booking.worker_id === user.id) {
    myRole = "worker";
  } else if (user.role === "admin") {
    myRole = "admin";
  }

  if (!myRole) {
    throw new HttpError(403, "This booking isn't yours.");
  }

  return { booking, myRole };
}

const createSchema = z.object({
  workerId: z.coerce.number().int().positive(),
  jobId: z.coerce.number().int().positive().optional(),
  title: z.string().trim().min(3).max(160).optional(),
  address: z.string().trim().max(255).optional(),
  startTime: z.string().datetime({ offset: true, message: "startTime must be an ISO date-time" }),
  hours: z.coerce.number().int().min(1).max(24),
  paymentMethod: z.enum(["cash", "bank"]).optional(),
});

router.post(
  "/",
  requireAuth,
  requireRole("hirer"),
  validate(createSchema),
  asyncHandler(async (req, res) => {
    const data = req.body;

    const worker = await db("users").where({ id: data.workerId, role: "worker" }).first();
    if (!worker) {
      throw new HttpError(404, "Worker not found.");
    }
    if (!worker.is_available) {
      throw new HttpError(400, `${worker.name} isn't taking bookings right now.`);
    }

    const start = new Date(data.startTime);
    const fiveMinutesAgo = Date.now() - 5 * ONE_MINUTE_MS;
    if (start.getTime() < fiveMinutesAgo) {
      throw new HttpError(400, "Start time must be in the future.");
    }

    const end = new Date(start.getTime() + data.hours * ONE_HOUR_MS);
    const deadline = new Date(end.getTime() + config.graceMinutes * ONE_MINUTE_MS);

    const bookingId = await db.transaction(async (trx) => {
      let jobId = data.jobId;

      if (jobId) {
        const job = await trx("jobs").where({ id: jobId, hirer_id: req.user.id }).first();
        if (!job) {
          throw new HttpError(404, "Job not found.");
        }
        if (job.status !== "open" && job.status !== "booked") {
          throw new HttpError(400, "That job is closed.");
        }
        if (data.paymentMethod) {
          await trx("jobs").where({ id: jobId }).update({ payment_method: data.paymentMethod });
        }
      } else {
        const defaultTitle = `${worker.trade || "Job"} with ${worker.name}`;
        const [jobRow] = await trx("jobs")
          .insert({
            hirer_id: req.user.id,
            category_id: worker.category_id,
            title: data.title || defaultTitle,
            location: worker.location || "Not set",
            address: data.address,
            start_date: start.toISOString().slice(0, 10),
            payment_method: data.paymentMethod || "cash",
            status: "open",
          })
          .returning("id");
        jobId = jobRow.id;
      }

      const [bookingRow] = await trx("bookings")
        .insert({
          job_id: jobId,
          worker_id: worker.id,
          start_time: start.toISOString(),
          end_time: end.toISOString(),
          rate: worker.hourly_rate || 0,
          status: "requested",
          completion_deadline: deadline.toISOString(),
          created_at: nowIso(),
        })
        .returning("id");

      await trx("jobs").where({ id: jobId }).update({ status: "booked" });
      return bookingRow.id;
    });

    notify(
      worker.phone || worker.email,
      `New booking request #${bookingId} from ${req.user.name}.`,
    );
    res.status(201).json({ id: bookingId, status: "requested" });
  }),
);

router.get(
  "/mine",
  requireAuth,
  asyncHandler(async (req, res) => {
    const query = db("bookings as b")
      .join("jobs as j", "j.id", "b.job_id")
      .join("users as w", "w.id", "b.worker_id")
      .join("users as h", "h.id", "j.hirer_id")
      .select(
        "b.id",
        "b.status",
        "b.start_time",
        "b.end_time",
        "j.title",
        "j.location",
        "w.name as worker_name",
        "w.trade",
        "h.name as hirer_name",
      )
      .orderBy("b.start_time", "desc");

    if (req.user.role === "worker") {
      query.where("b.worker_id", req.user.id);
    } else if (req.user.role === "hirer") {
      query.where("j.hirer_id", req.user.id);
    }

    const rows = await query;

    const bookings = rows.map((row) => {
      let otherParty = `${row.worker_name} (${row.trade || "worker"})`;
      if (req.user.role === "worker") {
        otherParty = row.hirer_name;
      }

      return {
        id: row.id,
        status: row.status,
        startTime: row.start_time,
        endTime: row.end_time,
        title: row.title,
        location: row.location,
        otherParty: otherParty,
      };
    });

    res.json({ bookings });
  }),
);

router.get(
  "/:id",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { booking, myRole } = await loadBooking(req.params.id, req.user);

    const worker = await db("users").where({ id: booking.worker_id }).first();
    const hirer = await db("users").where({ id: booking.hirer_id }).first();
    const payment = await db("payments").where({ booking_id: booking.id }).first();
    const alerts = await db("sos_alerts")
      .where({ booking_id: booking.id })
      .orderBy("created_at", "desc");
    const reviews = await db("reviews").where({ booking_id: booking.id });
    const approved = await db("verifications")
      .where({ user_id: worker.id, status: "approved" })
      .select("type");

    const isConfirmed = !NOT_CONFIRMED_STATUSES.includes(booking.status);
    const amounts = calculateAmounts(booking);

    let address = booking.address;
    if (myRole === "worker" && !isConfirmed) {
      address = null;
    }

    let paymentInfo = null;
    if (payment) {
      paymentInfo = {
        amount: payment.amount,
        fee: payment.service_fee,
        method: payment.method,
        status: payment.status,
        sentAt: payment.sent_at,
        receivedAt: payment.received_at,
      };
    }

    res.json({
      booking: {
        id: booking.id,
        status: booking.status,
        title: booking.title,
        location: booking.location,
        address: address,
        onsiteContact: isConfirmed ? booking.onsite_contact : null,
        startTime: booking.start_time,
        endTime: booking.end_time,
        completionDeadline: booking.completion_deadline,
        arrivedAt: booking.arrived_at,
        startedAt: booking.started_at,
        completedAt: booking.completed_at,
        paymentMethod: booking.payment_method,
        rate: booking.rate,
        hours: amounts.hours,
        subtotal: amounts.subtotal,
        fee: amounts.fee,
        total: amounts.total,
      },
      myRole: myRole,
      worker: {
        id: worker.id,
        name: worker.name,
        trade: worker.trade,
        trustScore: worker.trust_score,
        phone: isConfirmed ? worker.phone : null,
        verification: {
          id: approved.some((verification) => verification.type === "id"),
          licensed: approved.some((verification) => verification.type === "licence"),
        },
      },
      hirer: {
        id: hirer.id,
        name: hirer.name,
        trustScore: hirer.trust_score,
        phone: isConfirmed ? hirer.phone : null,
      },
      payment: paymentInfo,
      alerts: alerts.map((alert) => ({
        id: alert.id,
        trigger: alert.trigger,
        status: alert.status,
        createdAt: alert.created_at,
        raisedByMe: alert.raised_by === req.user.id,
      })),
      reviews: reviews.map((review) => ({
        rating: review.rating,
        comment: review.comment,
        byMe: review.reviewer_id === req.user.id,
      })),
      allowedNext: getAllowedNextStatuses(myRole, booking.status),
      canMessage: isConfirmed,
    });
  }),
);

const statusSchema = z.object({ status: z.string() });

router.patch(
  "/:id/status",
  requireAuth,
  validate(statusSchema),
  asyncHandler(async (req, res) => {
    const { booking, myRole } = await loadBooking(req.params.id, req.user);
    const newStatus = req.body.status;

    const allowed = getAllowedNextStatuses(myRole, booking.status);
    if (!allowed.includes(newStatus)) {
      throw new HttpError(400, `Can't change a "${booking.status}" booking to "${newStatus}".`);
    }

    const changes = { status: newStatus };
    if (newStatus === "arrived") changes.arrived_at = nowIso();
    if (newStatus === "in_progress") changes.started_at = nowIso();
    if (newStatus === "completed") changes.completed_at = nowIso();

    await db("bookings").where({ id: booking.id }).update(changes);

    if (newStatus === "declined" || newStatus === "cancelled") {
      await db("jobs").where({ id: booking.job_id }).update({ status: "open" });
    }

    if (newStatus === "completed") {
      await recalculateTrustScore(booking.worker_id);
      await recalculateTrustScore(booking.hirer_id);
    }

    let otherPersonId = booking.worker_id;
    if (myRole === "worker") {
      otherPersonId = booking.hirer_id;
    }
    const otherPerson = await db("users").where({ id: otherPersonId }).first();
    notify(otherPerson.phone || otherPerson.email, `Booking #${booking.id} is now "${newStatus}".`);

    res.json({ id: booking.id, status: newStatus });
  }),
);

const sosSchema = z.object({
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
});

router.post(
  "/:id/sos",
  requireAuth,
  validate(sosSchema),
  asyncHandler(async (req, res) => {
    const { booking } = await loadBooking(req.params.id, req.user);

    const finishedStatuses = ["declined", "cancelled", "paid"];
    if (finishedStatuses.includes(booking.status)) {
      throw new HttpError(400, "This booking is no longer active.");
    }

    const [row] = await db("sos_alerts")
      .insert({
        booking_id: booking.id,
        raised_by: req.user.id,
        trigger: "button",
        status: "open",
        latitude: req.body.latitude,
        longitude: req.body.longitude,
        created_at: nowIso(),
      })
      .returning("id");

    let locationText = "";
    if (req.body.latitude !== undefined && req.body.longitude !== undefined) {
      locationText = ` Location: ${req.body.latitude}, ${req.body.longitude}.`;
    }

    notify(
      req.user.trusted_contact,
      `SOS from ${req.user.name} on FiWi Services booking #${booking.id}.${locationText}`,
    );
    notify(
      "safety-team",
      `SOS on booking #${booking.id} raised by ${req.user.name}.${locationText}`,
    );

    res.status(201).json({ id: row.id, status: "open" });
  }),
);

router.post(
  "/:id/payment",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { booking, myRole } = await loadBooking(req.params.id, req.user);

    if (myRole !== "hirer") {
      throw new HttpError(403, "Only the hirer can record payment.");
    }
    if (booking.status !== "completed") {
      throw new HttpError(400, "Confirm the job is complete before paying.");
    }

    const existingPayment = await db("payments").where({ booking_id: booking.id }).first();
    if (existingPayment) {
      throw new HttpError(409, "Payment already recorded.");
    }

    const amounts = calculateAmounts(booking);
    await db("payments").insert({
      booking_id: booking.id,
      amount: amounts.subtotal,
      service_fee: amounts.fee,
      method: booking.payment_method,
      status: "sent",
      sent_at: nowIso(),
    });

    res.status(201).json({ status: "sent", amount: amounts.subtotal, fee: amounts.fee });
  }),
);

router.post(
  "/:id/payment/confirm",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { booking, myRole } = await loadBooking(req.params.id, req.user);

    if (myRole !== "worker") {
      throw new HttpError(403, "Only the worker can confirm receipt.");
    }

    const payment = await db("payments").where({ booking_id: booking.id }).first();
    if (!payment) {
      throw new HttpError(400, "The hirer hasn't recorded a payment yet.");
    }

    await db.transaction(async (trx) => {
      await trx("payments")
        .where({ id: payment.id })
        .update({ status: "received", received_at: nowIso() });
      await trx("bookings").where({ id: booking.id }).update({ status: "paid" });
      await trx("jobs").where({ id: booking.job_id }).update({ status: "closed" });
    });

    res.json({ status: "received" });
  }),
);

const reviewSchema = z.object({
  rating: z.coerce.number().int().min(1).max(5),
  comment: z.string().trim().max(1000).optional(),
});

router.post(
  "/:id/reviews",
  requireAuth,
  validate(reviewSchema),
  asyncHandler(async (req, res) => {
    const { booking, myRole } = await loadBooking(req.params.id, req.user);

    if (booking.status !== "completed" && booking.status !== "paid") {
      throw new HttpError(400, "You can review once the job is complete.");
    }
    if (myRole === "admin") {
      throw new HttpError(403, "Admins can't review bookings.");
    }

    let revieweeId = booking.hirer_id;
    if (myRole === "hirer") {
      revieweeId = booking.worker_id;
    }

    await db("reviews").insert({
      booking_id: booking.id,
      reviewer_id: req.user.id,
      reviewee_id: revieweeId,
      rating: req.body.rating,
      comment: req.body.comment,
      created_at: nowIso(),
    });

    const trust = await recalculateTrustScore(revieweeId);
    res.status(201).json({ ok: true, revieweeTrustScore: trust.score });
  }),
);

module.exports = router;
