// Registro de eventos de la sala pública (visitas, clics, carrito, checkout y compra) para el Inicio y los carritos abandonados.
// Demo: se guardan en `localStorage` de este navegador. Módulo 17 los enviará a `POST /api/public/events`.
import type { AnalyticsEvent, EventType } from "./analytics";

export const EVENTS_KEY = "mi_tienda_events_v1";
const MAX_EVENTS = 3000;
const SID_KEY = "ls_sid";
const UTM_KEY = "ls_utm";
const SAFE = /[^a-z0-9._-]/g;

function randomId(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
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

export type NewEvent = { type: EventType } & Partial<Omit<AnalyticsEvent, "ts" | "sid" | "type">>;

/** Guarda un evento. Un fallo de almacenamiento jamás debe romper la compra. */
export function recordEvent(e: NewEvent): void {
  try {
    const utm = captureUtm();
    const next: AnalyticsEvent = { ...e, sid: sessionId(), ts: new Date().toISOString(), ...(utm ? { utm } : {}) };
    const list = loadEvents();
    list.push(next);
    localStorage.setItem(EVENTS_KEY, JSON.stringify(list.slice(-MAX_EVENTS)));
  } catch {
    /* sin espacio o almacenamiento bloqueado */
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
