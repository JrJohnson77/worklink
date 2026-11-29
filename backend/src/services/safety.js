const db = require("../db");
const config = require("../config");
const { recalculateTrustScore } = require("./trust");
const { notify } = require("./notify");

async function checkMissedCheckins(now = new Date()) {
  const overdueBookings = await db("bookings")
    .join("jobs", "jobs.id", "bookings.job_id")
    .whereIn("bookings.status", ["arrived", "in_progress"])
    .where("bookings.completion_deadline", "<", now.toISOString())
    .select("bookings.id", "bookings.worker_id", "jobs.hirer_id", "jobs.title");

  let alertsRaised = 0;

  for (const booking of overdueBookings) {
    const existingAlert = await db("sos_alerts")
      .where({ booking_id: booking.id, trigger: "missed_checkin" })
      .first();
    if (existingAlert) {
      continue;
    }

    await db("sos_alerts").insert({
      booking_id: booking.id,
      trigger: "missed_checkin",
      status: "open",
      created_at: now.toISOString(),
    });

    const people = await db("users")
      .whereIn("id", [booking.worker_id, booking.hirer_id])
      .select("name", "trusted_contact");

    for (const person of people) {
      notify(
        person.trusted_contact,
        `FiWi Services safety check: booking #${booking.id} ("${booking.title}") with ${person.name} was not closed on time.`,
      );
    }
    notify("safety-team", `Missed check-in on booking #${booking.id}. Please follow up.`);

    await recalculateTrustScore(booking.hirer_id);
    alertsRaised += 1;
  }

  return alertsRaised;
}

let timer = null;

function startSafetyScheduler() {
  if (timer) {
    return;
  }

  const intervalMs = config.safetyIntervalSeconds * 1000;
  timer = setInterval(async () => {
    try {
      await checkMissedCheckins();
    } catch (error) {
      console.error("[safety] check failed:", error.message);
    }
  }, intervalMs);
  timer.unref();

  console.log(
    `[safety] Missed check-in checker running every ${config.safetyIntervalSeconds}s (grace ${config.graceMinutes} min)`,
  );
}

module.exports = { checkMissedCheckins, startSafetyScheduler };
