require("dotenv").config();
const { Pool } = require("pg");
const fs = require("fs");
const path = require("path");
if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL is missing. Copy .env.example to .env and add your Neon connection string.");
  process.exit(1);
}
const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
(async () => {
  try {
    const sql = fs.readFileSync(path.join(__dirname, "database", "schema.sql"), "utf8");
    await pool.query(sql);
    console.log("Database tables and sample flights created successfully.");
  } catch (error) {
    console.error("Database initialization failed:", error.message);
    process.exitCode = 1;
  } finally { await pool.end(); }
})();
