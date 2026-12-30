// Pruebas del Módulo 3 (configuración de la tienda en base de datos).
// Usan una base temporal y un servidor HTTP en un puerto libre; no tocan tus datos.
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { randomBytes } from "node:crypto";
import pg from "pg";
import { config } from "../config.mjs";
import { migrateDown, migrateUp } from "../db/migrate.mjs";
import { seedDemo } from "../db/seed.mjs";
import { createAuth } from "../auth/index.mjs";
import { createOwner } from "../auth/create-owner.mjs";
import { hashPassword } from "../auth/passwords.mjs";
import { createStoreApi } from "./index.mjs";
import { DEMO_POLICY_TEXT, isValidDomain, normalizeDomain } from "./settings.mjs";

assert.ok(config.databaseUrl, "Falta DATABASE_URL en .env (copia .env.example a .env y ejecuta pnpm db:up).");
const SECRET = randomBytes(24).toString("hex");
const APP_ORIGIN = "http://localhost:5180";
const PW = `Pw-${randomBytes(9).toString("hex")}`;
const dbName = `liveshopping_store_${randomBytes(4).toString("hex")}`;
const dbUrl = (() => {
  const u = new URL(config.databaseUrl);
  u.pathname = `/${dbName}`;
  return u.toString();
})();
const CNAME = "stores.ejemplo.test";
let dnsAnswer = { "tienda.cliente.test": [CNAME + "."] };

let admin;
let pool;
let server;
let base;
let storeId;
let otherStoreId;
const cookies = {};

