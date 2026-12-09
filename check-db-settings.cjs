const path = require("path");
require("@next/env").loadEnvConfig(path.join(process.cwd(), "frontend"));

const u = new URL(process.env.DATABASE_URL);

console.log("Database host:", u.hostname);
console.log("Database port:", u.port);
console.log("Database name:", u.pathname);
console.log("Database username:", decodeURIComponent(u.username));
console.log("SSL mode:", u.searchParams.get("sslmode") || "not specified");
console.log("Password configured:", Boolean(u.password));
