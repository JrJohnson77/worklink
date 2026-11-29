const fs = require("fs");
const path = require("path");
const bcrypt = require("bcryptjs");
const { recalculateTrustScore } = require("../../src/services/trust");
const { UPLOAD_FOLDER } = require("../../src/services/documents");

const DEMO_PASSWORD = "Password123!";
const ONE_DAY_MS = 24 * 60 * 60 * 1000;
const ONE_HOUR_MS = 60 * 60 * 1000;

const categories = [
  { name: "Gardening", needs_licence: false },
  { name: "Plumbing", needs_licence: true },
  { name: "Electrical", needs_licence: true },
  { name: "IT Support", needs_licence: true },
  { name: "Auto Repair", needs_licence: true },
  { name: "Cleaning", needs_licence: false },
  { name: "Carpentry", needs_licence: false },
  { name: "Moving", needs_licence: false },
];

const workers = [
  {
    name: "Andre Campbell",
    email: "andre@fiwi.test",
    phone: "+1 876 555 0200",
    category: "Electrical",
    trade: "Licensed Electrician",
    location: "Kingston",
    rate: 3500,
    licensed: true,
    bio: "Residential and commercial electrician with 9 years' experience. Panel upgrades, rewiring, lighting and fault finding.",
  },
  {
    name: "Kemar Brown",
    email: "kemar@fiwi.test",
    phone: "+1 876 555 0201",
    category: "Gardening",
    trade: "Gardener & Landscaper",
    location: "St. Andrew",
    rate: 1500,
    licensed: false,
    bio: "Lawn cutting, hedge trimming, yard clean-up and small landscaping jobs. Brings own tools.",
  },
  {
    name: "Tanisha Reid",
    email: "tanisha@fiwi.test",
    phone: "+1 876 555 0202",
    category: "IT Support",
    trade: "IT Support Technician",
    location: "St. Catherine",
    rate: 3000,
    licensed: true,
    bio: "Network set-up, PC repair and small-business IT support. CompTIA A+ certified.",
  },
  {
    name: "Dwayne Morgan",
    email: "dwayne@fiwi.test",
    phone: "+1 876 555 0203",
    category: "Plumbing",
    trade: "Plumber",
    location: "Montego Bay",
    rate: 2800,
    licensed: true,
    bio: "Leaks, pipe replacement, water heaters and bathroom fittings.",
  },
  {
    name: "Shanice Gordon",
    email: "shanice@fiwi.test",
    phone: "+1 876 555 0204",
    category: "Cleaning",
    trade: "Home Cleaner",
    location: "Kingston",
    rate: 1200,
    licensed: false,
    bio: "Deep cleans, move-in/move-out cleans and weekly housekeeping.",
  },
  {
    name: "Ricardo Thompson",
    email: "ricardo@fiwi.test",
    phone: "+1 876 555 0205",
    category: "Auto Repair",
    trade: "Auto Mechanic",
    location: "Mandeville",
    rate: 2500,
    licensed: false,
    bio: "Mobile mechanic: servicing, brakes, diagnostics. I come to you.",
  },
];

