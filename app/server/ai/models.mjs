// Catálogo de modelos de cada proveedor: pide su lista oficial y la convierte a una forma común.
// Cada proveedor informa cosas distintas. Lo que no informa queda en null (desconocido), nunca se inventa ni se rellena con 0 o false.
import { ANTHROPIC_VERSION, PROVIDERS, scrub } from "./providers.mjs";

const MAX_MODELS = 1500;
const MAX_BYTES = 8 * 1024 * 1024;
const MAX_PAGES = 5;
const TIMEOUT_MS = 20_000;

/** Qué características informa cada proveedor y una nota para mostrar junto a la lista. */
export const MODEL_INFO = Object.freeze({
  openrouter: { fields: ["context", "maxOutput", "price", "modalities", "tools", "structured", "created"], note: "OpenRouter informa contexto, salida máxima, modalidades y precios (dólares por millón de tokens)." },
  anthropic: { fields: ["context", "maxOutput", "thinking", "structured", "created"], note: "Anthropic informa contexto, salida máxima y algunas capacidades. No informa precios: consúltalos en su sitio." },
  gemini: { fields: ["context", "maxOutput", "thinking", "description"], note: "Google informa contexto y salida máxima. No informa precios: consúltalos en su sitio." },
  openai: { fields: ["owner", "created"], note: "OpenAI solo informa el nombre, el autor y la fecha. Contexto y precios se consultan en su documentación." },
  nvidia: { fields: ["owner"], note: "NVIDIA solo informa el nombre y el autor de cada modelo. Contexto y precios se consultan en build.nvidia.com." },
  meta: { fields: ["owner"], note: "Meta informa lo básico de cada modelo y su lista puede cambiar. Confirma contexto y precios en su documentación." },
});

/**
 * Regla aproximada para separar los modelos de chat de los de embeddings, voz, imágenes o moderación.
 * Compara palabra por palabra (no texto suelto), para que "sparse" no cuente como "parse" ni "eclipse" como "clip".
 */
const NON_CHAT_CONTAINS = ["embed", "rerank", "retriev", "moderation", "guard", "whisper", "transcribe"];
const NON_CHAT_WORDS = new Set(["tts", "stt", "asr", "clip", "nvclip", "parse", "veo", "image", "images", "imagen", "audio", "realtime", "speech", "flux", "sdxl", "diffusion", "safety", "translate", "reward", "aqa", "dalle"]);
export function isNonChat(id) {
  const lower = String(id).toLowerCase().replace("dall-e", "dalle");
  if (NON_CHAT_CONTAINS.some((w) => lower.includes(w))) return true;
  return lower.split(/[^a-z0-9]+/).some((w) => NON_CHAT_WORDS.has(w));
}
const OPENAI_CHAT = /^(gpt|o\d|chatgpt)/i;

const text = (v, max) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);
const count = (v) => {
  const n = typeof v === "string" && v.trim() === "" ? NaN : Number(v);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
};
/** Precio por token (texto o número) → dólares por millón de tokens. Negativo o ausente = variable o desconocido (null). */
const perMillion = (v) => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 1e6 * 1e4) / 1e4 : null;
};
const isoFromUnix = (v) => {
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) return null;
  const d = new Date(n * 1000);
  return Number.isNaN(d.getTime()) || d.getFullYear() < 2015 ? null : d.toISOString().slice(0, 10);
};
const isoFromDate = (v) => {
  const d = typeof v === "string" ? new Date(v) : null;
  return d && !Number.isNaN(d.getTime()) && d.getFullYear() >= 2015 ? d.toISOString().slice(0, 10) : null;
};
const list = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === "string").slice(0, 8) : []);

function base(id) {
  return { id, name: id, description: null, owner: null, contextTokens: null, maxOutputTokens: null, inputPerMillion: null, outputPerMillion: null, free: null, inputs: [], outputs: [], tools: null, structured: null, thinking: null, created: null, knowledgeCutoff: null, deprecated: false, chat: true };
}

