const app = require("./app");
const config = require("./config");
const db = require("./db");
const { startSafetyScheduler } = require("./services/safety");

async function main() {
  const migrationResult = await db.migrate.latest();
  const appliedMigrations = migrationResult[1];
  if (appliedMigrations.length > 0) {
    console.log(`[db] Applied migrations: ${appliedMigrations.join(", ")}`);
  }

  const server = app.listen(config.port, () => {
    console.log(
      `FiWi Services API running at http://localhost:${config.port}/api  (database: ${db.client.driverName})`,
    );
  });

  startSafetyScheduler();

  function shutdown() {
    console.log("Shutting down...");
    server.close(async () => {
      await db.destroy();
      process.exit(0);
    });
  }

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch((error) => {
  console.error("Failed to start:", error);
  process.exit(1);
});
