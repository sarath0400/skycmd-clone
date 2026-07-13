import express from "express";
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { runBootMigrations, getPool, isDbConfigured } from "./migrations.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = parseInt(process.env.PORT || "5000", 10);

// ---- config validation (mirrors skyCommand's config-validator) ----
// Fail loud at boot rather than half-working in production.
const REQUIRED = ["DATABASE_URL"];
const missing = REQUIRED.filter((k) => !process.env[k]);
if (missing.length && process.env.NODE_ENV === "production") {
  console.error(`FATAL: missing required env vars: ${missing.join(", ")}`);
  process.exit(1);
}

app.use(express.json());

// ---- health: what App Service and the pipeline smoke-test hit ----
app.get("/api/health", (_req, res) => {
  res.status(200).json({ status: "ok", uptime: process.uptime() });
});

app.get("/api/health/db", async (_req, res) => {
  if (!isDbConfigured()) return res.status(503).json({ status: "no-db" });
  try {
    await getPool().query("SELECT 1");
    res.json({ status: "ok" });
  } catch (err) {
    res.status(503).json({ status: "down", error: String(err.message) });
  }
});

// ---- the "KPI" endpoint: reads occupancy rows from Postgres ----
app.get("/api/kpi", async (_req, res) => {
  if (!isDbConfigured()) {
    return res.json({ source: "fallback", communities: [] });
  }
  try {
    const { rows } = await getPool().query(
      "SELECT name, occupied_beds, total_beds FROM communities ORDER BY name"
    );
    const communities = rows.map((r) => ({
      name: r.name,
      occupiedBeds: r.occupied_beds,
      totalBeds: r.total_beds,
      occupancyPct: Math.round((r.occupied_beds / r.total_beds) * 100),
    }));
    res.json({ source: "postgres", communities });
  } catch (err) {
    res.status(500).json({ error: String(err.message) });
  }
});

// ---- forecast: Node shells out to Python, exactly like skyCommand does ----
app.get("/api/forecast", (_req, res) => {
  const py = spawn("python3", [path.join(__dirname, "forecast.py")]);
  let out = "";
  let errOut = "";
  py.stdout.on("data", (d) => (out += d));
  py.stderr.on("data", (d) => (errOut += d));
  py.on("error", (e) => res.status(500).json({ error: `spawn failed: ${e.message}` }));
  py.on("close", (code) => {
    if (code !== 0) return res.status(500).json({ error: errOut || `python exited ${code}` });
    try {
      res.json(JSON.parse(out));
    } catch {
      res.status(500).json({ error: "bad python output", raw: out });
    }
  });
});

// ---- serve the built frontend (dist/) in production ----
app.use(express.static(path.join(__dirname, "..", "dist")));
app.get("*", (_req, res) => {
  res.sendFile(path.join(__dirname, "..", "dist", "index.html"));
});

// ---- boot sequence: migrate BEFORE we accept traffic ----
async function main() {
  await runBootMigrations();
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`listening on :${PORT}`);
  });
}

main().catch((err) => {
  console.error("FATAL boot error", err);
  process.exit(1);
});