before(async () => {
  admin = new pg.Pool({ connectionString: config.databaseUrl, max: 1 });
  await admin.query(`CREATE DATABASE ${dbName}`);
  pool = new pg.Pool({ connectionString: dbUrl, max: 6 });
  // Al borrar la base temporal con FORCE, PostgreSQL puede cortar una conexión inactiva: es ruido de cierre, no un fallo.
  pool.on("error", () => {});
  admin.on("error", () => {});
  await migrateUp(pool);
  storeId = (await seedDemo(pool, { force: true })).storeId;
  // Segunda tienda REAL (no demo) para comprobar aislamiento y la protección del reset.
  otherStoreId = (await pool.query("INSERT INTO stores (slug, name, is_demo) VALUES ('tienda-real', 'Tienda Real', false) RETURNING id")).rows[0].id;
  await createOwner(pool, { email: "dueno@prueba.test", fullName: "Dueño", password: PW });
  const add = async (email, role, store = storeId) => {
    const { rows } = await pool.query("INSERT INTO users (email, password_hash, full_name) VALUES ($1, $2, $3) RETURNING id", [email, await hashPassword(PW), email]);
    await pool.query("INSERT INTO store_members (store_id, user_id, role) VALUES ($1, $2, $3)", [store, rows[0].id, role]);
  };
  await add("admin@prueba.test", "admin");
  await add("operador@prueba.test", "operator");
  await add("lector@prueba.test", "viewer");
  await add("dueno-real@prueba.test", "owner", otherStoreId);

  const auth = createAuth({ pool, authSecret: SECRET, sessionTtlHours: 1, secureCookies: false, appOrigin: APP_ORIGIN, loginLimits: { perAccount: 50, perIp: 10_000 } });
  const storeApi = createStoreApi({
    pool,
    auth,
    cnameTarget: CNAME,
    resolveCname: async (host) => {
      if (!(host in dnsAnswer)) throw Object.assign(new Error("not found"), { code: "ENOTFOUND" });
      return dnsAnswer[host];
    },
  });
  server = http.createServer(async (req, res) => {
    const url = new URL(req.url, "http://localhost");
    if (await auth.handle(req, res, url)) return;
    if (await storeApi.handle(req, res, url)) return;
    res.writeHead(404).end();
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${server.address().port}`;
  for (const [key, email] of Object.entries({ owner: "dueno@prueba.test", admin: "admin@prueba.test", operator: "operador@prueba.test", viewer: "lector@prueba.test", realOwner: "dueno-real@prueba.test" })) {
    cookies[key] = (await api("POST", "/api/auth/login", { body: { email, password: PW } })).cookie;
  }
});
after(async () => {
  await new Promise((resolve) => (server ? server.close(resolve) : resolve()));
  await pool?.end();
  await admin?.query(`DROP DATABASE IF EXISTS ${dbName} WITH (FORCE)`);
  await admin?.end();
});

async function api(method, path, { body, cookie, headers = {} } = {}) {
  const res = await fetch(`${base}${path}`, {
    method,
    headers: { ...(body !== undefined ? { "Content-Type": "application/json" } : {}), ...(cookie ? { Cookie: cookie } : {}), ...headers },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  const setCookie = res.headers.getSetCookie?.()[0] ?? null;
  return { status: res.status, json: text ? JSON.parse(text) : null, headers: res.headers, cookie: setCookie ? setCookie.split(";")[0] : null };
}
const put = (settings, who = "admin") => api("PUT", "/api/store/settings", { body: { settings }, cookie: cookies[who] });
const get = (who = "viewer") => api("GET", "/api/store/settings", { cookie: cookies[who] });

describe("migración 0002", () => {
  test("acepta los 7 tipos de política y se puede revertir", async () => {
    await pool.query("INSERT INTO store_policies (store_id, type, content_md) VALUES ($1, 'faq', 'x'), ($1, 'data_treatment', 'y')", [otherStoreId]);
    await assert.rejects(pool.query("INSERT INTO store_policies (store_id, type, content_md) VALUES ($1, 'otra', 'z')", [otherStoreId]), /store_policies_type_valid/);
    await migrateDown(6, pool); // revierte 0007, 0006, 0005, 0004, 0003 y 0002
    const { rows } = await pool.query("SELECT count(*)::int AS n FROM store_policies WHERE type IN ('faq','data_treatment')");
    assert.equal(rows[0].n, 0);
    await assert.rejects(pool.query("INSERT INTO store_policies (store_id, type, content_md) VALUES ($1, 'faq', 'x')", [otherStoreId]), /store_policies_type_valid/);
    await migrateUp(pool);
    await pool.query("INSERT INTO store_policies (store_id, type, content_md) VALUES ($1, 'faq', 'x')", [otherStoreId]);
    await pool.query("DELETE FROM store_policies WHERE store_id = $1", [otherStoreId]);
  });
});

describe("permisos y seguridad", () => {
  test("sin sesión: 401", async () => {
    assert.equal((await api("GET", "/api/store/settings")).status, 401);
    assert.equal((await api("PUT", "/api/store/settings", { body: { settings: { live: { a: 1 } } } })).status, 401);
  });
  test("lector y operador pueden leer pero no guardar", async () => {
    for (const who of ["viewer", "operator"]) {
      assert.equal((await get(who)).status, 200);
      assert.equal((await put({ live: { showComments: true } }, who)).status, 403, who);
    }
  });
  test("admin guarda; solo el dueño restablece; verificar dominio exige admin", async () => {
    assert.equal((await put({ live: { showComments: true } }, "admin")).status, 200);
    assert.equal((await api("POST", "/api/store/demo/reset", { body: { confirm: "RESTABLECER" }, cookie: cookies.admin })).status, 403);
    assert.equal((await api("POST", "/api/store/domains/verify", { cookie: cookies.operator })).status, 403);
  });
  test("rechaza Origin ajeno (CSRF) y cuerpos que no son JSON", async () => {
    const r = await api("PUT", "/api/store/settings", { body: { settings: { live: { a: 1 } } }, cookie: cookies.admin, headers: { Origin: "https://malo.example" } });
    assert.equal(r.status, 403);
    const raw = await fetch(`${base}/api/store/settings`, { method: "PUT", headers: { "Content-Type": "text/plain", Cookie: cookies.admin }, body: "x" });
    assert.equal(raw.status, 415);
  });
  test("método no permitido responde 405", async () => {
    assert.equal((await api("DELETE", "/api/store/settings", { cookie: cookies.admin })).status, 405);
  });
});

describe("guardar y leer", () => {
  test("una tienda nueva no tiene datos (hasData=false) y devuelve valores vacíos", async () => {
    const r = await get("realOwner");
    assert.equal(r.status, 200);
    assert.equal(r.json.hasData, false);
    assert.equal(r.json.settings.general.whatsapp, "");
    assert.equal(r.json.settings.checkout.flow, "bold");
  });
  test("guarda todas las secciones y las devuelve iguales al leer (otro navegador = otra sesión)", async () => {
    const settings = {
      general: { legalName: "Essentials SAS", taxId: "900.123.456-7", whatsapp: "+57 300 555 0142", email: "hola@essentials.test", instagram: "@essentials", youtube: "https://youtube.com/@essentials" },
      live: { showComments: false, reserveMinutes: 20, welcomeMessage: "Hola", eventProductIds: ["cam-01", "gor-01"], shippingBaseCOP: 9000 },
      payments: { enabled: { tarjeta: true, nequi: false }, instructions: { nequi: "Paga al 300..." } },
      checkout: { flow: "whatsapp", letyUrl: "https://lety.ai/mi-tienda" },
      tracking: { ga4Id: "G-ABCD1234", metaPixelId: "123456789012" },
      policies: { "Términos y condiciones": "Texto de términos", "Preguntas frecuentes (FAQ)": "FAQ" },
    };
    assert.equal((await put(settings)).status, 200);
    const other = await get("owner"); // otra cuenta, otra sesión
    const s = other.json.settings;
    assert.equal(other.json.hasData, true);
    assert.deepEqual(s.general.legalName, "Essentials SAS");
    assert.equal(s.general.taxId, "900.123.456-7");
    assert.equal(s.general.instagram, "@essentials");
    assert.deepEqual(s.live, settings.live);
    assert.deepEqual(s.payments, settings.payments);
    assert.deepEqual(s.checkout, settings.checkout);
    assert.equal(s.tracking.ga4Id, "G-ABCD1234");
    assert.equal(s.policies["Términos y condiciones"], "Texto de términos");
    assert.equal(s.policies["Preguntas frecuentes (FAQ)"], "FAQ");
  });

  test("guarda el producto de origen de una mejora (upsell) y lo devuelve", async () => {
    const mejora = { id: "upsell", type: "Upsell", name: "Mejora", priceCOP: 15000, productId: "cam-02", fromProductId: "cam-01", active: true };
    assert.equal((await put({ offers: [mejora] })).status, 200);
    const r = await get("owner");
    assert.equal(r.json.settings.offers[0].fromProductId, "cam-01");
    assert.equal(r.json.settings.offers[0].productId, "cam-02");
  });

  test("guarda ofertas y cupones, que son los que usa el servidor para cobrar", async () => {
    const offers = [
      { id: "bundle", type: "Bundle", name: "Pack completo", priceCOP: 178245, bundleProductIds: ["cam-01", "cam-02", "gor-01"], discountPct: 15, compareAtCOP: 209700, active: true },
      { id: "bump", type: "Order bump", name: "Gorra", priceCOP: 39900, productId: "gor-01", active: true },
    ];
    const coupons = [
      { code: "BIENVENIDO10", kind: "percent", value: 10, active: true },
      { code: "FIJO5000", kind: "fixed", value: 5000, active: true },
    ];
    assert.equal((await put({ offers, coupons })).status, 200);
    const r = await get("owner");
    assert.deepEqual(r.json.settings.offers, offers);
    assert.deepEqual(r.json.settings.coupons, coupons);
    // Son listas: al guardar se reemplazan completas, no se mezclan.
    assert.equal((await put({ offers: [offers[1]] })).status, 200);
    assert.equal((await get("owner")).json.settings.offers.length, 1);
  });

  test("rechaza ofertas y cupones mal formados", async () => {
    const casos = [
      [{ offers: [{ id: "a b", name: "x", priceCOP: 1, active: true }] }, "identificador con espacio"],
      [{ offers: [{ id: "ok", name: "x", priceCOP: -1, active: true }] }, "precio negativo"],
      [{ offers: [{ id: "ok", name: "x", priceCOP: 1, active: true, loQueSea: 1 }] }, "campo desconocido"],
      [{ offers: [{ id: "dup", name: "x", priceCOP: 1, active: true }, { id: "dup", name: "y", priceCOP: 2, active: true }] }, "identificador repetido"],
      [{ coupons: [{ code: "minusculas", kind: "percent", value: 10 }] }, "código en minúsculas"],
      [{ coupons: [{ code: "MUCHO", kind: "percent", value: 95 }] }, "porcentaje mayor que 90"],
      [{ coupons: [{ code: "CERO", kind: "fixed", value: 0 }] }, "valor cero"],
      [{ coupons: [{ code: "RARO", kind: "regalo", value: 10 }] }, "tipo inventado"],
      [{ coupons: [{ code: "IGUAL", kind: "percent", value: 10 }, { code: "IGUAL", kind: "fixed", value: 1 }] }, "código repetido"],
    ];
    for (const [body, porque] of casos) {
      const r = await put(body);
      assert.equal(r.status, 400, `Debería rechazar: ${porque}`);
      assert.equal(r.json.code, "VALIDATION_ERROR");
    }
  });

  test("la sala pública ve las ofertas pero nunca la lista de cupones", async () => {
    await put({ offers: [{ id: "bundle", name: "Pack", priceCOP: 1000, bundleProductIds: ["cam-01", "gor-01"], active: true }], coupons: [{ code: "SECRETO50", kind: "percent", value: 50, active: true }] });
    const pub = await api("GET", "/api/public/stores/essentials-store/settings");
    assert.equal(pub.status, 200);
    assert.equal(pub.json.offers.length, 1);
    assert.equal("coupons" in pub.json, false, "La sala no debe recibir la lista de cupones");
    assert.equal(JSON.stringify(pub.json).includes("SECRETO50"), false);
  });
  test("el documento completo que envía el panel (todos los campos de General, incluso vacíos) se guarda", async () => {
    const general = { legalName: "Essentials SAS", taxId: "", whatsapp: "", email: "", customDomain: "", subdomain: "mitienda", instagram: "", tiktok: "", facebook: "", youtube: "" };
    const r = await put({ general });
    assert.equal(r.status, 200, JSON.stringify(r.json));
    assert.deepEqual(r.json.settings.general, general);
    assert.equal((await put({ general: { subdomain: "Mayusculas!" } })).status, 400);
  });
  test("guardar una sección no borra las demás; live se reemplaza completa", async () => {
    await put({ general: { email: "nuevo@essentials.test" } });
    let s = (await get()).json.settings;
    assert.equal(s.general.email, "nuevo@essentials.test");
    assert.equal(s.general.legalName, "Essentials SAS");
    assert.equal(s.payments.enabled.tarjeta, true);
    await put({ live: { showComments: true } });
    s = (await get()).json.settings;
    assert.deepEqual(s.live, { showComments: true });
  });
  test("aísla las tiendas: lo que guarda una no aparece en la otra", async () => {
    await put({ general: { legalName: "Solo Demo" } });
    const real = (await get("realOwner")).json.settings;
    assert.equal(real.general.legalName, "");
    assert.deepEqual(real.live, {});
  });
  test("validaciones: correo, NIT, redes, IDs de tracking, políticas desconocidas, secciones vacías y claves raras", async () => {
    const bad = [
      { general: { email: "no-es-correo" } },
      { general: { taxId: "<script>" } },
      { general: { whatsapp: "abc" } },
      { general: { instagram: "javascript:alert(1)" } },
      { general: { instagram: "http://inseguro.test" } },
      { general: { campoNuevo: "x" } },
      { tracking: { ga4Id: "XX-1" } },
      { tracking: { metaPixelId: "abc" } },
      { checkout: { flow: "paypal" } },
      { payments: { enabled: { "../x": true }, instructions: {} } },
      { policies: { "Política inventada": "x" } },
      { live: { "1abc": true } },
      { live: { ok: { anidado: 1 } } },
      { desconocida: {} },
      {},
    ];
    for (const settings of bad) {
      const r = await put(settings);
      assert.equal(r.status, 400, JSON.stringify(settings));
      assert.equal(r.json.code, "VALIDATION_ERROR");
    }
  });
  test("una validación fallida no deja cambios a medias", async () => {
    await put({ general: { legalName: "Antes" } });
    const r = await put({ general: { legalName: "Despues", email: "malo" } });
    assert.equal(r.status, 400);
    assert.equal((await get()).json.settings.general.legalName, "Antes");
  });
  test("las guardadas quedan en auditoría sin contenido sensible", async () => {
    const { rows } = await pool.query("SELECT payload_json FROM audit_logs WHERE action = 'store.settings_updated' AND store_id = $1 ORDER BY created_at DESC LIMIT 1", [storeId]);
    assert.ok(Array.isArray(rows[0].payload_json.sections));
    assert.ok(!JSON.stringify(rows[0].payload_json).includes("Antes"));
  });
  test("dos guardados simultáneos terminan los dos y dejan datos coherentes", async () => {
    const results = await Promise.all(
      Array.from({ length: 8 }, (_, i) => put({ general: { legalName: `Concurrente ${i}` }, live: { n: i } })),
    );
    assert.ok(results.every((r) => r.status === 200));
    const s = (await get()).json.settings;
    // Ganó una de las 8: el nombre y las preferencias deben ser de la MISMA petición, no mezcladas.
    assert.equal(s.general.legalName, `Concurrente ${s.live.n}`);
  });
});

describe("dominio propio", () => {
  test("normaliza y valida", () => {
    assert.equal(normalizeDomain(" HTTPS://Tienda.Cliente.test/ruta?x=1 "), "tienda.cliente.test");
    assert.ok(isValidDomain("tienda.cliente.test"));
    for (const d of ["", "localhost", "a.localhost", "192.168.0.1", "sin-punto", "-malo.com", "x..com", "mi tienda.com", "a.b"]) assert.ok(!isValidDomain(d), d);
  });
  test("guarda, rechaza inválidos, impide repetir entre tiendas y permite quitar", async () => {
    let r = await put({ general: { customDomain: "https://Tienda.Cliente.test/" } });
    assert.equal(r.status, 200);
    assert.equal(r.json.settings.general.customDomain, "tienda.cliente.test");
    assert.equal(r.json.domain.verified, false);
    r = await put({ general: { customDomain: "no es dominio" } });
    assert.equal(r.status, 400);
    // La otra tienda no puede usar el mismo dominio
    r = await api("PUT", "/api/store/settings", { body: { settings: { general: { customDomain: "tienda.cliente.test" } } }, cookie: cookies.realOwner });
    assert.equal(r.status, 409);
    assert.equal(r.json.code, "DOMAIN_TAKEN");
    // ...y su intento fallido no rompió el resto de su guardado
    assert.equal((await api("PUT", "/api/store/settings", { body: { settings: { general: { legalName: "Real SAS" } } }, cookie: cookies.realOwner })).status, 200);
    r = await put({ general: { customDomain: "" } });
    assert.equal(r.json.settings.general.customDomain, "");
    assert.equal(r.json.domain, null);
  });
  test("verificar: sin dominio, no apunta, apunta bien y cambio de dominio reinicia la verificación", async () => {
    let r = await api("POST", "/api/store/domains/verify", { cookie: cookies.admin });
    assert.equal(r.status, 400);
    assert.equal(r.json.code, "NO_DOMAIN");
    await put({ general: { customDomain: "otro.cliente.test" } });
    r = await api("POST", "/api/store/domains/verify", { cookie: cookies.admin });
    assert.equal(r.status, 200);
    assert.equal(r.json.verified, false);
    assert.equal(r.json.expected, CNAME);
    await put({ general: { customDomain: "tienda.cliente.test" } });
    r = await api("POST", "/api/store/domains/verify", { cookie: cookies.admin });
    assert.equal(r.json.verified, true);
    assert.equal((await get()).json.domain.verified, true);
    // Mismo dominio otra vez: conserva la verificación; otro dominio: la reinicia.
    await put({ general: { customDomain: "TIENDA.cliente.test" } });
    assert.equal((await get()).json.domain.verified, true);
    await put({ general: { customDomain: "nuevo.cliente.test" } });
    assert.equal((await get()).json.domain.verified, false);
    dnsAnswer = { "nuevo.cliente.test": ["otro-destino.example."] };
    r = await api("POST", "/api/store/domains/verify", { cookie: cookies.admin });
    assert.equal(r.json.verified, false);
    assert.deepEqual(r.json.found, ["otro-destino.example"]);
  });
  test("sin CNAME_TARGET en el servidor responde 503 claro", async () => {
    const auth = createAuth({ pool, authSecret: SECRET, sessionTtlHours: 1, secureCookies: false, appOrigin: APP_ORIGIN });
    const api2 = createStoreApi({ pool, auth, cnameTarget: undefined, resolveCname: async () => [] });
    const srv = http.createServer(async (req, res) => {
      if (!(await api2.handle(req, res, new URL(req.url, "http://localhost")))) res.writeHead(404).end();
    });
    await new Promise((r) => srv.listen(0, "127.0.0.1", r));
    const res = await fetch(`http://127.0.0.1:${srv.address().port}/api/store/domains/verify`, { method: "POST", headers: { Cookie: cookies.admin } });
    srv.close();
    assert.equal(res.status, 503);
    assert.equal((await res.json()).code, "CNAME_NOT_CONFIGURED");
  });
});

