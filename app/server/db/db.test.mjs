// Pruebas del Módulo 1. Crean una base de datos temporal, así que no tocan tus datos.
// Requieren PostgreSQL arriba (pnpm db:up) y DATABASE_URL en .env.
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { randomBytes } from "node:crypto";
import pg from "pg";
import { config } from "../config.mjs";
import { migrateDown, migrateUp, migrationStatus } from "./migrate.mjs";
import { seedDemo } from "./seed.mjs";

assert.ok(config.databaseUrl, "Falta DATABASE_URL en .env (copia .env.example a .env y ejecuta pnpm db:up).");

const testDbName = `liveshopping_test_${randomBytes(4).toString("hex")}`;
const adminUrl = config.databaseUrl;
const testUrl = (() => {
  const u = new URL(adminUrl);
  u.pathname = `/${testDbName}`;
  return u.toString();
})();

const MIGRATIONS = path.join(path.dirname(fileURLToPath(import.meta.url)), "migrations");
let admin;
let pool;

before(async () => {
  admin = new pg.Pool({ connectionString: adminUrl, max: 1 });
  await admin.query(`CREATE DATABASE ${testDbName}`);
  pool = new pg.Pool({ connectionString: testUrl, max: 4 });
});

after(async () => {
  await pool?.end();
  pool = undefined;
  await admin?.query(`DROP DATABASE IF EXISTS ${testDbName} WITH (FORCE)`);
  await admin?.end();
});

const tableNames = async () => {
  const { rows } = await pool.query(
    "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name",
  );
  return rows.map((r) => r.table_name);
};
const count = async (table) => Number((await pool.query(`SELECT count(*) FROM ${table}`)).rows[0].count);

describe("migraciones", () => {
  test("corren desde cero y crean las tablas del módulo 1", async () => {
    const applied = await migrateUp(pool);
    assert.deepEqual(applied, ["0001_base", "0002_policy_types", "0003_ai_providers", "0004_products", "0005_analytics_events", "0006_ai_agents_usage", "0007_orders"]);
    assert.deepEqual(await tableNames(), [
      "ai_usage_log",
      "analytics_events",
      "audit_logs",
      "inventory_reservations",
      "migrations_meta",
      "order_items",
      "orders",
      "product_images",
      "product_variants",
      "products",
      "sessions",
      "store_ai_agents",
      "store_ai_providers",
      "store_domains",
      "store_members",
      "store_policies",
      "store_settings",
      "stores",
      "users",
    ]);
  });

  test("volver a correrlas no hace nada", async () => {
    assert.deepEqual(await migrateUp(pool), []);
    const status = await migrationStatus(pool);
    assert.deepEqual(
      status.map((s) => [s.name, s.applied, s.reversible]),
      [
        ["0001_base", true, true],
        ["0002_policy_types", true, true],
        ["0003_ai_providers", true, true],
        ["0004_products", true, true],
      ["0005_analytics_events", true, true],
      ["0006_ai_agents_usage", true, true],
      ["0007_orders", true, true],
      ],
    );
  });

  test("son reversibles y se pueden aplicar otra vez", async () => {
    assert.deepEqual(await migrateDown(1, pool), ["0007_orders"]);
    assert.deepEqual(await migrateDown(1, pool), ["0006_ai_agents_usage"]);
    assert.deepEqual(await migrateDown(1, pool), ["0005_analytics_events"]);
    assert.deepEqual(await migrateDown(1, pool), ["0004_products"]);
    assert.deepEqual(await migrateDown(1, pool), ["0003_ai_providers"]);
    assert.deepEqual(await migrateDown(1, pool), ["0002_policy_types"]);
    assert.equal((await tableNames()).includes("stores"), true); // 0001 sigue aplicada
    assert.deepEqual(await migrateDown(1, pool), ["0001_base"]);
    assert.deepEqual(await tableNames(), ["migrations_meta"]);
    assert.deepEqual(await migrateUp(pool), ["0001_base", "0002_policy_types", "0003_ai_providers", "0004_products", "0005_analytics_events", "0006_ai_agents_usage", "0007_orders"]);
  });

  test("rechazan una migración ya aplicada que fue modificada", async () => {
    const tmp = await mkdtemp(path.join(os.tmpdir(), "mig-"));
    try {
      await cp(MIGRATIONS, tmp, { recursive: true });
      const file = path.join(tmp, "0001_base.up.sql");
      await writeFile(file, `${await readFile(file, "utf8")}\n-- cambio no permitido\n`);
      await assert.rejects(migrateUp(pool, tmp), /fue modificada/);
    } finally {
      await rm(tmp, { recursive: true, force: true });
    }
  });

  test("una migración con error se deshace completa", async () => {
    const tmp = await mkdtemp(path.join(os.tmpdir(), "mig-"));
    try {
      await cp(MIGRATIONS, tmp, { recursive: true });
      await writeFile(path.join(tmp, "0003_rota.up.sql"), "CREATE TABLE tabla_a (id int); SELECT * FROM no_existe;");
      await assert.rejects(migrateUp(pool, tmp), /0003_rota/);
      assert.ok(!(await tableNames()).includes("tabla_a"));
    } finally {
      await rm(tmp, { recursive: true, force: true });
    }
  });
});

