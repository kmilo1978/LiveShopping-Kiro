// Pruebas de eventos de analítica: validación, guardado, duplicados, aislamiento entre tiendas, tienda demo y límite de frecuencia.
// Base temporal y servidor propio. No tocan tus datos.
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { randomBytes, randomUUID } from "node:crypto";
import pg from "pg";
import { config } from "../config.mjs";
import { migrateDown, migrateUp } from "../db/migrate.mjs";
import { seedDemo } from "../db/seed.mjs";
import { createAnalyticsApi } from "./index.mjs";
import { MAX_BATCH, normalizeBatch } from "./events.mjs";

assert.ok(config.databaseUrl, "Falta DATABASE_URL en .env (copia .env.example a .env y ejecuta pnpm db:up).");
const dbName = `liveshopping_events_${randomBytes(4).toString("hex")}`;
const dbUrl = (() => {
  const u = new URL(config.databaseUrl);
  u.pathname = `/${dbName}`;
  return u.toString();
})();

const SID = "visita-abcdef12";
const ev = (extra = {}) => ({ id: randomUUID(), sid: SID, type: "view", broadcast: "Colección Esenciales", ...extra });

describe("normalizeBatch (sin base de datos)", () => {
  const NOW = new Date("2026-12-28T15:00:00Z");
  const ok = (events, store = "essentials-store") => normalizeBatch({ store, events }, NOW);
  const fails = (body, re) => assert.throws(() => normalizeBatch(body, NOW), (e) => e.status === 400 && re.test(e.message));

  test("acepta un evento válido y lo normaliza", () => {
    const { slug, events } = ok([ev({ type: "product_click", productId: "cam-01", productSku: "CAM-01", valueCOP: 69900, outcome: "approved" })]);
    assert.equal(slug, "essentials-store");
    assert.equal(events[0].productId, "cam-01");
    assert.equal(events[0].valueCop, 69900);
  });
  test("ignora nombre y teléfono: nunca llegan a la base", () => {
    const { events } = ok([ev({ type: "checkout_data", name: "Laura Gómez", phone: "+573005550142", email: "x@y.co" })]);
    assert.equal(JSON.stringify(events[0]).includes("Laura"), false);
    assert.equal(JSON.stringify(events[0]).includes("3005550142"), false);
  });
  test("rechaza tienda inválida, lote vacío y lote demasiado grande", () => {
    fails({ events: [ev()] }, /tienda/);
    fails({ store: "Tienda Mala!", events: [ev()] }, /tienda/);
    fails({ store: "essentials-store", events: [] }, /al menos un evento/);
    fails({ store: "essentials-store", events: Array.from({ length: MAX_BATCH + 1 }, () => ev()) }, /Máximo/);
  });
  test("rechaza tipos, ids, sesiones, valores y resultados inválidos", () => {
    fails({ store: "essentials-store", events: [ev({ type: "hackeo" })] }, /type/);
    fails({ store: "essentials-store", events: [ev({ id: "no-es-uuid" })] }, /UUID/);
    fails({ store: "essentials-store", events: [ev({ sid: "corto" })] }, /sid/);
    fails({ store: "essentials-store", events: [ev({ valueCOP: -1 })] }, /valueCOP/);
    fails({ store: "essentials-store", events: [ev({ valueCOP: 10.5 })] }, /valueCOP/);
    fails({ store: "essentials-store", events: [ev({ valueCOP: 2_000_000_000 })] }, /valueCOP/);
    fails({ store: "essentials-store", events: [ev({ outcome: "raro" })] }, /outcome/);
    fails({ store: "essentials-store", events: [ev({ productId: "a b; DROP TABLE" })] }, /productId/);
    fails({ store: "essentials-store", events: [ev({ broadcast: "x".repeat(81) })] }, /broadcast/);
    fails({ store: "essentials-store", events: ["texto"] }, /formato/);
  });
  test("la hora del navegador solo se acepta dentro de la ventana permitida", () => {
    const recent = new Date(NOW.getTime() - 60_000).toISOString();
    assert.equal(ok([ev({ ts: recent })]).events[0].occurredAt.toISOString(), recent);
    const old = ok([ev({ ts: "2020-01-01T00:00:00Z" })]).events[0].occurredAt;
    const future = ok([ev({ ts: "2030-01-01T00:00:00Z" })]).events[0].occurredAt;
    const garbage = ok([ev({ ts: "no-es-fecha" })]).events[0].occurredAt;
    for (const d of [old, future, garbage]) assert.equal(d.getTime(), NOW.getTime());
  });
});

