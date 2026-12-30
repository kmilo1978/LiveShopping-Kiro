// Sincroniza Configuración con el servidor (Módulo 3).
// El panel y la sala pública siguen leyendo `localStorage` como antes; este módulo lo mantiene igual al servidor:
//  - al abrir el panel: baja la configuración del servidor (o sube la de este navegador si el servidor está vacío);
//  - al cambiar algo: sube solo las secciones que cambiaron, 0,8 s después del último cambio;
//  - en la sala pública: baja la versión pública (sin NIT, correo ni razón social).
// Las claves y credenciales NUNCA pasan por aquí (Módulo 13).
import { useSyncExternalStore } from "react";
import { CHECKOUT_FLOW_KEY, LETY_URL_KEY, PAYMENTS_KEY, POLICIES_KEY, POLICY_TITLES } from "./settings";
import { TRACKING_KEY } from "./tracking";
import { OFFERS_STORAGE_KEY } from "./offers";

export const EXTRA_KEY = "mi_tienda_extra_settings_v1";
export const LIVE_KEY = "mi_tienda_live_prefs_v1";
/** Mientras no existan las transmisiones en base de datos (Módulo 5), la sala pública usa la tienda demo. */
export const PUBLIC_STORE_SLUG = "essentials-store";
const DIRTY_KEY = "ls_settings_dirty";
const DEBOUNCE_MS = 800;

export type Section = "general" | "live" | "payments" | "checkout" | "offers" | "coupons" | "tracking" | "policies";
const SECTIONS: Section[] = ["general", "live", "payments", "checkout", "offers", "coupons", "tracking", "policies"];
type Doc = Partial<Record<Section, unknown>>;
/** Los cupones viven dentro del estado de la tienda, junto a productos y transmisiones. */
export const STORE_STATE_KEY = "mi_tienda_live_state_v1";
const WATCHED = new Set([EXTRA_KEY, LIVE_KEY, PAYMENTS_KEY, POLICIES_KEY, TRACKING_KEY, CHECKOUT_FLOW_KEY, LETY_URL_KEY, OFFERS_STORAGE_KEY, STORE_STATE_KEY]);

// ----------------------------------------------------------------- estado visible
export type SyncState = "idle" | "saving" | "saved" | "error" | "offline" | "forbidden";
export interface SyncStatus {
  state: SyncState;
  message: string;
  at: number | null;
  /** Destino al que debe apuntar el CNAME del dominio propio (lo define el servidor). */
  cnameTarget: string | null;
  domain: { domain: string; verified: boolean; sslStatus: string } | null;
}
let status: SyncStatus = { state: "idle", message: "", at: null, cnameTarget: null, domain: null };
const listeners = new Set<() => void>();
function setStatus(patch: Partial<SyncStatus>) {
  status = { ...status, ...patch };
  listeners.forEach((l) => l());
}
export function useSettingsSync(): SyncStatus {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => status,
  );
}

// -------------------------------------------------------------- lectura / escritura local
function readObject(key: string): Record<string, unknown> | null {
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? "null");
    return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}
const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");
const GENERAL_KEYS = ["legalName", "taxId", "whatsapp", "email", "customDomain", "subdomain", "instagram", "tiktok", "facebook", "youtube"] as const;
const int = (v: unknown): number | undefined => (typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.round(v)) : undefined);

/** Ofertas tal como las entiende el servidor. Solo los campos que deciden el precio. */
function buildOffersSection(): unknown[] | undefined {
  let list: unknown;
  try {
    list = JSON.parse(localStorage.getItem(OFFERS_STORAGE_KEY) ?? "null");
  } catch {
    return undefined;
  }
  if (!Array.isArray(list)) return undefined;
  const clean = list
    .filter((o): o is Record<string, unknown> => Boolean(o) && typeof o === "object" && !Array.isArray(o))
    .filter((o) => typeof o.id === "string" && /^[A-Za-z0-9_-]{1,40}$/.test(o.id) && int(o.priceCOP) !== undefined)
    .slice(0, 40)
    .map((o) => {
      const ids = Array.isArray(o.bundleProductIds) ? (o.bundleProductIds as unknown[]).filter((x): x is string => typeof x === "string" && x.length > 0 && x.length <= 80).slice(0, 12) : undefined;
      const type = o.type;
      return {
        id: o.id as string,
        ...(type === "Upsell" || type === "Order bump" || type === "Bundle" || type === "Poscompra" ? { type } : {}),
        name: str(o.name, 120),
        priceCOP: int(o.priceCOP) as number,
        ...(typeof o.productId === "string" && o.productId ? { productId: o.productId.slice(0, 80) } : {}),
        ...(typeof o.fromProductId === "string" && o.fromProductId ? { fromProductId: o.fromProductId.slice(0, 80) } : {}),
        ...(ids && ids.length > 0 ? { bundleProductIds: ids } : {}),
        ...(int(o.discountPct) !== undefined ? { discountPct: Math.min(90, int(o.discountPct) as number) } : {}),
        ...(int(o.compareAtCOP) !== undefined ? { compareAtCOP: int(o.compareAtCOP) as number } : {}),
        active: o.active !== false,
      };
    });
  return clean.length > 0 ? clean : undefined;
}

