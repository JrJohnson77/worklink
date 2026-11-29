exports.up = async function (knex) {
  await knex.schema.createTable("categories", (t) => {
    t.increments("id").primary();
    t.string("name", 60).notNullable().unique();
    t.string("icon", 8);
    t.boolean("needs_licence").notNullable().defaultTo(false);
  });

  await knex.schema.createTable("users", (t) => {
    t.increments("id").primary();
    t.string("name", 120).notNullable();
    t.string("email", 160).notNullable().unique();
    t.string("phone", 40);
    t.string("password_hash").notNullable();
    t.string("role", 10).notNullable();
    t.string("account_type", 12).notNullable().defaultTo("individual");
    t.string("business_name", 160);
    t.string("trusted_contact", 160);
    t.integer("trust_score").notNullable().defaultTo(40);

    t.integer("category_id").unsigned().references("id").inTable("categories").onDelete("SET NULL");
    t.string("trade", 80);
    t.text("bio");
    t.integer("hourly_rate");
    t.string("location", 80);
    t.boolean("is_available").notNullable().defaultTo(true);
    t.timestamp("created_at").notNullable().defaultTo(knex.fn.now());
    t.index(["role", "category_id"]);
  });

  await knex.schema.createTable("verifications", (t) => {
    t.increments("id").primary();
    t.integer("user_id")
      .unsigned()
      .notNullable()
      .references("id")
      .inTable("users")
      .onDelete("CASCADE");
    t.integer("category_id").unsigned().references("id").inTable("categories");
    t.string("type", 10).notNullable();
    t.string("document_ref", 255).notNullable();
    t.string("status", 10).notNullable().defaultTo("pending");
    t.timestamp("reviewed_at");
    t.timestamp("created_at").notNullable().defaultTo(knex.fn.now());
    t.index(["user_id", "status"]);
  });

  await knex.schema.createTable("jobs", (t) => {
    t.increments("id").primary();
    t.integer("hirer_id")
      .unsigned()
      .notNullable()
      .references("id")
      .inTable("users")
      .onDelete("CASCADE");
    t.integer("category_id").unsigned().notNullable().references("id").inTable("categories");
    t.string("title", 160).notNullable();
    t.text("description");
    t.string("location", 80).notNullable();
    t.string("address", 255);
    t.date("start_date");
    t.string("duration_type", 12).notNullable().defaultTo("one_day");
    t.integer("budget");
    t.string("payment_method", 10).notNullable().defaultTo("cash");
    t.string("onsite_contact", 160);
    t.string("status", 10).notNullable().defaultTo("open");
    t.timestamp("created_at").notNullable().defaultTo(knex.fn.now());
    t.index(["status", "category_id"]);
  });

  await knex.schema.createTable("bookings", (t) => {
    t.increments("id").primary();
    t.integer("job_id")
      .unsigned()
      .notNullable()
      .references("id")
      .inTable("jobs")
      .onDelete("CASCADE");
    t.integer("worker_id").unsigned().notNullable().references("id").inTable("users");
    t.timestamp("start_time").notNullable();
    t.timestamp("end_time").notNullable();
    t.integer("rate").notNullable();

    t.string("status", 12).notNullable().defaultTo("requested");
    t.timestamp("completion_deadline").notNullable();
    t.timestamp("arrived_at");
    t.timestamp("started_at");
    t.timestamp("completed_at");
    t.timestamp("created_at").notNullable().defaultTo(knex.fn.now());
    t.index(["worker_id", "status"]);
    t.index(["status", "completion_deadline"]);
  });

  await knex.schema.createTable("payments", (t) => {
    t.increments("id").primary();
    t.integer("booking_id")
      .unsigned()
      .notNullable()
      .unique()
      .references("id")
      .inTable("bookings")
      .onDelete("CASCADE");
    t.integer("amount").notNullable();
    t.integer("service_fee").notNullable();
    t.string("method", 10).notNullable();
    t.string("status", 10).notNullable().defaultTo("sent");
    t.timestamp("sent_at").notNullable().defaultTo(knex.fn.now());
    t.timestamp("received_at");
  });

  await knex.schema.createTable("sos_alerts", (t) => {
    t.increments("id").primary();
    t.integer("booking_id")
      .unsigned()
      .notNullable()
      .references("id")
      .inTable("bookings")
      .onDelete("CASCADE");
    t.integer("raised_by").unsigned().references("id").inTable("users");
    t.string("trigger", 16).notNullable();
    t.decimal("latitude", 9, 6);
    t.decimal("longitude", 9, 6);
    t.string("status", 10).notNullable().defaultTo("open");
    t.text("resolution_note");
    t.timestamp("created_at").notNullable().defaultTo(knex.fn.now());
    t.timestamp("resolved_at");
    t.index(["status"]);
  });

  await knex.schema.createTable("reviews", (t) => {
    t.increments("id").primary();
    t.integer("booking_id")
      .unsigned()
      .notNullable()
      .references("id")
      .inTable("bookings")
      .onDelete("CASCADE");
    t.integer("reviewer_id").unsigned().notNullable().references("id").inTable("users");
    t.integer("reviewee_id").unsigned().notNullable().references("id").inTable("users");
    t.integer("rating").notNullable();
    t.text("comment");
    t.timestamp("created_at").notNullable().defaultTo(knex.fn.now());
    t.unique(["booking_id", "reviewer_id"]);
    t.index(["reviewee_id"]);
  });
};

exports.down = async function (knex) {
  for (const table of [
    "reviews",
    "sos_alerts",
    "payments",
    "bookings",
    "jobs",
    "verifications",
    "users",
    "categories",
  ]) {
    await knex.schema.dropTableIfExists(table);
  }
};
