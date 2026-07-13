import pg from "pg";

let pool = null;

export function isDbConfigured() {
  return Boolean(process.env.DATABASE_URL);
}

export function getPool() {
  if (!pool) {
    pool = new pg.Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: { rejectUnauthorized: false }, // Azure Postgres requires TLS
      max: 5,
    });
  }
  return pool;
}

// Ordered, append-only list. Same idea as skyCommand's migration registry:
// every migration has an id, ids are never reused, and a ledger table records
// which ones already ran so re-running is safe.
const MIGRATIONS = [
  {
    id: "0001_init",
    sql: `
      CREATE TABLE IF NOT EXISTS communities (
        id            SERIAL PRIMARY KEY,
        name          TEXT NOT NULL UNIQUE,
        occupied_beds INT  NOT NULL,
        total_beds    INT  NOT NULL
      );
    `,
  },
  {
    id: "0002_seed",
    sql: `
      INSERT INTO communities (name, occupied_beds, total_beds) VALUES
        ('Sunrise Villa',   78,  100),
        ('Maple Grove',     55,   60),
        ('Cedar House',     31,   50)
      ON CONFLICT (name) DO NOTHING;
    `,
  },
];

export async function runBootMigrations() {
  if (!isDbConfigured()) {
    console.log("[migrate] DATABASE_URL not set — skipping migrations");
    return;
  }

  const db = getPool();

  // The ledger: remembers which migrations already ran.
  await db.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      id          TEXT PRIMARY KEY,
      applied_at  TIMESTAMPTZ NOT NULL DEFAULT now()
    );
  `);

  const { rows } = await db.query("SELECT id FROM schema_migrations");
  const done = new Set(rows.map((r) => r.id));

  for (const m of MIGRATIONS) {
    if (done.has(m.id)) {
      console.log(`[migrate] ${m.id} already applied — skip`);
      continue;
    }
    // Each migration runs in a transaction: all of it, or none of it.
    const client = await db.connect();
    try {
      await client.query("BEGIN");
      await client.query(m.sql);
      await client.query("INSERT INTO schema_migrations (id) VALUES ($1)", [m.id]);
      await client.query("COMMIT");
      console.log(`[migrate] ${m.id} APPLIED`);
    } catch (err) {
      await client.query("ROLLBACK");
      // Non-fatal, like skyCommand: a bad migration must not brick the app.
      console.error(`[migrate] ${m.id} FAILED: ${err.message}`);
    } finally {
      client.release();
    }
  }
}
