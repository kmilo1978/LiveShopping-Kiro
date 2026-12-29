// Pruebas de los agentes IA: modelo por agente, interruptor, límites en tokens y registro de consumo.
// Usan una base temporal y un servidor propio; las llamadas a los proveedores se simulan (no hay red ni claves reales).
import { after, before, beforeEach, describe, test } from "node:test";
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
import { readUsage } from "./providers.mjs";
import { AGENTS, AGENT_BY_KIND, AGENT_IDS, MODEL_RE, agentSchema, isConfigurable, mergeAgentConfig } from "./agents.mjs";

assert.ok(config.databaseUrl, "Falta DATABASE_URL en .env (copia .env.example a .env y ejecuta pnpm db:up).");
const SECRET = randomBytes(24).toString("hex");
const VAULT = randomBytes(24).toString("hex");
const APP_ORIGIN = "http://localhost:5180";
const PW = `Pw-${randomBytes(9).toString("hex")}`;
const dbName = `liveshopping_agents_${randomBytes(4).toString("hex")}`;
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
let otherStoreId;
const cookies = {};
/** Llamadas que el servidor hizo hacia los proveedores (simuladas). */
let outbound = [];
/** Qué responde el proveedor simulado. `usage: false` = no informa tokens. `status` distinto de 200 = error. */
let reply = { status: 200, usage: true, text: "Texto mejorado por el modelo." };
const fetchImpl = async (url, init) => {
  outbound.push({ url: String(url), body: JSON.parse(init.body) });
  if (reply.status !== 200) return new Response(JSON.stringify({ error: "x" }), { status: reply.status });
  const anthropic = String(url).includes("anthropic");
  const body = anthropic
    ? { content: [{ type: "text", text: reply.text }], ...(reply.usage ? { usage: { input_tokens: 100, output_tokens: 50 } } : {}) }
    : { choices: [{ message: { content: reply.text } }], ...(reply.usage ? { usage: { prompt_tokens: 100, completion_tokens: 50 } } : {}) };
  return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
};

before(async () => {
  admin = new pg.Pool({ connectionString: config.databaseUrl, max: 1 });
  admin.on("error", () => {});
  await admin.query(`CREATE DATABASE ${dbName}`);
  pool = new pg.Pool({ connectionString: dbUrl, max: 6 });
  pool.on("error", () => {});
  await migrateUp(pool);
  storeId = (await seedDemo(pool, { force: true })).storeId;
  otherStoreId = (await pool.query("INSERT INTO stores (slug, name, is_demo) VALUES ('tienda-otra', 'Otra', false) RETURNING id")).rows[0].id;
  await createOwner(pool, { email: "dueno@ag.test", fullName: "Dueño Agentes", password: PW });
  const add = async (email, role) => {
    const { rows } = await pool.query("INSERT INTO users (email, password_hash, full_name) VALUES ($1, $2, $3) RETURNING id", [email, await hashPassword(PW), email]);
    await pool.query("INSERT INTO store_members (store_id, user_id, role) VALUES ($1, $2, $3)", [storeId, rows[0].id, role]);
  };
  await add("admin@ag.test", "admin");
  await add("operador@ag.test", "operator");
  await add("lector@ag.test", "viewer");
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
  for (const [key, email] of Object.entries({ owner: "dueno@ag.test", admin: "admin@ag.test", operator: "operador@ag.test", viewer: "lector@ag.test" })) {
    cookies[key] = (await api("POST", "/api/auth/login", { body: { email, password: PW } })).cookie;
  }
  // Dos proveedores conectados; OpenRouter es el activo.
  assert.equal((await api("PUT", "/api/ai/providers/openrouter", { body: { apiKey: OR_KEY, model: "modelo-or" }, cookie: cookies.admin })).status, 200);
  assert.equal((await api("PUT", "/api/ai/providers/anthropic", { body: { apiKey: CLAUDE_KEY, model: "modelo-claude" }, cookie: cookies.admin })).status, 200);
  assert.equal((await api("POST", "/api/ai/providers/openrouter/activate", { body: {}, cookie: cookies.admin })).status, 200);
});
after(async () => {
  await new Promise((resolve) => (server ? server.close(resolve) : resolve()));
  await pool?.end();
  await admin?.query(`DROP DATABASE IF EXISTS ${dbName} WITH (FORCE)`);
  await admin?.end();
});
beforeEach(async () => {
  outbound = [];
  reply = { status: 200, usage: true, text: "Texto mejorado por el modelo." };
  await pool.query("DELETE FROM ai_usage_log");
  await pool.query("DELETE FROM store_ai_agents");
});