/**
 * Cupones tal como los entiende el servidor. Reúne los de la tienda (código → porcentaje) con los dos
 * que la sala ofrece de fábrica, para que el servidor cobre lo mismo que ve el comprador.
 * La bajada no se hace: los cupones viven junto a productos y transmisiones, y bajarlos los pisaría.
 */
function buildCouponsSection(live: Record<string, unknown> | null): unknown[] | undefined {
  const state = readObject(STORE_STATE_KEY);
  const own = (state?.coupons ?? null) as Record<string, unknown> | null;
  const out: Array<{ code: string; kind: "percent" | "fixed"; value: number; active: boolean }> = [];
  const add = (code: string, kind: "percent" | "fixed", value: number, active = true) => {
    const clean = code.trim().toUpperCase();
    if (!/^[A-Z0-9_-]{2,40}$/.test(clean) || value < 1) return;
    if (out.some((c) => c.code === clean)) return;
    out.push({ code: clean, kind, value: kind === "percent" ? Math.min(90, Math.round(value)) : Math.round(value), active });
  };
  if (own && typeof own === "object") {
    for (const [code, pct] of Object.entries(own)) if (typeof pct === "number" && Number.isFinite(pct)) add(code, "percent", pct);
  }
  // Los dos que la sala trae escritos en su código (`calcCouponAmount` en BuyerRoomPage).
  add("LIVE10", "percent", 10, live?.live10Enabled !== false);
  add("FIJO5000", "fixed", 5000);
  return out.length > 0 ? out.slice(0, 50) : undefined;
}

/** Arma el documento que entiende el servidor a partir de lo guardado en este navegador. Descarta lo que no encaja. */
export function buildDocument(): Doc {
  const doc: Doc = {};
  const extra = readObject(EXTRA_KEY);
  if (extra) doc.general = Object.fromEntries(GENERAL_KEYS.map((k) => [k, str(extra[k], k === "customDomain" ? 300 : 254)]));
  const live = readObject(LIVE_KEY);
  if (live) {
    const clean: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(live)) {
      if (!/^[A-Za-z][A-Za-z0-9_]{0,59}$/.test(k)) continue;
      if (typeof v === "string") clean[k] = v.slice(0, 1000);
      else if (typeof v === "number" && Number.isFinite(v)) clean[k] = v;
      else if (typeof v === "boolean") clean[k] = v;
      else if (Array.isArray(v) && v.every((x) => typeof x === "string")) clean[k] = (v as string[]).slice(0, 100).map((x) => x.slice(0, 100));
    }
    doc.live = clean;
  }
  const pay = readObject(PAYMENTS_KEY);
  if (pay) {
    const enabled: Record<string, boolean> = {};
    const instructions: Record<string, string> = {};
    for (const [k, v] of Object.entries((pay.enabled as Record<string, unknown>) ?? {})) if (/^[a-z_]{1,30}$/.test(k) && typeof v === "boolean") enabled[k] = v;
    for (const [k, v] of Object.entries((pay.instructions as Record<string, unknown>) ?? {})) if (/^[a-z_]{1,30}$/.test(k) && typeof v === "string") instructions[k] = v.slice(0, 500);
    doc.payments = { enabled, instructions };
  }
  const flow = localStorage.getItem(CHECKOUT_FLOW_KEY);
  const lety = localStorage.getItem(LETY_URL_KEY);
  if (flow !== null || lety !== null) {
    doc.checkout = {
      ...(flow === "bold" || flow === "whatsapp" || flow === "lety" ? { flow } : {}),
      ...(lety !== null ? { letyUrl: lety.slice(0, 500) } : {}),
    };
  }
  // Ofertas y cupones: el servidor los necesita para cobrar un pedido exactamente lo que la sala mostró.
  const offers = buildOffersSection();
  if (offers) doc.offers = offers;
  const coupons = buildCouponsSection(live);
  if (coupons) doc.coupons = coupons;
  const tr = readObject(TRACKING_KEY);
  if (tr) doc.tracking = Object.fromEntries((["ga4Id", "metaPixelId", "tiktokPixelId", "clarityId"] as const).map((k) => [k, str(tr[k], 40)]));
  const pol = readObject(POLICIES_KEY);
  if (pol) doc.policies = Object.fromEntries(POLICY_TITLES.filter((t) => typeof pol[t] === "string").map((t) => [t, str(pol[t], 20000)]));
  return doc;
}

