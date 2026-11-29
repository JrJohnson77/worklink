const fs = require("fs");
const path = require("path");
const { execSync } = require("child_process");

const root = path.join(__dirname, "..");
const run = (cmd, cwd = root) => {
  console.log(`\n> ${cmd}  (in ${path.relative(root, cwd) || "."})`);
  execSync(cmd, { cwd, stdio: "inherit" });
};

const [major, minor] = process.versions.node.split(".").map(Number);
if (major < 22 || (major === 22 && minor < 13)) {
  console.error(
    `Node.js 22.13 or newer is required (you have ${process.version}). Install the LTS version from nodejs.org.`,
  );
  process.exit(1);
}

run("npm install", path.join(root, "backend"));
run("npm install", path.join(root, "frontend"));

const feEnv = path.join(root, "frontend", ".env.local");
if (!fs.existsSync(feEnv)) {
  fs.copyFileSync(path.join(root, "frontend", ".env.local.example"), feEnv);
  console.log("\nCreated frontend/.env.local");
}

run("npm run setup", path.join(root, "backend"));

console.log(`
Setup complete.

  Start everything:   npm run dev
  Website:            http://localhost:3000
  API:                http://localhost:4000/api/health

  Group accounts (password: FiWi@2026)
    jjohnson40@stu.ucc.edu.jm      admin
    awilliams101@stu.ucc.edu.jm    employer (hirer)
    jahdai@stu.ucc.edu.jm          employer (hirer)
    dmccubbin@stu.ucc.edu.jm       worker (IT support, licensed)
    nathanael@stu.ucc.edu.jm       worker (gardener)

  Demo accounts (password: Password123!)
    hirer@fiwi.test, andre@fiwi.test, admin@fiwi.test
`);