export function parseOpenRouter(data, now = new Date()) {
  const items = Array.isArray(data?.data) ? data.data : [];
  const out = [];
  for (const m of items) {
    const id = text(m?.id, 120);
    if (!id) continue;
    if (typeof m.expiration_date === "string" && new Date(m.expiration_date) < now) continue;
    const inP = perMillion(m.pricing?.prompt);
    const outP = perMillion(m.pricing?.completion);
    const params = Array.isArray(m.supported_parameters) ? m.supported_parameters : null;
    const outputs = list(m.architecture?.output_modalities);
    out.push({
      ...base(id),
      name: text(m.name, 120) ?? id,
      description: text(m.description, 280),
      owner: id.includes("/") ? id.split("/")[0] : null,
      contextTokens: count(m.context_length ?? m.top_provider?.context_length),
      maxOutputTokens: count(m.top_provider?.max_completion_tokens),
      inputPerMillion: inP,
      outputPerMillion: outP,
      free: inP !== null && outP !== null ? inP === 0 && outP === 0 : null,
      inputs: list(m.architecture?.input_modalities),
      outputs,
      tools: params ? params.includes("tools") : null,
      structured: params ? params.includes("structured_outputs") || params.includes("response_format") : null,
      created: isoFromUnix(m.created),
      knowledgeCutoff: text(m.knowledge_cutoff, 20),
      chat: outputs.length === 0 ? !isNonChat(id) : outputs.includes("text") && !isNonChat(id),
    });
  }
  return out;
}

/** Lista compatible con OpenAI (OpenAI, NVIDIA, Meta): solo informa id, autor y fecha; algunos servidores agregan el contexto. */
export function parseOpenAiList(data, providerId) {
  const items = Array.isArray(data?.data) ? data.data : [];
  const out = [];
  for (const m of items) {
    const id = text(m?.id, 120);
    if (!id) continue;
    const chat = !isNonChat(id) && (providerId !== "openai" || OPENAI_CHAT.test(id));
    out.push({
      ...base(id),
      owner: text(m.owned_by, 60),
      contextTokens: count(m.context_length ?? m.max_model_len ?? m.context_window),
      created: providerId === "nvidia" ? null : isoFromUnix(m.created), // NVIDIA devuelve fechas sin sentido
      deprecated: typeof m.shutdown_date === "string" && m.shutdown_date.length > 0,
      chat,
    });
  }
  return out;
}

export function parseAnthropic(data) {
  const items = Array.isArray(data?.data) ? data.data : [];
  const out = [];
  for (const m of items) {
    const id = text(m?.id, 120);
    if (!id || m.lifecycle === "retired") continue;
    const caps = m.capabilities && typeof m.capabilities === "object" ? m.capabilities : null;
    const flag = (v) => (typeof v?.supported === "boolean" ? v.supported : null);
    out.push({
      ...base(id),
      name: text(m.display_name, 120) ?? id,
      owner: "anthropic",
      contextTokens: count(m.max_input_tokens),
      maxOutputTokens: count(m.max_tokens),
      thinking: caps ? flag(caps.thinking) : null,
      structured: caps ? flag(caps.structured_outputs) : null,
      created: isoFromDate(m.created_at),
      deprecated: m.lifecycle === "deprecated",
    });
  }
  return out;
}

