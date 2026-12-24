import { Link } from "react-router-dom";
import { Check, Circle } from "lucide-react";
import { useStore } from "../data/StoreContext";
import { useAuth } from "../data/AuthContext";
import { isPackOffer, loadOffers } from "../data/offers";
import { PAYMENT_METHODS, POLICY_TITLES, loadCheckoutFlow, loadLetyUrl, loadPayments, loadPolicies, shippingFromPrefs } from "../data/settings";
import { parseCtaUrl, resolveCtaLink } from "../data/links";
import { useSettingsSync } from "../data/settingsSync";
import { loadEvents } from "../data/events";
import { isValidClarity, isValidGa4, isValidMeta, isValidTiktok, loadTrackingConfig } from "../data/tracking";

interface Item {
  label: string;
  ok: boolean;
  detail: string;
  to: string;
  cta: string;
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = JSON.parse(localStorage.getItem(key) || "null");
    return raw ?? fallback;
  } catch {
    return fallback;
  }
}

/** Estado REAL de la tienda, leído de la misma configuración que usan el panel y la sala. */
export function GuideChecklist() {
  const { storeInfo, products } = useStore();
  const { user, membership } = useAuth();
  const sync = useSettingsSync();
  const visits = new Set(loadEvents().filter((e) => e.type === "view").map((e) => e.sid)).size;

  const prefs = readJson<Record<string, unknown>>("mi_tienda_live_prefs_v1", {});
  const extra = readJson<Record<string, string>>("mi_tienda_extra_settings_v1", {});
  const banners = readJson<Array<{ ctaText?: string; ctaUrl?: string; active?: boolean }>>("mi_tienda_banners_v1", []);
  const payments = loadPayments();
  const flow = loadCheckoutFlow();
  const shipping = shippingFromPrefs(prefs);
  const policies = loadPolicies();
  const tracking = loadTrackingConfig();
  const offers = loadOffers();

  const enabledMethods = PAYMENT_METHODS.filter((m) => payments.enabled[m.id]);
  const policiesDone = POLICY_TITLES.filter((t) => (policies[t] ?? "").trim()).length;
  const bannersWithLink = banners.filter((b) => b.ctaText && resolveCtaLink(b.ctaUrl).kind === "external").length;
  const packs = offers.filter((o) => o.active && isPackOffer(o));
  const productLinks = products.filter((p) => resolveCtaLink(p.ctaUrl).kind === "external").length;
  const pixels = [
    tracking.ga4Id && isValidGa4(tracking.ga4Id) ? "GA4" : "",
    tracking.metaPixelId && isValidMeta(tracking.metaPixelId) ? "Meta" : "",
    tracking.tiktokPixelId && isValidTiktok(tracking.tiktokPixelId) ? "TikTok" : "",
    tracking.clarityId && isValidClarity(tracking.clarityId) ? "Clarity" : "",
  ].filter(Boolean);
  const promoLink = parseCtaUrl(String(prefs.promoCtaUrl ?? ""));
  const letyOk = resolveCtaLink(loadLetyUrl()).kind === "external";

  const items: Item[] = [
    {
      label: "Cuenta",
      ok: Boolean(user),
      detail: user ? `${user.email} · ${membership?.role ?? ""} en ${membership?.storeName ?? storeInfo.name}` : "Sin sesión",
      to: "/configuracion?tab=general",
      cta: "Configuración → General",
    },
    {
      label: "Identidad y contacto",
      ok: Boolean(storeInfo.name && extra.whatsapp),
      detail: `${storeInfo.name || "Sin nombre"} · WhatsApp ${extra.whatsapp || "sin escribir"}`,
      to: "/configuracion?tab=general",
      cta: "Configuración → General",
    },
    {
      label: "Cierre del pedido y métodos de pago",
      ok: flow === "bold" ? enabledMethods.length > 0 : flow === "lety" ? letyOk : Boolean(extra.whatsapp),
      detail:
        flow === "bold"
          ? `Bold Sandbox + ${enabledMethods.length} método(s) activo(s)`
          : flow === "whatsapp"
          ? `Resumen por WhatsApp${extra.whatsapp ? ` al ${extra.whatsapp}` : " (falta el número)"}`
          : letyOk
          ? "Lety.ai con enlace configurado"
          : "Lety.ai sin enlace",
      to: "/configuracion?tab=pagos",
      cta: "Configuración → Pagos",
    },
    {
      label: "Envíos",
      ok: Boolean(shipping.coverage || shipping.baseCOP > 0 || shipping.eta),
      detail: shipping.baseCOP > 0 ? `Tarifa base $${shipping.baseCOP.toLocaleString("es-CO")}${shipping.freeFromCOP > 0 ? ` · gratis desde $${shipping.freeFromCOP.toLocaleString("es-CO")}` : ""}` : "Sin tarifa configurada (el envío no suma al total)",
      to: "/configuracion?tab=envios",
      cta: "Configuración → Envíos",
    },
    {
      label: "Políticas",
      ok: policiesDone > 0,
      detail: `${policiesDone} de ${POLICY_TITLES.length} escritas`,
      to: "/configuracion?tab=politicas",
      cta: "Configuración → Políticas",
    },
    {
      label: "Productos",
      ok: products.length > 0,
      detail: `${products.length} en el catálogo · ${productLinks} con enlace propio en el botón`,
      to: "/productos",
      cta: "Productos",
    },
    {
      label: "Packs y ofertas",
      ok: packs.length > 0,
      detail: `${packs.length} pack(s) activo(s) en la sala`,
      to: "/ofertas",
      cta: "Ofertas y cupones",
    },
    {
      label: "Banners",
      ok: banners.length > 0,
      detail: `${banners.length} programado(s) · ${bannersWithLink} con enlace`,
      to: "/configuracion?tab=banners",
      cta: "Configuración → Banners",
    },
    {
      label: "Botón de la promo en vivo",
      ok: promoLink.ok && Boolean(promoLink.value),
      detail: promoLink.ok && promoLink.value ? `Lleva a ${promoLink.value}` : promoLink.ok ? "Sin enlace: abre la elección de talla" : promoLink.message,
      to: "/configuracion?tab=live",
      cta: "Configuración → En vivo",
    },
    {
      label: "Analítica",
      ok: pixels.length > 0,
      detail: pixels.length ? `Activos: ${pixels.join(", ")}` : "Sin píxeles (opcional)",
      to: "/configuracion?tab=tracking",
      cta: "Configuración → Tracking",
    },
    {
      label: "Dominio propio",
      ok: Boolean(sync.domain?.verified),
      detail: sync.domain ? `${sync.domain.domain} · ${sync.domain.verified ? "conectado" : "pendiente de verificar el CNAME"}` : "Sin dominio propio (opcional)",
      to: "/configuracion?tab=dominio",
      cta: "Configuración → Dominio",
    },
    {
      label: "Copia en el servidor",
      ok: sync.state === "saved",
      detail: sync.state === "saved" ? "Tu configuración está guardada y la ves igual desde cualquier navegador" : sync.message || "Aún no se ha sincronizado con el servidor",
      to: "/configuracion",
      cta: "Abrir Configuración",
    },
    {
      label: "Visitas medidas en Inicio",
      ok: visits > 0,
      detail: visits > 0 ? `${visits} visita(s) registrada(s) en la sala pública` : "Aún no hay visitas: abre la sala pública y haz una compra de prueba",
      to: "/inicio",
      cta: "Ver Inicio",
    },
  ];

  return (
    <div className="flex flex-col gap-2">
      <p className="text-[12.5px] text-[#565656]">Estado real de tu tienda ahora mismo. Cada punto lleva a la pantalla donde se cambia.</p>
      <ul className="flex flex-col gap-1.5">
        {items.map((item) => (
          <li key={item.label} className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-[8px] bg-[#F6F6F6] border border-[#E3E3E3]">
            <div className="flex items-start gap-2 min-w-0">
              {item.ok ? (
                <Check className="w-4 h-4 mt-0.5 shrink-0 text-[#141414]" aria-label="Listo" />
              ) : (
                <Circle className="w-4 h-4 mt-0.5 shrink-0 text-[#565656]" aria-label="Pendiente" />
              )}
              <div className="min-w-0">
                <p className="text-[13px] font-semibold">{item.label}</p>
                <p className="text-[12px] text-[#565656] break-words">{item.detail}</p>
              </div>
            </div>
            <Link to={item.to} className="min-h-[34px] px-3 rounded-[8px] border border-[#E3E3E3] bg-white text-[12px] font-medium inline-flex items-center hover:bg-[#EBEBEB] shrink-0">
              {item.cta}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
