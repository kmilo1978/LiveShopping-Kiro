// Píxeles y analítica de la tienda (Configuración → Tracking). Solo se cargan en la sala pública y solo si
// la persona escribió un ID con formato válido. Un ID inválido jamás se inserta en una página.

export interface TrackingConfig {
  metaPixelId?: string;
  tiktokPixelId?: string;
  ga4Id?: string;
  clarityId?: string;
}

export const TRACKING_KEY = "mi_tienda_tracking_v1";

const PATTERNS = {
  ga4: /^G-[A-Z0-9]{4,14}$/,
  meta: /^\d{8,20}$/,
  tiktok: /^[A-Z0-9]{8,32}$/i,
  clarity: /^[a-z0-9]{8,12}$/i,
} as const;

export const isValidGa4 = (id: string) => PATTERNS.ga4.test(id.trim());
export const isValidMeta = (id: string) => PATTERNS.meta.test(id.trim());
export const isValidTiktok = (id: string) => PATTERNS.tiktok.test(id.trim());
export const isValidClarity = (id: string) => PATTERNS.clarity.test(id.trim());

type AnyWindow = Window & Record<string, unknown>;
const loaded = new Set<string>();

function addScript(key: string, src: string, inline?: string) {
  if (loaded.has(key)) return;
  loaded.add(key);
  const s = document.createElement("script");
  s.async = true;
  s.dataset.tracking = key;
  if (inline) s.text = inline;
  else s.src = src;
  document.head.appendChild(s);
}

export function loadTrackingConfig(): TrackingConfig {
  try {
    const raw = JSON.parse(localStorage.getItem(TRACKING_KEY) || "null");
    if (raw && typeof raw === "object") return raw as TrackingConfig;
  } catch {
    /* sin tracking */
  }
  return {};
}

/** Carga los píxeles con ID válido. Devuelve los nombres de los que se activaron. */
export function initTracking(config: TrackingConfig): string[] {
  const active: string[] = [];
  const w = window as unknown as AnyWindow;

  const ga = (config.ga4Id ?? "").trim();
  if (ga && isValidGa4(ga)) {
    w.dataLayer = (w.dataLayer as unknown[]) ?? [];
    w.gtag = function gtag() {
      // eslint-disable-next-line prefer-rest-params
      (w.dataLayer as unknown[]).push(arguments);
    };
    addScript("ga4", `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(ga)}`);
    (w.gtag as (...a: unknown[]) => void)("js", new Date());
    (w.gtag as (...a: unknown[]) => void)("config", ga);
    active.push("Google Analytics 4");
  }

  const meta = (config.metaPixelId ?? "").trim();
  if (meta && isValidMeta(meta)) {
    addScript(
      "meta",
      "",
      `!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','${meta}');fbq('track','PageView');`,
    );
    active.push("Meta Pixel");
  }

  const tt = (config.tiktokPixelId ?? "").trim();
  if (tt && isValidTiktok(tt)) {
    addScript(
      "tiktok",
      "",
      `!function(w,d,t){w.TiktokAnalyticsObject=t;var ttq=w[t]=w[t]||[];ttq.methods=["page","track","identify","instances","debug","on","off","once","ready","alias","group","enableCookie","disableCookie"];ttq.setAndDefer=function(t,e){t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}};for(var i=0;i<ttq.methods.length;i++)ttq.setAndDefer(ttq,ttq.methods[i]);ttq.load=function(e){var n="https://analytics.tiktok.com/i18n/pixel/events.js";ttq._i=ttq._i||{};ttq._i[e]=[];ttq._i[e]._u=n;var o=document.createElement("script");o.type="text/javascript";o.async=!0;o.src=n+"?sdkid="+e+"&lib="+t;var a=document.getElementsByTagName("script")[0];a.parentNode.insertBefore(o,a)};ttq.load('${tt}');ttq.page()}(window,document,'ttq');`,
    );
    active.push("TikTok Pixel");
  }

  const clarity = (config.clarityId ?? "").trim();
  if (clarity && isValidClarity(clarity)) {
    addScript(
      "clarity",
      "",
      `(function(c,l,a,r,i,t,y){c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);})(window,document,"clarity","script","${clarity}");`,
    );
    active.push("Microsoft Clarity");
  }
  return active;
}

export type TrackEvent = "add_to_cart" | "begin_checkout";

/** Envía un evento a los píxeles que estén activos. Las compras de la demo NO se envían (no contaminan métricas reales). */
export function track(event: TrackEvent): void {
  const w = window as unknown as AnyWindow;
  try {
    const gtag = w.gtag as ((...a: unknown[]) => void) | undefined;
    const fbq = w.fbq as ((...a: unknown[]) => void) | undefined;
    const ttq = w.ttq as { track?: (name: string) => void } | undefined;
    if (gtag) gtag("event", event);
    if (fbq) fbq("track", event === "add_to_cart" ? "AddToCart" : "InitiateCheckout");
    if (ttq?.track) ttq.track(event === "add_to_cart" ? "AddToCart" : "InitiateCheckout");
  } catch {
    /* un píxel que falla nunca debe romper la compra */
  }
}
