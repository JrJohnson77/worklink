require("dotenv").config({ quiet: true });

const env = process.env;

const config = {
  port: Number(env.PORT || 4000),
  frontendUrl: env.FRONTEND_URL || "http://localhost:3000",
  jwtSecret: env.JWT_SECRET || "dev-only-secret",
  jwtExpiresIn: env.JWT_EXPIRES_IN || "7d",
  graceMinutes: Number(env.CHECKIN_GRACE_MINUTES || 30),
  safetyIntervalSeconds: Number(env.SAFETY_CHECK_INTERVAL_SECONDS || 60),
  serviceFeePercent: Number(env.SERVICE_FEE_PERCENT || 5),
  isProduction: env.NODE_ENV === "production",
};

if (config.isProduction && config.jwtSecret === "dev-only-secret") {
  throw new Error("Set JWT_SECRET in .env before running in production.");
}

module.exports = config;
