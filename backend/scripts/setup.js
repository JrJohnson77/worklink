const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { execSync } = require("child_process");

const root = path.join(__dirname, "..");
const envPath = path.join(root, ".env");
if (!fs.existsSync(envPath)) {
  const example = fs.readFileSync(path.join(root, ".env.example"), "utf8");
  const secret = crypto.randomBytes(32).toString("hex");
  fs.writeFileSync(envPath, example.replace("change-me-to-a-long-random-string", secret));
  console.log("Created backend/.env with a random JWT_SECRET");
}
fs.mkdirSync(path.join(root, "data"), { recursive: true });
const run = (cmd) => execSync(cmd, { cwd: root, stdio: "inherit" });
run("npx knex migrate:latest");
run("npx knex seed:run");
console.log(
  "\nDatabase ready. Demo accounts (@fiwi.test): Password123!   Group accounts (@stu.ucc.edu.jm): FiWi@2026",
);