exports.seed = async function (knex) {
  const tablesToClear = [
    "messages",
    "reviews",
    "sos_alerts",
    "payments",
    "bookings",
    "jobs",
    "verifications",
    "users",
    "categories",
  ];
  for (const table of tablesToClear) {
    await knex(table).del();
  }

  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);

  await knex("categories").insert(categories);
  const categoryRows = await knex("categories");
  const categoryIds = {};
  for (const category of categoryRows) {
    categoryIds[category.name] = category.id;
  }

  await knex("users").insert({
    name: "FiWi Services Admin",
    email: "admin@fiwi.test",
    password_hash: passwordHash,
    role: "admin",
  });

  const [hirerRow] = await knex("users")
    .insert({
      name: "Simone Rowe",
      email: "hirer@fiwi.test",
      phone: "+1 876 555 0101",
      password_hash: passwordHash,
      role: "hirer",
      trusted_contact: "Marcia Rowe, +1 876 555 0199",
    })
    .returning("id");
  const hirerId = hirerRow.id;

  const [businessRow] = await knex("users")
    .insert({
      name: "Blue Harbour Café",
      email: "cafe@fiwi.test",
      password_hash: passwordHash,
      role: "hirer",
      account_type: "business",
      business_name: "Blue Harbour Café Ltd.",
    })
    .returning("id");
  const businessId = businessRow.id;

  await knex("verifications").insert({
    user_id: hirerId,
    type: "id",
    document_ref: "passport.jpg",
    status: "approved",
    reviewed_at: knex.fn.now(),
  });
  fs.mkdirSync(UPLOAD_FOLDER, { recursive: true });
  fs.copyFileSync(
    path.join(__dirname, "sample-document.png"),
    path.join(UPLOAD_FOLDER, "sample-document.png"),
  );

  await knex("verifications").insert({
    user_id: businessId,
    type: "id",
    document_ref: "trn-certificate.png",
    file_name: "sample-document.png",
    mime_type: "image/png",
    status: "pending",
  });

  const workerIds = {};
  for (const worker of workers) {
    const [workerRow] = await knex("users")
      .insert({
        name: worker.name,
        email: worker.email,
        phone: worker.phone,
        password_hash: passwordHash,
        role: "worker",
        category_id: categoryIds[worker.category],
        trade: worker.trade,
        bio: worker.bio,
        hourly_rate: worker.rate,
        location: worker.location,
        trusted_contact: "Family contact, +1 876 555 0300",
      })
      .returning("id");
    workerIds[worker.email] = workerRow.id;

    await knex("verifications").insert({
      user_id: workerRow.id,
      type: "id",
      document_ref: "national-id.jpg",
      status: "approved",
      reviewed_at: knex.fn.now(),
    });

    if (worker.licensed) {
      await knex("verifications").insert({
        user_id: workerRow.id,
        category_id: categoryIds[worker.category],
        type: "licence",
        document_ref: "licence.pdf",
        status: "approved",
        reviewed_at: knex.fn.now(),
      });
    }
  }

  async function addPastJob(workerEmail, hirerUserId, title, rating, comment, daysAgo) {
    const worker = workers.find((item) => item.email === workerEmail);
    const workerId = workerIds[workerEmail];
    const start = new Date(Date.now() - daysAgo * ONE_DAY_MS);
    const end = new Date(start.getTime() + 4 * ONE_HOUR_MS);
    const deadline = new Date(end.getTime() + 30 * 60 * 1000);

    const [jobRow] = await knex("jobs")
      .insert({
        hirer_id: hirerUserId,
        category_id: categoryIds[worker.category],
        title: title,
        location: worker.location,
        status: "closed",
        payment_method: "bank",
      })
      .returning("id");

    const [bookingRow] = await knex("bookings")
      .insert({
        job_id: jobRow.id,
        worker_id: workerId,
        start_time: start.toISOString(),
        end_time: end.toISOString(),
        rate: worker.rate,
        status: "paid",
        completion_deadline: deadline.toISOString(),
        arrived_at: start.toISOString(),
        started_at: start.toISOString(),
        completed_at: end.toISOString(),
      })
      .returning("id");

    const amount = worker.rate * 4;
    await knex("payments").insert({
      booking_id: bookingRow.id,
      amount: amount,
      service_fee: Math.round(amount * 0.05),
      method: "bank",
      status: "received",
      received_at: end.toISOString(),
    });

    await knex("reviews").insert({
      booking_id: bookingRow.id,
      reviewer_id: hirerUserId,
      reviewee_id: workerId,
      rating: rating,
      comment: comment,
    });

    return { bookingId: bookingRow.id, workerId: workerId, start: start };
  }

  const lightsJob = await addPastJob(
    "andre@fiwi.test",
    hirerId,
    "Install outdoor lights",
    5,
    "On time, clean work, explained everything.",
    20,
  );
  await addPastJob(
    "andre@fiwi.test",
    businessId,
    "Café panel maintenance",
    5,
    "We book Andre for all our maintenance now.",
    9,
  );
  await addPastJob(
    "kemar@fiwi.test",
    hirerId,
    "Yard clean-up",
    5,
    "Yard looks brand new. Very respectful.",
    14,
  );
  await addPastJob(
    "tanisha@fiwi.test",
    businessId,
    "Office Wi-Fi set-up",
    5,
    "Fixed our network in an afternoon.",
    30,
  );
  await addPastJob(
    "dwayne@fiwi.test",
    hirerId,
    "Fix bathroom leak",
    4,
    "Found the leak fast. Fair price.",
    12,
  );
  await addPastJob(
    "shanice@fiwi.test",
    hirerId,
    "Deep clean before guests",
    5,
    "Spotless. Sent photos after.",
    5,
  );
  await addPastJob(
    "ricardo@fiwi.test",
    hirerId,
    "Brake service at home",
    4,
    "Sorted my brakes at my gate.",
    7,
  );

  const demoMessages = [
    { sender_id: hirerId, body: "Hi Andre, the gate will be open. Park in the driveway." },
    {
      sender_id: lightsJob.workerId,
      body: "Thanks. I'll bring the weatherproof fittings. See you at 9.",
    },
    { sender_id: hirerId, body: "Perfect, see you then." },
  ];
  for (let i = 0; i < demoMessages.length; i++) {
    const sentAt = new Date(lightsJob.start.getTime() - ONE_DAY_MS + i * 5 * 60 * 1000);
    await knex("messages").insert({
      booking_id: lightsJob.bookingId,
      sender_id: demoMessages[i].sender_id,
      body: demoMessages[i].body,
      created_at: sentAt.toISOString(),
    });
  }

  await knex("jobs").insert({
    hirer_id: hirerId,
    category_id: categoryIds["Electrical"],
    title: "Rewire kitchen outlets",
    description: "Three outlets in the kitchen keep tripping.",
    location: "Kingston",
    address: "12 Hope Road, Kingston",
    duration_type: "one_day",
    budget: 15000,
    payment_method: "bank",
    status: "open",
  });

  const allUsers = await knex("users").select("id");
  for (const user of allUsers) {
    await recalculateTrustScore(user.id, knex);
  }
};
