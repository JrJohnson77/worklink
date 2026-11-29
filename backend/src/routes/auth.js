const router = require("express").Router();
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { z } = require("zod");
const rateLimit = require("express-rate-limit");
const db = require("../db");
const config = require("../config");
const { asyncHandler, requireAuth, validate, HttpError } = require("../middleware");
const { recalculateTrustScore } = require("../services/trust");

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many attempts. Try again in a few minutes." },
});

function publicUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: user.role,
    accountType: user.account_type,
    businessName: user.business_name,
    trustedContact: user.trusted_contact,
    trustScore: user.trust_score,
    categoryId: user.category_id,
    trade: user.trade,
    bio: user.bio,
    hourlyRate: user.hourly_rate,
    location: user.location,
    isAvailable: Boolean(user.is_available),
  };
}

function signToken(user) {
  const payload = { sub: user.id, role: user.role };
  return jwt.sign(payload, config.jwtSecret, { expiresIn: config.jwtExpiresIn });
}

const registerSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().toLowerCase().email(),
  phone: z.string().trim().max(40).optional(),
  password: z.string().min(8, "Password must be at least 8 characters").max(100),
  role: z.enum(["hirer", "worker"]),
  accountType: z.enum(["individual", "business", "abroad"]).default("individual"),
  businessName: z.string().trim().max(160).optional(),
  trustedContact: z.string().trim().max(160).optional(),
  categoryId: z.coerce.number().int().positive().optional(),
  trade: z.string().trim().max(80).optional(),
  hourlyRate: z.coerce.number().int().positive().max(1000000).optional(),
  location: z.string().trim().max(80).optional(),
});

router.post(
  "/register",
  authLimiter,
  validate(registerSchema),
  asyncHandler(async (req, res) => {
    const data = req.body;

    const existing = await db("users").where({ email: data.email }).first();
    if (existing) {
      throw new HttpError(409, "An account with that email already exists.");
    }

    const newUser = {
      name: data.name,
      email: data.email,
      phone: data.phone,
      password_hash: await bcrypt.hash(data.password, 10),
      role: data.role,
      account_type: "individual",
      trusted_contact: data.trustedContact,
      location: data.location,
    };

    if (data.role === "hirer") {
      newUser.account_type = data.accountType;
      newUser.business_name = data.businessName;
    }

    if (data.role === "worker") {
      if (!data.categoryId) {
        throw new HttpError(400, "Workers must choose a main trade.");
      }
      const category = await db("categories").where({ id: data.categoryId }).first();
      if (!category) {
        throw new HttpError(400, "Unknown trade.");
      }
      newUser.category_id = data.categoryId;
      newUser.trade = data.trade || category.name;
      newUser.hourly_rate = data.hourlyRate;
    }

    const [row] = await db("users").insert(newUser).returning("id");
    await recalculateTrustScore(row.id);

    const user = await db("users").where({ id: row.id }).first();
    res.status(201).json({ token: signToken(user), user: publicUser(user) });
  }),
);

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1),
});

router.post(
  "/login",
  authLimiter,
  validate(loginSchema),
  asyncHandler(async (req, res) => {
    const user = await db("users").where({ email: req.body.email }).first();

    let passwordMatches = false;
    if (user) {
      passwordMatches = await bcrypt.compare(req.body.password, user.password_hash);
    }

    if (!passwordMatches) {
      throw new HttpError(401, "Email or password is incorrect.");
    }

    res.json({ token: signToken(user), user: publicUser(user) });
  }),
);

router.get("/me", requireAuth, (req, res) => {
  res.json({ user: publicUser(req.user) });
});

const profileSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  phone: z.string().trim().max(40).optional(),
  trustedContact: z.string().trim().max(160).optional(),
  bio: z.string().trim().max(1000).optional(),
  hourlyRate: z.coerce.number().int().positive().max(1000000).optional(),
  location: z.string().trim().max(80).optional(),
  isAvailable: z.boolean().optional(),
});

router.patch(
  "/me",
  requireAuth,
  validate(profileSchema),
  asyncHandler(async (req, res) => {
    const data = req.body;
    const changes = {};

    if (data.name !== undefined) changes.name = data.name;
    if (data.phone !== undefined) changes.phone = data.phone;
    if (data.trustedContact !== undefined) changes.trusted_contact = data.trustedContact;
    if (data.bio !== undefined) changes.bio = data.bio;
    if (data.hourlyRate !== undefined) changes.hourly_rate = data.hourlyRate;
    if (data.location !== undefined) changes.location = data.location;
    if (data.isAvailable !== undefined) changes.is_available = data.isAvailable;

    if (Object.keys(changes).length > 0) {
      await db("users").where({ id: req.user.id }).update(changes);
    }

    const user = await db("users").where({ id: req.user.id }).first();
    res.json({ user: publicUser(user) });
  }),
);

module.exports = { router, publicUser };
