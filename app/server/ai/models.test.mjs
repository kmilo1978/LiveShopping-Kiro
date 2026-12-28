// Pruebas del catálogo de modelos: lectura de la lista de cada proveedor, filtros, paginación y el endpoint.
// Las respuestas de los proveedores se simulan con la forma de sus APIs (no hay red ni claves reales).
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
import { isNonChat, listModels, parseAnthropic, parseGemini, parseOpenAiList, parseOpenRouter, sortModels } from "./models.mjs";

assert.ok(config.databaseUrl, "Falta DATABASE_URL en .env (copia .env.example a .env y ejecuta pnpm db:up).");

// ---------- Respuestas simuladas, con la forma real de cada API ----------
const OPENROUTER = {
  data: [
    {
      id: "openai/gpt-4o-mini", name: "OpenAI: GPT-4o-mini", created: 1721260800, description: "Modelo pequeño y barato.", context_length: 128000,
      architecture: { input_modalities: ["text", "image", "file"], output_modalities: ["text"] },
      pricing: { prompt: "0.00000015", completion: "0.0000006" },
      top_provider: { context_length: 128000, max_completion_tokens: 16384 },
      supported_parameters: ["max_tokens", "tools", "structured_outputs", "temperature"], knowledge_cutoff: "2023-10-31", expiration_date: null,
    },
    {
      id: "meta-llama/llama-3.3-70b-instruct:free", name: "Meta: Llama 3.3 70B (free)", created: 1733000000, context_length: 65536,
      architecture: { input_modalities: ["text"], output_modalities: ["text"] }, pricing: { prompt: "0", completion: "0" },
      top_provider: { max_completion_tokens: null }, supported_parameters: ["max_tokens"],
    },
    { id: "openrouter/auto", name: "Auto Router", context_length: 2000000, architecture: { output_modalities: ["text"] }, pricing: { prompt: "-1", completion: "-1" } },
    { id: "google/gemini-3-pro-image", name: "Gemini Image", architecture: { input_modalities: ["text"], output_modalities: ["image", "text"] }, pricing: { prompt: "0.000002", completion: "0.000012" } },
    { id: "viejo/modelo-vencido", name: "Vencido", expiration_date: "2020-01-01", architecture: { output_modalities: ["text"] }, pricing: { prompt: "0.000001", completion: "0.000001" } },
    { id: "sin/datos" },
    { name: "sin id" },
  ],
};
const OPENAI = {
  object: "list",
  data: [
    { id: "gpt-4o", object: "model", created: 1715367049, owned_by: "system" },
    { id: "text-embedding-3-small", object: "model", created: 1705948997, owned_by: "system" },
    { id: "whisper-1", object: "model", created: 1677532384, owned_by: "openai-internal" },
    { id: "babbage-002", object: "model", created: 1692634615, owned_by: "system" },
    { id: "o3-mini", object: "model", created: 1737146383, owned_by: "system", shutdown_date: "2027-01-01" },
  ],
};
const NVIDIA = {
  object: "list",
  data: [
    { id: "meta/llama-3.1-70b-instruct", object: "model", created: 735790403, owned_by: "meta" },
    { id: "nvidia/nv-embedqa-mistral-7b-v2", object: "model", created: 735790403, owned_by: "nvidia" },
    { id: "deepseek/deepseek-sparse-v3", object: "model", created: 735790403, owned_by: "deepseek" },
  ],
};
const ANTHROPIC_P1 = {
  data: [
    {
      id: "claude-opus-5-5", display_name: "Claude Opus 5.5", created_at: "2026-09-21T00:00:00Z", lifecycle: "active", max_input_tokens: 1000000, max_tokens: 64000,
      capabilities: { thinking: { supported: true }, structured_outputs: { supported: true } },
    },
    { id: "claude-viejo", display_name: "Claude Viejo", created_at: "2024-01-01T00:00:00Z", lifecycle: "deprecated", max_input_tokens: 200000, max_tokens: 8192 },
    { id: "claude-retirado", display_name: "Claude Retirado", lifecycle: "retired" },
  ],
  has_more: true,
  last_id: "claude-retirado",
};
const ANTHROPIC_P2 = { data: [{ id: "claude-haiku-5", display_name: "Claude Haiku 5", created_at: "2026-10-01T00:00:00Z", lifecycle: "active" }], has_more: false, last_id: "claude-haiku-5" };
const GEMINI_P1 = {
  models: [
    { name: "models/gemini-3-flash", displayName: "Gemini 3 Flash", description: "Rápido.", inputTokenLimit: 1048576, outputTokenLimit: 65536, supportedGenerationMethods: ["generateContent", "countTokens"], thinking: true },
    { name: "models/text-embedding-005", displayName: "Embedding", inputTokenLimit: 2048, supportedGenerationMethods: ["embedContent"] },
  ],
  nextPageToken: "pagina-2",
};
const GEMINI_P2 = { models: [{ name: "models/gemini-3-pro", displayName: "Gemini 3 Pro", inputTokenLimit: 2097152, outputTokenLimit: 65536, supportedGenerationMethods: ["generateContent"] }] };