let suspended = false;
function write(key: string, value: unknown) {
  localStorage.setItem(key, typeof value === "string" ? value : JSON.stringify(value));
}

/** Escribe en este navegador lo que dice el servidor. No dispara una subida de vuelta. */
function applyDocument(s: Record<string, unknown> | undefined) {
  if (!s) return;
  suspended = true;
  try {
    const general = s.general as Record<string, unknown> | undefined;
    if (general) write(EXTRA_KEY, { ...(readObject(EXTRA_KEY) ?? {}), ...general });
    if (s.live && typeof s.live === "object") write(LIVE_KEY, s.live);
    if (s.payments && typeof s.payments === "object") write(PAYMENTS_KEY, s.payments);
    const checkout = s.checkout as { flow?: string; letyUrl?: string } | undefined;
    if (checkout) {
      if (checkout.flow) write(CHECKOUT_FLOW_KEY, checkout.flow);
      if (typeof checkout.letyUrl === "string") write(LETY_URL_KEY, checkout.letyUrl);
    }
    // Las ofertas sí se bajan (viven en su propia clave). Los cupones no: comparten clave con
    // productos y transmisiones, y bajarlos pisaría ese estado.
    if (Array.isArray(s.offers) && s.offers.length > 0) write(OFFERS_STORAGE_KEY, s.offers);
    if (s.tracking && typeof s.tracking === "object") write(TRACKING_KEY, { ga4Id: "", metaPixelId: "", tiktokPixelId: "", clarityId: "", ...(s.tracking as object) });
    if (s.policies && typeof s.policies === "object") write(POLICIES_KEY, s.policies);
  } finally {
    suspended = false;
  }
}

// -------------------------------------------------------------- subida
let lastSynced: Partial<Record<Section, string>> = {};
let timer: ReturnType<typeof setTimeout> | null = null;
let pushing = false;
let pushAgain = false;

const markDirty = (on: boolean) => {
  try {
    if (on) localStorage.setItem(DIRTY_KEY, "1");
    else localStorage.removeItem(DIRTY_KEY);
  } catch {
    /* sin almacenamiento */
  }
};
const isDirty = () => {
  try {
    return localStorage.getItem(DIRTY_KEY) === "1";
  } catch {
    return false;
  }
};
const remember = (doc: Doc, sections: Section[]) => {
  for (const s of sections) lastSynced[s] = JSON.stringify(doc[s]);
};
const changedSections = (doc: Doc) => SECTIONS.filter((s) => doc[s] !== undefined && JSON.stringify(doc[s]) !== lastSynced[s]);

async function readError(res: Response): Promise<{ code?: string; message?: string }> {
  try {
    return (await res.json()) as { code?: string; message?: string };
  } catch {
    return {};
  }
}

type PutBody = { domain?: SyncStatus["domain"]; cnameTarget?: string | null };
type PutResult = { ok: true; body: PutBody } | { ok: false; status: number; code?: string; message?: string; network?: boolean };

async function putSettings(sections: Doc, keepalive: boolean): Promise<PutResult> {
  try {
    const res = await fetch("/api/store/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ settings: sections }),
      keepalive,
    });
    if (res.ok) return { ok: true, body: (await res.json().catch(() => ({}))) as PutBody };
    return { ok: false, status: res.status, ...(await readError(res)) };
  } catch {
    return { ok: false, status: 0, network: true };
  }
}

const OFFLINE_MESSAGE = "Sin conexión con el servidor: los cambios quedan solo en este navegador.";
const isDomainProblem = (r: PutResult) => !r.ok && (r.code === "DOMAIN_TAKEN" || /customDomain/.test(r.message ?? ""));

