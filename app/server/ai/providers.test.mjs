// Pruebas de las conexiones a proveedores de IA: cifrado, formas de petición, permisos y flujo completo.
// Usan una base temporal y un servidor propio; las llamadas a los proveedores se simulan (no hay red ni claves reales).
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { randomBytes } from "node:crypto";
import pg from "pg";
import { config } from "../config.mjs";
import { migrateUp } from "../db/migrate.mjs";
import { seedDemo } from "../db/seed.mjs";
import { createAuth } from "../auth/index.mjs";
import { createOwner } from "../auth/create-owner.mjs";
import { hashPassword } from "../auth/passwords.mjs";
import { createAiApi } from "./index.mjs";
import { PROVIDERS, PROVIDER_IDS, buildRequest, readText, scrub } from "./providers.mjs";
import { decryptKey, encryptKey, isUsableSecret, keyHint } from "./vault.mjs";
import { POLICY_TITLES } from "./templates.mjs";

assert.ok(config.databaseUrl, "Falta DATABASE_URL en .env (copia .env.example a .env y ejecuta pnpm db:up).");
const SECRET = randomBytes(24).toString("hex");
const VAULT = randomBytes(24).toString("hex");
const APP_ORIGIN = "http://localhost:5180";
const PW = `Pw-${randomBytes(9).toString("hex")}`;
const dbName = `liveshopping_ai_${randomBytes(4).toString("hex")}`;
const dbUrl = (() => {
  const u = new URL(config.databaseUrl);
  u.pathname = `/${dbName}`;
  return u.toString();
})();
const OR_KEY = "sk-or-PRUEBA-0123456789abcdef";
const CLAUDE_KEY = "sk-ant-PRUEBA-fedcba9876543210";

let admin;
let pool;
let server;
let base;
let storeId;
const cookies = {};
/** Llamadas que hizo el servidor hacia los proveedores (simuladas). */
let outbound = [];
/** Respuesta que devolverá el proveedor simulado. Cambia por prueba. */
let providerReply = { status: 200, body: null };

const fetchImpl = async (url, init) => {
  outbound.push({ url, init });
  if (providerReply.status !== 200) return new Response(JSON.stringify({ error: "x" }), { status: providerReply.status });
  return new Response(JSON.stringify(providerReply.body), { status: 200, headers: { "content-type": "application/json" } });
};
const openaiOk = (text = "OK") => ({ choices: [{ message: { content: text } }] });
const anthropicOk = (text = "OK") => ({ content: [{ type: "text", text }] });