const reply = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

// ---------- Unitarias ----------
describe("lectura de la lista de cada proveedor", () => {
  test("OpenRouter: contexto, salida, precios por millón, modalidades, herramientas y fecha", () => {
    const models = parseOpenRouter(OPENROUTER, new Date("2026-12-28"));
    const m = models.find((x) => x.id === "openai/gpt-4o-mini");
    assert.equal(m.name, "OpenAI: GPT-4o-mini");
    assert.equal(m.contextTokens, 128000);
    assert.equal(m.maxOutputTokens, 16384);
    assert.equal(m.inputPerMillion, 0.15);
    assert.equal(m.outputPerMillion, 0.6);
    assert.equal(m.free, false);
    assert.deepEqual(m.inputs, ["text", "image", "file"]);
    assert.equal(m.tools, true);
    assert.equal(m.structured, true);
    assert.equal(m.created, "2024-07-18");
    assert.equal(m.knowledgeCutoff, "2023-10-31");
    assert.equal(m.owner, "openai");
    assert.equal(m.chat, true);
  });
  test("OpenRouter: gratis, precio variable (-1) y datos que faltan quedan sin inventar", () => {
    const models = parseOpenRouter(OPENROUTER, new Date("2026-12-28"));
    const free = models.find((x) => x.id.endsWith(":free"));
    assert.equal(free.free, true);
    assert.equal(free.inputPerMillion, 0);
    assert.equal(free.maxOutputTokens, null);
    const auto = models.find((x) => x.id === "openrouter/auto");
    assert.equal(auto.inputPerMillion, null, "precio variable no se muestra como si fuera 0 ni negativo");
    assert.equal(auto.free, null);
    const bare = models.find((x) => x.id === "sin/datos");
    assert.deepEqual([bare.contextTokens, bare.inputPerMillion, bare.tools, bare.structured, bare.created, bare.description], [null, null, null, null, null, null]);
  });
  test("OpenRouter: separa los modelos que no generan texto, omite los vencidos y los que no traen id", () => {
    const models = parseOpenRouter(OPENROUTER, new Date("2026-12-28"));
    assert.equal(models.find((x) => x.id === "google/gemini-3-pro-image").chat, false);
    assert.equal(models.some((x) => x.id === "viejo/modelo-vencido"), false);
    assert.equal(models.length, 5);
  });
  test("OpenAI: solo nombre, autor y fecha; separa chat de embeddings, voz y modelos antiguos", () => {
    const models = parseOpenAiList(OPENAI, "openai");
    const by = Object.fromEntries(models.map((m) => [m.id, m]));
    assert.equal(by["gpt-4o"].chat, true);
    assert.equal(by["o3-mini"].chat, true);
    assert.equal(by["o3-mini"].deprecated, true);
    for (const id of ["text-embedding-3-small", "whisper-1", "babbage-002"]) assert.equal(by[id].chat, false, id);
    assert.equal(by["gpt-4o"].contextTokens, null);
    assert.equal(by["gpt-4o"].inputPerMillion, null);
    assert.equal(by["gpt-4o"].created, "2024-05-10");
  });
  test("NVIDIA: no usa su fecha (no tiene sentido) y no confunde «sparse» con «parse»", () => {
    const models = parseOpenAiList(NVIDIA, "nvidia");
    assert.equal(models.every((m) => m.created === null), true);
    assert.equal(models.find((m) => m.id === "deepseek/deepseek-sparse-v3").chat, true);
    assert.equal(models.find((m) => m.id === "nvidia/nv-embedqa-mistral-7b-v2").chat, false);
  });
  test("Anthropic: contexto, salida máxima, capacidades; omite retirados y marca los que se van a retirar", () => {
    const models = parseAnthropic(ANTHROPIC_P1);
    assert.equal(models.length, 2);
    const opus = models.find((m) => m.id === "claude-opus-5-5");
    assert.deepEqual([opus.name, opus.contextTokens, opus.maxOutputTokens, opus.thinking, opus.structured, opus.created], ["Claude Opus 5.5", 1000000, 64000, true, true, "2026-09-21"]);
    assert.equal(models.find((m) => m.id === "claude-viejo").deprecated, true);
    assert.equal(models.find((m) => m.id === "claude-viejo").thinking, null);
  });
  test("Gemini: solo los que generan contenido, sin el prefijo models/ y con sus límites", () => {
    const models = parseGemini(GEMINI_P1);
    assert.equal(models.length, 1);
    assert.deepEqual([models[0].id, models[0].name, models[0].contextTokens, models[0].maxOutputTokens, models[0].thinking], ["gemini-3-flash", "Gemini 3 Flash", 1048576, 65536, true]);
  });
  test("las respuestas rotas no hacen fallar la lectura", () => {
    for (const bad of [null, undefined, {}, { data: "x" }, { models: 5 }, []]) {
      assert.deepEqual(parseOpenRouter(bad), []);
      assert.deepEqual(parseOpenAiList(bad, "openai"), []);
      assert.deepEqual(parseAnthropic(bad), []);
      assert.deepEqual(parseGemini(bad), []);
    }
  });
  test("orden: primero los de chat, luego los más nuevos, luego por nombre", () => {
    const sorted = sortModels([
      { id: "a", name: "A", chat: false, created: "2026-01-01" },
      { id: "b", name: "B", chat: true, created: "2024-01-01" },
      { id: "c", name: "C", chat: true, created: "2025-01-01" },
      { id: "d", name: "D", chat: true, created: null },
    ]);
    assert.deepEqual(sorted.map((m) => m.id), ["c", "b", "d", "a"]);
  });
  test("reconoce por palabra los modelos que no son de chat", () => {
    for (const id of ["text-embedding-3-small", "whisper-1", "dall-e-3", "gpt-image-1", "nvidia/nvclip", "google/gemini-3-pro-image"]) assert.equal(isNonChat(id), true, id);
    for (const id of ["gpt-4o", "claude-sonnet-4", "deepseek/deepseek-sparse-v3", "eclipse-chat", "meta/llama-3.3-70b-instruct"]) assert.equal(isNonChat(id), false, id);
  });
});

