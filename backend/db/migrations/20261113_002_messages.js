exports.up = async function (knex) {
  await knex.schema.createTable("messages", (t) => {
    t.increments("id").primary();
    t.integer("booking_id")
      .unsigned()
      .notNullable()
      .references("id")
      .inTable("bookings")
      .onDelete("CASCADE");
    t.integer("sender_id").unsigned().notNullable().references("id").inTable("users");
    t.text("body").notNullable();
    t.timestamp("created_at").notNullable().defaultTo(knex.fn.now());
    t.index(["booking_id", "created_at"]);
  });
};

exports.down = async function (knex) {
  await knex.schema.dropTableIfExists("messages");
};
