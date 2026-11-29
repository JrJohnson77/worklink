const router = require("express").Router();
const { z } = require("zod");
const db = require("../db");
const { asyncHandler, requireAuth, requireRole, validate, HttpError } = require("../middleware");

router.use(requireAuth, requireRole("admin"));

async function countRows(table, where = {}) {
  const result = await db(table).where(where).count({ total: "id" }).first();
  return Number(result.total);
}

router.get(
  "/alerts",
  asyncHandler(async (req, res) => {
    let status = "open";
    if (req.query.status === "resolved") {
      status = "resolved";
    }

    const alerts = await db("sos_alerts as a")
      .join("bookings as b", "b.id", "a.booking_id")
      .join("jobs as j", "j.id", "b.job_id")
      .join("users as w", "w.id", "b.worker_id")
      .join("users as h", "h.id", "j.hirer_id")
      .leftJoin("users as r", "r.id", "a.raised_by")
      .where("a.status", status)
      .orderBy("a.created_at", "desc")
      .select(
        "a.id",
        "a.trigger",
        "a.status",
        "a.created_at",
        "a.latitude",
        "a.longitude",
        "a.resolution_note",
        "b.id as booking_id",
        "j.title",
        "j.address",
        "w.name as worker_name",
        "w.phone as worker_phone",
        "w.trusted_contact as worker_contact",
        "h.name as hirer_name",
        "h.phone as hirer_phone",
        "r.name as raised_by",
      );

    res.json({ alerts });
  }),
);

const resolveSchema = z.object({ note: z.string().trim().min(3).max(1000) });

router.patch(
  "/alerts/:id",
  validate(resolveSchema),
  asyncHandler(async (req, res) => {
    const alert = await db("sos_alerts")
      .where({ id: Number(req.params.id) })
      .first();
    if (!alert) {
      throw new HttpError(404, "Alert not found.");
    }

    await db("sos_alerts").where({ id: alert.id }).update({
      status: "resolved",
      resolution_note: req.body.note,
      resolved_at: new Date().toISOString(),
    });

    res.json({ id: alert.id, status: "resolved" });
  }),
);

router.get(
  "/stats",
  asyncHandler(async (req, res) => {
    const activeBookings = await db("bookings")
      .whereIn("status", ["accepted", "arrived", "in_progress"])
      .count({ total: "id" })
      .first();

    res.json({
      users: await countRows("users"),
      workers: await countRows("users", { role: "worker" }),
      hirers: await countRows("users", { role: "hirer" }),
      openJobs: await countRows("jobs", { status: "open" }),
      activeBookings: Number(activeBookings.total),
      pendingVerifications: await countRows("verifications", { status: "pending" }),
      openAlerts: await countRows("sos_alerts", { status: "open" }),
    });
  }),
);

module.exports = router;
