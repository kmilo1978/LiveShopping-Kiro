// La Guía de inicio escribe en la configuración REAL de la tienda (la misma que usan Configuración, Ofertas y la sala).
// Cada función lee, mezcla y guarda en el mismo lugar que el resto del panel, sin duplicar datos.
import { loadOffers, saveOffers } from "./offers";
import { loadPayments, savePayments } from "./settings";

const LIVE_PREFS_KEY = "mi_tienda_live_prefs_v1";
const EXTRA_SETTINGS_KEY = "mi_tienda_extra_settings_v1";
const CARD_STYLE_KEY = "mi_tienda_product_card_style_v1";

function mergeJson(key: string, patch: Record<string, unknown>, fallback: Record<string, unknown> = {}): void {
  try {
    const current = JSON.parse(localStorage.getItem(key) || "null");
    const base = current && typeof current === "object" && !Array.isArray(current) ? current : fallback;
    localStorage.setItem(key, JSON.stringify({ ...base, ...patch }));
  } catch {
    /* sin espacio o modo privado */
  }
}

/** Preferencias del en vivo: colores, envíos, comentarios, banners, productos del evento... */
export function patchLivePrefs(patch: Record<string, unknown>): void {
  mergeJson(LIVE_PREFS_KEY, patch, { showComments: true, showReserveTimer: true, reserveMinutes: 15, buyButtonText: "Comprar" });
}

/** Datos de contacto y redes (Configuración → General). */
export function patchExtraSettings(patch: Record<string, unknown>): void {
  mergeJson(EXTRA_SETTINGS_KEY, patch);
}

/** Estilo de la tarjeta de producto y su botón. */
export function patchCardStyle(patch: Record<string, unknown>): void {
  mergeJson(CARD_STYLE_KEY, patch, { bgColor: "#FFFFFF", textColor: "#141414", ctaBg: "#141414", ctaTextColor: "#FFFFFF", ctaLabel: "Comprar", ctaRadius: "8px" });
}

/** Activa o desactiva métodos de pago por su id de Configuración → Pagos. */
export function setPaymentsEnabled(ids: string[], enabled: boolean): void {
  const current = loadPayments();
  const next = { ...current.enabled };
  for (const id of ids) next[id] = enabled;
  savePayments({ ...current, enabled: next });
}

/** Activa o desactiva reglas de Ofertas (upsell, order bump...). */
export function setOffersActive(ids: string[], active: boolean): void {
  saveOffers(loadOffers().map((r) => (ids.includes(r.id) ? { ...r, active } : r)));
}

/** Texto de fecha para el listado de transmisiones, a partir del valor de un `datetime-local`. */
export function eventDateLabel(value: string): string | null {
  if (!value) return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleString("es-CO", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}