describe("pedir la lista al proveedor (listModels)", () => {
  const calls = [];
  const route = (map) => async (url, init) => {
    calls.push({ url: String(url), headers: init.headers });
    const hit = Object.entries(map).find(([k]) => String(url).includes(k));
    if (!hit) return reply({ error: "no" }, 404);
    const v = hit[1];
    return typeof v === "function" ? v(String(url)) : reply(v);
  };
  beforeEach(() => {
    calls.length = 0;
  });

  test("OpenRouter no recibe la clave (su lista es pública) y devuelve qué características informa", async () => {
    const r = await listModels("openrouter", "sk-or-SECRETA", route({ "openrouter.ai/api/v1/models": OPENROUTER }));
    assert.equal(calls[0].headers.authorization, undefined);
    assert.equal(JSON.stringify(calls[0]).includes("SECRETA"), false);
    assert.ok(r.fields.includes("price"));
    assert.match(r.note, /dólares por millón/);
    assert.equal(r.total, 5);
  });
  test("OpenAI y NVIDIA usan Bearer; Anthropic usa x-api-key y versión; Gemini usa x-goog-api-key", async () => {
    await listModels("openai", "K-OPENAI", route({ "api.openai.com/v1/models": OPENAI }));
    await listModels("nvidia", "K-NVIDIA", route({ "integrate.api.nvidia.com/v1/models": NVIDIA }));
    await listModels("anthropic", "K-CLAUDE", route({ "api.anthropic.com/v1/models": ANTHROPIC_P2 }));
    await listModels("gemini", "K-GEMINI", route({ "generativelanguage.googleapis.com/v1beta/models": GEMINI_P2 }));
    assert.equal(calls[0].headers.authorization, "Bearer K-OPENAI");
    assert.equal(calls[1].headers.authorization, "Bearer K-NVIDIA");
    assert.equal(calls[2].headers["x-api-key"], "K-CLAUDE");
    assert.ok(calls[2].headers["anthropic-version"]);
    assert.equal(calls[3].headers["x-goog-api-key"], "K-GEMINI");
    for (const c of calls) assert.equal(c.url.includes("K-"), false, "la clave nunca va en la URL");
  });
  test("recorre las páginas de Anthropic y de Gemini", async () => {
    const anth = await listModels("anthropic", "k", route({ "api.anthropic.com/v1/models": (url) => reply(url.includes("after_id") ? ANTHROPIC_P2 : ANTHROPIC_P1) }));
    assert.deepEqual(anth.models.map((m) => m.id).sort(), ["claude-haiku-5", "claude-opus-5-5", "claude-viejo"]);
    const gem = await listModels("gemini", "k", route({ "generativelanguage.googleapis.com": (url) => reply(url.includes("pageToken=pagina-2") ? GEMINI_P2 : GEMINI_P1) }));
    assert.deepEqual(gem.models.map((m) => m.id).sort(), ["gemini-3-flash", "gemini-3-pro"]);
  });
  test("quita modelos repetidos", async () => {
    const dup = { data: [{ id: "gpt-4o" }, { id: "gpt-4o" }, { id: "gpt-4o-mini" }] };
    const r = await listModels("openai", "k", route({ "api.openai.com": dup }));
    assert.deepEqual(r.models.map((m) => m.id).sort(), ["gpt-4o", "gpt-4o-mini"]);
  });
  test("clave inválida, límite de uso, error del servidor, sin conexión y JSON roto dan mensajes claros sin la clave", async () => {
    const KEY = "sk-PRUEBA-clave-secreta-123456";
    const msg = async (impl) => (await listModels("openai", KEY, impl).then(() => "sin error", (e) => e.message));
    assert.match(await msg(async () => reply({}, 401)), /clave no es válida/);
    assert.match(await msg(async () => reply({}, 403)), /clave no es válida/);
    assert.match(await msg(async () => reply({}, 429)), /límite de uso/);
    assert.match(await msg(async () => reply({}, 500)), /error 500/);
    assert.match(await msg(async () => { throw new Error(`falló con ${KEY}`); }), /sin conexión/);
    assert.match(await msg(async () => new Response("<html>no json</html>", { status: 200 })), /formato válido/);
    for (const impl of [async () => reply({}, 401), async () => { throw new Error(`falló con ${KEY}`); }]) assert.equal((await msg(impl)).includes(KEY), false);
  });
  test("rechaza respuestas gigantes", async () => {
    const huge = new Response("x".repeat(9 * 1024 * 1024), { status: 200 });
    await assert.rejects(listModels("openai", "k", async () => huge), /demasiado grande/);
  });
  test("proveedor desconocido", async () => {
    await assert.rejects(listModels("inventado", "k", async () => reply({})), /desconocido/);
  });
});

