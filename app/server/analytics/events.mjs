import { HttpError } from "../auth/http.mjs";

export const EVENT_TYPES = ["view", "product_click", "add_to_cart", "begin_checkout", "checkout_data", "purchase"];
export const OUTCOMES = ["approved", "pending", "declined", "expired"];
export const MAX_BATCH = 25;
export const MAX_VALUE_COP = 1_000_000_000;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SESSION_RE = /^[A-Za-z0-9._-]{8,80}$/;
const ID_RE = /^[A-Za-z0-9_-]{1,80}$/;
const SLUG_RE = /^[a-z0-9][a-z0-9-]{1,62}$/;
const PAST_MS = 24 * 60 * 60 * 1000;
const FUTURE_MS = 5 * 60 * 1000;

function text(value, max, label, index) {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string") throw new HttpError(400, "VALIDATION_ERROR", `Evento ${index + 1}: ${label} debe ser texto.`);
  const v = value.trim();
  if (v.length > max) throw new HttpError(400, "VALIDATION_ERROR", `Evento ${index + 1}: ${label} supera ${max} caracteres.`);
  return v || null;
}

function idField(value, max, label, index) {
  const v = text(value, max, label, index);
  if (v !== null && !ID_RE.test(v)) throw new HttpError(400, "VALIDATION_ERROR", `Evento ${index + 1}: ${label} no es válido.`);
  return v;
}

/**
 * Valida el lote que envía el navegador. Si un evento no es válido se rechaza todo el lote con un mensaje claro.
 * Los campos desconocidos (por ejemplo nombre o teléfono) se ignoran y nunca se guardan.
 * La hora del navegador solo se acepta si está entre 24 h atrás y 5 min adelante; si no, se usa la del servidor.
 * @returns {{ slug: string, events: Array<object> }}
 */
export function normalizeBatch(body, now = new Date()) {
  const slug = typeof body?.store === "string" ? body.store.trim() : "";
  if (!SLUG_RE.test(slug)) throw new HttpError(400, "VALIDATION_ERROR", "Falta la tienda (store) o no es válida.");
  if (!Array.isArray(body.events) || body.events.length === 0) throw new HttpError(400, "VALIDATION_ERROR", "events debe ser una lista con al menos un evento.");
  if (body.events.length > MAX_BATCH) throw new HttpError(400, "VALIDATION_ERROR", `Máximo ${MAX_BATCH} eventos por envío.`);
  const events = body.events.map((raw, i) => {
    if (raw === null || typeof raw !== "object" || Array.isArray(raw)) throw new HttpError(400, "VALIDATION_ERROR", `Evento ${i + 1}: formato no válido.`);
    if (typeof raw.id !== "string" || !UUID_RE.test(raw.id)) throw new HttpError(400, "VALIDATION_ERROR", `Evento ${i + 1}: id debe ser un UUID.`);
    if (typeof raw.sid !== "string" || !SESSION_RE.test(raw.sid)) throw new HttpError(400, "VALIDATION_ERROR", `Evento ${i + 1}: sid no es válido.`);
    if (!EVENT_TYPES.includes(raw.type)) throw new HttpError(400, "VALIDATION_ERROR", `Evento ${i + 1}: type debe ser uno de: ${EVENT_TYPES.join(", ")}.`);
    let valueCop = null;
    if (raw.valueCOP !== undefined && raw.valueCOP !== null) {
      if (!Number.isSafeInteger(raw.valueCOP) || raw.valueCOP < 0 || raw.valueCOP > MAX_VALUE_COP) {
        throw new HttpError(400, "VALIDATION_ERROR", `Evento ${i + 1}: valueCOP debe ser un entero entre 0 y ${MAX_VALUE_COP}.`);
      }
      valueCop = raw.valueCOP;
    }
    if (raw.outcome !== undefined && raw.outcome !== null && !OUTCOMES.includes(raw.outcome)) {
      throw new HttpError(400, "VALIDATION_ERROR", `Evento ${i + 1}: outcome debe ser uno de: ${OUTCOMES.join(", ")}.`);
    }
    let occurredAt = now;
    if (typeof raw.ts === "string") {
      const t = Date.parse(raw.ts);
      if (Number.isFinite(t) && t >= now.getTime() - PAST_MS && t <= now.getTime() + FUTURE_MS) occurredAt = new Date(t);
    }
    return {
      eventId: raw.id.toLowerCase(),
      sessionId: raw.sid,
      type: raw.type,
      broadcast: text(raw.broadcast, 80, "broadcast", i),
      productId: idField(raw.productId, 80, "productId", i),
      productSku: idField(raw.productSku, 40, "productSku", i),
      utm: text(raw.utm, 60, "utm", i),
      valueCop,
      items: text(raw.items, 160, "items", i),
      orderRef: idField(raw.orderRef, 40, "orderRef", i),
      outcome: raw.outcome ?? null,
      occurredAt,
    };
  });
  return { slug, events };
}

/** Busca la tienda por su identificador público. Devuelve null si no existe. */
export async function findStore(db, slug) {
  const { rows } = await db.query("SELECT id, is_demo FROM stores WHERE slug = $1", [slug]);
  return rows[0] ? { id: rows[0].id, isDemo: rows[0].is_demo } : null;
}

/**
 * Guarda los eventos de una tienda. `is_demo` lo decide la tienda, nunca el navegador.
 * Un evento repetido (mismo `event_id`) se cuenta como duplicado y no se vuelve a guardar.
 */
export async function insertEvents(db, store, events) {
  const cols = 14;
  const params = [];
  const rows = events.map((e, i) => {
    const o = i * cols;
    params.push(store.id, e.eventId, e.sessionId, e.type, e.broadcast, e.productId, e.productSku, e.utm, e.valueCop, e.items, e.orderRef, e.outcome, store.isDemo, e.occurredAt);
    return `($${o + 1}, $${o + 2}, $${o + 3}, $${o + 4}, $${o + 5}, $${o + 6}, $${o + 7}, $${o + 8}, $${o + 9}, $${o + 10}, $${o + 11}, $${o + 12}, $${o + 13}, $${o + 14})`;
  });
  const { rowCount } = await db.query(
    `INSERT INTO analytics_events (store_id, event_id, session_id, type, broadcast, product_id, product_sku, utm, value_cop, items, order_ref, outcome, is_demo, occurred_at)
     VALUES ${rows.join(", ")}
     ON CONFLICT (store_id, event_id) DO NOTHING`,
    params,
  );
  return { accepted: rowCount ?? 0, duplicated: events.length - (rowCount ?? 0) };
}
