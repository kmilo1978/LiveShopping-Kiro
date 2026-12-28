// Registro de eventos de la sala pública (visitas, clics, carrito, checkout y compra) para el Inicio y los carritos abandonados.
// Cada evento se guarda en `localStorage` de este navegador (el Inicio aún lee de ahí) y además se envía al servidor
// (`POST /api/public/events`, Módulo 17). Cuando el Inicio lea del servidor, el almacenamiento local se retira.
import type { AnalyticsEvent, EventType } from "./analytics";
import { PUBLIC_SLUG } from "./productsApi";
export const EVENTS_KEY = "mi_tienda_events_v1";
const MAX_EVENTS = 3000;
const SID_KEY = "ls_sid";
const UTM_KEY = "ls_utm";
const SAFE = /[^a-z0-9._-]/g;
function randomId(): string {
  try {
    return crypto.randomUUID();
  } catch {
    // Sin crypto.randomUUID (contexto no seguro): UUID v4 con Math.random. Basta para no duplicar eventos.
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
      const r = Math.floor(Math.random() * 16);
      return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
    });
  }
}
/** Identificador anónimo de la visita (dura mientras la pestaña esté abierta). */
export function sessionId(): string {
  try {
    let sid = sessionStorage.getItem(SID_KEY);
    if (!sid) {
      sid = randomId();
      sessionStorage.setItem(SID_KEY, sid);
    }
    return sid;
  } catch {
    return "sin-sesion";
  }
}
const clean = (v: string | null) => (v ?? "").toLowerCase().trim().replace(SAFE, "").slice(0, 30);
/** Lee utm_source / utm_medium del enlace; la primera fuente de la visita se conserva. Sin UTM devuelve "". */
export function captureUtm(search: string = typeof location === "undefined" ? "" : location.search): string {
  try {
    const stored = sessionStorage.getItem(UTM_KEY);
    if (stored !== null) return stored;
    const p = new URLSearchParams(search);
    const source = clean(p.get("utm_source"));
    const medium = clean(p.get("utm_medium"));
    const value = source ? `${source} / ${medium || "directo"}` : "";
    sessionStorage.setItem(UTM_KEY, value);
    return value;
  } catch {
    return "";
  }
}
export function loadEvents(): AnalyticsEvent[] {
  try {
    const list = JSON.parse(localStorage.getItem(EVENTS_KEY) || "[]");
    return Array.isArray(list) ? (list as AnalyticsEvent[]).filter((e) => e && typeof e.ts === "string" && typeof e.sid === "string") : [];
  } catch {
    return [];
  }
}
export type NewEvent = { type: EventType } & Partial<Omit<AnalyticsEvent, "ts" | "sid" | "type" | "id">>;

// --- Envío al servidor (POST /api/public/events) ---
// Los eventos se envían en lotes y en segundo plano. Un fallo de red nunca debe afectar la compra: se reintenta y,
// si el servidor rechaza el lote de forma definitiva (error 4xx distinto de 429), se descarta.
// Nombre y teléfono del comprador NO se envían.
const SEND_URL = "/api/public/events";
const FLUSH_MS = 2500;
const MAX_BATCH = 25;
const MAX_PENDING = 200;
let pending: AnalyticsEvent[] = [];
let flushTimer: number | undefined;
let sending = false;
let listening = false;

function toPayload(e: AnalyticsEvent) {
  return {
    id: e.id,
    sid: e.sid,
    type: e.type,
    ts: e.ts,
    broadcast: e.broadcast,
    productId: e.productId,
    productSku: e.productSku,
    utm: e.utm,
    valueCOP: e.valueCOP,
    items: e.items,
    orderRef: e.orderRef,
    outcome: e.outcome,
  };
}

async function flush(): Promise<void> {
  flushTimer = undefined;
  if (sending || pending.length === 0) return;
  sending = true;
  const batch = pending.slice(0, MAX_BATCH);
  try {
    const res = await fetch(SEND_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ store: PUBLIC_SLUG, events: batch.map(toPayload) }),
      keepalive: true,
    });
    if (res.ok || (res.status >= 400 && res.status < 500 && res.status !== 429)) pending = pending.slice(batch.length);
  } catch {
    /* sin conexión: queda en la cola para el siguiente intento */
  } finally {
    sending = false;
    if (pending.length > 0) schedule();
  }
}

function schedule(): void {
  if (flushTimer !== undefined || typeof window === "undefined") return;
  flushTimer = window.setTimeout(() => void flush(), FLUSH_MS);
}

function listenForExit(): void {
  if (listening || typeof document === "undefined") return;
  listening = true;
  // Al cerrar o cambiar de pestaña se envía lo que quede, sin esperar al temporizador.
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") void flush();
  });
}

function enqueue(e: AnalyticsEvent): void {
  pending.push(e);
  if (pending.length > MAX_PENDING) pending = pending.slice(-MAX_PENDING);
  listenForExit();
  schedule();
}

/** Guarda un evento. Un fallo de almacenamiento o de red jamás debe romper la compra. */
export function recordEvent(e: NewEvent): void {
  try {
    const utm = captureUtm();
    const next: AnalyticsEvent = { ...e, id: randomId(), sid: sessionId(), ts: new Date().toISOString(), ...(utm ? { utm } : {}) };
    try {
      const list = loadEvents();
      list.push(next);
      localStorage.setItem(EVENTS_KEY, JSON.stringify(list.slice(-MAX_EVENTS)));
    } catch {
      /* sin espacio o almacenamiento bloqueado: igual se intenta enviar al servidor */
    }
    enqueue(next);
  } catch {
    /* nunca romper la compra */
  }
}
/** Una vez por visita y por clave (p. ej. una sola "view" por transmisión). */
export function recordOnce(key: string, e: NewEvent): void {
  try {
    const flag = `ls_once_${key}`;
    if (sessionStorage.getItem(flag)) return;
    sessionStorage.setItem(flag, "1");
  } catch {
    /* si no hay sessionStorage, se registra igual */
  }
  recordEvent(e);
}
