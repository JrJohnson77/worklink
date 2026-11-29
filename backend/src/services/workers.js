const db = require("../db");

async function addStats(worker) {
  const reviews = await db("reviews").where({ reviewee_id: worker.id }).select("rating");

  let rating = null;
  if (reviews.length > 0) {
    let total = 0;
    for (const review of reviews) {
      total += review.rating;
    }
    rating = Math.round((total / reviews.length) * 10) / 10;
  }

  const finishedBookings = await db("bookings")
    .where({ worker_id: worker.id })
    .whereIn("status", ["completed", "paid"])
    .select("id");

  const approved = await db("verifications")
    .where({ user_id: worker.id, status: "approved" })
    .select("type");

  let idVerified = false;
  let licensed = false;
  for (const verification of approved) {
    if (verification.type === "id") {
      idVerified = true;
    }
    if (verification.type === "licence") {
      licensed = true;
    }
  }

  return {
    id: worker.id,
    name: worker.name,
    trade: worker.trade,
    bio: worker.bio,
    hourlyRate: worker.hourly_rate,
    location: worker.location,
    category: worker.category,
    categoryId: worker.category_id,
    trustScore: worker.trust_score,
    isAvailable: Boolean(worker.is_available),
    rating: rating,
    reviewCount: reviews.length,
    jobsDone: finishedBookings.length,
    verification: { id: idVerified, licensed: licensed },
  };
}

function baseQuery() {
  return db("users as u")
    .leftJoin("categories as c", "c.id", "u.category_id")
    .where("u.role", "worker")
    .select(
      "u.id",
      "u.name",
      "u.trade",
      "u.bio",
      "u.hourly_rate",
      "u.location",
      "u.trust_score",
      "u.is_available",
      "u.category_id",
      "c.name as category",
    );
}

async function getWorkers(filters = {}) {
  const query = baseQuery().orderBy("u.trust_score", "desc");

  if (filters.categoryId) {
    query.where("u.category_id", filters.categoryId);
  }

  if (filters.location) {
    query.whereRaw("lower(u.location) = ?", [filters.location.toLowerCase()]);
  }

  if (filters.q) {
    const like = `%${filters.q.toLowerCase()}%`;
    query.where((builder) => {
      builder
        .whereRaw("lower(u.name) like ?", [like])
        .orWhereRaw("lower(u.trade) like ?", [like])
        .orWhereRaw("lower(coalesce(u.bio, '')) like ?", [like])
        .orWhereRaw("lower(c.name) like ?", [like]);
    });
  }

  const rows = await query;

  const workers = [];
  for (const row of rows) {
    const worker = await addStats(row);
    if (filters.licensedOnly && !worker.verification.licensed) {
      continue;
    }
    workers.push(worker);
  }

  return workers;
}

async function getWorkerById(id) {
  const row = await baseQuery().where("u.id", id).first();
  if (!row) {
    return null;
  }
  return addStats(row);
}

module.exports = { getWorkers, getWorkerById };
