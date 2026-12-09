const fs = require("fs");

const file = "backend/lib/postgres/pool.ts";
let source = fs.readFileSync(file, "utf8");

if (source.includes("ssl: { rejectUnauthorized: false }")) {
  console.log("SSL configuration is already present.");
  process.exit(0);
}

const target = "connectionString: getConnectionString(),";
const replacement =
  target + "\n      ssl: { rejectUnauthorized: false },";

if (!source.includes(target)) {
  console.error("Could not find the connection string setting. No changes made.");
  process.exit(1);
}

source = source.replace(target, replacement);
fs.writeFileSync(file, source, "utf8");

console.log("SSL configuration added successfully.");
