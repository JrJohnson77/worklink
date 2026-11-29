const router = require("express").Router();
const { z } = require("zod");
const db = require("../db");
const { asyncHandler, requireAuth, requireRole, validate, HttpError } = require("../middleware");
const { matchWorkersForJob } = require("../services/matching");

function formatJob(job, showAddress) {
  return {
    id: job.id,
    title: job.title,
    description: job.description,
    categoryId: job.category_id,
    category: job.category,
    location: job.location,
    address: showAddress ? job.address : null,
    startDate: job.start_date,
    durationType: job.duration_type,
    budget: job.budget,
    paymentMethod: job.payment_method,
    onsiteContact: job.onsite_contact,
    status: job.status,
    hirerId: job.hirer_id,
    createdAt: job.created_at,
  };
}

function jobQuery() {
  return db("jobs as j")
    .join("categories as c", "c.id", "j.category_id")
    .select("j.*", "c.name as category", "c.needs_licence");
}

const createSchema = z.object({
  title: z.string().trim().min(3).max(160),
  categoryId: z.coerce.number().int().positive(),
  description: z.string().trim().max(2000).optional(),
  location: z.string().trim().min(2).max(80),
  address: z.string().trim().max(255).optional(),
  startDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD")
    .optional(),
  durationType: z.enum(["one_day", "short_term", "long_term", "recurring"]).default("one_day"),
  budget: z.coerce.number().int().positive().max(100000000).optional(),
  paymentMethod: z.enum(["cash", "bank"]).default("cash"),
  onsiteContact: z.string().trim().max(160).optional(),
});

router.post(
  "/",
  requireAuth,
  requireRole("hirer"),
  validate(createSchema),
  asyncHandler(async (req, res) => {
    const data = req.body;

    const category = await db("categories").where({ id: data.categoryId }).first();
    if (!category) {
      throw new HttpError(400, "Unknown category.");
    }

    const [row] = await db("jobs")
      .insert({
        hirer_id: req.user.id,
        category_id: data.categoryId,
        title: data.title,
        description: data.description,
        location: data.location,
        address: data.address,
        start_date: data.startDate,
        duration_type: data.durationType,
        budget: data.budget,
        payment_method: data.paymentMethod,
        onsite_contact: data.onsiteContact,
        status: "open",
      })
      .returning("id");

    const job = await jobQuery().where("j.id", row.id).first();
    res.status(201).json({ job: formatJob(job, true) });
  }),
);

router.get(
  "/mine",
  requireAuth,
  requireRole("hirer"),
  asyncHandler(async (req, res) => {
    const rows = await jobQuery().where("j.hirer_id", req.user.id).orderBy("j.created_at", "desc");
    res.json({ jobs: rows.map((job) => formatJob(job, true)) });
  }),
);

router.get(
  "/open",
  requireAuth,
  requireRole("worker"),
  asyncHandler(async (req, res) => {
    const query = jobQuery().where("j.status", "open").orderBy("j.created_at", "desc");

    const showAllTrades = req.query.all === "1";
    if (!showAllTrades && req.user.category_id) {
      query.where("j.category_id", req.user.category_id);
    }

    const rows = await query;
    res.json({ jobs: rows.map((job) => formatJob(job, false)) });
  }),
);

router.get(
  "/:id",
  requireAuth,
  asyncHandler(async (req, res) => {
    const job = await jobQuery().where("j.id", Number(req.params.id)).first();
    if (!job) {
      throw new HttpError(404, "Job not found.");
    }

    const canSeeAddress = job.hirer_id === req.user.id || req.user.role === "admin";
    res.json({ job: formatJob(job, canSeeAddress) });
  }),
);

router.get(
  "/:id/matches",
  requireAuth,
  requireRole("hirer", "admin"),
  asyncHandler(async (req, res) => {
    const job = await jobQuery().where("j.id", Number(req.params.id)).first();
    if (!job) {
      throw new HttpError(404, "Job not found.");
    }
    if (job.hirer_id !== req.user.id && req.user.role !== "admin") {
      throw new HttpError(403, "Not your job.");
    }

    const needsLicence = Boolean(job.needs_licence);
    const matches = await matchWorkersForJob(job, needsLicence);
    res.json({ job: formatJob(job, true), matches });
  }),
);

router.patch(
  "/:id/cancel",
  requireAuth,
  requireRole("hirer"),
  asyncHandler(async (req, res) => {
    const job = await db("jobs")
      .where({ id: Number(req.params.id), hirer_id: req.user.id })
      .first();
    if (!job) {
      throw new HttpError(404, "Job not found.");
    }
    if (job.status !== "open") {
      throw new HttpError(400, "Only open jobs can be cancelled.");
    }

    await db("jobs").where({ id: job.id }).update({ status: "cancelled" });
    res.json({ id: job.id, status: "cancelled" });
  }),
);

module.exports = router;