before(async () => {
  admin = new pg.Pool({ connectionString: config.databaseUrl, max: 1 });
  admin.on("error", () => {});
  await admin.query(`CREATE DATABASE ${dbName}`);
  pool = new pg.Pool({ connectionString: dbUrl, max: 6 });
  pool.on("error", () => {});
  await migrateUp(pool);
  storeId = (await seedDemo(pool, { force: true })).storeId;
  await createOwner(pool, { email: "dueno@ia.test", fullName: "Dueño IA", password: PW });
  const add = async (email, role) => {
    const { rows } = await pool.query("INSERT INTO users (email, password_hash, full_name) VALUES ($1, $2, $3) RETURNING id", [email, await hashPassword(PW), email]);
    await pool.query("INSERT INTO store_members (store_id, user_id, role) VALUES ($1, $2, $3)", [storeId, rows[0].id, role]);
  };
  await add("admin@ia.test", "admin");
  await add("operador@ia.test", "operator");
  await add("lector@ia.test", "viewer");

  const auth = createAuth({ pool, authSecret: SECRET, sessionTtlHours: 1, secureCookies: false, appOrigin: APP_ORIGIN, loginLimits: { perAccount: 50, perIp: 10_000 } });
  const ai = createAiApi({ auth, pool, vaultSecret: VAULT, fetchImpl });
  server = http.createServer(async (req, res) => {
    const url = new URL(req.url, "http://localhost");
    if (await auth.handle(req, res, url)) return;
    if (await ai.handle(req, res, url)) return;
    res.writeHead(404).end();
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${server.address().port}`;
  for (const [key, email] of Object.entries({ owner: "dueno@ia.test", admin: "admin@ia.test", operator: "operador@ia.test", viewer: "lector@ia.test" })) {
    cookies[key] = (await api("POST", "/api/auth/login", { body: { email, password: PW } })).cookie;
  }
});
after(async () => {
  await new Promise((resolve) => (server ? server.close(resolve) : resolve()));
  await pool?.end();
  await admin?.query(`DROP DATABASE IF EXISTS ${dbName} WITH (FORCE)`);
  await admin?.end();
});

async function api(method, path, { body, cookie } = {}) {
  const res = await fetch(`${base}${path}`, {
    method,
    headers: { ...(body !== undefined ? { "Content-Type": "application/json" } : {}), ...(cookie ? { Cookie: cookie } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  const setCookie = res.headers.getSetCookie?.()[0] ?? null;
  return { status: res.status, json: text ? JSON.parse(text) : null, raw: text, cookie: setCookie ? setCookie.split(";")[0] : null };
}
const list = (who = "viewer") => api("GET", "/api/ai/providers", { cookie: cookies[who] });
const connect = (id, body, who = "admin") => api("PUT", `/api/ai/providers/${id}`, { body, cookie: cookies[who] });
const act = (id, who = "admin") => api("POST", `/api/ai/providers/${id}/activate`, { body: {}, cookie: cookies[who] });
const generate = (kind, input, who = "operator") => api("POST", "/api/ai/generate", { body: { kind, input }, cookie: cookies[who] });

// ------------------------------------------------------------------ unitarias
describe("cifrado de claves", () => {
  test("cifra y descifra; el texto cifrado no contiene la clave", () => {
    const c = encryptKey(OR_KEY, VAULT);
    assert.ok(!c.includes(OR_KEY));
    assert.ok(!c.includes("PRUEBA"));
    assert.equal(decryptKey(c, VAULT), OR_KEY);
  });
  test("cada cifrado usa un IV distinto", () => {
    assert.notEqual(encryptKey(OR_KEY, VAULT), encryptKey(OR_KEY, VAULT));
  });
  test("otro secreto o un texto alterado no se puede descifrar", () => {
    const c = encryptKey(OR_KEY, VAULT);
    assert.throws(() => decryptKey(c, randomBytes(24).toString("hex")));
    const alterado = Buffer.from(c, "base64");
    alterado[alterado.length - 1] ^= 1;
    assert.throws(() => decryptKey(alterado.toString("base64"), VAULT));
  });
  test("sin secreto válido falla cerrado (no guarda nada)", () => {
    assert.equal(isUsableSecret("corto"), false);
    assert.equal(isUsableSecret(undefined), false);
    assert.throws(() => encryptKey(OR_KEY, "corto"), /AI_KEYS_SECRET/);
  });
  test("solo se muestran los últimos 4 caracteres", () => {
    assert.equal(keyHint(OR_KEY), "cdef");
  });
});

describe("formas de petición por proveedor", () => {
  test("OpenRouter, NVIDIA, ChatGPT y Meta usan el formato OpenAI con Bearer", () => {
    for (const id of ["openrouter", "nvidia", "openai", "meta"]) {
      const r = buildRequest(id, { apiKey: "k", model: "m", system: "s", user: "u" });
      assert.equal(PROVIDERS[id].family, "openai", id);
      assert.match(r.url, /\/chat\/completions$/, id);
      assert.equal(r.headers.authorization, "Bearer k", id);
      assert.equal(r.body.messages[0].role, "system", id);
    }
  });
  test("Claude usa x-api-key y la versión de la API de Anthropic", () => {
    const r = buildRequest("anthropic", { apiKey: "k", model: "m", system: "s", user: "u" });
    assert.match(r.url, /\/messages$/);
    assert.equal(r.headers["x-api-key"], "k");
    assert.equal(r.headers["anthropic-version"], "2023-06-01");
    assert.equal(r.body.system, "s");
  });
  test("Gemini pone el modelo en la ruta y la clave en cabecera (no en la URL)", () => {
    const r = buildRequest("gemini", { apiKey: "k", model: "gemini-1.5-flash", system: "s", user: "u" });
    assert.match(r.url, /models\/gemini-1\.5-flash:generateContent$/);
    assert.equal(r.headers["x-goog-api-key"], "k");
    assert.ok(!r.url.includes("key="));
  });
  test("cada respuesta se lee con su formato; respuesta vacía lanza error", () => {
    assert.equal(readText("openrouter", openaiOk("hola")), "hola");
    assert.equal(readText("anthropic", anthropicOk("hola")), "hola");
    assert.equal(readText("gemini", { candidates: [{ content: { parts: [{ text: "ho" }, { text: "la" }] } }] }), "hola");
    assert.throws(() => readText("openai", { choices: [] }), /vacía/);
  });
  test("los endpoints son fijos y https (la clave no se envía a otro servidor)", () => {
    for (const id of PROVIDER_IDS) assert.match(PROVIDERS[id].baseUrl, /^https:\/\//, id);
  });
  test("los mensajes de error nunca muestran la clave", () => {
    assert.equal(scrub(`fallo con ${OR_KEY} aquí`, OR_KEY).includes(OR_KEY), false);
  });
});

// ------------------------------------------------------------ permisos y flujo
describe("conectar proveedores (permisos)", () => {
  test("sin sesión: 401", async () => {
    assert.equal((await api("GET", "/api/ai/providers")).status, 401);
  });
  test("lector puede ver la lista pero no conectar", async () => {
    assert.equal((await list("viewer")).status, 200);
    assert.equal((await connect("openrouter", { apiKey: OR_KEY }, "viewer")).status, 403);
  });
  test("operador tampoco puede conectar ni activar", async () => {
    assert.equal((await connect("openrouter", { apiKey: OR_KEY }, "operator")).status, 403);
    assert.equal((await act("openrouter", "operator")).status, 403);
  });
  test("proveedor desconocido: 404", async () => {
    const r = await connect("inventado", { apiKey: OR_KEY });
    assert.equal(r.status, 404);
  });
  test("método no permitido: 405", async () => {
    assert.equal((await api("POST", "/api/ai/providers", { body: {}, cookie: cookies.admin })).status, 405);
  });
});

describe("pegar y guardar la clave", () => {
  test("la lista empieza sin nada conectado y con los 6 proveedores", async () => {
    const r = await list();
    assert.equal(r.json.secretConfigured, true);
    assert.deepEqual(r.json.providers.map((p) => p.id).sort(), ["anthropic", "gemini", "meta", "nvidia", "openai", "openrouter"]);
    assert.ok(r.json.providers.every((p) => !p.configured));
  });
  test("guarda la clave y la respuesta solo muestra los últimos 4 caracteres", async () => {
    const r = await connect("openrouter", { apiKey: OR_KEY, model: "openai/gpt-4o" });
    assert.equal(r.status, 200);
    const p = r.json.providers.find((x) => x.id === "openrouter");
    assert.equal(p.configured, true);
    assert.equal(p.keyHint, "cdef");
    assert.equal(p.model, "openai/gpt-4o");
    assert.ok(!r.raw.includes(OR_KEY), "la clave completa no regresa en ninguna respuesta");
    assert.ok(!(await list()).raw.includes(OR_KEY));
  });
  test("en la base de datos la clave está cifrada", async () => {
    const { rows } = await pool.query("SELECT key_ciphertext, key_hint FROM store_ai_providers WHERE store_id = $1 AND provider = 'openrouter'", [storeId]);
    assert.ok(!rows[0].key_ciphertext.includes(OR_KEY));
    assert.equal(decryptKey(rows[0].key_ciphertext, VAULT), OR_KEY);
  });
  test("cambiar solo el modelo no toca la clave guardada", async () => {
    const before = (await pool.query("SELECT key_ciphertext FROM store_ai_providers WHERE store_id = $1 AND provider = 'openrouter'", [storeId])).rows[0].key_ciphertext;
    const r = await connect("openrouter", { model: "openai/gpt-4o-mini" });
    assert.equal(r.status, 200);
    const after = (await pool.query("SELECT key_ciphertext, model FROM store_ai_providers WHERE store_id = $1 AND provider = 'openrouter'", [storeId])).rows[0];
    assert.equal(after.key_ciphertext, before);
    assert.equal(after.model, "openai/gpt-4o-mini");
  });
  test("sin clave y sin conexión previa: 400 claro", async () => {
    const r = await connect("nvidia", { model: "x/y" });
    assert.equal(r.status, 400);
    assert.match(r.json.message, /Pega la clave de NVIDIA/);
  });
  test("valida la clave: muy corta, con espacios o modelo con caracteres raros", async () => {
    assert.equal((await connect("nvidia", { apiKey: "corta" })).status, 400);
    assert.equal((await connect("nvidia", { apiKey: "clave con espacios 12345" })).status, 400);
    assert.equal((await connect("nvidia", { apiKey: "nvapi-0123456789", model: "../../etc" })).status, 400);
    assert.equal((await connect("nvidia", { apiKey: OR_KEY, campoExtra: 1 })).status, 400);
  });
  test("cada tienda guarda su propia clave (aislamiento)", async () => {
    const { rows } = await pool.query("SELECT count(*)::int AS n FROM store_ai_providers WHERE store_id = $1", [storeId]);
    assert.equal(rows[0].n, 1);
  });
  test("sin AI_KEYS_SECRET no guarda nada y lo dice", async () => {
    const auth = createAuth({ pool, authSecret: SECRET, sessionTtlHours: 1, secureCookies: false, appOrigin: APP_ORIGIN });
    const noVault = createAiApi({ auth, pool, vaultSecret: undefined, fetchImpl });
    const srv = http.createServer(async (req, res) => {
      if (!(await noVault.handle(req, res, new URL(req.url, "http://localhost")))) res.writeHead(404).end();
    });
    await new Promise((r) => srv.listen(0, "127.0.0.1", r));
    const b = `http://127.0.0.1:${srv.address().port}`;
    const r = await fetch(`${b}/api/ai/providers/nvidia`, { method: "PUT", headers: { "Content-Type": "application/json", Cookie: cookies.admin }, body: JSON.stringify({ apiKey: OR_KEY }) });
    const j = await r.json();
    srv.close();
    assert.equal(r.status, 503);
    assert.equal(j.code, "AI_KEYS_SECRET_MISSING");
  });
});

