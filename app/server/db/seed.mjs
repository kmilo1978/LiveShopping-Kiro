import { fileURLToPath } from "node:url";
import path from "node:path";
import { config } from "../config.mjs";
import { closePool, getPool } from "./pool.mjs";

export const DEMO_STORE_SLUG = "essentials-store";
const DEMO_DOMAIN = "essentials-store.localhost";
const DEMO_POLICY_TEXT = "Texto de demostración. No tiene validez comercial; edítalo en Configuración → Políticas.";
const POLICY_TYPES = ["terms", "privacy", "returns", "shipping", "warranty"];

/**
 * Crea la tienda demo `Essentials Store` (is_demo = true) y sus datos base.
 * Es idempotente: se puede ejecutar varias veces y nunca pisa lo que ya existe.
 * Solo corre con DEMO_MODE=true (o con { force: true } en pruebas).
 */
export async function seedDemo(pool = getPool(), { force = false } = {}) {
  if (!config.demoMode && !force) {
    return { skipped: true, reason: "DEMO_MODE=false" };
  }
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    await client.query(
      `INSERT INTO stores (slug, name, is_demo, currency, default_lang, timezone)
       VALUES ($1, 'Essentials Store', true, 'COP', 'es', 'America/Bogota')
       ON CONFLICT (slug) DO NOTHING`,
      [DEMO_STORE_SLUG],
    );
    const { rows } = await client.query("SELECT id, is_demo FROM stores WHERE slug = $1", [DEMO_STORE_SLUG]);
    const store = rows[0];
    // Si alguien creó una tienda real con este slug, nunca la tratamos como demo.
    if (!store.is_demo) {
      throw new Error(`Ya existe una tienda real con el slug "${DEMO_STORE_SLUG}". El seed demo no la modifica.`);
    }

    await client.query(
      `INSERT INTO store_settings (store_id, branding_json)
       VALUES ($1, $2::jsonb)
       ON CONFLICT (store_id) DO NOTHING`,
      [store.id, JSON.stringify({ displayName: "Essentials Store" })],
    );
    await client.query(
      `INSERT INTO store_domains (store_id, domain, type, verified, ssl_status)
       VALUES ($1, $2, 'subdomain', true, 'none')
       ON CONFLICT (domain) DO NOTHING`,
      [store.id, DEMO_DOMAIN],
    );
    for (const type of POLICY_TYPES) {
      await client.query(
        `INSERT INTO store_policies (store_id, type, content_md)
         VALUES ($1, $2, $3)
         ON CONFLICT (store_id, type) DO NOTHING`,
        [store.id, type, DEMO_POLICY_TEXT],
      );
    }

    await client.query("COMMIT");
    return { skipped: false, storeId: store.id, slug: DEMO_STORE_SLUG };
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

// --- Línea de comandos: node server/db/seed.mjs
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const result = await seedDemo();
    console.log(
      result.skipped
        ? `Seed omitido (${result.reason}).`
        : `Tienda demo lista: ${result.slug} (${result.storeId}).`,
    );
  } catch (err) {
    console.error(err.message);
    process.exitCode = 1;
  } finally {
    await closePool();
  }
}
