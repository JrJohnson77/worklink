const router = require("express").Router();
const { z } = require("zod");
const db = require("../db");
const { asyncHandler, validate, HttpError } = require("../middleware");
const { getWorkers, getWorkerById } = require("../services/workers");
const { getTrustFactors } = require("../services/trust");

router.get(
  "/categories",
  asyncHandler(async (req, res) => {
    const rows = await db("categories").orderBy("id");

    const categories = rows.map((category) => ({
      id: category.id,
      name: category.name,
      icon: category.icon,
      needsLicence: Boolean(category.needs_licence),
    }));

    res.json({ categories });
  }),
);

const workerFilterSchema = z.object({
  q: z.string().trim().max(80).optional(),
  location: z.string().trim().max(80).optional(),
  categoryId: z.coerce.number().int().positive().optional(),
  licensed: z.enum(["1", "true"]).optional(),
});

router.get(
  "/workers",
  validate(workerFilterSchema, "query"),
  asyncHandler(async (req, res) => {
    const workers = await getWorkers({
      q: req.query.q,
      location: req.query.location,
      categoryId: req.query.categoryId,
      licensedOnly: Boolean(req.query.licensed),
    });

    res.json({ workers });
  }),
);

router.get(
  "/workers/:id",
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const worker = await getWorkerById(id);
    if (!worker) {
      throw new HttpError(404, "Worker not found.");
    }

    const reviewRows = await db("reviews as r")
      .join("users as u", "u.id", "r.reviewer_id")
      .where("r.reviewee_id", id)
      .orderBy("r.created_at", "desc")
      .limit(10)
      .select(
        "r.id",
        "r.rating",
        "r.comment",
        "r.created_at",
        "u.name as author",
        "u.business_name",
      );

    const reviews = reviewRows.map((review) => ({
      id: review.id,
      rating: review.rating,
      comment: review.comment,
      createdAt: review.created_at,
      author: review.business_name || review.author,
    }));

    const factors = await getTrustFactors(id);

    res.json({
      worker,
      reviews,
      trustFactors: [
        { label: "Identity verified", ok: factors.idVerified },
        { label: "Licence / certificate checked", ok: factors.licenceVerified },
        { label: "No missed check-ins in last 90 days", ok: factors.missedCheckins === 0 },
        { label: "No safety reports in last 90 days", ok: factors.sosAgainst === 0 },
      ],
    });
  }),
);

module.exports = router;
