const path = require("path");
const fs = require("fs");
const os = require("os");
const test = require("node:test");
const assert = require("node:assert");

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "fiwi-test-"));

if (process.env.TEST_DATABASE_URL) {
  process.env.DATABASE_CLIENT = "pg";
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
} else {
  process.env.DATABASE_CLIENT = "sqlite";
  process.env.SQLITE_FILE = path.relative(path.join(__dirname, ".."), path.join(tmp, "test.db"));
}
process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test-secret";

const request = require("supertest");
const db = require("../src/db");
const app = require("../src/app");
const { checkMissedCheckins } = require("../src/services/safety");

let hirer, worker, admin;
const auth = (t) => ({ Authorization: `Bearer ${t}` });

test.before(async () => {
  await db.migrate.latest();
  await db.seed.run();
  const login = async (email) =>
    (await request(app).post("/api/auth/login").send({ email, password: "Password123!" })).body
      .token;
  hirer = await login("hirer@fiwi.test");
  worker = await login("andre@fiwi.test");
  admin = await login("admin@fiwi.test");
});
test.after(async () => {
  await db.migrate.rollback(undefined, true);
  await db.destroy();
  fs.rmSync(tmp, { recursive: true, force: true });
});

test("health check", async () => {
  const res = await request(app).get("/api/health");
  assert.equal(res.status, 200);
  assert.equal(res.body.status, "ok");
});

test("register validates and creates a worker", async () => {
  const bad = await request(app)
    .post("/api/auth/register")
    .send({ name: "X", email: "nope", password: "1", role: "worker" });
  assert.equal(bad.status, 400);
  const ok = await request(app).post("/api/auth/register").send({
    name: "New Worker",
    email: "new@fiwi.test",
    password: "Password123!",
    role: "worker",
    categoryId: 1,
    hourlyRate: 1000,
    location: "Kingston",
  });
  assert.equal(ok.status, 201);
  assert.ok(ok.body.token);
  const dup = await request(app).post("/api/auth/register").send({
    name: "New Worker",
    email: "new@fiwi.test",
    password: "Password123!",
    role: "worker",
    categoryId: 1,
  });
  assert.equal(dup.status, 409);
});

test("wrong password is rejected", async () => {
  const res = await request(app)
    .post("/api/auth/login")
    .send({ email: "hirer@fiwi.test", password: "wrong" });
  assert.equal(res.status, 401);
});

test("browse and filter workers", async () => {
  const all = await request(app).get("/api/workers");
  assert.ok(all.body.workers.length >= 6);
  const lic = await request(app).get("/api/workers?licensed=1");
  assert.ok(lic.body.workers.every((w) => w.verification.licensed));
  const elec = await request(app).get("/api/workers?q=electric");
  assert.equal(elec.body.workers[0].name, "Andre Campbell");
  const one = await request(app).get(`/api/workers/${elec.body.workers[0].id}`);
  assert.equal(one.status, 200);
  assert.ok(one.body.reviews.length >= 1);
});

test("post a job and get matches", async () => {
  const job = await request(app)
    .post("/api/jobs")
    .set(auth(hirer))
    .send({ title: "Fix outlets", categoryId: 3, location: "Kingston", budget: 15000 });
  assert.equal(job.status, 201);
  const m = await request(app).get(`/api/jobs/${job.body.job.id}/matches`).set(auth(hirer));
  assert.equal(m.body.matches[0].name, "Andre Campbell");
  const asWorker = await request(app)
    .post("/api/jobs")
    .set(auth(worker))
    .send({ title: "x", categoryId: 3, location: "K" });
  assert.equal(asWorker.status, 403);
});

