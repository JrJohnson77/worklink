const fs = require("fs");
const path = require("path");
const knexConfig = require("../knexfile");

if (knexConfig.connection && knexConfig.connection.filename) {
  fs.mkdirSync(path.dirname(knexConfig.connection.filename), { recursive: true });
}

const db = require("knex")(knexConfig);

module.exports = db;