async function api(method, path, { body, cookie } = {}) {
  const res = await fetch(`${base}${path}`, {
    method,
    headers: { ...(body !== undefined ? { "Content-Type": "application/json" } : {}), ...(cookie ? { Cookie: cookie } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  const setCookie = res.headers.getSetCookie?.()[0] ?? null;
  return { status: res.status, json: text ? JSON.parse(text) : null, cookie: setCookie ? setCookie.split(";")[0] : null };
}
const agents = (who = "viewer") => api("GET", "/api/ai/agents", { cookie: cookies[who] });
const agentOf = async (id) => (await agents()).json.agents.find((a) => a.id === id);
const saveAgent = (id, body, who = "admin") => api("PUT", `/api/ai/agents/${id}`, { body, cookie: cookies[who] });
const generate = (kind, who = "operator") => api("POST", "/api/ai/generate", { body: { kind, input: {} }, cookie: cookies[who] });
const logRows = async () => (await pool.query("SELECT * FROM ai_usage_log ORDER BY id")).rows;

// ------------------------------------------------------------------ unitarias
describe("catálogo y reglas de configuración (sin base de datos)", () => {
  test("hay 6 agentes y cada tarea pertenece a uno solo", () => {
    assert.deepEqual(AGENT_IDS, ["productor", "vendedor", "optimizacion", "editor", "analista", "seguimiento"]);
    assert.deepEqual(AGENT_BY_KIND, { policies: "productor", teleprompter: "productor", sales: "vendedor", report: "analista" });
  });
  test("solo se configuran los agentes que ya usan un modelo", () => {
    assert.equal(isConfigurable("productor"), true);
    assert.equal(isConfigurable("vendedor"), true);
    for (const id of ["optimizacion", "editor", "analista", "seguimiento"]) {
      assert.equal(isConfigurable(id), false, id);
      assert.ok(AGENTS[id].pendingReason.length > 10, `${id} debe explicar por qué`);
    }
  });
  test("acepta los nombres de modelo reales de los proveedores, incluidos los alias ~latest de OpenRouter", () => {
    const validos = [
      "~openai/gpt-astra-latest", "~deepseek/deepseek-flash-latest:tee", "~google/gemini-helium-latest",
      "openai/gpt-4o-mini", "meta-llama/llama-3.3-70b-instruct:free", "moonshotai/kimi-k3.2-flash",
      "claude-3-5-haiku-latest", "gemini-1.5-flash", "gpt-4o", "o3-mini", "meta/llama-3.1-70b-instruct",
    ];
    for (const m of validos) assert.equal(MODEL_RE.test(m), true, `deberia aceptar ${m}`);
  });
  test("sigue rechazando nombres con caracteres peligrosos o vacíos", () => {
    const invalidos = ["", " ", "mal modelo", "modelo;DROP TABLE", "modelo?a=1", "../otro", "<script>", "modelo\nsalto", "a".repeat(101)];
    for (const m of invalidos) assert.equal(MODEL_RE.test(m), false, `no deberia aceptar ${JSON.stringify(m)}`);
  });
  test("el esquema rechaza campos desconocidos, límites no válidos y proveedores falsos", () => {
    assert.equal(agentSchema.safeParse({ enabled: false, provider: "openai", model: "gpt-x", dailyTokenLimit: 1000, monthlyTokenLimit: null }).success, true);
    for (const bad of [{ otro: 1 }, { dailyTokenLimit: 0 }, { dailyTokenLimit: -5 }, { dailyTokenLimit: 1.5 }, { dailyTokenLimit: "mil" }, { dailyTokenLimit: 2_000_000_000 }, { provider: "inventado" }, { model: "mal modelo!" }, { enabled: "si" }]) {
      assert.equal(agentSchema.safeParse(bad).success, false, JSON.stringify(bad));
    }
  });
  test("combinar: un modelo exige proveedor, quitar el proveedor quita el modelo y el diario no supera al mensual", () => {
    assert.throws(() => mergeAgentConfig(null, { model: "gpt-x" }), /proveedor/);
    const withModel = mergeAgentConfig(null, { provider: "openai", model: "gpt-x" });
    assert.deepEqual([withModel.provider, withModel.model], ["openai", "gpt-x"]);
    const cleared = mergeAgentConfig({ provider: "openai", model: "gpt-x", enabled: true }, { provider: null });
    assert.deepEqual([cleared.provider, cleared.model], [null, null]);
    // Cambiar de proveedor sin dar modelo no arrastra el modelo del proveedor anterior.
    const switched = mergeAgentConfig({ provider: "openai", model: "gpt-x", enabled: true }, { provider: "anthropic" });
    assert.deepEqual([switched.provider, switched.model], ["anthropic", null]);
    // Mismo proveedor y solo límites: el modelo se conserva.
    assert.equal(mergeAgentConfig({ provider: "openai", model: "gpt-x" }, { dailyTokenLimit: 10 }).model, "gpt-x");
    assert.throws(() => mergeAgentConfig(null, { dailyTokenLimit: 500, monthlyTokenLimit: 100 }), /diario/);
    assert.throws(() => mergeAgentConfig({ monthly_token_limit: 100 }, { dailyTokenLimit: 500 }), /diario/);
    assert.equal(mergeAgentConfig({ daily_token_limit: 100 }, { dailyTokenLimit: null }).dailyTokenLimit, null);
    assert.equal(mergeAgentConfig({ daily_token_limit: 100 }, {}).dailyTokenLimit, 100);
  });
  test("lee los tokens que informa cada familia de proveedor", () => {
    assert.deepEqual(readUsage("openai", { usage: { prompt_tokens: 12, completion_tokens: 8 } }), { inputTokens: 12, outputTokens: 8 });
    assert.deepEqual(readUsage("anthropic", { usage: { input_tokens: 5, output_tokens: 7 } }), { inputTokens: 5, outputTokens: 7 });
    assert.deepEqual(readUsage("gemini", { usageMetadata: { promptTokenCount: 3, candidatesTokenCount: 4 } }), { inputTokens: 3, outputTokens: 4 });
    assert.equal(readUsage("openai", {}), null);
    assert.equal(readUsage("openai", { usage: { prompt_tokens: -1, completion_tokens: "x" } }), null);
  });
});

// ------------------------------------------------------------------ API
describe("GET /api/ai/agents", () => {
  test("exige sesión y cualquier rol puede verlo", async () => {
    assert.equal((await api("GET", "/api/ai/agents")).status, 401);
    for (const who of ["viewer", "operator", "admin", "owner"]) assert.equal((await agents(who)).status, 200, who);
  });
  test("lista los 6 agentes: dos configurables y cuatro con el motivo", async () => {
    const { json } = await agents();
    assert.equal(json.agents.length, 6);
    assert.deepEqual(json.agents.filter((a) => a.configurable).map((a) => a.id), ["productor", "vendedor"]);
    for (const a of json.agents.filter((x) => !x.configurable)) assert.ok(a.pendingReason);
    assert.equal(json.activeProvider.id, "openrouter");
    assert.deepEqual(json.providers.filter((p) => p.configured).map((p) => p.id).sort(), ["anthropic", "openrouter"]);
  });
  test("sin configuración usa el proveedor activo y no tiene límites", async () => {
    const v = await agentOf("vendedor");
    assert.deepEqual([v.enabled, v.provider, v.dailyTokenLimit, v.monthlyTokenLimit], [true, null, null, null]);
    assert.deepEqual(v.effective, { provider: "OpenRouter", model: "modelo-or", source: "activo" });
  });
  test("no devuelve claves ni textos", async () => {
    const raw = JSON.stringify((await agents()).json);
    assert.equal(raw.includes(OR_KEY), false);
    assert.equal(raw.includes(CLAUDE_KEY), false);
  });
});

describe("PUT /api/ai/agents/:id", () => {
  test("solo admin y dueño pueden cambiar la configuración", async () => {
    assert.equal((await saveAgent("vendedor", { enabled: false }, "viewer")).status, 403);
    assert.equal((await saveAgent("vendedor", { enabled: false }, "operator")).status, 403);
    assert.equal((await api("PUT", "/api/ai/agents/vendedor", { body: { enabled: false } })).status, 401);
    assert.equal((await saveAgent("vendedor", { enabled: false }, "admin")).status, 200);
    assert.equal((await saveAgent("vendedor", { enabled: true }, "owner")).status, 200);
  });
  test("agente desconocido: 404. Agente sin modelo todavía: 409 con el motivo", async () => {
    assert.equal((await saveAgent("inventado", { enabled: false })).status, 404);
    const r = await saveAgent("editor", { enabled: false });
    assert.equal(r.status, 409);
    assert.match(r.json.message, /clips/);
    assert.equal(r.json.code, "AGENT_NOT_CONFIGURABLE");
  });
  test("valida el cuerpo: campos desconocidos, límites negativos, diario mayor que mensual y modelo sin proveedor", async () => {
    for (const body of [{ otro: 1 }, { dailyTokenLimit: -1 }, { dailyTokenLimit: 0.5 }, { provider: "inventado" }, { dailyTokenLimit: 900, monthlyTokenLimit: 100 }, { model: "gpt-x" }]) {
      const r = await saveAgent("vendedor", body);
      assert.equal(r.status, 400, JSON.stringify(body));
      assert.equal(r.json.code, "VALIDATION_ERROR");
    }
    assert.equal((await pool.query("SELECT count(*) FROM store_ai_agents")).rows[0].count, "0");
  });
  test("no deja elegir un proveedor que no está conectado", async () => {
    const r = await saveAgent("vendedor", { provider: "gemini" });
    assert.equal(r.status, 409);
    assert.equal(r.json.code, "PROVIDER_NOT_CONFIGURED");
  });
  test("guarda proveedor, modelo y límites, y se pueden quitar con null", async () => {
    const r = await saveAgent("vendedor", { provider: "anthropic", model: "claude-x", dailyTokenLimit: 5000, monthlyTokenLimit: 100000 });
    const v = r.json.agents.find((a) => a.id === "vendedor");
    assert.deepEqual([v.provider, v.model, v.dailyTokenLimit, v.monthlyTokenLimit], ["anthropic", "claude-x", 5000, 100000]);
    assert.deepEqual(v.effective, { provider: "Claude (Anthropic)", model: "claude-x", source: "agente" });
    const cleared = (await saveAgent("vendedor", { provider: null, dailyTokenLimit: null, monthlyTokenLimit: null })).json.agents.find((a) => a.id === "vendedor");
    assert.deepEqual([cleared.provider, cleared.model, cleared.dailyTokenLimit, cleared.monthlyTokenLimit], [null, null, null, null]);
    assert.equal(cleared.effective.source, "activo");
  });
  test("se puede guardar un alias ~latest de OpenRouter como modelo del agente", async () => {
    const r = await saveAgent("vendedor", { provider: "openrouter", model: "~openai/gpt-astra-latest" });
    assert.equal(r.status, 200, JSON.stringify(r.json));
    assert.equal(r.json.agents.find((a) => a.id === "vendedor").model, "~openai/gpt-astra-latest");
  });
  test("deja constancia en la auditoría", async () => {
    await saveAgent("productor", { dailyTokenLimit: 1234 });
    const { rows } = await pool.query("SELECT payload_json FROM audit_logs WHERE action = 'ai.agent_saved' AND entity_id = 'productor'");
    assert.equal(rows.length, 1);
    assert.equal(rows[0].payload_json.dailyTokenLimit, 1234);
  });
});

describe("generar con cada agente", () => {
  test("sin configurar usa el proveedor activo y su modelo", async () => {
    const r = await generate("sales");
    assert.equal(r.json.source, "modelo");
    assert.equal(outbound.length, 1);
    assert.match(outbound[0].url, /openrouter/);
    assert.equal(outbound[0].body.model, "modelo-or");
  });
  test("cada agente puede usar un proveedor y un modelo distintos", async () => {
    await saveAgent("vendedor", { provider: "anthropic", model: "claude-del-vendedor" });
    const r = await generate("sales");
    assert.equal(r.json.source, "modelo");
    assert.match(outbound[0].url, /anthropic/);
    assert.equal(outbound[0].body.model, "claude-del-vendedor");
    outbound = [];
    await generate("policies"); // el productor sigue con el activo
    assert.match(outbound[0].url, /openrouter/);
    assert.equal(outbound[0].body.model, "modelo-or");
  });
  test("si el proveedor propio del agente se quita después, vuelve al activo sin romperse", async () => {
    await saveAgent("vendedor", { provider: "anthropic", model: "claude-x" });
    await api("DELETE", "/api/ai/providers/anthropic", { cookie: cookies.admin });
    try {
      assert.equal((await agentOf("vendedor")).providerMissing, true);
      const r = await generate("sales");
      assert.equal(r.json.source, "modelo");
      assert.match(outbound[0].url, /openrouter/);
      assert.equal(outbound[0].body.model, "modelo-or", "no debe mandar el modelo de Claude a otro proveedor");
    } finally {
      await api("PUT", "/api/ai/providers/anthropic", { body: { apiKey: CLAUDE_KEY, model: "modelo-claude" }, cookie: cookies.admin });
    }
  });
  test("las tareas sin modelo (reglas) no consumen ni registran nada", async () => {
    assert.equal((await generate("report")).json.source, "plantilla");
    assert.equal((await generate("teleprompter")).json.source, "plantilla");
    assert.equal(outbound.length, 0);
    assert.equal((await logRows()).length, 0);
  });
});

describe("registro de consumo", () => {
  test("guarda los tokens que informa el proveedor, quién y con qué modelo", async () => {
    await generate("sales");
    const [row] = await logRows();
    assert.equal(row.agent, "vendedor");
    assert.equal(row.kind, "sales");
    assert.equal(row.provider, "openrouter");
    assert.equal(row.model, "modelo-or");
    assert.equal(row.status, "ok");
    assert.deepEqual([row.input_tokens, row.output_tokens, row.total_tokens, row.tokens_estimated], [100, 50, 150, false]);
    assert.ok(row.user_id);
    assert.ok(row.duration_ms >= 0);
  });
  test("si el proveedor no informa tokens, los estima y lo marca", async () => {
    reply = { status: 200, usage: false, text: "x".repeat(400) };
    await generate("sales");
    const [row] = await logRows();
    assert.equal(row.tokens_estimated, true);
    assert.ok(row.output_tokens === 100, `salida estimada: ${row.output_tokens}`);
    assert.ok(row.input_tokens > 0);
    assert.equal(row.total_tokens, row.input_tokens + row.output_tokens);
  });
  test("no guarda textos: la tabla no tiene columnas para prompts ni respuestas", async () => {
    await generate("sales");
    const cols = (await pool.query("SELECT column_name FROM information_schema.columns WHERE table_name = 'ai_usage_log' ORDER BY column_name")).rows.map((r) => r.column_name);
    assert.deepEqual(cols, ["agent", "created_at", "duration_ms", "error", "id", "input_tokens", "kind", "model", "output_tokens", "provider", "status", "store_id", "tokens_estimated", "total_tokens", "user_id"]);
    assert.equal(JSON.stringify(await logRows()).includes("mejorado"), false);
  });
  test("un error del proveedor se registra sin tokens, devuelve plantilla y no filtra la clave", async () => {
    reply = { status: 500, usage: true, text: "" };
    const r = await generate("sales");
    assert.equal(r.json.source, "plantilla");
    const [row] = await logRows();
    assert.equal(row.status, "error");
    assert.equal(row.total_tokens, 0);
    assert.equal(JSON.stringify(row).includes(OR_KEY), false);
    assert.equal(JSON.stringify(r.json).includes(OR_KEY), false);
  });
  test("el consumo de hoy y del mes aparece por agente", async () => {
    await generate("sales");
    await generate("sales");
    await generate("policies");
    const v = await agentOf("vendedor");
    const p = await agentOf("productor");
    assert.deepEqual([v.usage.todayTokens, v.usage.todayCalls, v.usage.monthTokens, v.usage.monthCalls], [300, 2, 300, 2]);
    assert.deepEqual([p.usage.todayTokens, p.usage.todayCalls], [150, 1]);
    assert.equal((await agentOf("editor")).usage.todayTokens, 0);
  });
  test("el consumo de otra tienda no cuenta", async () => {
    await pool.query("INSERT INTO ai_usage_log (store_id, agent, kind, status, input_tokens, output_tokens, total_tokens) VALUES ($1, 'vendedor', 'sales', 'ok', 500000, 500000, 1000000)", [otherStoreId]);
    assert.equal((await agentOf("vendedor")).usage.monthTokens, 0);
  });
  test("lo de ayer cuenta en el mes pero no en el día", async () => {
    await pool.query("INSERT INTO ai_usage_log (store_id, agent, kind, status, total_tokens, created_at) VALUES ($1, 'vendedor', 'sales', 'ok', 700, now() - interval '30 hours')", [storeId]);
    const v = await agentOf("vendedor");
    assert.equal(v.usage.todayTokens, 0);
    // Si hoy es el día 1 del mes, "hace 30 horas" cae en el mes anterior: ambos casos son correctos.
    assert.ok(v.usage.monthTokens === 700 || v.usage.monthTokens === 0);
  });
});

describe("límites por agente", () => {
  test("bloquea al agotar el límite diario, usa plantilla, no llama al proveedor y lo registra", async () => {
    await saveAgent("vendedor", { dailyTokenLimit: 200 });
    assert.equal((await generate("sales")).json.source, "modelo"); // 150 usados
    assert.equal((await generate("sales")).json.source, "modelo"); // 300 usados (la última llamada puede pasarse del límite)
    outbound = [];
    const blocked = await generate("sales");
    assert.equal(blocked.json.source, "plantilla");
    assert.match(blocked.json.notice, /límite diario de 200 tokens/);
    assert.equal(outbound.length, 0);
    const last = (await logRows()).at(-1);
    assert.equal(last.status, "limit");
    assert.equal(last.total_tokens, 0);
    const v = await agentOf("vendedor");
    assert.equal(v.usage.monthBlocked, 1);
    assert.equal(v.usage.todayTokens, 300, "una llamada bloqueada no suma tokens");
  });
  test("el límite mensual también bloquea", async () => {
    await saveAgent("vendedor", { monthlyTokenLimit: 100 });
    await generate("sales");
    const blocked = await generate("sales");
    assert.equal(blocked.json.source, "plantilla");
    assert.match(blocked.json.notice, /límite mensual de 100 tokens/);
  });
  test("el límite de un agente no afecta a otro", async () => {
    await saveAgent("vendedor", { dailyTokenLimit: 100 });
    await generate("sales");
    assert.equal((await generate("sales")).json.source, "plantilla");
    outbound = [];
    await generate("policies"); // el productor sigue habilitado: llama al proveedor (el texto simulado no es JSON, por eso no se compara la fuente)
    assert.equal(outbound.length, 1);
    const last = (await logRows()).at(-1);
    assert.deepEqual([last.agent, last.status], ["productor", "ok"]);
  });
  test("subir o quitar el límite reactiva al agente", async () => {
    await saveAgent("vendedor", { dailyTokenLimit: 100 });
    await generate("sales");
    assert.equal((await generate("sales")).json.source, "plantilla");
    await saveAgent("vendedor", { dailyTokenLimit: null });
    assert.equal((await generate("sales")).json.source, "modelo");
  });
  test("agente desactivado: plantilla, sin llamar al proveedor y queda registrado", async () => {
    await saveAgent("vendedor", { enabled: false });
    const r = await generate("sales");
    assert.equal(r.json.source, "plantilla");
    assert.match(r.json.notice, /desactivado/);
    assert.equal(outbound.length, 0);
    assert.equal((await logRows())[0].status, "disabled");
    await saveAgent("vendedor", { enabled: true });
    assert.equal((await generate("sales")).json.source, "modelo");
  });
});

describe("GET /api/ai/usage", () => {
  test("solo admin y dueño", async () => {
    assert.equal((await api("GET", "/api/ai/usage")).status, 401);
    assert.equal((await api("GET", "/api/ai/usage", { cookie: cookies.viewer })).status, 403);
    assert.equal((await api("GET", "/api/ai/usage", { cookie: cookies.operator })).status, 403);
    assert.equal((await api("GET", "/api/ai/usage", { cookie: cookies.admin })).status, 200);
  });
  test("resume por día y agente y lista las últimas llamadas", async () => {
    await generate("sales");
    await generate("sales");
    await generate("policies");
    reply = { status: 500, usage: true, text: "" };
    await generate("sales");
    const { json } = await api("GET", "/api/ai/usage?days=7", { cookie: cookies.admin });
    assert.equal(json.days, 7);
    const vendedor = json.daily.find((d) => d.agent === "vendedor");
    assert.deepEqual([vendedor.calls, vendedor.tokens, vendedor.errors], [2, 300, 1]);
    assert.match(vendedor.day, /^\d{4}-\d{2}-\d{2}$/);
    assert.equal(json.recent.length, 4);
    assert.equal(json.recent[0].status, "error");
    assert.ok(json.recent[0].user);
    assert.equal(JSON.stringify(json).includes(OR_KEY), false);
  });
  test("limita el rango de días entre 1 y 90 y tolera valores raros", async () => {
    const get = async (q) => (await api("GET", `/api/ai/usage${q}`, { cookie: cookies.admin })).json.days;
    assert.equal(await get("?days=500"), 90);
    assert.equal(await get("?days=0"), 30);
    assert.equal(await get("?days=abc"), 30);
    assert.equal(await get(""), 30);
  });
});

describe("integridad en la base de datos", () => {
  test("las restricciones rechazan valores inválidos aunque se salte la API", async () => {
    const ins = (sql, params) => pool.query(sql, params);
    await assert.rejects(ins("INSERT INTO store_ai_agents (store_id, agent) VALUES ($1, 'inventado')", [storeId]), /store_ai_agents_agent_valid/);
    await assert.rejects(ins("INSERT INTO store_ai_agents (store_id, agent, model) VALUES ($1, 'vendedor', 'x')", [storeId]), /model_needs_provider/);
    await assert.rejects(ins("INSERT INTO store_ai_agents (store_id, agent, daily_token_limit) VALUES ($1, 'vendedor', 0)", [storeId]), /daily_range/);
    await assert.rejects(ins("INSERT INTO store_ai_agents (store_id, agent, daily_token_limit, monthly_token_limit) VALUES ($1, 'vendedor', 10, 5)", [storeId]), /daily_le_monthly/);
    await assert.rejects(ins("INSERT INTO ai_usage_log (store_id, agent, kind, status) VALUES ($1, 'vendedor', 'sales', 'raro')", [storeId]), /status_valid/);
    await assert.rejects(ins("INSERT INTO ai_usage_log (store_id, agent, kind, status, total_tokens) VALUES ($1, 'vendedor', 'sales', 'ok', -1)", [storeId]), /tokens_not_negative/);
  });
  test("al borrar la tienda se borran su configuración y su consumo", async () => {
    const tmp = (await pool.query("INSERT INTO stores (slug, name, is_demo) VALUES ('tienda-temp-ia', 'Temp', false) RETURNING id")).rows[0].id;
    await pool.query("INSERT INTO store_ai_agents (store_id, agent) VALUES ($1, 'vendedor')", [tmp]);
    await pool.query("INSERT INTO ai_usage_log (store_id, agent, kind, status) VALUES ($1, 'vendedor', 'sales', 'ok')", [tmp]);
    await pool.query("DELETE FROM stores WHERE id = $1", [tmp]);
    assert.equal((await pool.query("SELECT count(*) FROM store_ai_agents WHERE store_id = $1", [tmp])).rows[0].count, "0");
    assert.equal((await pool.query("SELECT count(*) FROM ai_usage_log WHERE store_id = $1", [tmp])).rows[0].count, "0");
  });
});