// ---------- Endpoint ----------
describe("GET /api/ai/providers/:id/models", () => {
  const dbName = `liveshopping_models_${randomBytes(4).toString("hex")}`;
  const dbUrl = (() => {
    const u = new URL(config.databaseUrl);
    u.pathname = `/${dbName}`;
    return u.toString();
  })();
  const SECRET = randomBytes(24).toString("hex");
  const VAULT = randomBytes(24).toString("hex");
  const PW = `Pw-${randomBytes(9).toString("hex")}`;
  const OR_KEY = "sk-or-PRUEBA-0123456789abcdef";
  const OA_KEY = "sk-oa-PRUEBA-fedcba9876543210";
  let admin;
  let pool;
  let server;
  let base;
  const cookies = {};
  let outbound = [];
  let upstream = { status: 200 };
  const fetchImpl = async (url, init) => {
    outbound.push({ url: String(url), headers: init?.headers ?? {} });
    if (upstream.status !== 200) return reply({ error: "x" }, upstream.status);
    if (String(url).includes("openrouter.ai")) return reply(OPENROUTER);
    if (String(url).includes("api.openai.com")) return reply(OPENAI);
    return reply({ choices: [{ message: { content: "OK" } }] });
  };
  async function api(method, path, { body, cookie } = {}) {
    const res = await fetch(`${base}${path}`, {
      method,
      headers: { ...(body !== undefined ? { "Content-Type": "application/json" } : {}), ...(cookie ? { Cookie: cookie } : {}) },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const raw = await res.text();
    const setCookie = res.headers.getSetCookie?.()[0] ?? null;
    return { status: res.status, json: raw ? JSON.parse(raw) : null, raw, cookie: setCookie ? setCookie.split(";")[0] : null };
  }
  const models = (id, who = "admin", q = "") => api("GET", `/api/ai/providers/${id}/models${q}`, { cookie: cookies[who] });

  before(async () => {
    admin = new pg.Pool({ connectionString: config.databaseUrl, max: 1 });
    admin.on("error", () => {});
    await admin.query(`CREATE DATABASE ${dbName}`);
    pool = new pg.Pool({ connectionString: dbUrl, max: 6 });
    pool.on("error", () => {});
    await migrateUp(pool);
    const storeId = (await seedDemo(pool, { force: true })).storeId;
    await createOwner(pool, { email: "dueno@mod.test", fullName: "Dueño", password: PW });
    const add = async (email, role) => {
      const { rows } = await pool.query("INSERT INTO users (email, password_hash, full_name) VALUES ($1, $2, $3) RETURNING id", [email, await hashPassword(PW), email]);
      await pool.query("INSERT INTO store_members (store_id, user_id, role) VALUES ($1, $2, $3)", [storeId, rows[0].id, role]);
    };
    await add("admin@mod.test", "admin");
    await add("operador@mod.test", "operator");
    await add("lector@mod.test", "viewer");
    const auth = createAuth({ pool, authSecret: SECRET, sessionTtlHours: 1, secureCookies: false, appOrigin: "http://localhost:5180", loginLimits: { perAccount: 50, perIp: 10_000 } });
    const ai = createAiApi({ auth, pool, vaultSecret: VAULT, fetchImpl });
    server = http.createServer(async (req, res) => {
      const url = new URL(req.url, "http://localhost");
      if (await auth.handle(req, res, url)) return;
      if (await ai.handle(req, res, url)) return;
      res.writeHead(404).end();
    });
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    base = `http://127.0.0.1:${server.address().port}`;
    for (const [key, email] of Object.entries({ owner: "dueno@mod.test", admin: "admin@mod.test", operator: "operador@mod.test", viewer: "lector@mod.test" })) {
      cookies[key] = (await api("POST", "/api/auth/login", { body: { email, password: PW } })).cookie;
    }
    assert.equal((await api("PUT", "/api/ai/providers/openrouter", { body: { apiKey: OR_KEY, model: "openai/gpt-4o-mini" }, cookie: cookies.admin })).status, 200);
    assert.equal((await api("PUT", "/api/ai/providers/openai", { body: { apiKey: OA_KEY, model: "gpt-4o" }, cookie: cookies.admin })).status, 200);
  });
  after(async () => {
    await new Promise((resolve) => (server ? server.close(resolve) : resolve()));
    await pool?.end();
    await admin?.query(`DROP DATABASE IF EXISTS ${dbName} WITH (FORCE)`);
    await admin?.end();
  });
  beforeEach(async () => {
    outbound = [];
    upstream = { status: 200 };
    await models("openrouter", "admin", "?refresh=1"); // deja la caché fresca y conocida
    outbound = [];
  });

  test("solo admin y dueño; sin sesión 401; proveedor desconocido 404; sin conectar 409", async () => {
    assert.equal((await api("GET", "/api/ai/providers/openrouter/models")).status, 401);
    assert.equal((await models("openrouter", "viewer")).status, 403);
    assert.equal((await models("openrouter", "operator")).status, 403);
    assert.equal((await models("openrouter", "owner")).status, 200);
    assert.equal((await models("openrouter", "admin")).status, 200);
    assert.equal((await models("inventado")).status, 404);
    const sin = await models("gemini");
    assert.equal(sin.status, 409);
    assert.equal(sin.json.code, "PROVIDER_NOT_CONFIGURED");
  });
  test("devuelve los modelos con sus características, qué informa el proveedor y el modelo actual", async () => {
    const { json } = await models("openrouter");
    assert.equal(json.provider, "openrouter");
    assert.equal(json.label, "OpenRouter");
    assert.equal(json.current, "openai/gpt-4o-mini");
    assert.equal(json.total, 5);
    assert.ok(json.fields.includes("price"));
    assert.ok(json.note.length > 10);
    const m = json.models.find((x) => x.id === "openai/gpt-4o-mini");
    assert.deepEqual([m.contextTokens, m.inputPerMillion, m.outputPerMillion], [128000, 0.15, 0.6]);
  });
  test("un proveedor que casi no informa nada lo dice claro", async () => {
    const { json } = await models("openai");
    assert.deepEqual(json.fields, ["owner", "created"]);
    assert.match(json.note, /solo informa el nombre/);
    assert.equal(json.models.find((m) => m.id === "gpt-4o").contextTokens, null);
  });
  test("la clave nunca aparece en la respuesta ni viaja a OpenRouter", async () => {
    const r = await models("openrouter", "admin", "?refresh=1");
    assert.equal(r.raw.includes(OR_KEY), false);
    assert.equal(JSON.stringify(outbound).includes(OR_KEY), false);
    const o = await models("openai", "admin", "?refresh=1");
    assert.equal(o.raw.includes(OA_KEY), false);
    assert.equal(outbound.at(-1).headers.authorization, `Bearer ${OA_KEY}`, "a OpenAI sí se le manda su propia clave, desde el servidor");
  });
  test("la segunda consulta sale de la caché y ?refresh=1 vuelve a pedirla", async () => {
    const first = await models("openrouter");
    assert.equal(first.json.cached, true, "ya estaba fresca por el beforeEach");
    assert.equal(outbound.length, 0);
    const forced = await models("openrouter", "admin", "?refresh=1");
    assert.equal(forced.json.cached, false);
    assert.equal(outbound.length, 1);
  });
  test("cambiar o quitar la clave invalida la caché", async () => {
    assert.equal((await models("openrouter")).json.cached, true);
    await api("PUT", "/api/ai/providers/openrouter", { body: { apiKey: `${OR_KEY}-nueva` }, cookie: cookies.admin });
    outbound = [];
    const after = await models("openrouter");
    assert.equal(after.json.cached, false);
    assert.equal(outbound.length, 1);
  });
  test("si el proveedor falla responde 502 con un mensaje claro y sin la clave", async () => {
    upstream = { status: 401 };
    const r = await models("openai", "admin", "?refresh=1");
    assert.equal(r.status, 502);
    assert.equal(r.json.code, "PROVIDER_ERROR");
    assert.match(r.json.message, /clave no es válida/);
    assert.equal(r.raw.includes(OA_KEY), false);
  });
});
