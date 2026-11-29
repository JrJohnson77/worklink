const bcrypt = require("bcryptjs");
const { recalculateTrustScore } = require("../../src/services/trust");

const GROUP_PASSWORD = "FiWi@2026";

const groupAccounts = [
  {
    name: "Jhemoune Johnson",
    email: "jjohnson40@stu.ucc.edu.jm",
    role: "admin",
  },
  {
    name: "A. Williams",
    email: "awilliams101@stu.ucc.edu.jm",
    role: "hirer",
  },
  {
    name: "Jahdai",
    email: "jahdai@stu.ucc.edu.jm",
    role: "hirer",
  },
  {
    name: "D. McCubbin",
    email: "dmccubbin@stu.ucc.edu.jm",
    role: "worker",
    category: "IT Support",
    trade: "IT Support Technician",
    location: "Kingston",
    rate: 2800,
    licensed: true,
  },
  {
    name: "Nathanael",
    email: "nathanael@stu.ucc.edu.jm",
    role: "worker",
    category: "Gardening",
    trade: "Gardener",
    location: "St. Andrew",
    rate: 1500,
    licensed: false,
  },
];

exports.seed = async function (knex) {
  const passwordHash = await bcrypt.hash(GROUP_PASSWORD, 10);

  for (const account of groupAccounts) {
    await knex("users").where({ email: account.email }).del();

    const newUser = {
      name: account.name,
      email: account.email,
      password_hash: passwordHash,
      role: account.role,
      trusted_contact: "Group 96 contact, +1 876 555 0400",
    };

    let categoryId = null;
    if (account.role === "worker") {
      const category = await knex("categories").where({ name: account.category }).first();
      categoryId = category.id;
      newUser.category_id = categoryId;
      newUser.trade = account.trade;
      newUser.location = account.location;
      newUser.hourly_rate = account.rate;
      newUser.bio = `${account.trade} on the FiWi Services test team.`;
    }

    const [row] = await knex("users").insert(newUser).returning("id");

    if (account.role !== "admin") {
      await knex("verifications").insert({
        user_id: row.id,
        type: "id",
        document_ref: "test-id.jpg",
        status: "approved",
        reviewed_at: knex.fn.now(),
      });
    }

    if (account.licensed) {
      await knex("verifications").insert({
        user_id: row.id,
        category_id: categoryId,
        type: "licence",
        document_ref: "test-licence.pdf",
        status: "approved",
        reviewed_at: knex.fn.now(),
      });
    }

    await recalculateTrustScore(row.id, knex);
  }
};
