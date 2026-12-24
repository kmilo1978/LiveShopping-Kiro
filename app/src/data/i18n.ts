import { useEffect, useState } from "react";

export type AppLang = "es" | "en" | "pt";

export function getAppLang(): AppLang {
  try {
    const raw = localStorage.getItem("mi_tienda_extra_settings_v1");
    if (raw) {
      const lang = JSON.parse(raw).language;
      if (lang === "en" || lang === "pt" || lang === "es") return lang;
    }
  } catch { /* ignore */ }
  return "es";
}

export function setAppLangEvent(lang: AppLang) {
  window.dispatchEvent(new CustomEvent("mi_tienda_lang_change", { detail: lang }));
}

export function useAppLang(): AppLang {
  const [lang, setLang] = useState<AppLang>(getAppLang);
  useEffect(() => {
    const onChange = (e: Event) => {
      const next = (e as CustomEvent<AppLang>).detail;
      if (next === "en" || next === "pt" || next === "es") setLang(next);
    };
    window.addEventListener("mi_tienda_lang_change", onChange);
    return () => window.removeEventListener("mi_tienda_lang_change", onChange);
  }, []);
  return lang;
}

export const UI_TEXT = {
  es: {
    navHome: "Inicio",
    navBroadcasts: "Transmisiones",
    navProducts: "Productos",
    navOffers: "Ofertas y cupones",
    navAgents: "Agentes IA",
    navOrders: "Pedidos",
    navSettings: "Configuración",
    navMore: "Más",
    viewRoom: "Ver sala pública",
    settingsTitle: "Configuración",
    settingsSubtitle: "Navegación agrupada por subsecciones.",
    customizeStore: "Personalizar la tienda",
    platformLanguage: "Idioma de la plataforma",
    tabs: {
      general: "General",
      live: "En vivo",
      banners: "Banners",
      pagos: "Pagos",
      envios: "Envíos",
      dominio: "Dominio",
      politicas: "Políticas",
      tracking: "Tracking",
      integraciones: "IA y MCP",
      avanzada: "Avanzada",
    },
  },
  en: {
    navHome: "Home",
    navBroadcasts: "Broadcasts",
    navProducts: "Products",
    navOffers: "Offers & coupons",
    navAgents: "AI agents",
    navOrders: "Orders",
    navSettings: "Settings",
    navMore: "More",
    viewRoom: "View live room",
    settingsTitle: "Settings",
    settingsSubtitle: "Grouped navigation by subsection.",
    customizeStore: "Customize store",
    platformLanguage: "Platform language",
    tabs: {
      general: "General",
      live: "Live room",
      banners: "Banners",
      pagos: "Payments",
      envios: "Shipping",
      dominio: "Domain",
      politicas: "Policies",
      tracking: "Tracking",
      integraciones: "AI & MCP",
      avanzada: "Advanced",
    },
  },
  pt: {
    navHome: "Início",
    navBroadcasts: "Transmissões",
    navProducts: "Produtos",
    navOffers: "Ofertas e cupons",
    navAgents: "Agentes IA",
    navOrders: "Pedidos",
    navSettings: "Configurações",
    navMore: "Mais",
    viewRoom: "Ver sala pública",
    settingsTitle: "Configurações",
    settingsSubtitle: "Navegação agrupada por subseções.",
    customizeStore: "Personalizar loja",
    platformLanguage: "Idioma da plataforma",
    tabs: {
      general: "Geral",
      live: "Ao vivo",
      banners: "Banners",
      pagos: "Pagamentos",
      envios: "Envios",
      dominio: "Domínio",
      politicas: "Políticas",
      tracking: "Tracking",
      integraciones: "IA e MCP",
      avanzada: "Avançado",
    },
  },
} as const;
