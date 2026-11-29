require("dotenv").config({ quiet: true });
const path = require("path");

const client = process.env.DATABASE_CLIENT || "sqlite";
const migrations = { directory: path.join(__dirname, "db/migrations") };
const seeds = { directory: path.join(__dirname, "db/seeds") };

const sqliteConfig = {
  client: require("./src/sqliteClient"),
  connection: {
    filename: path.join(__dirname, process.env.SQLITE_FILE || "data/fiwi.db"),
  },
  useNullAsDefault: true,
  pool: {
    min: 1,
    max: 1,
    afterCreate: (connection, done) => {
      connection.exec(
        "PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;",
      );
      done();
    },
  },
  migrations: migrations,
  seeds: seeds,
};

const postgresConfig = {
  client: "pg",
  connection: process.env.DATABASE_URL,
  pool: { min: 0, max: 10 },
  migrations: migrations,
  seeds: seeds,
};

if (client === "sqlite") {
  module.exports = sqliteConfig;
} else if (client === "pg") {
  module.exports = postgresConfig;
} else {
  throw new Error(`DATABASE_CLIENT must be "sqlite" or "pg", got "${client}"`);
}
