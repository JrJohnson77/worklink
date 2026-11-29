const router = require("express").Router();
const { z } = require("zod");
const db = require("../db");
const { asyncHandler, requireAuth, validate, HttpError } = require("../middleware");
const { notify } = require("../services/notify");

const CHAT_OPEN_STATUSES = ["accepted", "arrived", "in_progress", "completed", "paid"];

async function loadChatBooking(bookingId, user) {
  const booking = await db("bookings as b")
    .join("jobs as j", "j.id", "b.job_id")
    .where("b.id", Number(bookingId))
    .select("b.id", "b.status", "b.worker_id", "j.hirer_id", "j.title")
    .first();

  if (!booking) {
    throw new HttpError(404, "Booking not found.");
  }

  const isHirer = booking.hirer_id === user.id;
  const isWorker = booking.worker_id === user.id;
  if (!isHirer && !isWorker && user.role !== "admin") {
    throw new HttpError(403, "This booking isn't yours.");
  }

  if (!CHAT_OPEN_STATUSES.includes(booking.status)) {
    throw new HttpError(400, "Messaging opens once the worker accepts the booking.");
  }

  return booking;
}

function formatMessage(message, userId) {
  return {
    id: message.id,
    body: message.body,
    createdAt: message.created_at,
    senderId: message.sender_id,
    senderName: message.sender_name,
    mine: message.sender_id === userId,
  };
}

router.get(
  "/conversations",
  requireAuth,
  asyncHandler(async (req, res) => {
    const query = db("bookings as b")
      .join("jobs as j", "j.id", "b.job_id")
      .join("users as w", "w.id", "b.worker_id")
      .join("users as h", "h.id", "j.hirer_id")
      .whereIn("b.status", CHAT_OPEN_STATUSES)
      .select(
        "b.id",
        "b.status",
        "b.start_time",
        "j.title",
        "w.name as worker_name",
        "h.name as hirer_name",
      );

    if (req.user.role === "worker") {
      query.where("b.worker_id", req.user.id);
    } else if (req.user.role === "hirer") {
      query.where("j.hirer_id", req.user.id);
    } else {
      throw new HttpError(403, "Only hirers and workers have conversations.");
    }

    const bookings = await query;
    const conversations = [];

    for (const booking of bookings) {
      const lastMessage = await db("messages")
        .where({ booking_id: booking.id })
        .orderBy("id", "desc")
        .first();

      let otherName = booking.worker_name;
      if (req.user.role === "worker") {
        otherName = booking.hirer_name;
      }

      conversations.push({
        bookingId: booking.id,
        title: booking.title,
        status: booking.status,
        otherName: otherName,
        lastMessage: lastMessage ? lastMessage.body : null,
        lastMessageAt: lastMessage ? lastMessage.created_at : null,
        lastMessageMine: lastMessage ? lastMessage.sender_id === req.user.id : false,
      });
    }

    conversations.sort((a, b) => {
      const timeA = a.lastMessageAt ? new Date(a.lastMessageAt).getTime() : 0;
      const timeB = b.lastMessageAt ? new Date(b.lastMessageAt).getTime() : 0;
      return timeB - timeA;
    });

    res.json({ conversations });
  }),
);

router.get(
  "/:bookingId",
  requireAuth,
  asyncHandler(async (req, res) => {
    const booking = await loadChatBooking(req.params.bookingId, req.user);

    const messages = await db("messages as m")
      .join("users as u", "u.id", "m.sender_id")
      .where("m.booking_id", booking.id)
      .orderBy("m.id", "asc")
      .select("m.id", "m.body", "m.created_at", "m.sender_id", "u.name as sender_name");

    const otherId = booking.worker_id === req.user.id ? booking.hirer_id : booking.worker_id;
    const other = await db("users").where({ id: otherId }).first();

    res.json({
      booking: { id: booking.id, title: booking.title, status: booking.status },
      otherName: other.name,
      messages: messages.map((message) => formatMessage(message, req.user.id)),
    });
  }),
);

const sendSchema = z.object({
  body: z.string().trim().min(1, "Type a message first").max(1000),
});

router.post(
  "/:bookingId",
  requireAuth,
  validate(sendSchema),
  asyncHandler(async (req, res) => {
    const booking = await loadChatBooking(req.params.bookingId, req.user);

    if (req.user.role === "admin") {
      throw new HttpError(403, "Admins can read conversations but not send messages.");
    }

    const [row] = await db("messages")
      .insert({
        booking_id: booking.id,
        sender_id: req.user.id,
        body: req.body.body,
        created_at: new Date().toISOString(),
      })
      .returning("id");

    const otherId = booking.worker_id === req.user.id ? booking.hirer_id : booking.worker_id;
    const other = await db("users").where({ id: otherId }).first();
    notify(
      other.phone || other.email,
      `New message from ${req.user.name} about "${booking.title}".`,
    );

    const saved = await db("messages as m")
      .join("users as u", "u.id", "m.sender_id")
      .where("m.id", row.id)
      .select("m.id", "m.body", "m.created_at", "m.sender_id", "u.name as sender_name")
      .first();

    res.status(201).json({ message: formatMessage(saved, req.user.id) });
  }),
);

module.exports = router;