/**
 * Sube las secciones que cambiaron. Si el servidor rechaza alguna (por ejemplo un correo mal escrito),
 * las demás se guardan de todos modos: cada sección se envía por separado y se avisa cuál falló y por qué.
 * Devuelve true si no quedó nada pendiente.
 */
export async function pushNow(opts: { keepalive?: boolean } = {}): Promise<boolean> {
  if (pushing) {
    pushAgain = true;
    return false;
  }
  pushing = true;
  try {
    const doc = buildDocument();
    const changed = changedSections(doc);
    if (changed.length === 0) {
      markDirty(false);
      if (status.state === "saving") setStatus({ state: "saved", message: "Guardado en el servidor", at: Date.now() });
      return true;
    }
    setStatus({ state: "saving", message: "Guardando…" });
    const keepalive = opts.keepalive ?? false;
    const acc = { last: null as PutBody | null, failures: [] as string[], forbidden: false, unauthorized: false, offline: false };
    const record = (section: Section, r: PutResult, sentDoc: Doc) => {
      if (r.ok) {
        acc.last = r.body;
        remember(sentDoc, [section]);
      } else if (r.network) acc.offline = true;
      else if (r.status === 401) acc.unauthorized = true;
      else if (r.status === 403) acc.forbidden = true;
      else acc.failures.push(r.message ?? `error ${r.status}`);
    };

    const all = await putSettings(Object.fromEntries(changed.map((s) => [s, doc[s]])), keepalive);
    if (all.ok) {
      acc.last = all.body;
      remember(doc, changed);
    } else if (all.network) {
      acc.offline = true;
    } else if (all.status === 401) {
      acc.unauthorized = true;
    } else if (all.status === 403) {
      acc.forbidden = true;
    } else if (all.status === 400 || all.status === 409) {
      // Una sección no pasó la validación: se prueba una por una para no perder las demás.
      for (const section of changed) {
        const r = await putSettings({ [section]: doc[section] }, keepalive);
        if (!r.ok && section === "general" && isDomainProblem(r)) {
          // Un dominio inválido o repetido no debe impedir que se guarden los demás datos del negocio.
          const without = { ...(doc.general as Record<string, unknown>) };
          delete without.customDomain;
          const r2 = await putSettings({ general: without }, keepalive);
          if (r2.ok) {
            acc.last = r2.body;
            acc.failures.push(r.message ?? "Dominio no válido.");
            // Queda pendiente hasta corregir el dominio.
            lastSynced.general = undefined;
          } else record(section, r2, doc);
        } else record(section, r, doc);
      }
    } else {
      acc.failures.push(all.message ?? `error ${all.status}`);
    }

    const { last, failures, forbidden, unauthorized, offline } = acc;
    if (offline) setStatus({ state: "offline", message: OFFLINE_MESSAGE });
    else if (unauthorized) setStatus({ state: "error", message: "Tu sesión terminó. Vuelve a iniciar sesión para guardar." });
    else if (forbidden) setStatus({ state: "forbidden", message: "Tu rol no permite guardar la configuración. Los cambios solo se ven en este navegador." });
    else if (failures.length) setStatus({ state: "error", message: `No se guardó: ${failures[0]}`, ...(last?.domain !== undefined ? { domain: last.domain } : {}) });
    else setStatus({ state: "saved", message: "Guardado en el servidor", at: Date.now(), domain: last?.domain ?? null, cnameTarget: last?.cnameTarget ?? status.cnameTarget });
    const clean = !offline && !unauthorized && !forbidden && failures.length === 0;
    if (clean) markDirty(false);
    return clean;
  } finally {
    pushing = false;
    if (pushAgain) {
      pushAgain = false;
      schedulePush();
    }
  }
}

function schedulePush() {
  markDirty(true);
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    void pushNow();
  }, DEBOUNCE_MS);
}

let installed = false;
/** Vigila los cambios de configuración en `localStorage` (los hacen varias pantallas) y los sube. */
export function installSettingsSync(): void {
  if (installed || typeof window === "undefined") return;
  installed = true;
  const proto = Storage.prototype;
  const origSet = proto.setItem;
  const origRemove = proto.removeItem;
  proto.setItem = function (this: Storage, key: string, value: string) {
    origSet.call(this, key, value);
    if (this === window.localStorage && WATCHED.has(key) && !suspended) schedulePush();
  };
  proto.removeItem = function (this: Storage, key: string) {
    origRemove.call(this, key);
    if (this === window.localStorage && WATCHED.has(key) && !suspended) schedulePush();
  };
  window.addEventListener("pagehide", () => {
    if (timer) {
      clearTimeout(timer);
      timer = null;
      void pushNow({ keepalive: true });
    }
  });
}

