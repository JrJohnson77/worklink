const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const config = require("./config");
const db = require("./db");
const { notFound, errorHandler, asyncHandler } = require("./middleware");

const app = express();

const allowedOrigins = config.frontendUrl.split(",").map((url) => url.trim());

app.use(helmet());
app.use(cors({ origin: allowedOrigins }));
app.use("/api/verifications", express.json({ limit: "8mb" }));
app.use(express.json({ limit: "100kb" }));

app.use((req, res, next) => {
  const startedAt = Date.now();

  res.on("finish", () => {
    if (process.env.NODE_ENV === "test") {
      return;
    }
    const duration = Date.now() - startedAt;
    console.log(`${req.method} ${req.originalUrl} ${res.statusCode} ${duration}ms`);
  });

  next();
});

app.get(
  "/api/health",
  asyncHandler(async (req, res) => {
    await db.raw("select 1");
    res.json({
      status: "ok",
      database: db.client.driverName,
      time: new Date().toISOString(),
    });
  }),
);

app.use("/api/auth", require("./routes/auth").router);
app.use("/api", require("./routes/catalog"));
app.use("/api/verifications", require("./routes/verifications"));
app.use("/api/jobs", require("./routes/jobs"));
app.use("/api/bookings", require("./routes/bookings"));
app.use("/api/messages", require("./routes/messages"));
app.use("/api/admin", require("./routes/admin"));

app.use(notFound);
app.use(errorHandler);

module.exports = app;
