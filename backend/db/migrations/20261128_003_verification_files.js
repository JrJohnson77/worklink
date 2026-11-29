exports.up = async function (knex) {
  await knex.schema.alterTable("verifications", (t) => {
    t.string("file_name", 80);
    t.string("mime_type", 40);
  });
};

exports.down = async function (knex) {
  await knex.schema.alterTable("verifications", (t) => {
    t.dropColumn("file_name");
    t.dropColumn("mime_type");
  });
};