// -------------------------------------------------------------- bajada
export type PullResult = "ok" | "uploaded" | "offline" | "forbidden" | "error";

/** Panel: trae la configuración del servidor. Si el servidor está vacío, sube la de este navegador. */
export async function pullSettings(): Promise<PullResult> {
  try {
    const res = await fetch("/api/store/settings");
    if (res.status === 401 || res.status === 403) return "forbidden";
    if (!res.ok) {
      setStatus({ state: "error", message: "No se pudo leer la configuración del servidor." });
      return "error";
    }
    const body = (await res.json()) as { hasData: boolean; settings: Record<string, unknown>; domain: SyncStatus["domain"]; cnameTarget: string | null };
    setStatus({ domain: body.domain, cnameTarget: body.cnameTarget });
    if (!body.hasData) {
      const local = buildDocument();
      lastSynced = {};
      if (SECTIONS.some((s) => local[s] !== undefined)) {
        const ok = await pushNow();
        return ok ? "uploaded" : "error";
      }
      return "ok";
    }
    applyDocument(body.settings);
    lastSynced = {};
    remember(buildDocument(), SECTIONS);
    markDirty(false);
    setStatus({ state: "saved", message: "Guardado en el servidor", at: Date.now() });
    return "ok";
  } catch {
    setStatus({ state: "offline", message: "Sin conexión con el servidor: se usa la configuración guardada en este navegador." });
    return "offline";
  }
}

/** Sala pública: trae la versión pública. No pisa cambios del panel que aún no se hayan subido. */
export async function pullPublicSettings(slug: string = PUBLIC_STORE_SLUG, timeoutMs = 2500): Promise<boolean> {
  if (isDirty()) return false;
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), timeoutMs);
    const res = await fetch(`/api/public/stores/${encodeURIComponent(slug)}/settings`, { signal: ctrl.signal });
    clearTimeout(t);
    if (!res.ok) return false;
    const body = (await res.json()) as { hasData: boolean; contact?: { whatsapp?: string } } & Record<string, unknown>;
    if (!body.hasData) return false;
    applyDocument({ general: { whatsapp: body.contact?.whatsapp ?? "" }, live: body.live, payments: body.payments, checkout: body.checkout, tracking: body.tracking, policies: body.policies });
    return true;
  } catch {
    return false;
  }
}

// -------------------------------------------------------------- acciones del dueño
export async function resetDemoStore(): Promise<{ ok: boolean; message: string }> {
  try {
    const res = await fetch("/api/store/demo/reset", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ confirm: "RESTABLECER" }) });
    if (res.ok) return { ok: true, message: "Configuración restablecida en el servidor." };
    const err = await readError(res);
    return { ok: false, message: err.message ?? `No se pudo restablecer (error ${res.status}).` };
  } catch {
    return { ok: false, message: "Sin conexión con el servidor." };
  }
}

export interface DomainCheck {
  ok: boolean;
  verified?: boolean;
  message: string;
  expected?: string;
  found?: string[];
}
export async function verifyCustomDomain(): Promise<DomainCheck> {
  await pushNow(); // asegura que el servidor tenga el dominio que se ve en pantalla
  try {
    const res = await fetch("/api/store/domains/verify", { method: "POST" });
    const data = (await res.json().catch(() => ({}))) as { verified?: boolean; expected?: string; found?: string[]; message?: string };
    if (!res.ok) return { ok: false, message: data.message ?? `No se pudo verificar (error ${res.status}).` };
    const message = data.verified
      ? "Dominio conectado correctamente."
      : data.found?.length
        ? `El dominio apunta a ${data.found.join(", ")}; debe apuntar a ${data.expected}.`
        : `Todavía no encontramos el registro CNAME hacia ${data.expected}. Los cambios DNS pueden tardar en propagarse.`;
    setStatus({ domain: status.domain ? { ...status.domain, verified: Boolean(data.verified) } : status.domain });
    return { ok: true, verified: data.verified, message, expected: data.expected, found: data.found };
  } catch {
    return { ok: false, message: "Sin conexión con el servidor." };
  }
}
