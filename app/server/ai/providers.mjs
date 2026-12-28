// Proveedores de modelos de IA: definición, forma de la petición y lectura de la respuesta.
// Tres familias de API: OpenAI-compatible (OpenRouter, NVIDIA, ChatGPT, Meta), Anthropic (Claude) y Gemini.
// Los endpoints son fijos (no los escribe el usuario), así la clave nunca se envía a un servidor desconocido.

export const PROVIDERS = Object.freeze({
  openrouter: {
    label: "OpenRouter",
    family: "openai",
    baseUrl: "https://openrouter.ai/api/v1",
    defaultModel: "openai/gpt-4o-mini",
    help: "Una sola clave para muchos modelos. Escribe el nombre del modelo como aparece en openrouter.ai.",
  },
  nvidia: {
    label: "NVIDIA",
    family: "openai",
    baseUrl: "https://integrate.api.nvidia.com/v1",
    defaultModel: "meta/llama-3.1-70b-instruct",
    help: "Modelos alojados por NVIDIA (NIM), con API compatible con OpenAI.",
  },
  openai: {
    label: "ChatGPT (OpenAI)",
    family: "openai",
    baseUrl: "https://api.openai.com/v1",
    defaultModel: "gpt-4o-mini",
    help: "Clave de la plataforma de OpenAI (no la suscripción de ChatGPT).",
  },
  anthropic: {
    label: "Claude (Anthropic)",
    family: "anthropic",
    baseUrl: "https://api.anthropic.com/v1",
    defaultModel: "claude-3-5-haiku-latest",
    help: "Clave de la consola de Anthropic.",
  },
  gemini: {
    label: "Gemini (Google)",
    family: "gemini",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta",
    defaultModel: "gemini-1.5-flash",
    help: "Clave de Google AI Studio.",
  },
  meta: {
    label: "Meta (Llama API)",
    family: "openai",
    baseUrl: "https://api.llama.com/v1",
    defaultModel: "Llama-3.3-70B-Instruct",
    help: "Clave de la Llama API de Meta. Confirma el nombre del modelo en su documentación.",
  },
});

export const ANTHROPIC_VERSION = "2023-06-01";
export const PROVIDER_IDS = Object.freeze(Object.keys(PROVIDERS));

/** Arma la petición HTTP para el proveedor. Sin red: solo describe qué se enviaría. */
export function buildRequest(providerId, { apiKey, model, system, user, maxTokens = 2000 }) {
  const p = PROVIDERS[providerId];
  if (!p) throw new Error(`proveedor desconocido: ${providerId}`);
  if (p.family === "openai") {
    return {
      url: `${p.baseUrl}/chat/completions`,
      headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
      body: {
        model,
        max_tokens: maxTokens,
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
      },
    };
  }
  if (p.family === "anthropic") {
    return {
      url: `${p.baseUrl}/messages`,
      headers: { "content-type": "application/json", "x-api-key": apiKey, "anthropic-version": ANTHROPIC_VERSION },
      body: { model, max_tokens: maxTokens, system, messages: [{ role: "user", content: user }] },
    };
  }
  return {
    url: `${p.baseUrl}/models/${encodeURIComponent(model)}:generateContent`,
    headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
    body: {
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: "user", parts: [{ text: user }] }],
      generationConfig: { maxOutputTokens: maxTokens },
    },
  };
}

/**
 * Saca de la respuesta los tokens que el proveedor dice haber contado.
 * Devuelve null si no los informa (entonces el servidor los estima).
 */
export function readUsage(providerId, data) {
  const family = PROVIDERS[providerId]?.family;
  const n = (v) => (Number.isFinite(v) && v >= 0 ? Math.round(v) : null);
  let input = null;
  let output = null;
  if (family === "openai") {
    input = n(data?.usage?.prompt_tokens);
    output = n(data?.usage?.completion_tokens);
  } else if (family === "anthropic") {
    input = n(data?.usage?.input_tokens);
    output = n(data?.usage?.output_tokens);
  } else if (family === "gemini") {
    input = n(data?.usageMetadata?.promptTokenCount);
    output = n(data?.usageMetadata?.candidatesTokenCount);
  }
  if (input === null && output === null) return null;
  return { inputTokens: input ?? 0, outputTokens: output ?? 0 };
}
/** Saca el texto de la respuesta según la familia. Lanza si no hay texto. */
export function readText(providerId, data) {
  const family = PROVIDERS[providerId]?.family;
  let text = "";
  if (family === "openai") text = data?.choices?.[0]?.message?.content ?? "";
  else if (family === "anthropic") text = (Array.isArray(data?.content) ? data.content : []).filter((b) => b?.type === "text").map((b) => b.text).join("");
  else if (family === "gemini") text = (data?.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? "").join("");
  text = String(text).trim();
  if (!text) throw new Error("respuesta vacía");
  return text;
}

/** Quita cualquier rastro de la clave de un mensaje antes de mostrarlo. */
export function scrub(message, apiKey) {
  let out = String(message ?? "").slice(0, 300);
  if (apiKey) out = out.split(apiKey).join("••••");
  return out;
}

/**
 * Llama al proveedor. Lanza Error con un mensaje seguro (sin la clave) si falla.
 * `fetchImpl` se inyecta para poder probarlo sin red.
 */
export async function callProvider(providerId, opts, fetchImpl = fetch) {
  return (await callProviderDetailed(providerId, opts, fetchImpl)).text;
}
/** Igual que callProvider, pero además devuelve los tokens usados (`usage`, o null si el proveedor no los informa). */
export async function callProviderDetailed(providerId, opts, fetchImpl = fetch) {
  const req = buildRequest(providerId, opts);
  let res;
  try {
    res = await fetchImpl(req.url, { method: "POST", headers: req.headers, body: JSON.stringify(req.body), signal: AbortSignal.timeout(30_000) });
  } catch (err) {
    throw new Error(scrub(`no se pudo conectar con ${PROVIDERS[providerId].label} (${err.name === "TimeoutError" ? "tiempo agotado" : "sin conexión"})`, opts.apiKey));
  }
  if (!res.ok) {
    const hint = res.status === 401 || res.status === 403 ? "la clave no es válida o no tiene permiso" : res.status === 429 ? "se alcanzó el límite de uso" : `error ${res.status}`;
    throw new Error(scrub(`${PROVIDERS[providerId].label}: ${hint}`, opts.apiKey));
  }
  const data = await res.json().catch(() => null);
  try {
    return { text: readText(providerId, data), usage: readUsage(providerId, data) };
  } catch {
    throw new Error(`${PROVIDERS[providerId].label}: la respuesta no tiene texto utilizable`);
  }
}