describe("restricciones del esquema", () => {
  test("slug de tienda inválido es rechazado", async () => {
    await assert.rejects(pool.query("INSERT INTO stores (slug, name) VALUES ('Mala Tienda!', 'X')"), /stores_slug_format/);
  });

  test("el correo es único sin importar mayúsculas", async () => {
    await pool.query("INSERT INTO users (email, password_hash, full_name) VALUES ('Ana@Correo.com', 'h', 'Ana')");
    await assert.rejects(
      pool.query("INSERT INTO users (email, password_hash, full_name) VALUES ('ana@correo.com', 'h', 'Ana 2')"),
      /users_email_key/,
    );
  });

  test("rol de miembro inválido es rechazado", async () => {
    const { rows } = await pool.query("INSERT INTO stores (slug, name) VALUES ('tienda-roles', 'Roles') RETURNING id");
    const user = (await pool.query("SELECT id FROM users LIMIT 1")).rows[0];
    await assert.rejects(
      pool.query("INSERT INTO store_members (store_id, user_id, role) VALUES ($1, $2, 'superjefe')", [rows[0].id, user.id]),
      /store_members_role_valid/,
    );
  });

  test("updated_at cambia al actualizar", async () => {
    const before = (await pool.query("SELECT updated_at FROM stores WHERE slug = 'tienda-roles'")).rows[0].updated_at;
    await new Promise((r) => setTimeout(r, 15));
    await pool.query("UPDATE stores SET name = 'Roles 2' WHERE slug = 'tienda-roles'");
    const after = (await pool.query("SELECT updated_at FROM stores WHERE slug = 'tienda-roles'")).rows[0].updated_at;
    assert.ok(after > before);
  });
});

describe("seed de la tienda demo", () => {
  test("crea Essentials Store con is_demo = true", async () => {
    const result = await seedDemo(pool, { force: true });
    assert.equal(result.skipped, false);
    const { rows } = await pool.query("SELECT name, is_demo, currency FROM stores WHERE slug = 'essentials-store'");
    assert.deepEqual(rows, [{ name: "Essentials Store", is_demo: true, currency: "COP" }]);
  });

  test("es idempotente: ejecutarlo varias veces no duplica nada", async () => {
    const snapshot = async () => ({
      stores: await count("stores WHERE slug = 'essentials-store'"),
      settings: await count("store_settings"),
      domains: await count("store_domains"),
      policies: await count("store_policies"),
    });
    const first = await snapshot();
    await seedDemo(pool, { force: true });
    await seedDemo(pool, { force: true });
    assert.deepEqual(await snapshot(), first);
    assert.deepEqual(first, { stores: 1, settings: 1, domains: 1, policies: 5 });
  });

  test("no pisa lo que el usuario ya editó", async () => {
    await pool.query("UPDATE store_policies SET content_md = 'Editado' WHERE type = 'terms'");
    await seedDemo(pool, { force: true });
    const { rows } = await pool.query("SELECT content_md FROM store_policies WHERE type = 'terms'");
    assert.equal(rows[0].content_md, "Editado");
  });

  test("se niega a tratar como demo una tienda real con el mismo slug", async () => {
    await pool.query("UPDATE stores SET is_demo = false WHERE slug = 'essentials-store'");
    await assert.rejects(seedDemo(pool, { force: true }), /tienda real/);
    await pool.query("UPDATE stores SET is_demo = true WHERE slug = 'essentials-store'");
  });

  test("borrar la tienda borra sus datos asociados", async () => {
    await pool.query("DELETE FROM stores WHERE slug = 'essentials-store'");
    assert.equal(await count("store_settings"), 0);
    assert.equal(await count("store_domains"), 0);
    assert.equal(await count("store_policies"), 0);
  });
});