describe("versión pública", () => {
  test("no pide sesión y no filtra NIT, razón social ni correo", async () => {
    await put({ general: { legalName: "Secreta SAS", taxId: "900111222", email: "privado@x.test", whatsapp: "573001112233" }, tracking: { ga4Id: "G-PUBLIC123" } });
    const r = await api("GET", "/api/public/stores/essentials-store/settings");
    assert.equal(r.status, 200);
    const text = JSON.stringify(r.json);
    for (const secret of ["Secreta SAS", "900111222", "privado@x.test"]) assert.ok(!text.includes(secret), secret);
    assert.equal(r.json.contact.whatsapp, "573001112233");
    assert.equal(r.json.tracking.ga4Id, "G-PUBLIC123");
    assert.equal(r.json.store.slug, "essentials-store");
    assert.match(r.headers.get("cache-control"), /public, max-age=\d+/);
  });
  test("tienda inexistente o slug raro: 404, sin error 500", async () => {
    for (const slug of ["no-existe", "A_B", "%E0%A4%A", "x"]) {
      assert.equal((await api("GET", `/api/public/stores/${slug}/settings`)).status, 404, slug);
    }
  });
  test("solo GET", async () => {
    assert.equal((await api("POST", "/api/public/stores/essentials-store/settings", { body: {} })).status, 405);
  });
});