describe("probar y activar", () => {
  test("probar con la clave guardada: éxito y la clave viaja solo al proveedor", async () => {
    outbound = [];
    providerReply = { status: 200, body: openaiOk("OK") };
    const r = await api("POST", "/api/ai/providers/openrouter/test", { body: {}, cookie: cookies.admin });
    assert.equal(r.status, 200);
    assert.equal(r.json.ok, true);
    assert.equal(outbound.length, 1);
    assert.equal(outbound[0].url, "https://openrouter.ai/api/v1/chat/completions");
    assert.equal(outbound[0].init.headers.authorization, `Bearer ${OR_KEY}`);
    assert.ok(!r.raw.includes(OR_KEY));
  });
  test("probar con una clave pegada aún no guardada", async () => {
    providerReply = { status: 200, body: anthropicOk("OK") };
    const r = await api("POST", "/api/ai/providers/anthropic/test", { body: { apiKey: CLAUDE_KEY }, cookie: cookies.admin });
    assert.equal(r.json.ok, true);
    assert.equal(outbound.at(-1).init.headers["x-api-key"], CLAUDE_KEY);
  });
  test("clave rechazada por el proveedor: ok false con mensaje claro y sin la clave", async () => {
    providerReply = { status: 401, body: null };
    const r = await api("POST", "/api/ai/providers/openrouter/test", { body: {}, cookie: cookies.admin });
    assert.equal(r.json.ok, false);
    assert.match(r.json.message, /no es válida/);
    assert.ok(!r.raw.includes(OR_KEY));
  });
  test("probar un proveedor sin clave: 409", async () => {
    const r = await api("POST", "/api/ai/providers/gemini/test", { body: {}, cookie: cookies.admin });
    assert.equal(r.status, 409);
  });
  test("activar solo funciona con un proveedor conectado", async () => {
    const r = await act("gemini");
    assert.equal(r.status, 409);
  });
  test("solo un proveedor activo a la vez", async () => {
    await connect("anthropic", { apiKey: CLAUDE_KEY });
    assert.equal((await act("openrouter")).status, 200);
    let j = (await list()).json;
    assert.deepEqual(j.providers.filter((p) => p.active).map((p) => p.id), ["openrouter"]);
    await act("anthropic");
    j = (await list()).json;
    assert.deepEqual(j.providers.filter((p) => p.active).map((p) => p.id), ["anthropic"]);
    const { rows } = await pool.query("SELECT count(*)::int AS n FROM store_ai_providers WHERE store_id = $1 AND is_active", [storeId]);
    assert.equal(rows[0].n, 1);
  });
});

