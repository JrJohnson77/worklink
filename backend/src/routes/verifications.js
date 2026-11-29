const router = require("express").Router();
const { z } = require("zod");
const db = require("../db");
const { asyncHandler, requireAuth, requireRole, validate, HttpError } = require("../middleware");
const { recalculateTrustScore } = require("../services/trust");
const { saveDocument, getDocumentPath } = require("../services/documents");

const submitSchema = z.object({
  type: z.enum(["id", "licence"]),
  categoryId: z.coerce.number().int().positive().optional(),
  documentRef: z.string().trim().min(3).max(255),
  fileData: z.string().min(1, "Choose a file to upload"),
});

router.post(
  "/",
  requireAuth,
  validate(submitSchema),
  asyncHandler(async (req, res) => {
    const data = req.body;
    let categoryId = null;

    if (data.type === "licence") {
      if (req.user.role !== "worker") {
        throw new HttpError(400, "Only workers upload licences.");
      }
      if (!data.categoryId) {
        throw new HttpError(400, "Choose the trade this licence is for.");
      }
      categoryId = data.categoryId;
    }

    const savedFile = saveDocument(data.fileData);

    const [row] = await db("verifications")
      .insert({
        user_id: req.user.id,
        type: data.type,
        category_id: categoryId,
        document_ref: data.documentRef,
        file_name: savedFile.fileName,
        mime_type: savedFile.mimeType,
        status: "pending",
      })
      .returning("id");

    res.status(201).json({ id: row.id, status: "pending" });
  }),
);

router.get(
  "/me",
  requireAuth,
  asyncHandler(async (req, res) => {
    const verifications = await db("verifications as v")
      .leftJoin("categories as c", "c.id", "v.category_id")
      .where("v.user_id", req.user.id)
      .orderBy("v.created_at", "desc")
      .select("v.id", "v.type", "v.status", "v.document_ref", "v.created_at", "c.name as category");

    res.json({ verifications });
  }),
);

router.get(
  "/",
  requireAuth,
  requireRole("admin"),
  asyncHandler(async (req, res) => {
    let status = "pending";
    if (req.query.status === "approved" || req.query.status === "rejected") {
      status = req.query.status;
    }

    const rows = await db("verifications as v")
      .join("users as u", "u.id", "v.user_id")
      .leftJoin("categories as c", "c.id", "v.category_id")
      .where("v.status", status)
      .orderBy("v.created_at")
      .select(
        "v.id",
        "v.type",
        "v.status",
        "v.document_ref",
        "v.file_name",
        "v.created_at",
        "u.id as user_id",
        "u.name as user_name",
        "u.email",
        "c.name as category",
      );

    const verifications = rows.map((row) => ({
      id: row.id,
      type: row.type,
      status: row.status,
      document_ref: row.document_ref,
      created_at: row.created_at,
      user_id: row.user_id,
      user_name: row.user_name,
      email: row.email,
      category: row.category,
      hasFile: Boolean(row.file_name),
    }));

    res.json({ verifications });
  }),
);

router.get(
  "/:id/file",
  requireAuth,
  asyncHandler(async (req, res) => {
    const verification = await db("verifications")
      .where({ id: Number(req.params.id) })
      .first();
    if (!verification) {
      throw new HttpError(404, "Verification not found.");
    }

    const isOwner = verification.user_id === req.user.id;
    if (!isOwner && req.user.role !== "admin") {
      throw new HttpError(403, "You don't have permission to view this document.");
    }

    if (!verification.file_name) {
      throw new HttpError(404, "No file was uploaded for this record.");
    }

    const filePath = getDocumentPath(verification.file_name);
    if (!filePath) {
      throw new HttpError(404, "The uploaded file is missing from the server.");
    }

    res.setHeader("Content-Type", verification.mime_type);
    res.setHeader("Content-Disposition", "inline");
    res.setHeader("Cache-Control", "private, no-store");
    res.sendFile(filePath);
  }),
);

const reviewSchema = z.object({ status: z.enum(["approved", "rejected"]) });

router.patch(
  "/:id",
  requireAuth,
  requireRole("admin"),
  validate(reviewSchema),
  asyncHandler(async (req, res) => {
    const verification = await db("verifications")
      .where({ id: Number(req.params.id) })
      .first();
    if (!verification) {
      throw new HttpError(404, "Verification not found.");
    }

    await db("verifications")
      .where({ id: verification.id })
      .update({ status: req.body.status, reviewed_at: new Date().toISOString() });

    const trust = await recalculateTrustScore(verification.user_id);
    res.json({ id: verification.id, status: req.body.status, trustScore: trust.score });
  }),
);

module.exports = router;
