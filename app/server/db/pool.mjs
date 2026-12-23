import pg from "pg";
import { config } from "../config.mjs";

let pool = null;

/** Devuelve el pool compartido de conexiones. Se crea la primera vez que se pide. */
export function getPool() {
  if (!config.databaseUrl) {
    throw new Error("DATABASE_URL no está configurada. Copia .env.example a .env y completa los valores.");
  }
  if (!pool) {
    pool = new pg.Pool({
      connectionString: config.databaseUrl,
      ssl: config.databaseSsl ? { rejectUnauthorized: true } : false,
      max: 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 3_000,
    });
    // Un error en una conexión inactiva no debe tumbar el servidor.
    pool.on("error", (err) => console.error("[db] error en conexión inactiva:", err.message));
  }
  return pool;
}

/** Ejecuta una consulta parametrizada. Nunca concatenes valores del usuario en `text`. */
export function query(text, params) {
  return getPool().query(text, params);
}

/** Ejecuta `fn(client)` dentro de una transacción. Hace ROLLBACK si `fn` lanza un error. */
export async function withTransaction(fn) {
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

/** Comprueba la conexión con un tiempo máximo de espera. Devuelve { ok, latencyMs }. */
export async function checkDatabase(timeoutMs = 2_000) {
  const started = Date.now();
  let timer;
  try {
    const timeout = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error("timeout")), timeoutMs);
    });
    await Promise.race([query("SELECT 1"), timeout]);
    return { ok: true, latencyMs: Date.now() - started };
  } catch (err) {
    return { ok: false, latencyMs: Date.now() - started, reason: err.message };
  } finally {
    clearTimeout(timer);
  }
}

export async function closePool() {
  if (pool) {
    const p = pool;
    pool = null;
    await p.end();
  }
}