describe("agentes usan el proveedor activo", () => {
  test("con Claude activo, las políticas se mejoran con su API (formato Anthropic)", async () => {
    outbound = [];
    // El proveedor debe devolver las 7 políticas; una respuesta incompleta se rechaza y vuelve a plantilla.
    const improved = Object.fromEntries(POLICY_TITLES.map((t) => [t, `${t}: texto mejorado.`]));
    providerReply = { status: 200, body: anthropicOk(JSON.stringify(improved)) };
    const r = await generate("policies", { storeName: "Essentials", returnDays: 5 });
    assert.equal(r.json.source, "modelo");
    assert.match(r.json.notice, /Claude/);
    assert.equal(r.json.provider, "Claude (Anthropic)");
    assert.equal(outbound[0].url, "https://api.anthropic.com/v1/messages");
    assert.equal(outbound[0].init.headers["x-api-key"], CLAUDE_KEY);
    assert.ok(!r.raw.includes(CLAUDE_KEY), "la clave no regresa");
    assert.equal(Object.keys(r.json.output).length, 7);
  });
  test("si el proveedor falla, vuelve a plantilla con aviso", async () => {
    providerReply = { status: 429, body: null };
    const r = await generate("sales", { storeName: "Essentials", products: [{ name: "Gorra", price: 39900, sizes: [{ size: "Única", stock: 4 }] }] });
    assert.equal(r.json.source, "plantilla");
    assert.match(r.json.notice, /límite de uso/);
    assert.match(r.json.output.markdown, /## Guion del live/);
  });
  test("informes y teleprompter nunca llaman a un proveedor", async () => {
    outbound = [];
    await generate("report", { viewers: 0 });
    await generate("teleprompter", { script: "Hola. ¿Qué buscan?" });
    assert.equal(outbound.length, 0);
  });
  test("con OpenRouter activo, el guion usa su formato OpenAI", async () => {
    await act("openrouter");
    outbound = [];
    providerReply = { status: 200, body: openaiOk("## Alcance\nSolo compras.") };
    const r = await generate("sales", { storeName: "Essentials", products: [] });
    assert.equal(r.json.source, "modelo");
    assert.equal(outbound[0].url, "https://openrouter.ai/api/v1/chat/completions");
    assert.match(r.json.output.markdown, /Alcance/);
  });
  test("sin ningún proveedor activo responde con plantilla y explica dónde conectar", async () => {
    await pool.query("UPDATE store_ai_providers SET is_active = false WHERE store_id = $1", [storeId]);
    const r = await generate("policies", { storeName: "X" });
    assert.equal(r.json.source, "plantilla");
    assert.match(r.json.notice, /Agentes IA → Conexiones/);
  });
  test("operador puede generar (lo necesita para usar los agentes)", async () => {
    assert.equal((await generate("report", { viewers: 3 }, "operator")).status, 200);
  });
});

describe("quitar y auditoría", () => {
  test("quitar una conexión la borra y la lista la muestra sin configurar", async () => {
    await connect("meta", { apiKey: "meta-PRUEBA-0123456789abcd" });
    assert.equal((await api("DELETE", "/api/ai/providers/meta", { cookie: cookies.admin })).status, 200);
    const meta = (await list()).json.providers.find((p) => p.id === "meta");
    assert.equal(meta.configured, false);
  });
  test("quitar el proveedor activo deja la tienda sin activo", async () => {
    await act("anthropic");
    await api("DELETE", "/api/ai/providers/anthropic", { cookie: cookies.admin });
    const { rows } = await pool.query("SELECT count(*)::int AS n FROM store_ai_providers WHERE store_id = $1 AND is_active", [storeId]);
    assert.equal(rows[0].n, 0);
  });
  test("la auditoría registra las acciones sin la clave", async () => {
    const { rows } = await pool.query("SELECT action, payload_json::text AS p FROM audit_logs WHERE store_id = $1 AND action LIKE 'ai.%'", [storeId]);
    const actions = new Set(rows.map((r) => r.action));
    for (const a of ["ai.provider_saved", "ai.provider_activated", "ai.provider_removed", "ai.provider_tested"]) assert.ok(actions.has(a), a);
    assert.ok(rows.every((r) => !r.p.includes(OR_KEY) && !r.p.includes(CLAUDE_KEY)));
  });
});
