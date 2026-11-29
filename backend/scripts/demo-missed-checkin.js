const db = require("../src/db");
const { checkMissedCheckins } = require("../src/services/safety");

async function main() {
  const bookingId = Number(process.argv[2]);
  if (!bookingId) {
    console.log("Usage: npm run demo:missed-checkin -- <bookingId>");
    console.log("The booking must be 'arrived' or 'in_progress'.");
    return;
  }

  const booking = await db("bookings").where({ id: bookingId }).first();
  if (!booking) {
    console.log(`Booking ${bookingId} not found.`);
    return;
  }

  if (booking.status !== "arrived" && booking.status !== "in_progress") {
    console.log(
      `Booking ${bookingId} is "${booking.status}". Move it to "arrived" or "in_progress" first.`,
    );
    return;
  }

  const oneMinuteAgo = new Date(Date.now() - 60 * 1000).toISOString();
  await db("bookings").where({ id: bookingId }).update({ completion_deadline: oneMinuteAgo });

  const alertsRaised = await checkMissedCheckins();
  if (alertsRaised > 0) {
    console.log(
      `Missed check-in alert raised for booking ${bookingId}. Refresh the booking and the Admin page.`,
    );
  } else {
    console.log("No new alert (one may already exist).");
  }
}

main()
  .catch((error) => {
    console.error(error.message);
  })
  .finally(() => {
    db.destroy();
  });