export function parseGemini(data) {
  const items = Array.isArray(data?.models) ? data.models : [];
  const out = [];
  for (const m of items) {
    const methods = Array.isArray(m?.supportedGenerationMethods) ? m.supportedGenerationMethods : [];
    if (!methods.includes("generateContent")) continue;
    const id = text(typeof m.name === "string" ? m.name.replace(/^models\//, "") : null, 120);
    if (!id) continue;
    out.push({
      ...base(id),
      name: text(m.displayName, 120) ?? id,
      description: text(m.description, 280),
      owner: "google",
      contextTokens: count(m.inputTokenLimit),
      maxOutputTokens: count(m.outputTokenLimit),
      thinking: typeof m.thinking === "boolean" ? m.thinking : null,
      chat: !isNonChat(id),
    });
  }
  return out;
}

/** Primero los de chat, luego los más nuevos, luego por nombre. */
export function sortModels(models) {
  return [...models].sort((a, b) => Number(b.chat) - Number(a.chat) || (b.created ?? "").localeCompare(a.created ?? "") || a.name.localeCompare(b.name));
}

const FRIENDLY = (providerId, status) => {
  const label = PROVIDERS[providerId].label;
  if (status === 401 || status === 403) return `${label}: la clave no es válida o no tiene permiso para listar modelos`;
  if (status === 429) return `${label}: se alcanzó el límite de uso, intenta en un momento`;
  return `${label}: error ${status} al pedir la lista de modelos`;
};

async function getJson(providerId, url, headers, apiKey, fetchImpl) {
  const label = PROVIDERS[providerId].label;
  let res;
  try {
    res = await fetchImpl(url, { method: "GET", headers, signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch (err) {
    throw new Error(scrub(`no se pudo conectar con ${label} (${err?.name === "TimeoutError" ? "tiempo agotado" : "sin conexión"})`, apiKey));
  }
  if (!res.ok) throw new Error(scrub(FRIENDLY(providerId, res.status), apiKey));
  if (Number(res.headers?.get?.("content-length")) > MAX_BYTES) throw new Error(`${label}: la lista de modelos es demasiado grande`);
  const raw = await res.text();
  if (raw.length > MAX_BYTES) throw new Error(`${label}: la lista de modelos es demasiado grande`);
  try {
    return JSON.parse(raw);
  } catch {
    throw new Error(`${label}: la lista de modelos no tiene un formato válido`);
  }
}

/**
 * Pide la lista de modelos al proveedor. Lanza Error con un mensaje seguro (sin la clave).
 * @returns {Promise<{ models: object[], total: number, truncated: boolean, fields: string[], note: string }>}
 */
export async function listModels(providerId, apiKey, fetchImpl = fetch) {
  const p = PROVIDERS[providerId];
  if (!p) throw new Error(`proveedor desconocido: ${providerId}`);
  const bearer = { authorization: `Bearer ${apiKey}`, accept: "application/json" };
  let models = [];
  if (providerId === "openrouter") {
    // La lista de OpenRouter es pública: no hace falta enviar la clave.
    models = parseOpenRouter(await getJson(providerId, `${p.baseUrl}/models`, { accept: "application/json" }, apiKey, fetchImpl));
  } else if (p.family === "openai") {
    models = parseOpenAiList(await getJson(providerId, `${p.baseUrl}/models`, bearer, apiKey, fetchImpl), providerId);
  } else if (p.family === "anthropic") {
    const headers = { "x-api-key": apiKey, "anthropic-version": ANTHROPIC_VERSION, accept: "application/json" };
    let after = null;
    for (let page = 0; page < MAX_PAGES; page += 1) {
      const url = `${p.baseUrl}/models?limit=1000${after ? `&after_id=${encodeURIComponent(after)}` : ""}`;
      const data = await getJson(providerId, url, headers, apiKey, fetchImpl);
      models.push(...parseAnthropic(data));
      if (!data?.has_more || !data?.last_id) break;
      after = data.last_id;
    }
  } else if (p.family === "gemini") {
    const headers = { "x-goog-api-key": apiKey, accept: "application/json" };
    let token = null;
    for (let page = 0; page < MAX_PAGES; page += 1) {
      const url = `${p.baseUrl}/models?pageSize=1000${token ? `&pageToken=${encodeURIComponent(token)}` : ""}`;
      const data = await getJson(providerId, url, headers, apiKey, fetchImpl);
      models.push(...parseGemini(data));
      if (!data?.nextPageToken) break;
      token = data.nextPageToken;
    }
  }
  const seen = new Set();
  models = sortModels(models.filter((m) => (seen.has(m.id) ? false : seen.add(m.id))));
  const info = MODEL_INFO[providerId];
  return { models: models.slice(0, MAX_MODELS), total: models.length, truncated: models.length > MAX_MODELS, fields: info.fields, note: info.note };
}
