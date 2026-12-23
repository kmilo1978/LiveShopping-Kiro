import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { closePool, getPool } from "./pool.mjs";

const MIGRATIONS_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "migrations");
// Número fijo para que dos procesos no migren a la vez.
const LOCK_KEY = 727_001;

// Normaliza saltos de línea para que el checksum sea igual en Windows y Linux.
const normalize = (sql) => sql.replace(/\r\n/g, "\n");
const checksum = (sql) => createHash("sha256").update(normalize(sql)).digest("hex");

/** Lee las migraciones del disco, ordenadas por nombre (0001_xxx, 0002_xxx...). */
export async function loadMigrations(dir = MIGRATIONS_DIR) {
  const files = await readdir(dir);
  const names = files
    .filter((f) => f.endsWith(".up.sql"))
    .map((f) => f.slice(0, -".up.sql".length))
    .sort();
  const migrations = [];
  for (const name of names) {
    const up = await readFile(path.join(dir, `${name}.up.sql`), "utf8");
    let down = null;
    try {
      down = await readFile(path.join(dir, `${name}.down.sql`), "utf8");
    } catch (err) {
      if (err.code !== "ENOENT") throw err;
    }
    migrations.push({ name, up, down, checksum: checksum(up) });
  }
  return migrations;
}

async function ensureMetaTable(client) {
  await client.query(`
    CREATE TABLE IF NOT EXISTS migrations_meta (
      id         serial      PRIMARY KEY,
      name       text        NOT NULL UNIQUE,
      checksum   text        NOT NULL,
      applied_at timestamptz NOT NULL DEFAULT now()
    )`);
}

async function withLock(pool, fn) {
  const client = await pool.connect();
  try {
    await client.query("SELECT pg_advisory_lock($1)", [LOCK_KEY]);
    await ensureMetaTable(client);
    return await fn(client);
  } finally {
    await client.query("SELECT pg_advisory_unlock($1)", [LOCK_KEY]).catch(() => {});
    client.release();
  }
}

async function appliedRows(client) {
  const { rows } = await client.query("SELECT name, checksum, applied_at FROM migrations_meta ORDER BY name");
  return rows;
}

/** Aplica todas las migraciones pendientes. Devuelve los nombres aplicados. */
export async function migrateUp(pool = getPool(), dir = MIGRATIONS_DIR) {
  const migrations = await loadMigrations(dir);
  return withLock(pool, async (client) => {
    const applied = new Map((await appliedRows(client)).map((r) => [r.name, r]));
    for (const m of migrations) {
      const row = applied.get(m.name);
      if (row && row.checksum !== m.checksum) {
        throw new Error(
          `La migración ya aplicada "${m.name}" fue modificada. Crea una migración nueva en vez de editarla.`,
        );
      }
    }
    const done = [];
    for (const m of migrations) {
      if (applied.has(m.name)) continue;
      try {
        await client.query("BEGIN");
        await client.query(m.up);
        await client.query("INSERT INTO migrations_meta (name, checksum) VALUES ($1, $2)", [m.name, m.checksum]);
        await client.query("COMMIT");
      } catch (err) {
        await client.query("ROLLBACK").catch(() => {});
        throw new Error(`Falló la migración "${m.name}": ${err.message}`);
      }
      done.push(m.name);
    }
    return done;
  });
}

/** Revierte las últimas `steps` migraciones aplicadas. Devuelve los nombres revertidos. */
export async function migrateDown(steps = 1, pool = getPool(), dir = MIGRATIONS_DIR) {
  const migrations = new Map((await loadMigrations(dir)).map((m) => [m.name, m]));
  return withLock(pool, async (client) => {
    const applied = (await appliedRows(client)).reverse().slice(0, steps);
    const done = [];
    for (const row of applied) {
      const m = migrations.get(row.name);
      if (!m?.down) throw new Error(`No existe el archivo ${row.name}.down.sql para revertir.`);
      try {
        await client.query("BEGIN");
        await client.query(m.down);
        await client.query("DELETE FROM migrations_meta WHERE name = $1", [row.name]);
        await client.query("COMMIT");
      } catch (err) {
        await client.query("ROLLBACK").catch(() => {});
        throw new Error(`Falló al revertir "${row.name}": ${err.message}`);
      }
      done.push(row.name);
    }
    return done;
  });
}

/** Lista cada migración con su estado (aplicada o pendiente). */
export async function migrationStatus(pool = getPool(), dir = MIGRATIONS_DIR) {
  const migrations = await loadMigrations(dir);
  return withLock(pool, async (client) => {
    const applied = new Map((await appliedRows(client)).map((r) => [r.name, r]));
    return migrations.map((m) => ({
      name: m.name,
      applied: applied.has(m.name),
      appliedAt: applied.get(m.name)?.applied_at ?? null,
      reversible: Boolean(m.down),
    }));
  });
}

// --- Línea de comandos: node server/db/migrate.mjs <up|down [n]|status>
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [command = "up", arg] = process.argv.slice(2);
  try {
    if (command === "up") {
      const done = await migrateUp();
      console.log(done.length ? `Migraciones aplicadas: ${done.join(", ")}` : "Base de datos al día. No hay migraciones pendientes.");
    } else if (command === "down") {
      const steps = arg ? Number.parseInt(arg, 10) : 1;
      if (!Number.isInteger(steps) || steps < 1) throw new Error("Uso: down [n] con n entero mayor que 0.");
      const done = await migrateDown(steps);
      console.log(done.length ? `Migraciones revertidas: ${done.join(", ")}` : "No hay migraciones para revertir.");
    } else if (command === "status") {
      for (const s of await migrationStatus()) {
        console.log(`${s.applied ? "aplicada " : "pendiente"}  ${s.name}${s.reversible ? "" : "  (sin down)"}`);
      }
    } else {
      throw new Error(`Comando desconocido "${command}". Usa: up, down [n] o status.`);
    }
  } catch (err) {
    console.error(err.message);
    process.exitCode = 1;
  } finally {
    await closePool();
  }
}