describe("restablecer demo", () => {
  test("exige confirmación escrita", async () => {
    const r = await api("POST", "/api/store/demo/reset", { body: {}, cookie: cookies.owner });
    assert.equal(r.status, 400);
    assert.equal(r.json.code, "CONFIRMATION_REQUIRED");
  });
  test("una tienda real nunca se restablece", async () => {
    await api("PUT", "/api/store/settings", { body: { settings: { general: { legalName: "Real SAS" } } }, cookie: cookies.realOwner });
    const r = await api("POST", "/api/store/demo/reset", { body: { confirm: "RESTABLECER" }, cookie: cookies.realOwner });
    assert.equal(r.status, 403);
    assert.equal(r.json.code, "DEMO_ONLY");
    assert.equal((await get("realOwner")).json.settings.general.legalName, "Real SAS");
  });
  test("la tienda demo vuelve a su estado inicial (políticas de demostración, sin dominio)", async () => {
    await put({ general: { customDomain: "tienda.cliente.test", legalName: "X" }, policies: { "Preguntas frecuentes (FAQ)": "algo" } });
    const r = await api("POST", "/api/store/demo/reset", { body: { confirm: "RESTABLECER" }, cookie: cookies.owner });
    assert.equal(r.status, 200);
    assert.equal(r.json.hasData, false);
    assert.equal(r.json.settings.general.legalName, "");
    assert.equal(r.json.settings.general.customDomain, "");
    assert.equal(r.json.settings.policies["Términos y condiciones"], DEMO_POLICY_TEXT);
    assert.equal(r.json.settings.policies["Preguntas frecuentes (FAQ)"], undefined);
    // la tienda real sigue intacta
    assert.equal((await get("realOwner")).json.settings.general.legalName, "Real SAS");
  });
});
