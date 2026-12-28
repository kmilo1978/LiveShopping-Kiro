import { HttpError, clientIp, readJson, sendJson } from "../auth/http.mjs";
import { createRateLimiter } from "../auth/rateLimit.mjs";
import { findStore, insertEvents, normalizeBatch } from "./events.mjs";

const INGEST_PATH = "/api/public/events";

/**
 * Analítica (Módulo 17, primera parte). Ruta:
 *   POST /api/public/events   sin sesión: la sala pública envía sus eventos en lotes.
 *     Cuerpo: { store: "<slug>", events: [{ id, sid, type, ts?, broadcast?, productId?, productSku?, utm?, valueCOP?, items?, orderRef?, outcome? }] }
 *     Respuesta 202: { accepted, duplicated }
 *
 * El endpoint es público: limita el tamaño del cuerpo y la frecuencia por IP, y no guarda datos personales.
 *
 * @param {object} options
 * @param {() => object} options.pool
 * @param {{ max?: number, windowMs?: number }} [options.rateLimit]  Envíos por IP y ventana. Por defecto 120 por minuto.
 */
export function createAnalyticsApi({ pool, rateLimit = {} }) {
  const db = () => (typeof pool === "function" ? pool() : pool);
  const limiter = createRateLimiter({ max: rateLimit.max ?? 120, windowMs: rateLimit.windowMs ?? 60_000 });

  async function handle(req, res, url) {
    if (url.pathname !== INGEST_PATH) return false;
    try {
      if (req.method !== "POST") throw new HttpError(405, "METHOD_NOT_ALLOWED", "Método no permitido.", { Allow: "POST" });
      const key = clientIp(req);
      const limit = limiter.check(key);
      if (limit.blocked) {
        throw new HttpError(429, "RATE_LIMITED", "Demasiados envíos. Intenta de nuevo en un momento.", { "Retry-After": String(limit.retryAfterSeconds) });
      }
      limiter.fail(key); // cuenta cada envío, no solo los fallidos
      const body = await readJson(req, 32 * 1024);
      const { slug, events } = normalizeBatch(body);
      const store = await findStore(db(), slug);
      if (!store) throw new HttpError(404, "STORE_NOT_FOUND", "Tienda no encontrada.");
      sendJson(res, 202, await insertEvents(db(), store, events));
    } catch (err) {
      if (err instanceof HttpError) {
        sendJson(res, err.status, { code: err.code, message: err.message }, err.headers);
      } else {
        console.error(`[analytics] ${err?.message ?? err}`);
        sendJson(res, 500, { code: "INTERNAL_ERROR", message: "No se pudo guardar el evento." });
      }
    }
    return true;
  }

  return { handle };
}