describe("POST /api/public/events (con base de datos)", () => {
  let admin;
  let pool;
  let server;
  let base;
  let demoId;
  let realId;

  const post = async (body, { type = "application/json", raw } = {}) => {
    const res = await fetch(`${base}/api/public/events`, { method: "POST", headers: { "Content-Type": type }, body: raw ?? JSON.stringify(body) });
    return { status: res.status, body: await res.json().catch(() => null), headers: res.headers };
  };
  const count = async (where = "TRUE", params = []) => Number((await pool.query(`SELECT count(*) FROM analytics_events WHERE ${where}`, params)).rows[0].count);

  before(async () => {
    admin = new pg.Pool({ connectionString: config.databaseUrl, max: 1 });
    admin.on("error", () => {});
    await admin.query(`CREATE DATABASE ${dbName}`);
    pool = new pg.Pool({ connectionString: dbUrl, max: 6 });
    pool.on("error", () => {});
    await migrateUp(pool);
    demoId = (await seedDemo(pool, { force: true })).storeId;
    realId = (await pool.query("INSERT INTO stores (slug, name, is_demo) VALUES ('tienda-real', 'Tienda real', false) RETURNING id")).rows[0].id;
    const api = createAnalyticsApi({ pool, rateLimit: { max: 1000, windowMs: 60_000 } });
    server = http.createServer(async (req, res) => {
      if (await api.handle(req, res, new URL(req.url, "http://localhost"))) return;
      res.writeHead(404).end();
    });
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    base = `http://127.0.0.1:${server.address().port}`;
  });
  after(async () => {
    await new Promise((r) => (server ? server.close(r) : r()));
    await pool?.end();
    await admin?.query(`DROP DATABASE IF EXISTS ${dbName} WITH (FORCE)`);
    await admin?.end();
  });

  test("guarda eventos, con el producto en product_click, y responde 202", async () => {
    const r = await post({ store: "essentials-store", events: [ev(), ev({ type: "product_click", productId: "cam-01", productSku: "CAM-01" })] });
    assert.equal(r.status, 202);
    assert.deepEqual(r.body, { accepted: 2, duplicated: 0 });
    const click = (await pool.query("SELECT product_id, product_sku, session_id FROM analytics_events WHERE type = 'product_click'")).rows[0];
    assert.deepEqual(click, { product_id: "cam-01", product_sku: "CAM-01", session_id: SID });
  });

  test("un evento repetido no se duplica", async () => {
    const e = ev({ type: "add_to_cart", valueCOP: 69900, items: "Camiseta Básica" });
    assert.deepEqual((await post({ store: "essentials-store", events: [e] })).body, { accepted: 1, duplicated: 0 });
    assert.deepEqual((await post({ store: "essentials-store", events: [e] })).body, { accepted: 0, duplicated: 1 });
    assert.equal(await count("event_id = $1", [e.id]), 1);
  });

  test("los eventos de la tienda demo quedan marcados como demo y los de otra tienda no", async () => {
    const demoEvent = ev();
    const realEvent = ev();
    await post({ store: "essentials-store", events: [demoEvent] });
    await post({ store: "tienda-real", events: [realEvent] });
    const rows = (await pool.query("SELECT event_id, store_id, is_demo FROM analytics_events WHERE event_id = ANY($1)", [[demoEvent.id, realEvent.id]])).rows;
    const byId = Object.fromEntries(rows.map((r) => [r.event_id, r]));
    assert.equal(byId[demoEvent.id].is_demo, true);
    assert.equal(byId[demoEvent.id].store_id, demoId);
    assert.equal(byId[realEvent.id].is_demo, false);
    assert.equal(byId[realEvent.id].store_id, realId);
  });

  test("el navegador no puede forzar is_demo ni la tienda desde el evento", async () => {
    const e = ev({ is_demo: true, isDemo: true, store_id: demoId });
    await post({ store: "tienda-real", events: [e] });
    const row = (await pool.query("SELECT store_id, is_demo FROM analytics_events WHERE event_id = $1", [e.id])).rows[0];
    assert.equal(row.store_id, realId);
    assert.equal(row.is_demo, false);
  });

  test("el mismo event_id puede existir en dos tiendas distintas", async () => {
    const e = ev();
    assert.equal((await post({ store: "essentials-store", events: [e] })).body.accepted, 1);
    assert.equal((await post({ store: "tienda-real", events: [e] })).body.accepted, 1);
    assert.equal(await count("event_id = $1", [e.id]), 2);
  });

  test("no se guarda nombre ni teléfono aunque lleguen", async () => {
    const e = ev({ type: "checkout_data", name: "Laura Gómez", phone: "+573005550142" });
    assert.equal((await post({ store: "essentials-store", events: [e] })).status, 202);
    const row = (await pool.query("SELECT * FROM analytics_events WHERE event_id = $1", [e.id])).rows[0];
    assert.equal(JSON.stringify(row).includes("Laura"), false);
    assert.equal(JSON.stringify(row).includes("3005550142"), false);
  });

  test("tienda inexistente responde 404 y no guarda nada", async () => {
    const before = await count();
    const r = await post({ store: "no-existe", events: [ev()] });
    assert.equal(r.status, 404);
    assert.equal(r.body.code, "STORE_NOT_FOUND");
    assert.equal(await count(), before);
  });

  test("un lote con un evento inválido se rechaza completo", async () => {
    const good = ev();
    const r = await post({ store: "essentials-store", events: [good, ev({ type: "malo" })] });
    assert.equal(r.status, 400);
    assert.equal(await count("event_id = $1", [good.id]), 0);
  });

  test("exige JSON, rechaza cuerpos enormes, JSON roto y otros métodos", async () => {
    assert.equal((await post(null, { type: "text/plain", raw: "hola" })).status, 415);
    assert.equal((await post(null, { raw: "{no es json" })).status, 400);
    // El lector de JSON compartido corta la conexión al pasar el límite; según el momento el cliente ve 413 o un cierre de conexión.
    const bigEvent = ev({ items: "x".repeat(40_000) });
    const big = await post({ store: "essentials-store", events: [bigEvent] }).catch(() => ({ status: "conexión cerrada" }));
    assert.ok(big.status === 413 || big.status === "conexión cerrada", `respuesta inesperada: ${big.status}`);
    assert.equal(await count("event_id = $1", [bigEvent.id]), 0);
    const get = await fetch(`${base}/api/public/events`);
    assert.equal(get.status, 405);
    assert.equal(get.headers.get("allow"), "POST");
  });

  test("las restricciones de la base rechazan tipos y valores inválidos aunque se salte la API", async () => {
    const insert = (type, value) => pool.query("INSERT INTO analytics_events (store_id, event_id, session_id, type, value_cop, is_demo, occurred_at) VALUES ($1, $2, $3, $4, $5, false, now())", [realId, randomUUID(), SID, type, value]);
    await assert.rejects(insert("otro", null), /analytics_events_type_valid/);
    await assert.rejects(insert("view", -5), /analytics_events_value_not_negative/);
  });

  test("al borrar la tienda se borran sus eventos", async () => {
    const tmp = (await pool.query("INSERT INTO stores (slug, name, is_demo) VALUES ('tienda-temp', 'Temp', false) RETURNING id")).rows[0].id;
    await post({ store: "tienda-temp", events: [ev()] });
    assert.equal(await count("store_id = $1", [tmp]), 1);
    await pool.query("DELETE FROM stores WHERE id = $1", [tmp]);
    assert.equal(await count("store_id = $1", [tmp]), 0);
  });

  test("la migración 0005 se puede revertir y volver a aplicar", async () => {
    await migrateDown(3, pool); // revierte 0007, 0006 y 0005 (la 0005 ya no es la última)
    assert.equal((await pool.query("SELECT to_regclass('analytics_events') AS t")).rows[0].t, null);
    await migrateUp(pool);
    assert.notEqual((await pool.query("SELECT to_regclass('analytics_events') AS t")).rows[0].t, null);
  });
});

describe("límite de frecuencia", () => {
  test("responde 429 con Retry-After al pasar el máximo de envíos por IP", async () => {
    // No necesita base de datos: el límite se aplica antes de validar o guardar.
    const api = createAnalyticsApi({ pool: () => { throw new Error("no debe tocar la base"); }, rateLimit: { max: 3, windowMs: 60_000 } });
    const server = http.createServer(async (req, res) => {
      if (await api.handle(req, res, new URL(req.url, "http://localhost"))) return;
      res.writeHead(404).end();
    });
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    try {
      const url = `http://127.0.0.1:${server.address().port}/api/public/events`;
      const send = () => fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
      for (let i = 0; i < 3; i += 1) assert.equal((await send()).status, 400); // pasan el límite, fallan la validación
      const blocked = await send();
      assert.equal(blocked.status, 429);
      assert.ok(Number(blocked.headers.get("retry-after")) >= 1);
    } finally {
      await new Promise((r) => server.close(r));
    }
  });
});
