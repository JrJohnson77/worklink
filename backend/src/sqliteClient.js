const originalEmitWarning = process.emitWarning;
process.emitWarning = function (warning, ...args) {
  if (
    String(warning && warning.message ? warning.message : warning).includes(
      "SQLite is an experimental feature",
    )
  )
    return;
  return originalEmitWarning.call(process, warning, ...args);
};

const { DatabaseSync } = require("node:sqlite");
const Client_BetterSQLite3 = require("knex/lib/dialects/better-sqlite3");

class Client_NodeSQLite extends Client_BetterSQLite3 {
  _driver() {
    return DatabaseSync;
  }

  async acquireRawConnection() {
    return new DatabaseSync(this.connectionSettings.filename);
  }

  async destroyRawConnection(connection) {
    connection.close();
  }

  async _query(connection, obj) {
    if (!obj.sql) throw new Error("The query is empty");
    if (!connection) throw new Error("No connection provided");

    const statement = connection.prepare(obj.sql);
    const bindings = this._formatBindings(obj.bindings);

    if (statement.columns().length > 0) {
      obj.response = statement.all(...bindings);
      return obj;
    }

    const response = statement.run(...bindings);
    obj.response = response;
    obj.context = { lastID: Number(response.lastInsertRowid), changes: Number(response.changes) };
    return obj;
  }

  _formatBindings(bindings) {
    if (!bindings) return [];
    return bindings.map((b) => {
      if (b instanceof Date) return b.toISOString();
      if (typeof b === "boolean") return Number(b);
      if (b === undefined) return null;
      return b;
    });
  }
}

Object.assign(Client_NodeSQLite.prototype, { driverName: "node:sqlite" });

module.exports = Client_NodeSQLite;
