const appDb = require("../db");

const WEIGHTS = {
  base: 40,
  idVerified: 20,
  licenceVerified: 10,
  ratingMax: 15,
  experienceMax: 10,
  missedCheckinPenalty: 10,
  sosAgainstPenalty: 5,
};

const NINETY_DAYS_MS = 90 * 24 * 60 * 60 * 1000;

async function getTrustFactors(userId, db = appDb) {
  const approved = await db("verifications")
    .where({ user_id: userId, status: "approved" })
    .select("type");
  const idVerified = approved.some((verification) => verification.type === "id");
  const licenceVerified = approved.some((verification) => verification.type === "licence");

  const reviews = await db("reviews").where({ reviewee_id: userId }).select("rating");
  let avgRating = null;
  if (reviews.length > 0) {
    let total = 0;
    for (const review of reviews) {
      total += review.rating;
    }
    avgRating = total / reviews.length;
  }

  const finishedBookings = await db("bookings")
    .join("jobs", "jobs.id", "bookings.job_id")
    .where((builder) => {
      builder.where("bookings.worker_id", userId).orWhere("jobs.hirer_id", userId);
    })
    .whereIn("bookings.status", ["completed", "paid"])
    .select("bookings.id");
  const completed = finishedBookings.length;

  const since = new Date(Date.now() - NINETY_DAYS_MS).toISOString();
  const alerts = await db("sos_alerts")
    .join("bookings", "bookings.id", "sos_alerts.booking_id")
    .join("jobs", "jobs.id", "bookings.job_id")
    .where((builder) => {
      builder.where("bookings.worker_id", userId).orWhere("jobs.hirer_id", userId);
    })
    .where("sos_alerts.created_at", ">=", since)
    .select("sos_alerts.trigger", "sos_alerts.raised_by", "jobs.hirer_id");

  let missedCheckins = 0;
  let sosAgainst = 0;
  for (const alert of alerts) {
    if (alert.trigger === "missed_checkin" && alert.hirer_id === userId) {
      missedCheckins += 1;
    }
    if (alert.trigger === "button" && alert.raised_by && alert.raised_by !== userId) {
      sosAgainst += 1;
    }
  }

  return { idVerified, licenceVerified, avgRating, completed, missedCheckins, sosAgainst };
}

function scoreFromFactors(factors) {
  let score = WEIGHTS.base;

  if (factors.idVerified) {
    score += WEIGHTS.idVerified;
  }

  if (factors.licenceVerified) {
    score += WEIGHTS.licenceVerified;
  }

  if (factors.avgRating !== null) {
    let ratingShare = (factors.avgRating - 3) / 2;
    if (ratingShare < 0) {
      ratingShare = 0;
    }
    if (ratingShare > 1) {
      ratingShare = 1;
    }
    score += ratingShare * WEIGHTS.ratingMax;
  }

  const countedJobs = Math.min(factors.completed, 20);
  score += (countedJobs / 20) * WEIGHTS.experienceMax;

  score -= factors.missedCheckins * WEIGHTS.missedCheckinPenalty;
  score -= factors.sosAgainst * WEIGHTS.sosAgainstPenalty;

  score = Math.round(score);
  if (score < 0) {
    score = 0;
  }
  if (score > 100) {
    score = 100;
  }
  return score;
}

async function recalculateTrustScore(userId, db = appDb) {
  const factors = await getTrustFactors(userId, db);
  const score = scoreFromFactors(factors);
  await db("users").where({ id: userId }).update({ trust_score: score });
  return { score, factors };
}

module.exports = { recalculateTrustScore, getTrustFactors, scoreFromFactors, WEIGHTS };