test("full booking flow: request → accept → arrive → start → complete → pay → review", async () => {
  const andre = (await request(app).get("/api/workers?q=andre")).body.workers[0];
  const start = new Date(Date.now() + 60 * 60 * 1000).toISOString();
  const created = await request(app).post("/api/bookings").set(auth(hirer)).send({
    workerId: andre.id,
    startTime: start,
    hours: 4,
    paymentMethod: "bank",
    address: "12 Hope Rd",
  });
  assert.equal(created.status, 201);
  const id = created.body.id;

  let detail = await request(app).get(`/api/bookings/${id}`).set(auth(worker));
  assert.equal(detail.body.booking.address, null);
  assert.deepEqual(detail.body.allowedNext, ["accepted", "declined"]);

  assert.equal(
    (await request(app).post(`/api/messages/${id}`).set(auth(hirer)).send({ body: "Hello" }))
      .status,
    400,
  );

  assert.equal(
    (
      await request(app)
        .patch(`/api/bookings/${id}/status`)
        .set(auth(hirer))
        .send({ status: "accepted" })
    ).status,
    400,
  );

  for (const s of ["accepted", "arrived", "in_progress"]) {
    const r = await request(app)
      .patch(`/api/bookings/${id}/status`)
      .set(auth(worker))
      .send({ status: s });
    assert.equal(r.status, 200, s);
  }
  detail = await request(app).get(`/api/bookings/${id}`).set(auth(worker));
  assert.equal(detail.body.booking.address, "12 Hope Rd");

  const sent = await request(app)
    .post(`/api/messages/${id}`)
    .set(auth(hirer))
    .send({ body: "Gate code is 1234" });
  assert.equal(sent.status, 201);
  await request(app)
    .post(`/api/messages/${id}`)
    .set(auth(worker))
    .send({ body: "Thanks, on my way" });
  const thread = await request(app).get(`/api/messages/${id}`).set(auth(worker));
  assert.equal(thread.body.messages.length, 2);
  assert.equal(thread.body.messages[0].mine, false);
  assert.equal(thread.body.messages[1].mine, true);
  const convos = await request(app).get("/api/messages/conversations").set(auth(hirer));
  assert.equal(convos.body.conversations[0].lastMessage, "Thanks, on my way");
  assert.equal(
    (await request(app).post(`/api/messages/${id}`).set(auth(admin)).send({ body: "x" })).status,
    403,
  );
  assert.equal(
    (await request(app).post(`/api/messages/${id}`).set(auth(hirer)).send({ body: "   " })).status,
    400,
  );

  const sos = await request(app)
    .post(`/api/bookings/${id}/sos`)
    .set(auth(worker))
    .send({ latitude: 18.01, longitude: -76.79 });
  assert.equal(sos.status, 201);

  assert.equal(
    (await request(app).post(`/api/bookings/${id}/payment`).set(auth(hirer))).status,
    400,
  );
  assert.equal(
    (
      await request(app)
        .patch(`/api/bookings/${id}/status`)
        .set(auth(hirer))
        .send({ status: "completed" })
    ).status,
    200,
  );
  const pay = await request(app).post(`/api/bookings/${id}/payment`).set(auth(hirer));
  assert.equal(pay.status, 201);
  assert.equal(pay.body.amount, 14000);
  assert.equal(pay.body.fee, 700);
  assert.equal(
    (await request(app).post(`/api/bookings/${id}/payment/confirm`).set(auth(worker))).status,
    200,
  );

  const rev = await request(app)
    .post(`/api/bookings/${id}/reviews`)
    .set(auth(hirer))
    .send({ rating: 5, comment: "Great" });
  assert.equal(rev.status, 201);
  assert.equal(
    (await request(app).post(`/api/bookings/${id}/reviews`).set(auth(hirer)).send({ rating: 5 }))
      .status,
    409,
  );

  detail = await request(app).get(`/api/bookings/${id}`).set(auth(hirer));
  assert.equal(detail.body.booking.status, "paid");
  assert.equal(detail.body.payment.status, "received");
});

test("missed check-in raises an automatic alert once", async () => {
  const kemar = (await request(app).get("/api/workers?q=kemar")).body.workers[0];
  const start = new Date(Date.now() + 10 * 60 * 1000).toISOString();
  const { body } = await request(app)
    .post("/api/bookings")
    .set(auth(hirer))
    .send({ workerId: kemar.id, startTime: start, hours: 1 });
  const kemarToken = (
    await request(app)
      .post("/api/auth/login")
      .send({ email: "kemar@fiwi.test", password: "Password123!" })
  ).body.token;
  for (const s of ["accepted", "arrived", "in_progress"])
    await request(app)
      .patch(`/api/bookings/${body.id}/status`)
      .set(auth(kemarToken))
      .send({ status: s });
  const later = new Date(Date.now() + 3 * 60 * 60 * 1000);
  assert.equal(await checkMissedCheckins(later), 1);
  assert.equal(await checkMissedCheckins(later), 0);
  const alerts = await request(app).get("/api/admin/alerts").set(auth(admin));
  assert.ok(
    alerts.body.alerts.some((a) => a.booking_id === body.id && a.trigger === "missed_checkin"),
  );
});

test("worker uploads a document and only the owner or admin can open it", async () => {
  const pngBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
  const fileData = "data:image/png;base64," + pngBytes.toString("base64");

  const noFile = await request(app)
    .post("/api/verifications")
    .set(auth(worker))
    .send({ type: "id", documentRef: "id.png" });
  assert.equal(noFile.status, 400);
  const badType = await request(app)
    .post("/api/verifications")
    .set(auth(worker))
    .send({
      type: "id",
      documentRef: "x.exe",
      fileData: "data:application/x-msdownload;base64,AAAA",
    });
  assert.equal(badType.status, 400);

  const created = await request(app)
    .post("/api/verifications")
    .set(auth(worker))
    .send({ type: "id", documentRef: "id.png", fileData });
  assert.equal(created.status, 201);

  const queue = await request(app).get("/api/verifications").set(auth(admin));
  const item = queue.body.verifications.find((v) => v.id === created.body.id);
  assert.equal(item.hasFile, true);

  const asAdmin = await request(app)
    .get(`/api/verifications/${created.body.id}/file`)
    .set(auth(admin));
  assert.equal(asAdmin.status, 200);
  assert.equal(asAdmin.headers["content-type"], "image/png");
  assert.deepEqual(Buffer.from(asAdmin.body), pngBytes);

  assert.equal(
    (await request(app).get(`/api/verifications/${created.body.id}/file`).set(auth(worker))).status,
    200,
  );
  assert.equal(
    (await request(app).get(`/api/verifications/${created.body.id}/file`).set(auth(hirer))).status,
    403,
  );
  assert.equal((await request(app).get(`/api/verifications/${created.body.id}/file`)).status, 401);
});

test("admin approves a verification and trust score updates", async () => {
  const pending = await request(app).get("/api/verifications").set(auth(admin));
  assert.ok(pending.body.verifications.length >= 1);
  const v = pending.body.verifications[0];
  const r = await request(app)
    .patch(`/api/verifications/${v.id}`)
    .set(auth(admin))
    .send({ status: "approved" });
  assert.equal(r.status, 200);
  assert.ok(r.body.trustScore > 40);
  assert.equal((await request(app).get("/api/verifications").set(auth(hirer))).status, 403);
});
