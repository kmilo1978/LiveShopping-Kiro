import { useEffect, useRef, useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { ShoppingBag, Volume2, VolumeX, MessageCircle, ArrowUp, Share2, X, CheckCircle2, Sparkles, Clock, ShieldCheck, Heart, Users, Instagram, Facebook, Youtube, Mail, MapPin, Maximize2, Minimize2, List, Search, ChevronDown, ChevronUp } from "lucide-react";
import { formatCOP, type Product } from "../data/store";
import { useStore } from "../data/StoreContext";
import { resolveCtaLink } from "../data/links";
import { PromoQrPopup, loadPromoQr } from "../components/PromoQrPopup";
import {
  PAYMENT_METHODS,
  POLICY_TITLES,
  loadCheckoutFlow,
  loadLetyUrl,
  loadPayments,
  loadPolicies,
  shippingCost,
  shippingFromPrefs,
} from "../data/settings";
import { initTracking, loadTrackingConfig, track } from "../data/tracking";
import { captureUtm, recordEvent, recordOnce, sessionId } from "../data/events";
import { createOrderApi, newClientRef, type NewOrderItem, type OrderReceipt } from "../data/ordersApi";
import { DEFAULT_PACK_CTA, isPackOffer, loadOffers, packBadgeText, resolvePack, type OfferRule } from "../data/offers";
import { COLOMBIA_DEPARTMENTS } from "../data/colombia";

// Texto del consentimiento de tratamiento de datos (Ley 1581 de 2012). Debe aceptarse de forma expresa para continuar.
const CONSENT_TEXT = "Autorizo a tratar mis datos para gestionar y entregar mi pedido, para contactarme por WhatsApp para confirmarlo y para medir sus anuncios con Meta, TikTok y Google (datos cifrados), según su política de tratamiento de datos (Ley 1581 de 2012).";
const CONSENT_VERSION = "2026-12-24";

/**
 * Línea del carrito agregada desde la lista (botón + o pack). `picks` es la talla que eligió el
 * comprador para cada producto. Las líneas guardadas antes de elegir talla no la traen.
 */
interface ExtraLine {
  key: string;
  /** Producto o pack al que pertenece la línea (la clave del banner). */
  slideKey?: string;
  name: string;
  image: string;
  priceCOP: number;
  qty: number;
  picks?: Array<{ productId: string; size: string }>;
}
/** Fila del selector de talla: un producto con sus tallas disponibles. */
interface PickRow {
  productId: string;
  name: string;
  sizes: string[];
  chosen: string | null;
}

interface Comment {
  id: number;
  initials: string;
  avatar?: string;
  author: string;
  badge?: string;
  text: string;
  isAI?: boolean;
}

const INITIAL_COMMENTS: Comment[] = [
  { id: 1, initials: "MT", author: "Mi tienda", badge: "Tienda", text: "¡Bienvenidos! ¿Qué prenda quieren ver de cerca?" },
  { id: 2, initials: "LM", avatar: "https://i.pravatar.cc/80?img=47", author: "Laura M.", text: "¿Qué talla lleva la modelo?" },
  { id: 3, initials: "CM", avatar: "https://i.pravatar.cc/80?img=32", author: "Camila R.", text: "Se ve increíble el corte de la camiseta." },
  { id: 4, initials: "IA", author: "Asistente de la tienda", badge: "IA", text: "Es algodón prelavado 100%, conserva su talla.", isAI: true },
];

const SIMULATED_CHAT_STREAM: Array<Omit<Comment, "id">> = [
  { initials: "SR", avatar: "https://i.pravatar.cc/80?img=12", author: "Santiago R.", text: "¿Hacen envíos a Medellín?" },
  { initials: "IA", author: "Asistente de la tienda", badge: "IA", text: "¡Sí! Enviamos a toda Colombia en 2 a 4 días hábiles. También tienes retiro gratis en tienda.", isAI: true },
  { initials: "VP", avatar: "https://i.pravatar.cc/80?img=25", author: "Valentina P.", text: "¿Tienen la camiseta básica en negro?" },
  { initials: "DR", avatar: "https://i.pravatar.cc/80?img=56", author: "Daniel G.", text: "¿Aceptan Addi o transferencia?" },
  { initials: "IA", author: "Asistente de la tienda", badge: "IA", text: "Aceptamos tarjeta, transferencia, llave y Addi en simulación. Usa el cupón LIVE10 para 10% menos.", isAI: true },
  { initials: "MP", avatar: "https://i.pravatar.cc/80?img=44", author: "Mafe L.", text: "El bundle con la gorra sale súper bien." },
  { initials: "AR", avatar: "https://i.pravatar.cc/80?img=60", author: "Andrés C.", text: "¿La tela de la Premium es más gruesa?" },
  { initials: "IA", author: "Asistente de la tienda", badge: "IA", text: "Sí, la Premium tiene mayor gramaje y cuello reforzado. Puedes verla en la tarjeta de abajo.", isAI: true },
  { initials: "LC", avatar: "https://i.pravatar.cc/80?img=20", author: "Lucía D.", text: "Listo, acabo de elegir talla M." },
];

function getSmartAiReply(question: string, storeName: string): string {
  const q = question.toLowerCase();
  if (q.includes("talla") || q.includes("medida") || q.includes("encoge")) {
    return "La horma es regular y el algodón viene prelavado para conservar su talla. Puedes escoger S, M, L o XL al tocar Comprar.";
  }
  if (q.includes("envio") || q.includes("envío") || q.includes("domicilio") || q.includes("ciudad") || q.includes("llega")) {
    return "Enviamos a toda Colombia en 2 a 4 días hábiles. Si estás cerca, también puedes marcar Recoger en tienda gratis.";
  }
  if (q.includes("pago") || q.includes("tarjeta") || q.includes("addi") || q.includes("pse") || q.includes("llave") || q.includes("nequi")) {
    return "En esta demo puedes probar tarjeta, transferencia, llave (DEMO-TIENDA) y crédito Addi sin cobros reales.";
  }
  if (q.includes("cupon") || q.includes("cupón") || q.includes("descuento") || q.includes("promo")) {
    return "Usa el cupón LIVE10 para un 10% de descuento o FIJO5000 para restar $5.000 en el paso 1 del carrito.";
  }
  if (q.includes("precio") || q.includes("cuanto") || q.includes("cuánto") || q.includes("vale")) {
    return "El precio aparece siempre en la tarjeta de producto abajo. ¡También tienes el bundle con ahorro en el carrito!";
  }
  if (q.includes("color")) {
    return "Toca Comprar para elegir el color disponible y ver la foto actualizada al instante.";
  }
  return `¡Gracias por escribirnos! En ${storeName} estamos en vivo: toca Comprar abajo para ver tallas, colores y disponibilidad.`;
}

function getContrastTextColor(hex: string): string {
  const clean = (hex || "#141414").replace("#", "").trim();
  const full = clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return "#FFFFFF";
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.6 ? "#141414" : "#FFFFFF";
}

type Sheet = "none" | "catalog" | "size" | "cart" | "datos" | "pago" | "resultado";
type PayMethod = "bold" | "card" | "pse" | "bank_transfer" | "key" | "nequi" | "daviplata" | "addi_demo" | "cod";
type PayOutcome = "approved" | "pending" | "declined" | "expired";
interface CarouselSlide {
  key: string;
  productId: string;
  name: string;
  priceCOP: number;
  compareAtCOP?: number;
  image: string;
  packImages?: string[];
  isPack?: boolean;
  badgeText?: string;
  discountPct?: number;
  ctaLabel?: string;
  ctaColor?: string;
  /** Enlace https que reemplaza la acción normal del botón (producto o pack). */
  externalUrl?: string;
}

export function BuyerRoomPage() {
  const { storeInfo, products, coupons } = useStore();
  const [searchParams] = useSearchParams();
  const openCartParam = searchParams.get("carrito") === "1";

  // Preferencias del en vivo y banners configurados en /configuracion
  const livePrefs = (() => {
    try {
      const saved = localStorage.getItem("mi_tienda_live_prefs_v1");
      return saved
        ? JSON.parse(saved)
        : {
            showComments: true,
            showReserveTimer: true,
            reserveMinutes: 15,
            buyButtonText: "Comprar",
            welcomeMessage: "¡Bienvenidos! ¿Qué prenda quieren ver de cerca?",
            pickupNote: "Recoges en tienda sin costo adicional.",
          };
    } catch {
      return {
        showComments: true,
        showReserveTimer: true,
        reserveMinutes: 15,
        buyButtonText: "Comprar",
        welcomeMessage: "¡Bienvenidos! ¿Qué prenda quieren ver de cerca?",
        pickupNote: "Recoges en tienda sin costo adicional.",
      };
    }
  })();

  const bannerList: Array<{ id: string; kind?: "text" | "image"; title: string; image?: string; ctaText?: string; ctaUrl?: string; dismissible?: boolean; width?: string; height?: number; startSec?: number; durationSec?: number; active?: boolean }> = (() => {
    try {
      const saved = localStorage.getItem("mi_tienda_banners_v1");
      const list = saved ? JSON.parse(saved) : [];
      if (Array.isArray(list) && list.length > 0) return list.filter((b) => b?.active !== false);
    } catch { /* ignore */ }
    return [
      {
        id: "demo-banner-live10",
        kind: "text",
        title: "Cupón LIVE10 (-10%)",
        ctaText: "Ver oferta",
        ctaUrl: "#carrito",
        dismissible: true,
        width: "100%",
        height: 44,
        startSec: 5,
        durationSec: 12,
        active: true,
      },
    ];
  })();
  const [elapsedSec, setElapsedSec] = useState(0);
  const [dismissedBannerIds, setDismissedBannerIds] = useState<string[]>([]);
  useEffect(() => {
    const t = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, []);
  const activeBanner = bannerList.find((b) => {
    if (dismissedBannerIds.includes(b.id)) return false;
    const start = Math.max(0, Number(b.startSec) || 0);
    const dur = Math.max(3, Number(b.durationSec) || 12);
    const cycle = Math.max(start + dur + 18, 35);
    const pos = bannerList.length === 1 && b.id === "demo-banner-live10" ? elapsedSec % cycle : elapsedSec;
    return pos >= start && pos < start + dur;
  }) ?? null;
  const visibleBanner = livePrefs.showBanners === false ? null : activeBanner;
  const bannerLink = resolveCtaLink(visibleBanner?.ctaUrl);

  const extraSettings = (() => {
    const defaults = {
      legalName: "Mi tienda S.A.S.",
      taxId: "901.234.567-8",
      whatsapp: "+57 300 000 0000",
      email: "hola@mitienda.co",
      customDomain: "",
      instagram: "@mitienda",
      tiktok: "@mitienda",
      facebook: "facebook.com/mitienda",
      youtube: "youtube.com/@mitienda",
    };
    try {
      const saved = localStorage.getItem("mi_tienda_extra_settings_v1");
      if (!saved) return defaults;
      const parsed = JSON.parse(saved);
      return {
        legalName: parsed.legalName || defaults.legalName,
        taxId: parsed.taxId || defaults.taxId,
        whatsapp: parsed.whatsapp || defaults.whatsapp,
        email: parsed.email || defaults.email,
        customDomain: parsed.customDomain || defaults.customDomain,
        instagram: parsed.instagram || defaults.instagram,
        tiktok: parsed.tiktok || defaults.tiktok,
        facebook: parsed.facebook || defaults.facebook,
        youtube: parsed.youtube || defaults.youtube,
      };
    } catch {
      return defaults;
    }
  })();

  const offerRules: OfferRule[] = loadOffers();
  const upsellRule = offerRules.find((r) => r.id === "upsell");
  const bumpRule = offerRules.find((r) => r.id === "bump");
  const bundleRule = offerRules.find((r) => r.id === "bundle");
  const postRule = offerRules.find((r) => r.id === "post");

  const ctaBg = livePrefs.ctaColor || "#141414";
  const ctaText = getContrastTextColor(ctaBg);
  const ctaRadius = livePrefs.buttonStyle === "pill" ? "9999px" : livePrefs.buttonStyle === "square" ? "2px" : "8px";
  const storeFont = livePrefs.fontFamily || "Inter";
  const showWhatsappFloat = livePrefs.showWhatsappFloat ?? true;
  const whatsappDigits = String(extraSettings.whatsapp || "573000000000").replace(/\D/g, "") || "573000000000";
  const whatsappHref = `https://wa.me/${whatsappDigits}?text=${encodeURIComponent(`Hola ${storeInfo.name}, tengo una pregunta sobre el live.`)}`;

  const [muted, setMuted] = useState(true);
  const [showComments, setShowComments] = useState<boolean>(Boolean(livePrefs.showComments));
  const [comments, setComments] = useState<Comment[]>(() => [
    { id: 1, initials: "MT", author: storeInfo.name || "Mi tienda", badge: "Tienda", text: livePrefs.welcomeMessage || INITIAL_COMMENTS[0].text },
    ...INITIAL_COMMENTS.slice(1),
  ]);
  const [draft, setDraft] = useState("");
  const [aiTyping, setAiTyping] = useState(false);
  const commentsBoxRef = useRef<HTMLDivElement | null>(null);
  const [simIdx, setSimIdx] = useState(0);

  // Simular nuevos comentarios reales y respuestas del agente cada pocos segundos
  useEffect(() => {
    if (livePrefs.autoMessages === false) return;
    const t = setInterval(() => {
      const nextMsg = SIMULATED_CHAT_STREAM[simIdx % SIMULATED_CHAT_STREAM.length];
      setSimIdx((i) => i + 1);
      if (nextMsg.isAI) {
        setAiTyping(true);
        setTimeout(() => {
          setAiTyping(false);
          setComments((prev) => [...prev.slice(-18), { ...nextMsg, id: Date.now() + Math.random() }]);
        }, 900);
      } else {
        setComments((prev) => [...prev.slice(-18), { ...nextMsg, id: Date.now() + Math.random() }]);
      }
    }, 5200);
    return () => clearInterval(t);
  }, [simIdx]);

  useEffect(() => {
    const el = commentsBoxRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [comments.length, aiTyping]);
  const [formError, setFormError] = useState("");
  const [likes, setLikes] = useState(124);
  const [liked, setLiked] = useState(false);
  const [heartHover, setHeartHover] = useState(false);
  const [hearts, setHearts] = useState<Array<{ id: number; color: string; drift: number; size: number; tilt: number }>>([]);

  const videoBoxRef = useRef<HTMLDivElement | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [previewDevice, setPreviewDevice] = useState<"desktop" | "mobile">("desktop");
  const [catalogQuery, setCatalogQuery] = useState("");
  function toggleFullscreen() {
    const el = videoBoxRef.current;
    if (!document.fullscreenElement && el?.requestFullscreen) {
      el.requestFullscreen().catch(() => {});
      setIsFullscreen(true);
    } else if (document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
      setIsFullscreen(false);
    } else {
      setIsFullscreen((v) => !v);
    }
  }
  useEffect(() => {
    function onFsChange() {
      setIsFullscreen(Boolean(document.fullscreenElement));
    }
    function onEsc(e: KeyboardEvent) {
      if (e.key === "Escape") setIsFullscreen(false);
    }
    document.addEventListener("fullscreenchange", onFsChange);
    window.addEventListener("keydown", onEsc);
    return () => {
      document.removeEventListener("fullscreenchange", onFsChange);
      window.removeEventListener("keydown", onEsc);
    };
  }, []);

  function spawnHeart() {
    const id = Date.now() + Math.random();
    setHearts((prev) => [...prev.slice(-4), { id, color: "#EF4444", drift: 0, size: 20, tilt: 0 }]);
    setTimeout(() => setHearts((prev) => prev.filter((h) => h.id !== id)), 2450);
  }

  // Ráfaga suave mientras el cursor esté encima del botón de corazón
  useEffect(() => {
    if (!heartHover) return;
    spawnHeart();
    const t = setInterval(spawnHeart, 950);
    return () => clearInterval(t);
  }, [heartHover]);

  // Simular corazones rojos orgánicos (uno cada ~2.6 s, sin avalancha)
  useEffect(() => {
    const t0 = setTimeout(spawnHeart, 600);
    const t = setInterval(() => {
      spawnHeart();
      setLikes((n) => n + 1);
    }, 2600);
    return () => {
      clearTimeout(t0);
      clearInterval(t);
    };
  }, []);
  const [toast, setToast] = useState<string>("");
  const [selectedProductId, setSelectedProductId] = useState<string>(products[0]?.id ?? "");
  const activeProduct: Product = products.find((p) => p.id === selectedProductId) ?? products[0];
  // Mejora (upsell) configurable en Ofertas: la prenda a la que mejora y lo que paga de más sobre la base.
  const premiumProduct: Product = products.find((p) => p.id === upsellRule?.productId) ?? products[1] ?? products[0];
  const upsellFromId = upsellRule?.fromProductId ?? activeProduct.id;
  const upsellSurcharge = Math.max(0, upsellRule?.priceCOP ?? premiumProduct.priceCOP - activeProduct.priceCOP);
  const capItem: Product = products[2] ?? products[0];

  const [thumbIdx, setThumbIdx] = useState(0);
  const [carouselPaused, setCarouselPaused] = useState(false);
  const [carouselOpen, setCarouselOpen] = useState(true);
  const productStripRef = useRef<HTMLDivElement | null>(null);
  // Cada producto tiene su banner; cada pack activo creado en /ofertas (tipo Bundle) agrega el suyo al final.
  const packSlides: CarouselSlide[] = offerRules
    .filter((r) => r.active && isPackOffer(r))
    .flatMap((r) => {
      const pack = resolvePack(r, products);
      if (!pack) return [];
      return [
        {
          key: `pack-${r.id}`,
          productId: pack.products[0].id,
          name: r.name,
          priceCOP: pack.priceCOP,
          compareAtCOP: pack.compareAtCOP > pack.priceCOP ? pack.compareAtCOP : undefined,
          image: r.image || pack.products[0].image,
          packImages: r.image ? undefined : pack.products.map((p) => p.image),
          isPack: true,
          badgeText: packBadgeText({ badgeLabel: r.badgeLabel, discountPct: pack.discountPct }),
          discountPct: pack.discountPct,
          ctaLabel: r.ctaLabel?.trim() || DEFAULT_PACK_CTA,
          ctaColor: r.ctaColor,
          externalUrl: (() => {
            const link = resolveCtaLink(r.ctaUrl);
            return link.kind === "external" ? link.url : undefined;
          })(),
        },
      ];
    });
  const carouselSlides: CarouselSlide[] = [
    ...(Array.isArray(livePrefs.eventProductIds) && livePrefs.eventProductIds.length
      ? products.filter((p) => (livePrefs.eventProductIds as string[]).includes(p.id))
      : products
    )
      .slice(0, 8)
      .map((p) => {
      const link = resolveCtaLink(p.ctaUrl);
      return { key: p.id, productId: p.id, name: p.name, priceCOP: p.priceCOP, image: p.image, externalUrl: link.kind === "external" ? link.url : undefined };
    }),
    ...packSlides,
  ];
  const carouselMs = Math.max(2, Number(activeProduct.carouselIntervalSec) || 3.5) * 1000;

  useEffect(() => {
    setThumbIdx(0);
  }, [activeProduct.id]);

  useEffect(() => {
    if (carouselSlides.length <= 1 || carouselPaused) return;
    const t = setInterval(() => {
      const el = productStripRef.current;
      if (!el) return;
      const firstCard = el.querySelector("article") as HTMLElement | null;
      const step = firstCard?.offsetWidth ?? el.clientWidth;
      const nextIdx = (thumbIdx + 1) % carouselSlides.length;
      if (thumbIdx === carouselSlides.length - 1) {
        // Deslizar suavemente al clon y luego volver al inicio sin salto visible
        el.scrollTo({ left: carouselSlides.length * step, behavior: "smooth" });
        setTimeout(() => {
          if (productStripRef.current) productStripRef.current.scrollLeft = 0;
        }, 550);
      } else {
        el.scrollTo({ left: nextIdx * step, behavior: "smooth" });
      }
      setThumbIdx(nextIdx);
    }, 2800);
    return () => clearInterval(t);
  }, [carouselSlides.length, carouselPaused, thumbIdx]);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(""), 2000);
  }

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setSheet("none");
        setPolicyOpen(null);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const baseViewers = Number(livePrefs.baseViewers ?? 0);
  const viewerCount = baseViewers + 1;
  const showPromoTimer = livePrefs.showPromoTimer ?? true;
  const promoLabel = livePrefs.promoLabel ?? "Promo en vivo";
  const promoCtaText = (livePrefs.promoCtaText ?? "").trim() || "Ver >";
  const promoLink = resolveCtaLink(livePrefs.promoCtaUrl);
  const [promoDismissed, setPromoDismissed] = useState(false);
  const productCardStyle = (() => {
    try {
      const saved = localStorage.getItem("mi_tienda_product_card_style_v1");
      if (saved)
        return JSON.parse(saved) as {
          bgColor?: string;
          textColor?: string;
          ctaBg?: string;
          ctaTextColor?: string;
          ctaLabel?: string;
          ctaRadius?: string;
        };
    } catch { /* ignore */ }
    return { bgColor: "#FFFFFF", textColor: "#141414", ctaBg: "#141414", ctaTextColor: "#FFFFFF", ctaLabel: "Comprar", ctaRadius: "8px" };
  })();
  const promoStartTotalSec = Math.max(0, (Number(livePrefs.promoStartMin) || 0) * 60 + (Number(livePrefs.promoStartSec) || 0));
  const promoDurationSec = Math.max(1, Number(livePrefs.promoMinutes) || 3) * 60;
  const promoStarted = elapsedSec >= promoStartTotalSec;
  const promoSec = promoStarted ? Math.max(0, promoDurationSec - (elapsedSec - promoStartTotalSec)) : promoDurationSec;
  const promoTimeText = `${Math.floor(promoSec / 60)}:${String(promoSec % 60).padStart(2, "0")}`;

  const [sheet, setSheet] = useState<Sheet>(openCartParam ? "cart" : "none");
  const [selectedSize, setSelectedSize] = useState(() => {
    try { return JSON.parse(localStorage.getItem("mi_tienda_cart_v1") || "{}").selectedSize || "M"; } catch { return "M"; }
  });
  const [selectedColor, setSelectedColor] = useState(() => {
    try { return JSON.parse(localStorage.getItem("mi_tienda_cart_v1") || "{}").selectedColor || "Blanco"; } catch { return "Blanco"; }
  });
  const [qty, setQty] = useState(() => {
    try { return Number(JSON.parse(localStorage.getItem("mi_tienda_cart_v1") || "{}").qty) || 1; } catch { return 1; }
  });
  const [upgradedToPremium, setUpgradedToPremium] = useState(() => {
    try { return Boolean(JSON.parse(localStorage.getItem("mi_tienda_cart_v1") || "{}").upgradedToPremium); } catch { return false; }
  });
  const [addedCap, setAddedCap] = useState(() => {
    try { return Boolean(JSON.parse(localStorage.getItem("mi_tienda_cart_v1") || "{}").addedCap); } catch { return false; }
  });
  // true cuando la persona eligió un producto con talla y color (flujo Comprar). Los productos agregados con + van aparte.
  const [includeMain, setIncludeMain] = useState<boolean>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("mi_tienda_cart_v1") || "{}");
      if (typeof saved.includeMain === "boolean") return saved.includeMain;
      if (Number(saved.cartCount) > 0) return true;
    } catch { /* ignore */ }
    return openCartParam;
  });
  const [extraCartItems, setExtraCartItems] = useState<ExtraLine[]>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("mi_tienda_extra_cart_v1") || "[]");
      return Array.isArray(saved) ? saved : [];
    } catch {
      return [];
    }
  });
  useEffect(() => {
    try { localStorage.setItem("mi_tienda_extra_cart_v1", JSON.stringify(extraCartItems)); } catch { /* ignore */ }
  }, [extraCartItems]);
  // Selector de talla abierto desde el botón + o desde un pack. Null cuando está cerrado.
  const [sizePick, setSizePick] = useState<{ slide: CarouselSlide; rows: PickRow[] } | null>(null);
  const extrasQty = extraCartItems.reduce((sum, it) => sum + it.qty, 0);
  // Cantidad total del carrito: se calcula siempre desde lo que realmente hay, nunca se guarda aparte.
  const cartCount = (includeMain ? qty + (addedCap ? 1 : 0) : 0) + extrasQty;

  useEffect(() => {
    try {
      localStorage.setItem(
        "mi_tienda_cart_v1",
        JSON.stringify({ selectedSize, selectedColor, qty, upgradedToPremium, addedCap, includeMain })
      );
    } catch { /* ignore */ }
  }, [selectedSize, selectedColor, qty, upgradedToPremium, addedCap, includeMain]);

  const [reserveSec, setReserveSec] = useState((Number(livePrefs.reserveMinutes) || 15) * 60);
  useEffect(() => {
    if (sheet !== "cart" && sheet !== "datos" && sheet !== "pago") return;
    const t = setInterval(() => setReserveSec((s) => (s > 0 ? s - 1 : 0)), 1000);
    return () => clearInterval(t);
  }, [sheet]);

  const [couponOpen, setCouponOpen] = useState(false);
  const [couponInput, setCouponInput] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<{ code: string; label: string; amount: number } | null>(null);
  const [couponMsg, setCouponMsg] = useState("");

  const [buyerName, setBuyerName] = useState("");
  const [buyerPhone, setBuyerPhone] = useState("");
  const [buyerEmail, setBuyerEmail] = useState("");
  const allowHomeDelivery = livePrefs.allowHomeDelivery ?? true;
  const allowStorePickup = livePrefs.allowStorePickup ?? true;
  const [pickupInStore, setPickupInStore] = useState(!allowHomeDelivery && allowStorePickup);
  const effectivePickup = allowStorePickup && (pickupInStore || !allowHomeDelivery);
  const [buyerDepartment, setBuyerDepartment] = useState("Bogotá D.C.");
  const [buyerCity, setBuyerCity] = useState("Bogotá");
  const [buyerConsent, setBuyerConsent] = useState(false);
  const [buyerAddress, setBuyerAddress] = useState("");
  const [buyerApt, setBuyerApt] = useState("");
  const [buyerNeighborhood, setBuyerNeighborhood] = useState("");
  const [buyerNotes, setBuyerNotes] = useState("");
  const [bundleApplied, setBundleApplied] = useState(false);
  const [payMethod, setPayMethod] = useState<PayMethod>("card");
  const [payOutcome, setPayOutcome] = useState<PayOutcome>("approved");
  const [copiedKey, setCopiedKey] = useState(false);
  const [orderRef, setOrderRef] = useState("DEMO-1042");
  const [policyOpen, setPolicyOpen] = useState<string | null>(null);
  const [paying, setPaying] = useState(false);
  const [lastMethodLabel, setLastMethodLabel] = useState("");
  /** Pedido tal como lo confirmó la tienda: referencia y cifras de verdad. */
  const [serverOrder, setServerOrder] = useState<OrderReceipt | null>(null);
  /** Identifica este intento de compra. Si el envío se repite, la tienda no crea un segundo pedido. */
  const clientRefRef = useRef<string>(newClientRef());
  // Configuración que el comprador ve reflejada (Configuración → Pagos, Envíos y Políticas)
  const payments = loadPayments();
  const checkoutFlow = loadCheckoutFlow();
  const letyLink = resolveCtaLink(loadLetyUrl());
  const policiesMap = loadPolicies();
  const shippingCfg = shippingFromPrefs(livePrefs);
  const promoQrCfg = loadPromoQr();
  // Píxeles con ID válido (Configuración → Tracking)
  useEffect(() => {
    initTracking(loadTrackingConfig());
  }, []);

  const mainItem = upgradedToPremium ? premiumProduct : activeProduct;
  // Precio por unidad de la línea principal: la prenda base, más el pago adicional si es una mejora.
  const mainUnitPrice = upgradedToPremium ? activeProduct.priceCOP + upsellSurcharge : mainItem.priceCOP;
  const bumpPrice = bumpRule?.priceCOP ?? capItem.priceCOP;
  const bundleTargetPrice = bundleRule?.priceCOP ?? 119900;
  const extraCartTotal = extraCartItems.reduce((sum, it) => sum + it.priceCOP * it.qty, 0);
  const rawSubtotal = (includeMain ? mainUnitPrice * qty + (addedCap ? bumpPrice : 0) : 0) + extraCartTotal;
  // El descuento de la combinación se calcula con el precio base: el pago adicional de la mejora no se descuenta.
  const bundleSavings = bundleApplied && upgradedToPremium && addedCap ? Math.max(0, activeProduct.priceCOP + bumpPrice - bundleTargetPrice) : 0;
  const subtotal = Math.max(0, rawSubtotal - bundleSavings);

  // Lo que realmente lleva el pedido: sirve para el carrito, los pasos siguientes y la confirmación.
  const cartLines = [
    ...(includeMain
      ? [{ key: "main", name: `${mainItem.name} · ${selectedColor} / ${selectedSize}`, qty, priceCOP: mainUnitPrice * qty, image: mainItem.image }]
      : []),
    ...(includeMain && addedCap ? [{ key: "cap", name: capItem.name, qty: 1, priceCOP: bumpPrice, image: capItem.image }] : []),
    ...extraCartItems.map((it) => ({ key: it.key, name: it.name, qty: it.qty, priceCOP: it.priceCOP * it.qty, image: it.image })),
  ];
  const cartEmpty = cartLines.length === 0;

  /** Primera talla con unidades; si no hay, la primera que exista. Los productos agregados con `+` no piden talla. */
  function defaultSizeFor(p: Product): string {
    return p.variants?.find((v) => v.stock > 0)?.size ?? p.variants?.[0]?.size ?? "Única";
  }

  /**
   * Las líneas que se le mandan al servidor: producto, talla, color y cuántas unidades.
   * **Nunca precios.** El servidor los pone desde el catálogo y calcula pack, cupón, envío y total.
   */
  function buildOrderItems(): NewOrderItem[] {
    const items: NewOrderItem[] = [];
    const push = (productId: string, size: string, add: number, color?: string, upgradeFrom?: string) => {
      if (add <= 0) return;
      const same = items.find(
        (i) => i.productId === productId && i.size === size && (i.color ?? "") === (color ?? "") && (i.upgradeFrom ?? "") === (upgradeFrom ?? ""),
      );
      if (same) same.qty += add;
      else items.push({ productId, size, qty: add, ...(color ? { color } : {}), ...(upgradeFrom ? { upgradeFrom } : {}) });
    };
    if (includeMain) {
      // Si el comprador eligió la mejora, la línea va marcada con la prenda base que cambia.
      push(mainItem.id, selectedSize, qty, selectedColor, upgradedToPremium ? activeProduct.id : undefined);
      if (addedCap) push(capItem.id, defaultSizeFor(capItem), 1);
    }
    for (const it of extraCartItems) {
      // Línea con talla elegida por el comprador: se manda esa talla, sin cambiarla.
      if (it.picks && it.picks.length > 0) {
        for (const pk of it.picks) push(pk.productId, pk.size, it.qty);
        continue;
      }
      // Línea guardada antes de elegir talla: se mantiene la primera talla con unidades (comportamiento anterior).
      if (it.key.startsWith("pack-")) {
        const rule = offerRules.find((r) => r.id === it.key.slice("pack-".length));
        const pack = rule ? resolvePack(rule, products) : null;
        // Un pack son varios productos: el servidor reconoce el conjunto y le aplica el precio del pack.
        if (pack) for (const p of pack.products) push(p.id, defaultSizeFor(p), it.qty);
        continue;
      }
      const prod = products.find((p) => p.id === it.key);
      if (prod) push(prod.id, defaultSizeFor(prod), it.qty);
    }
    return items;
  }
  /** Si el producto o pack tiene enlace propio, lo abre en otra pestaña. Devuelve true cuando lo abrió. */
  function openSlideLink(slide: CarouselSlide): boolean {
    if (!slide.externalUrl) return false;
    window.open(slide.externalUrl, "_blank", "noopener,noreferrer");
    return true;
  }

  /** Filas del selector de talla: una por producto (un pack tiene una por cada prenda). */
  function pickRowsFor(slide: CarouselSlide): PickRow[] {
    let ids: string[] = [slide.productId];
    if (slide.isPack) {
      const rule = offerRules.find((r) => `pack-${r.id}` === slide.key);
      const pack = rule ? resolvePack(rule, products) : null;
      ids = pack ? pack.products.map((p) => p.id) : [];
    }
    return ids.flatMap((id) => {
      const p = products.find((x) => x.id === id);
      if (!p) return [];
      // Solo se ofrecen tallas con unidades. Un producto sin control de inventario ofrece todas.
      const sizes = (p.variants ?? []).filter((v) => v.stock > 0 || p.trackInventory === false).map((v) => v.size);
      return [{ productId: p.id, name: p.name, sizes, chosen: sizes.length === 1 ? sizes[0] : null }];
    });
  }

  /** Agrega una línea con la talla elegida. Si ya existe la misma combinación, suma una unidad. */
  function addLine(slide: CarouselSlide, picks: Array<{ productId: string; size: string }>) {
    const label = picks.map((p) => p.size).join(" / ");
    const key = slide.isPack ? `${slide.key}|${picks.map((p) => `${p.productId}:${p.size}`).join(",")}` : `${slide.productId}|${picks[0].size}`;
    const image = slide.packImages?.[0] ?? slide.image;
    setExtraCartItems((prev) => {
      const existing = prev.find((it) => it.key === key);
      if (existing) return prev.map((it) => (it.key === key ? { ...it, qty: it.qty + 1 } : it));
      const name = slide.isPack ? slide.name : `${slide.name} · ${label}`;
      return [...prev, { key, slideKey: slide.key, name, image, priceCOP: slide.priceCOP, qty: 1, picks }];
    });
    cartTouched.current = true;
    track("add_to_cart");
    showToast(`+1 ${slide.isPack ? slide.name : `${slide.name} · ${label}`} · Carrito: ${cartCount + 1}`);
  }

  /**
   * Agrega un producto o un pack. Si alguna prenda tiene más de una talla disponible, abre el selector
   * para que el comprador la elija (evita devoluciones). Devuelve true si ya quedó agregado.
   */
  function addSlideToCart(slide: CarouselSlide): boolean {
    const rows = pickRowsFor(slide);
    if (rows.length === 0) {
      showToast("Este producto no está disponible ahora mismo");
      return false;
    }
    const agotado = rows.find((r) => r.sizes.length === 0);
    if (agotado) {
      showToast(`Sin unidades disponibles de ${agotado.name}`);
      return false;
    }
    if (rows.every((r) => r.chosen !== null)) {
      addLine(slide, rows.map((r) => ({ productId: r.productId, size: r.chosen as string })));
      return true;
    }
    setSizePick({ slide, rows });
    return false;
  }

  /** Confirma las tallas del selector y agrega la línea. */
  function confirmSizePick() {
    if (!sizePick) return;
    const picks = sizePick.rows.map((r) => ({ productId: r.productId, size: r.chosen ?? "" }));
    if (picks.some((p) => !p.size)) return;
    addLine(sizePick.slide, picks);
    setSizePick(null);
  }

  /**
   * Unidades de este producto en TODO el carrito: las agregadas con + o con el pack, la línea elegida
   * con talla y color, y la gorra del order bump cuando es el mismo producto.
   */
  function cartQtyFor(slide: CarouselSlide): number {
    let n = extraCartItems.filter((it) => (it.slideKey ?? it.key) === slide.key).reduce((sum, it) => sum + it.qty, 0);
    if (!slide.isPack && includeMain && mainItem.id === slide.productId) n += qty;
    if (!slide.isPack && includeMain && addedCap && capItem.id === slide.productId) n += 1;
    return n;
  }

  /**
   * Quita una unidad. Busca primero en lo agregado con + o con el pack, luego en la línea elegida con
   * talla y color, y al final en la gorra del order bump. Al llegar a cero, el producto sale del carrito.
   */
  function removeSlideFromCart(slide: CarouselSlide) {
    const actual = cartQtyFor(slide);
    if (actual === 0) return;
    cartTouched.current = true;
    const lineas = extraCartItems.filter((it) => (it.slideKey ?? it.key) === slide.key);
    if (lineas.length > 0) {
      // Quita una unidad de la última línea agregada de este producto (la de la talla más reciente).
      const ultima = lineas[lineas.length - 1];
      setExtraCartItems((prev) => prev.flatMap((it) => (it.key !== ultima.key ? [it] : it.qty > 1 ? [{ ...it, qty: it.qty - 1 }] : [])));
    } else if (!slide.isPack && includeMain && mainItem.id === slide.productId) {
      if (qty > 1) setQty(qty - 1);
      else {
        // Era la última prenda de la línea elegida: la línea y la gorra que dependía de ella salen juntas.
        setIncludeMain(false);
        setAddedCap(false);
      }
    } else if (!slide.isPack && includeMain && addedCap && capItem.id === slide.productId) {
      setAddedCap(false);
    }
    showToast(actual === 1 ? `Quitaste ${slide.name} del carrito` : `-1 ${slide.name} · Carrito: ${cartCount - 1}`);
  }

  function calcCouponAmount(code: string, base: number): { label: string; amount: number } | null {
    const clean = code.trim().toUpperCase();
    if (clean === "LIVE10" && livePrefs.live10Enabled !== false) return { label: "-10%", amount: Math.round(base * 0.1) };
    if (clean === "FIJO5000") return { label: "-$5.000", amount: Math.min(5000, base) };
    if (coupons[clean]) return { label: `-${coupons[clean]}%`, amount: Math.round(base * (coupons[clean] / 100)) };
    return null;
  }

  const activeCalc = appliedCoupon ? calcCouponAmount(appliedCoupon.code, subtotal) : null;
  const discount = activeCalc ? activeCalc.amount : 0;
  const total = Math.max(0, subtotal - discount);
  // ---- Envío, total a pagar y métodos disponibles (Configuración → Envíos y Pagos)
  const shippingCOP = shippingCost(shippingCfg, { pickup: effectivePickup, payableBeforeShipping: total });
  const payableTotal = total + shippingCOP;
  // ---- Analítica del negocio (Inicio): visita, clic en producto, carrito, checkout y compra
  const BROADCAST_NAME = "Colección Esenciales";
  const cartTouched = useRef(false);
  const cartSummary = cartLines.map((l) => (l.qty > 1 ? `${l.name} ×${l.qty}` : l.name)).join(", ").slice(0, 160);
  useEffect(() => {
    captureUtm();
    recordOnce(`view_${BROADCAST_NAME}`, { type: "view", broadcast: BROADCAST_NAME });
  }, []);
  useEffect(() => {
    if (sheet === "size") recordEvent({ type: "product_click", broadcast: BROADCAST_NAME, productId: activeProduct.id, productSku: activeProduct.sku });
    if (sheet === "pago")
      recordEvent({
        type: "checkout_data",
        broadcast: BROADCAST_NAME,
        valueCOP: payableTotal,
        items: cartSummary,
        name: buyerName.trim().slice(0, 60) || undefined,
        phone: buyerPhone.replace(/[^\d+]/g, "").slice(0, 20) || undefined,
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sheet]);
  useEffect(() => {
    // Solo cuando la persona toca algo (no al restaurar un carrito guardado de otra visita)
    if (!cartTouched.current || cartEmpty) return;
    const t = window.setTimeout(
      () => recordEvent({ type: "add_to_cart", broadcast: BROADCAST_NAME, valueCOP: payableTotal, items: cartSummary }),
      500,
    );
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [payableTotal, cartCount]);
  const installment = Math.floor(payableTotal / 3);
  const lastInstallment = payableTotal - installment * 2;
  const methodOptions: Array<{ id: PayMethod; title: string; desc: string; note?: string }> = [
    ...(checkoutFlow === "bold"
      ? [{ id: "bold" as PayMethod, title: "Bold Sandbox (Prueba)", desc: "Pago de prueba procesado por el servidor · Sin cobros reales" }]
      : []),
    ...PAYMENT_METHODS.filter((m) => payments.enabled[m.id]).map((m) => ({
      id: m.roomId as PayMethod,
      title: m.label,
      desc: m.id === "addi" ? `Ejemplo: 2 × ${formatCOP(installment)} + ${formatCOP(lastInstallment)} (sin evaluación real)` : m.desc,
      note: payments.instructions[m.id]?.trim() || undefined,
    })),
  ];
  const effectiveMethod: PayMethod = methodOptions.some((o) => o.id === payMethod) ? payMethod : methodOptions[0]?.id ?? "card";
  const selectedMethodNote = methodOptions.find((o) => o.id === effectiveMethod)?.note;
  const isDigital = (type?: string) => type === "Digital" || type === "Curso";
  const hasDigital =
    (includeMain && isDigital(mainItem.productType)) || extraCartItems.some((it) => isDigital(products.find((p) => p.id === (it.picks?.[0]?.productId ?? it.key))?.productType));

  const orderSummary = (
    <div className="rounded-[12px] border border-[#E3E3E3] bg-[#F6F6F6] p-3 flex flex-col gap-2">
      <p className="text-[11.5px] font-semibold uppercase tracking-wide text-[#565656]">Tu pedido ({cartCount})</p>
      {cartLines.map((line) => (
        <div key={line.key} className="flex items-center justify-between gap-2.5 text-[12.5px]">
          <div className="flex items-center gap-2 min-w-0">
            <img src={line.image} alt="" className="w-8 h-8 rounded-[6px] border border-[#E3E3E3] object-cover bg-white shrink-0" />
            <span className="truncate">
              {line.name}
              {line.qty > 1 ? ` ×${line.qty}` : ""}
            </span>
          </div>
          <span className="font-medium tabular-nums shrink-0">{formatCOP(line.priceCOP)}</span>
        </div>
      ))}
      {(sheet === "datos" || sheet === "pago") && (
        <div className="flex items-center justify-between gap-2.5 text-[12.5px] border-t border-[#E3E3E3] pt-2 tabular-nums">
          <span className="text-[#565656]">Envío</span>
          <span className="font-medium">
            {effectivePickup ? "Recoges en tienda · Gratis" : shippingCOP > 0 ? formatCOP(shippingCOP) : shippingCfg.baseCOP > 0 ? "Gratis" : "Sin costo"}
          </span>
        </div>
      )}
      {(sheet === "datos" || sheet === "pago") && (
        <div className="flex items-center justify-between gap-2.5 text-[13px] font-semibold tabular-nums">
          <span>Total a pagar</span>
          <span>{formatCOP(payableTotal)}</span>
        </div>
      )}
    </div>
  );

  const policyList = POLICY_TITLES.filter((t) => (policiesMap[t] ?? "").trim());
  const policyLinks =
    policyList.length > 0 ? (
      <span className="inline-flex flex-wrap justify-center gap-x-2.5 gap-y-1">
        {policyList.map((title) => (
          <button key={title} type="button" onClick={() => setPolicyOpen(title)} className="underline underline-offset-2 hover:text-[#141414]">
            {title}
          </button>
        ))}
      </span>
    ) : null;

  function whatsappOrderHref(ref: string): string {
    const lines = cartLines.map((l) => `• ${l.name}${l.qty > 1 ? ` ×${l.qty}` : ""}: ${formatCOP(l.priceCOP)}`);
    const delivery = effectivePickup
      ? `Recoger en tienda (${storeInfo.pickupAddress})`
      : [buyerAddress, buyerApt, buyerNeighborhood, buyerCity, buyerDepartment].filter(Boolean).join(", ");
    const text = [
      `Hola ${storeInfo.name}, quiero confirmar mi pedido ${ref}:`,
      ...lines,
      `Envío: ${effectivePickup ? "Recoger en tienda (gratis)" : shippingCOP > 0 ? formatCOP(shippingCOP) : "Sin costo"}`,
      `Total: ${formatCOP(payableTotal)}`,
      `Nombre: ${buyerName.trim()}`,
      `Celular: ${buyerPhone.trim()}`,
      `Entrega: ${delivery}`,
    ].join("\n");
    return `https://wa.me/${whatsappDigits}?text=${encodeURIComponent(text)}`;
  }

  /** Cierra el pedido según el flujo elegido: Bold (con el servidor), resumen por WhatsApp o Lety.ai. */
  async function completeCheckout() {
    if (paying || cartEmpty) return;
    setFormError("");

    // 1) El pedido se registra en la tienda ANTES de pagar. Así el vendedor lo ve aunque el pago
    //    quede pendiente, y la referencia y el total los decide el servidor, no este navegador.
    const items = buildOrderItems();
    if (items.length === 0) {
      setFormError("No pudimos identificar los productos del carrito. Vuelve a agregarlos e inténtalo de nuevo.");
      return;
    }
    setPaying(true);
    const created = await createOrderApi({
      clientRef: clientRefRef.current,
      items,
      couponCode: appliedCoupon?.code,
      deliveryMethod: effectivePickup ? "recogida" : "envio",
      buyerName: buyerName.trim(),
      buyerPhone: buyerPhone.trim(),
      buyerEmail: buyerEmail.trim() || undefined,
      ...(effectivePickup
        ? {}
        : {
            dept: buyerDepartment,
            city: buyerCity.trim(),
            address: buyerAddress.trim(),
            addressExtra: buyerApt.trim() || undefined,
            neighborhood: buyerNeighborhood.trim() || undefined,
          }),
      notes: buyerNotes.trim() || undefined,
      broadcast: BROADCAST_NAME,
      utm: captureUtm() || undefined,
      sessionId: sessionId(),
      consent: { accepted: true, version: CONSENT_VERSION, text: CONSENT_TEXT },
    });
    setPaying(false);
    if (!created.ok) {
      setFormError(created.message);
      return;
    }
    const receipt = created.order;
    setServerOrder(receipt);
    // Si el pedido se reenvía (doble toque o mala señal), se conserva la misma referencia.
    const newRef = receipt.reference;
    let outcome: PayOutcome = payOutcome;
    let methodLabel = methodOptions.find((o) => o.id === effectiveMethod)?.title ?? "Pago de prueba";

    if (checkoutFlow === "whatsapp") {
      outcome = "pending";
      methodLabel = "Resumen por WhatsApp";
      window.open(whatsappOrderHref(newRef), "_blank", "noopener,noreferrer");
    } else if (checkoutFlow === "lety") {
      if (letyLink.kind !== "external") {
        setFormError("La tienda todavía no configuró el enlace de Lety.ai.");
        return;
      }
      outcome = "pending";
      methodLabel = "Lety.ai";
      const target = new URL(letyLink.url);
      target.searchParams.set("ref", newRef);
      window.open(target.href, "_blank", "noopener,noreferrer");
    } else if (effectiveMethod === "bold") {
      setPaying(true);
      try {
        const res = await fetch("/api/payments/bold/simulate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ amountCOP: receipt.totalCOP, scenario: payOutcome === "declined" ? "rejected" : payOutcome, reference: newRef }),
        });
        if (!res.ok) throw new Error(String(res.status));
        const data = await res.json();
        const byStatus = { APPROVED: "approved", PENDING: "pending", REJECTED: "declined", EXPIRED: "expired" } as const;
        outcome = byStatus[data?.payload?.status as keyof typeof byStatus] ?? payOutcome;
        methodLabel = "Bold Sandbox (prueba)";
      } catch {
        setPaying(false);
        setFormError("No se pudo contactar con Bold Sandbox. Revisa que el servidor esté encendido e inténtalo de nuevo.");
        return;
      }
      setPaying(false);
    }

    // El inventario ya no se descuenta aquí. El servidor descuenta las unidades cuando el vendedor
    // confirma el pago en el panel (Módulo 14), y así no se cuentan dos veces ni se descuenta
    // lo que el servidor después rechaza.
    // El pedido ya está guardado en la tienda. Aquí no se escribe ninguna copia en el navegador:
    // el panel del vendedor lo lee del servidor (Módulo 14, Entrega 3).
    recordEvent({ type: "purchase", broadcast: BROADCAST_NAME, valueCOP: receipt.totalCOP, orderRef: newRef, outcome, name: buyerName.trim().slice(0, 60) || undefined });
    setPayOutcome(outcome);
    setLastMethodLabel(methodLabel);
    setOrderRef(newRef);
    // El siguiente pedido es un intento nuevo: referencia propia para no confundirlo con este.
    clientRefRef.current = newClientRef();
    setSheet("resultado");
  }

  const reserveLabel = `${String(Math.floor(reserveSec / 60)).padStart(2, "0")}:${String(reserveSec % 60).padStart(2, "0")}`;

  const commentInputRef = useRef<HTMLInputElement | null>(null);

  function submitComment(e: FormEvent) {
    e.preventDefault();
    const text = draft.trim();
    if (!text) {
      commentInputRef.current?.focus();
      showToast("Escribe un comentario para enviar");
      return;
    }
    setComments((prev) => [...prev.slice(-18), { id: Date.now(), initials: "TÚ", author: "Tú", text }]);
    setDraft("");
    setAiTyping(true);
    const reply = getSmartAiReply(text, storeInfo.name || "Mi tienda");
    setTimeout(() => {
      setAiTyping(false);
      setComments((prev) => [
        ...prev.slice(-18),
        { id: Date.now() + 1, initials: "IA", author: "Asistente de la tienda", badge: "IA", text: reply, isAI: true },
      ]);
    }, 1150);
  }

  function applyCoupon() {
    const code = couponInput.trim().toUpperCase();
    if (code === "VENCIDO") {
      setAppliedCoupon(null);
      setCouponMsg("Este cupón ya venció. Puedes continuar sin él.");
      return;
    }
    const calc = calcCouponAmount(code, subtotal);
    if (calc) {
      setAppliedCoupon({ code, label: calc.label, amount: calc.amount });
      setCouponMsg(`Cupón ${code} aplicado (${calc.label}).`);
    } else {
      setAppliedCoupon(null);
      setCouponMsg(code ? "Cupón no válido. Prueba LIVE10, FIJO5000 o BIENVENIDO10." : "Ingresa un código de cupón.");
    }
  }

  const liveUrl = window.location.href.split("?")[0];
  const liveQrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(liveUrl)}`;

  return (
    <div
      className="min-h-screen bg-[#141414] lg:bg-[#F6F6F6] flex flex-col lg:items-center lg:justify-center lg:p-6"
      style={{ fontFamily: storeFont }}
    >
      <div className="w-full max-w-[1240px] flex flex-col lg:flex-row lg:items-center lg:justify-center lg:gap-8">
      {/* Selector flotante limpio solo en modo mockup móvil */}
      {previewDevice === "mobile" && !isFullscreen && (
        <div className="hidden lg:inline-flex fixed top-4 left-4 z-40 p-1 rounded-[10px] bg-white border border-[#E3E3E3] shadow-sm text-[12px] font-medium">
          <button
            type="button"
            onClick={() => setPreviewDevice("desktop")}
            className="px-3 py-1 rounded-[7px] text-[#565656] hover:text-[#141414]"
          >
            Escritorio
          </button>
          <button
            type="button"
            onClick={() => setPreviewDevice("mobile")}
            className="px-3 py-1 rounded-[7px] bg-[#141414] text-white font-semibold"
          >
            Móvil (mockup)
          </button>
        </div>
      )}
      {/* Columna izquierda solo escritorio: Marca, estado LIVE y código QR para ver en celular (oculta en mockup móvil) */}
      <aside className={`${previewDevice === "mobile" ? "hidden" : "hidden xl:flex"} flex-col gap-5 w-[270px] shrink-0 text-[#141414]`}>
        <div className="flex items-center gap-3">
          {storeInfo.logo ? (
            <img
              src={storeInfo.logo}
              alt={storeInfo.name}
              className="w-12 h-12 rounded-full object-cover border border-[#E3E3E3] bg-white shrink-0"
            />
          ) : (
            <div className="w-12 h-12 rounded-full bg-[#141414] text-white text-[18px] font-bold flex items-center justify-center shrink-0">
              {(storeInfo.name || "M").charAt(0).toUpperCase()}
            </div>
          )}
          <div className="flex flex-col items-start gap-1 min-w-0">
            <h1 className="text-[20px] font-bold leading-tight truncate">{storeInfo.name}</h1>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#DC2626] text-white text-[10px] font-bold tracking-wide">
              <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
              LIVE
            </span>
          </div>
        </div>
        <p className="text-[13.5px] leading-[20px] text-[#565656]">
          Estás en el live. Activa el sonido y toca <strong className="text-[#141414]">Comprar</strong> cuando algo te guste.
        </p>
        <div className="flex items-center gap-3.5 p-3.5 rounded-[14px] bg-white border border-[#E3E3E3] shadow-sm">
          <img
            src={liveQrUrl}
            alt="Código QR para abrir en tu celular"
            className="w-[76px] h-[76px] rounded-[8px] border border-[#E3E3E3] bg-white p-1 shrink-0"
          />
          <div className="min-w-0">
            <p className="text-[13.5px] font-semibold text-[#141414] leading-tight">Míralo en tu celular</p>
            <p className="text-[12px] text-[#565656] leading-snug mt-0.5">Apunta la cámara al código.</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            navigator.clipboard?.writeText(liveUrl);
            showToast("Enlace copiado");
          }}
          className="self-start inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-[8px] border border-[#E3E3E3] bg-white text-[12.5px] font-medium text-[#141414] hover:bg-[#EBEBEB]"
        >
          <Share2 className="w-3.5 h-3.5" /> Copiar enlace
        </button>
        <div className="inline-flex self-start p-1 rounded-[8px] bg-[#EBEBEB] text-[12px] font-medium">
          <button
            type="button"
            onClick={() => setPreviewDevice("desktop")}
            className={`px-3 py-1 rounded-[6px] transition-colors ${
              previewDevice === "desktop" ? "bg-white text-[#141414] font-semibold shadow-sm" : "text-[#565656]"
            }`}
          >
            Escritorio
          </button>
          <button
            type="button"
            onClick={() => setPreviewDevice("mobile")}
            className={`px-3 py-1 rounded-[6px] transition-colors ${
              previewDevice === "mobile" ? "bg-white text-[#141414] font-semibold shadow-sm" : "text-[#565656]"
            }`}
          >
            Móvil (mockup)
          </button>
        </div>
      </aside>
      {/* Columna central / izquierda: Sala vertical adaptable a cualquier pantalla */}
      <div
        ref={videoBoxRef}
        className={`bg-[#141414] overflow-hidden flex flex-col justify-between shrink-0 transition-all duration-200 ${
          isFullscreen
            ? "fixed inset-0 z-50 w-screen h-[100dvh] rounded-none border-0"
            : previewDevice === "mobile"
            ? "relative w-[400px] max-w-[92vw] mx-auto h-[min(820px,calc(100dvh-2.5rem))] rounded-[42px] border-[10px] border-[#141414] shadow-2xl"
            : "relative w-full sm:max-w-[430px] lg:max-w-[440px] mx-auto lg:mx-0 h-[100dvh] sm:h-[min(844px,calc(100dvh-2rem))] lg:h-[min(780px,calc(100dvh-3rem))] sm:rounded-[24px] lg:rounded-[16px] lg:border lg:border-[#E3E3E3] sm:shadow-2xl lg:shadow-sm"
        }`}
      >
        {previewDevice === "mobile" && !isFullscreen && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-2 left-1/2 -translate-x-1/2 w-[92px] h-[22px] rounded-full bg-[#141414] z-30"
          />
        )}
        {/* Video / escenario vertical */}
        <video
          src="/videos/demo-live.mp4"
          autoPlay
          loop
          playsInline
          preload="auto"
          muted={muted}
          aria-label="Emisión en video Colección Esenciales"
          className={`absolute inset-0 w-full h-full object-cover object-top ${isFullscreen ? "max-w-[min(560px,68vh)] mx-auto left-0 right-0" : ""}`}
        />

        {/* Barra superior flotante (adaptable desde 360 px hasta escritorio) */}
        <header className={`relative z-10 px-3 sm:px-4 ${previewDevice === "mobile" && !isFullscreen ? "pt-9" : "pt-3 sm:pt-4"} flex items-center justify-between gap-1.5 sm:gap-2 ${isFullscreen ? "w-full max-w-[min(560px,68vh)] mx-auto" : ""}`}>
          <div className="bg-[#141414]/75 backdrop-blur-md border border-white/15 text-white rounded-full pl-1 pr-1.5 sm:pl-1.5 sm:pr-2 py-1 flex items-center gap-1.5 sm:gap-2.5 max-w-[56%] sm:max-w-[65%] min-w-0">
            {storeInfo.logo ? (
              <img src={storeInfo.logo} alt={storeInfo.name} className="w-7 h-7 sm:w-8 sm:h-8 rounded-full object-cover ring-2 ring-white/80 shrink-0" />
            ) : (
              <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-white text-[#141414] text-[11px] sm:text-[12px] font-bold flex items-center justify-center ring-2 ring-white/60 shrink-0">
                {(storeInfo.name || "M").charAt(0).toUpperCase()}
              </div>
            )}
            <div className="min-w-0 pr-0.5 sm:pr-1">
              <p className="text-[11.5px] sm:text-[12.5px] font-semibold leading-tight truncate">{storeInfo.name}</p>
              <p className="text-[10px] sm:text-[10.5px] text-white/80 leading-tight tabular-nums truncate">{likes} Me gusta</p>
            </div>
            <span className="inline-flex items-center gap-1 px-1.5 sm:px-2 py-0.5 sm:py-1 rounded-full bg-[#DC2626] text-white text-[9px] sm:text-[9.5px] font-bold tracking-wide shrink-0 shadow-sm">
              <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
              LIVE
            </span>
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() =>
                setShowComments((v) => {
                  const next = !v;
                  showToast(next ? "Comentarios visibles" : "Comentarios ocultos");
                  return next;
                })
              }
              aria-label={showComments ? "Ocultar comentarios" : "Mostrar comentarios"}
              title={showComments ? "Ocultar comentarios" : "Mostrar comentarios"}
              className={`w-[34px] h-[34px] sm:w-[40px] sm:h-[40px] rounded-full backdrop-blur-sm inline-flex items-center justify-center transition-colors ${
                showComments ? "bg-white text-[#141414]" : "bg-[#141414]/70 text-white"
              }`}
              style={{ color: showComments ? "#141414" : "#FFFFFF" }}
            >
              <MessageCircle className="w-4 h-4 sm:w-5 sm:h-5" />
            </button>
            <button
              type="button"
              onClick={() =>
                setMuted((m) => {
                  const next = !m;
                  showToast(next ? "Sonido silenciado" : "Sonido activado");
                  return next;
                })
              }
              aria-label={muted ? "Activar sonido" : "Silenciar sonido"}
              title={muted ? "Activar sonido" : "Silenciar sonido"}
              className={`w-[34px] h-[34px] sm:w-[40px] sm:h-[40px] rounded-full backdrop-blur-sm inline-flex items-center justify-center transition-colors ${
                !muted ? "bg-white text-[#141414]" : "bg-[#141414]/70 text-white"
              }`}
              style={{ color: !muted ? "#141414" : "#FFFFFF" }}
            >
              {muted ? <VolumeX className="w-4 h-4 sm:w-5 sm:h-5" /> : <Volume2 className="w-4 h-4 sm:w-5 sm:h-5" />}
            </button>
            <button
              type="button"
              onClick={() => setSheet("cart")}
              aria-label="Abrir carrito"
              className="relative w-[34px] h-[34px] sm:w-[40px] sm:h-[40px] rounded-full bg-[#141414]/70 backdrop-blur-sm text-white inline-flex items-center justify-center"
              style={{ color: "#FFFFFF" }}
            >
              <ShoppingBag className="w-4 h-4 sm:w-5 sm:h-5" />
              <span className="absolute -top-1 -right-1 min-w-[16px] h-[16px] sm:min-w-[18px] sm:h-[18px] px-1 rounded-full bg-white text-[#141414] text-[9.5px] sm:text-[10px] font-bold inline-flex items-center justify-center tabular-nums">
                {cartCount}
              </span>
            </button>
          </div>
        </header>

        {/* Zona inferior: Banner seguro + Comentarios tipo TikTok + Tarjeta fija de producto */}
        <div
          className={`relative z-10 px-4 pt-12 pb-4 flex flex-col gap-2.5 ${isFullscreen ? "w-full max-w-[min(560px,68vh)] mx-auto" : ""}`}
          style={{
            background:
              "linear-gradient(to top, rgba(20,20,20,0.92) 0%, rgba(20,20,20,0.58) 58%, rgba(20,20,20,0) 100%)",
          }}
        >
          {/* Banner programable desde /configuracion (zona baja para no tapar la cara) */}
          {visibleBanner && (
            <div
              className={`mx-auto flex justify-center animate-sheet-up ${sheet !== "none" ? "max-lg:hidden" : ""}`}
              style={{ width: visibleBanner.width || "100%", maxWidth: "100%" }}
            >
              <div
                className="w-full rounded-[10px] bg-white/95 backdrop-blur-sm border border-[#E3E3E3] px-3 flex items-center justify-between gap-2 overflow-hidden shadow-md"
                style={{ height: `${Math.min(52, Math.max(36, Number(visibleBanner.height) || 40))}px` }}
              >
                <div className="flex items-center gap-2 min-w-0">
                  {visibleBanner.image && (
                    <img
                      src={visibleBanner.image}
                      alt={visibleBanner.title}
                      className={visibleBanner.kind === "image" ? "h-8 w-auto max-w-[180px] object-contain rounded-[4px]" : "h-full w-auto object-cover rounded-[4px]"}
                    />
                  )}
                  {visibleBanner.kind !== "image" && (
                    <span className="text-[12px] font-semibold text-[#141414] truncate">{visibleBanner.title}</span>
                  )}
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {visibleBanner.ctaText && (
                    bannerLink.kind === "external" ? (
                      <a
                        href={bannerLink.kind === "external" ? bannerLink.url : undefined}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center min-h-[28px] px-2.5 text-[11px] font-semibold text-white whitespace-nowrap"
                        style={{ backgroundColor: ctaBg, color: ctaText, borderRadius: ctaRadius }}
                      >
                        {visibleBanner.ctaText}
                      </a>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setSheet("cart")}
                        className="inline-flex items-center min-h-[28px] px-2.5 text-[11px] font-semibold text-white whitespace-nowrap"
                        style={{ backgroundColor: ctaBg, color: ctaText, borderRadius: ctaRadius }}
                      >
                        {visibleBanner.ctaText}
                      </button>
                    )
                  )}
                  {visibleBanner.dismissible !== false && (
                    <button
                      type="button"
                      onClick={() => setDismissedBannerIds((prev) => (prev.includes(visibleBanner.id) ? prev : [...prev, visibleBanner.id]))}
                      aria-label="Cerrar banner"
                      title="Cerrar banner"
                      className="w-7 h-7 rounded-full inline-flex items-center justify-center bg-[#F6F6F6] border border-[#E3E3E3] text-[#141414] hover:bg-[#EBEBEB] shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {showComments && (
            <div className={`relative flex flex-col gap-2 ${sheet !== "none" ? "max-lg:hidden" : ""}`}>
              {/* Contador flotante de oferta en vivo (programable por minuto y segundo desde /configuracion) */}
              {showPromoTimer && promoStarted && promoSec > 0 && !promoDismissed && (
                <div className="relative inline-flex items-center gap-2.5 self-start bg-[#141414]/85 backdrop-blur-md border border-white/20 text-white rounded-full pl-2 pr-1.5 py-1 shadow-lg">
                  <button
                    type="button"
                    onClick={() => setPromoDismissed(true)}
                    aria-label="Cerrar promo en vivo"
                    title="Cerrar"
                    className="absolute -top-1.5 -right-1.5 w-[18px] h-[18px] rounded-full bg-white text-[#141414] text-[11px] font-bold leading-none inline-flex items-center justify-center shadow hover:bg-[#EBEBEB]"
                    style={{ backgroundColor: "#FFFFFF", color: "#141414" }}
                  >
                    ×
                  </button>
                  <span className="w-7 h-7 rounded-full bg-white/15 inline-flex items-center justify-center shrink-0">
                    <Clock className="w-4 h-4" />
                  </span>
                  <div className="leading-tight pr-1">
                    <p className="text-[9.5px] font-semibold uppercase tracking-wide text-white/75">{promoLabel}</p>
                    <p className="text-[14px] font-bold tabular-nums">{promoTimeText}</p>
                  </div>
                  {promoLink.kind === "external" ? (
                    <a
                      href={promoLink.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center min-h-[28px] px-3 rounded-full bg-white text-[#141414] text-[12px] font-semibold hover:bg-[#EBEBEB]"
                      style={{ backgroundColor: "#FFFFFF", color: "#141414" }}
                    >
                      {promoCtaText}
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setSheet(promoLink.kind === "cart" ? "cart" : "size")}
                      className="min-h-[28px] px-3 rounded-full bg-white text-[#141414] text-[12px] font-semibold hover:bg-[#EBEBEB]"
                      style={{ backgroundColor: "#FFFFFF", color: "#141414" }}
                    >
                      {promoCtaText}
                    </button>
                  )}
                </div>
              )}
              {/* Botón de corazón con columna vertical roja flotante */}
              <div className="pointer-events-none absolute right-[7px] bottom-[102px] w-7 h-44 overflow-hidden z-10" aria-hidden="true">
                {hearts.map((h) => (
                  <Heart
                    key={h.id}
                    className="absolute bottom-0 left-1/2 -translate-x-1/2 animate-float-heart"
                    style={{
                      width: "22px",
                      height: "22px",
                      fill: "#EF4444",
                      color: "#EF4444",
                    }}
                  />
                ))}
              </div>
              <button
                type="button"
                onMouseEnter={() => setHeartHover(true)}
                onMouseLeave={() => setHeartHover(false)}
                onClick={() => {
                  if (liked) {
                    setLiked(false);
                    setLikes((n) => Math.max(0, n - 1));
                  } else {
                    setLiked(true);
                    setLikes((n) => n + 1);
                    spawnHeart();
                  }
                }}
                aria-label="Me gusta"
                className="absolute right-0 bottom-[56px] z-20 w-[42px] h-[42px] rounded-full bg-[#141414]/75 backdrop-blur-sm border border-white/25 text-white inline-flex items-center justify-center hover:scale-110 active:scale-90 transition-transform shadow-md cursor-pointer"
              >
                <Heart className={`w-5 h-5 ${liked || heartHover ? "fill-[#EF4444] text-[#EF4444]" : "text-white"}`} />
              </button>
              <div
                ref={commentsBoxRef}
                className="flex flex-col gap-2.5 max-h-[190px] overflow-y-auto no-scrollbar pr-1 scroll-smooth"
                style={{
                  WebkitMaskImage: "linear-gradient(to bottom, transparent 0%, black 22%, black 100%)",
                  maskImage: "linear-gradient(to bottom, transparent 0%, black 22%, black 100%)",
                }}
              >
                {comments.map((c) => (
                  <div key={c.id} className="flex items-start gap-2.5">
                    {c.avatar ? (
                      <img
                        src={c.avatar}
                        alt={c.author}
                        onError={(e) => {
                          (e.currentTarget as HTMLImageElement).style.display = "none";
                        }}
                        className="w-7 h-7 rounded-full object-cover border border-white/30 shrink-0"
                      />
                    ) : (
                      <div
                        className={`w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 ${
                          c.badge === "Tienda"
                            ? "bg-white text-[#141414]"
                            : c.isAI
                            ? "bg-[#EBEBEB] text-[#141414]"
                            : "bg-white/25 text-white"
                        }`}
                      >
                        {c.isAI ? <Sparkles className="w-3.5 h-3.5" /> : c.initials}
                      </div>
                    )}
                    <div className="flex flex-col min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[12px] font-semibold text-white/90">{c.author}</span>
                        {c.badge && (
                          <span
                            className={`px-1.5 py-[1px] rounded-full text-[10px] font-semibold leading-[14px] ${
                              c.badge === "Tienda" ? "bg-white text-[#141414]" : "bg-white/20 text-white"
                            }`}
                          >
                            {c.badge}
                          </span>
                        )}
                      </div>
                      <p className="text-[13px] leading-[17px] text-white">{c.text}</p>
                    </div>
                  </div>
                ))}
                {aiTyping && (
                  <div className="flex items-center gap-2 text-[12px] text-white/80">
                    <span className="w-6 h-6 rounded-full bg-[#EBEBEB] text-[#141414] inline-flex items-center justify-center shrink-0">
                      <Sparkles className="w-3 h-3" />
                    </span>
                    <span className="italic">Asistente escribiendo...</span>
                  </div>
                )}
              </div>

              <form onSubmit={submitComment} className="flex items-center gap-2">
                <input
                  ref={commentInputRef}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="Añade un comentario..."
                  className="flex-1 min-h-[40px] px-4 rounded-full bg-white/15 backdrop-blur-sm border border-white/20 text-[14px] text-white placeholder:text-white/70 focus:outline-none focus:ring-2 focus:ring-white"
                  style={{ color: "#FFFFFF", caretColor: "#FFFFFF" }}
                />
                <button
                  type="submit"
                  aria-label="Enviar comentario"
                  title="Enviar comentario"
                  className="w-[40px] h-[40px] rounded-full bg-white text-[#141414] inline-flex items-center justify-center shrink-0 hover:bg-[#EBEBEB] active:scale-95 transition-transform"
                  style={{ backgroundColor: "#FFFFFF", color: "#141414" }}
                >
                  <ArrowUp className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (navigator.share) {
                      navigator.share({ title: storeInfo.name, text: `Mira este live de ${storeInfo.name}`, url: liveUrl }).catch(() => {
                        navigator.clipboard?.writeText(liveUrl);
                        showToast("Enlace copiado");
                      });
                    } else {
                      navigator.clipboard?.writeText(liveUrl);
                      showToast("Enlace copiado");
                    }
                  }}
                  aria-label="Compartir"
                  title="Compartir live"
                  className="w-[40px] h-[40px] rounded-full bg-white/15 text-white inline-flex items-center justify-center shrink-0 hover:bg-white/25 active:scale-95 transition-transform"
                  style={{ color: "#FFFFFF" }}
                >
                  <Share2 className="w-4 h-4" />
                </button>
                {previewDevice !== "mobile" && (
                  <button
                    type="button"
                    onClick={toggleFullscreen}
                    aria-label={isFullscreen ? "Salir de pantalla completa" : "Agrandar pantalla"}
                    title={isFullscreen ? "Salir de pantalla completa" : "Agrandar pantalla"}
                    className="hidden lg:inline-flex w-[40px] h-[40px] rounded-full bg-white/15 text-white items-center justify-center shrink-0 hover:bg-white/25 active:scale-95 transition-transform"
                    style={{ color: "#FFFFFF" }}
                  >
                    {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
                  </button>
                )}
              </form>
            </div>
          )}

          {/* Acceso rápido a Lista de productos + Carrusel retráctil */}
          <div className="flex flex-col gap-1.5">
            <div className={`flex items-center gap-2 px-0.5 ${carouselOpen ? "justify-between" : "justify-end"}`}>
              {carouselOpen && (
                <button
                  type="button"
                  onClick={() => setSheet("catalog")}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#141414]/75 backdrop-blur-sm border border-white/20 text-white text-[11px] font-medium whitespace-nowrap shrink-0 hover:bg-[#141414]"
                  style={{ color: "#FFFFFF" }}
                >
                  <List className="w-3.5 h-3.5 shrink-0" /> Lista de productos ({carouselSlides.length})
                </button>
              )}
              <div className="flex items-center gap-1.5 shrink-0">
                {carouselOpen && (
                  <span
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#141414]/75 backdrop-blur-sm border border-white/20 text-[10.5px] font-medium tabular-nums whitespace-nowrap shrink-0"
                    style={{ color: "#FFFFFF" }}
                  >
                    {(thumbIdx % carouselSlides.length) + 1} / {carouselSlides.length}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setCarouselOpen((v) => !v)}
                  aria-label={carouselOpen ? "Ocultar banner de producto" : "Mostrar banner de producto"}
                  title={carouselOpen ? "Ocultar banner" : "Mostrar banner"}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-[#141414]/75 backdrop-blur-sm border border-white/20 text-[10.5px] font-medium hover:bg-[#141414]"
                  style={{ color: "#FFFFFF" }}
                >
                  {carouselOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
                  <span>{carouselOpen ? "Ocultar" : "Mostrar"}</span>
                </button>
              </div>
            </div>
            {carouselOpen && (
            <div
              ref={productStripRef}
              className="flex overflow-x-auto no-scrollbar snap-x snap-mandatory scroll-smooth rounded-[12px]"
              onMouseEnter={() => setCarouselPaused(true)}
              onMouseLeave={() => setCarouselPaused(false)}
              onTouchStart={() => setCarouselPaused(true)}
              onTouchEnd={() => setCarouselPaused(false)}
            >
              {(carouselSlides.length > 1 ? [...carouselSlides, ...carouselSlides] : carouselSlides).map((slide, idx) => (
                <article
                  key={`${slide.key}-${idx}`}
                  className="w-full shrink-0 snap-start border border-[#E3E3E3] rounded-[12px] p-2.5 flex items-center justify-between gap-2.5 shadow-sm"
                  style={{
                    backgroundColor: productCardStyle.bgColor || "#FFFFFF",
                    color: productCardStyle.textColor || "#141414",
                  }}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {slide.isPack && slide.packImages ? (
                      <div className="flex items-center -space-x-3 shrink-0" aria-label="Productos del pack">
                        {slide.packImages.map((img, i) => (
                          <img
                            key={i}
                            src={img}
                            alt={`Prenda ${i + 1}`}
                            className="w-10 h-10 rounded-[8px] object-cover border-2 border-white shadow-sm bg-[#F6F6F6]"
                          />
                        ))}
                      </div>
                    ) : (
                      <img
                        src={slide.image}
                        alt={slide.name}
                        className="w-12 h-12 rounded-[8px] object-cover border border-[#E3E3E3] shrink-0 bg-[#F6F6F6]"
                      />
                    )}
                    <div className="min-w-0">
                      <span
                        className={`inline-flex px-1.5 py-[1px] rounded-[4px] text-[9.5px] font-semibold uppercase tracking-wide mb-0.5 ${
                          slide.isPack
                            ? "bg-[#141414] text-white"
                            : "bg-[#EBEBEB] text-[#141414]"
                        }`}
                      >
                        {slide.isPack
                          ? slide.badgeText ?? "Pack ahorro"
                          : slide.productId === selectedProductId
                          ? "Seleccionado"
                          : "Destacado"}
                      </span>
                      <p className="text-[13px] font-medium truncate" style={{ color: productCardStyle.textColor || "#141414" }}>{slide.name}</p>
                      <div className="flex items-baseline gap-1.5 tabular-nums">
                        <p className="text-[13px] font-semibold" style={{ color: productCardStyle.textColor || "#141414" }}>{formatCOP(slide.priceCOP)}</p>
                        {slide.compareAtCOP && (
                          <span className="text-[11px] opacity-70 line-through" style={{ color: productCardStyle.textColor || "#565656" }}>{formatCOP(slide.compareAtCOP)}</span>
                        )}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (openSlideLink(slide)) return;
                      if (slide.isPack) {
                        if (addSlideToCart(slide)) setSheet("cart");
                        return;
                      }
                      const target = products.find((p) => p.id === slide.productId);
                      if (target && target.id !== selectedProductId) {
                        setSelectedProductId(target.id);
                        setSelectedColor(target.colors?.[0] ?? "Blanco");
                        setSelectedSize(target.variants?.[0]?.size ?? "M");
                        setQty(1);
                      }
                      setSheet("size");
                    }}
                    className="min-h-[36px] px-3 text-[12.5px] font-medium shrink-0 whitespace-nowrap"
                    style={{
                      backgroundColor: slide.isPack && slide.ctaColor ? slide.ctaColor : productCardStyle.ctaBg || ctaBg,
                      color: slide.isPack && slide.ctaColor ? getContrastTextColor(slide.ctaColor) : productCardStyle.ctaTextColor || ctaText,
                      borderRadius: productCardStyle.ctaRadius || ctaRadius,
                    }}
                  >
                    {slide.isPack ? slide.ctaLabel ?? DEFAULT_PACK_CTA : productCardStyle.ctaLabel || livePrefs.buyButtonText || "Comprar"}
                  </button>
                </article>
              ))}
            </div>
            )}
          </div>
        </div>

        <PromoQrPopup
          config={promoQrCfg}
          fallbackImage={products.find((p) => p.id === promoQrCfg.productId)?.image}
          elapsedSec={elapsedSec}
          roomUrl={liveUrl}
          hidden={sheet !== "none"}
        />

        {/* Toast discreto de confirmación */}
        {toast && (
          <div className="pointer-events-none absolute bottom-[96px] left-1/2 -translate-x-1/2 z-30 px-3.5 py-2 rounded-full bg-[#141414]/90 text-white text-[12px] font-medium shadow-lg whitespace-nowrap">
            {toast}
          </div>
        )}
      </div>

      {/* Flujo unificado: hoja inferior en móvil / panel derecho en escritorio (nunca tapa el video en PC) */}
      {sheet !== "none" && (
        <div
          className={
            previewDevice === "mobile"
              ? "fixed inset-0 z-50 flex flex-col justify-end items-center bg-[#141414]/45 pb-[calc(10px+(100dvh-min(820px,calc(100dvh-2.5rem)))/2)]"
              : "fixed inset-0 z-40 flex flex-col justify-end bg-[#141414]/45 lg:static lg:inset-auto lg:z-auto lg:block lg:w-[420px] lg:h-[min(780px,calc(100dvh-3rem))] lg:bg-transparent lg:shrink-0"
          }
          onClick={() => setSheet("none")}
        >
          <aside
            className={
              previewDevice === "mobile"
                ? "bg-white w-[380px] max-w-[90vw] rounded-t-[20px] rounded-b-[32px] p-5 max-h-[78dvh] overflow-y-auto no-scrollbar flex flex-col gap-4 animate-sheet-up shadow-2xl"
                : "bg-white rounded-t-[20px] p-5 max-h-[88dvh] overflow-y-auto no-scrollbar flex flex-col gap-4 animate-sheet-up lg:h-full lg:max-h-none lg:rounded-[16px] lg:border lg:border-[#E3E3E3] lg:shadow-sm"
            }
            onClick={(e) => e.stopPropagation()}
          >
              <div className="flex items-center justify-between">
                <h2 className="text-[18px] font-semibold text-[#141414]">
                  {sheet === "catalog" && "Lista de productos"}
                  {sheet === "size" && "Elige tu talla"}
                  {sheet === "cart" && "1. Tu carrito"}
                  {sheet === "datos" && "2. Tus datos"}
                  {sheet === "pago" && "3. Método de pago"}
                  {sheet === "resultado" && "4. Confirmación del pedido"}
                </h2>
                <button
                  type="button"
                  onClick={() => setSheet("none")}
                  aria-label="Cerrar"
                  className="w-[40px] h-[40px] rounded-[8px] border border-[#E3E3E3] inline-flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Indicador de 4 pasos + aviso de demo */}
              {(sheet === "cart" || sheet === "datos" || sheet === "pago" || sheet === "resultado") && (
                <div className="flex flex-col gap-2 -mt-2">
                  <div className="grid grid-cols-4 gap-1.5">
                    {(["cart", "datos", "pago", "resultado"] as const).map((s, idx) => {
                      const activeIdx = ["cart", "datos", "pago", "resultado"].indexOf(sheet);
                      return <div key={s} className={`h-1 rounded-full ${idx <= activeIdx ? "bg-[#141414]" : "bg-[#E3E3E3]"}`} />;
                    })}
                  </div>
                  <p className="text-[11px] font-medium text-[#565656] bg-[#F6F6F6] border border-[#E3E3E3] rounded-[6px] px-2.5 py-1 text-center">
                    Demo · No se harán cobros reales
                  </p>
                </div>
              )}

              {/* Lista desplegable y buscable de productos */}
              {sheet === "catalog" && (
                <div className="flex flex-col gap-3">
                  <div className="relative">
                    <Search className="w-4 h-4 text-[#565656] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      value={catalogQuery}
                      onChange={(e) => setCatalogQuery(e.target.value)}
                      placeholder="Buscar producto..."
                      className="w-full min-h-[40px] pl-9 pr-3 rounded-[10px] border border-[#E3E3E3] text-[13.5px] bg-[#F6F6F6]"
                    />
                  </div>
                  <p className="text-[12px] text-[#565656] -mt-1">
                    Toca cualquier producto para elegir color, talla y agregarlo al carrito.
                  </p>
                  {sizePick && (
                    <div role="dialog" aria-label="Elige la talla" className="rounded-[12px] border border-[#141414] bg-white p-3 flex flex-col gap-3">
                      <p className="text-[13.5px] font-semibold">Elige la talla de {sizePick.slide.name}</p>
                      {sizePick.rows.map((row, ri) => (
                        <div key={row.productId} className="flex flex-col gap-1.5">
                          {sizePick.rows.length > 1 && <p className="text-[12px] text-[#565656]">{row.name}</p>}
                          <div className="flex flex-wrap gap-1.5">
                            {row.sizes.map((s) => (
                              <button
                                key={s}
                                type="button"
                                aria-pressed={row.chosen === s}
                                aria-label={`Talla ${s} de ${row.name}`}
                                onClick={() =>
                                  setSizePick((prev) => (prev ? { ...prev, rows: prev.rows.map((r, i) => (i === ri ? { ...r, chosen: s } : r)) } : prev))
                                }
                                className={`min-w-[44px] min-h-[40px] px-3 rounded-[8px] border text-[13px] font-medium ${
                                  row.chosen === s ? "bg-[#141414] text-white border-[#141414]" : "bg-white text-[#141414] border-[#E3E3E3] hover:bg-[#F6F6F6]"
                                }`}
                              >
                                {s}
                              </button>
                            ))}
                          </div>
                        </div>
                      ))}
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => setSizePick(null)}
                          className="flex-1 min-h-[42px] rounded-[10px] border border-[#E3E3E3] text-[13px] font-medium bg-white"
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          disabled={sizePick.rows.some((r) => !r.chosen)}
                          onClick={confirmSizePick}
                          className="flex-1 min-h-[42px] rounded-[10px] bg-[#141414] text-white text-[13px] font-semibold disabled:opacity-40"
                        >
                          Agregar al carrito
                        </button>
                      </div>
                    </div>
                  )}
                  <div className="divide-y divide-[#E3E3E3] max-h-[58dvh] overflow-y-auto no-scrollbar pr-0.5">
                    {carouselSlides
                      .filter((s) => s.name.toLowerCase().includes(catalogQuery.trim().toLowerCase()))
                      .map((slide) => (
                        <div
                          key={slide.key}
                          onClick={() => {
                            if (slide.isPack) {
                        if (addSlideToCart(slide)) setSheet("cart");
                        return;
                      }
                            const p = products.find((item) => item.id === slide.productId);
                            if (!p) return;
                            setSelectedProductId(p.id);
                            setSelectedColor(p.colors?.[0] ?? "Blanco");
                            setSelectedSize(p.variants?.[0]?.size ?? "M");
                            setQty(1);
                            showToast(`Seleccionaste: ${p.name}`);
                            setSheet("size");
                          }}
                          className="flex items-center justify-between gap-3 py-3 px-2 rounded-[10px] cursor-pointer hover:bg-[#F6F6F6] transition-colors"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            {slide.isPack && slide.packImages ? (
                              <div
                                className="w-14 h-14 rounded-[10px] border border-[#E3E3E3] bg-[#F6F6F6] p-1 grid grid-cols-2 grid-rows-2 gap-0.5 overflow-hidden shrink-0"
                                aria-label="Productos del pack"
                              >
                                {slide.packImages.slice(0, 3).map((img, i) => (
                                  <img
                                    key={i}
                                    src={img}
                                    alt={`Prenda ${i + 1}`}
                                    className={`w-full h-full object-cover rounded-[4px] bg-white ${
                                      i === 2 ? "col-span-2" : ""
                                    }`}
                                  />
                                ))}
                              </div>
                            ) : (
                              <img
                                src={slide.image}
                                alt={slide.name}
                                className="w-14 h-14 rounded-[10px] object-cover border border-[#E3E3E3] bg-[#F6F6F6] shrink-0"
                              />
                            )}
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <p className="text-[13.5px] font-medium text-[#141414] truncate">
                                  {slide.name}
                                </p>
                                {slide.isPack && (slide.discountPct ?? 0) > 0 && (
                                  <span className="px-1.5 py-[1px] rounded-[4px] bg-[#141414] text-white text-[9.5px] font-semibold whitespace-nowrap shrink-0">
                                    -{slide.discountPct}%
                                  </span>
                                  )}
                              </div>
                              <div className="flex items-baseline gap-1.5 tabular-nums mt-0.5">
                                <p className="text-[14px] font-semibold text-[#141414]">{formatCOP(slide.priceCOP)}</p>
                                {slide.compareAtCOP && (
                                  <span className="text-[11.5px] text-[#565656] line-through">{formatCOP(slide.compareAtCOP)}</span>
                                )}
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {/* Quitar solo aparece cuando ya hay unidades de ese producto en el carrito. */}
                            {cartQtyFor(slide) > 0 && (
                              <>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    removeSlideFromCart(slide);
                                  }}
                                  aria-label={`Quitar una unidad de ${slide.name}`}
                                  title="Quitar una unidad"
                                  className="w-[34px] h-[34px] rounded-full border border-[#141414] bg-white text-[#141414] text-[17px] font-semibold inline-flex items-center justify-center hover:bg-[#EBEBEB]"
                                >
                                  −
                                </button>
                                <span
                                  className="min-w-[18px] text-center text-[13.5px] font-semibold text-[#141414] tabular-nums"
                                  aria-label={`${cartQtyFor(slide)} en el carrito`}
                                >
                                  {cartQtyFor(slide)}
                                </span>
                              </>
                            )}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                addSlideToCart(slide);
                              }}
                              aria-label={`Agregar ${slide.name} al carrito`}
                              title="Agregar rápido sin salir"
                              className="w-[34px] h-[34px] rounded-full border border-[#141414] bg-white text-[#141414] text-[17px] font-semibold inline-flex items-center justify-center hover:bg-[#EBEBEB]"
                            >
                              +
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                if (slide.isPack) {
                        if (addSlideToCart(slide)) setSheet("cart");
                        return;
                      }
                                const p = products.find((item) => item.id === slide.productId);
                                if (!p) return;
                                setSelectedProductId(p.id);
                                setSelectedColor(p.colors?.[0] ?? "Blanco");
                                setSelectedSize(p.variants?.[0]?.size ?? "M");
                                setQty(1);
                                showToast(`Seleccionaste: ${p.name}`);
                                setSheet("size");
                              }}
                              className="min-h-[34px] min-w-[66px] px-3 text-[12px] font-semibold text-white shrink-0 whitespace-nowrap"
                              style={{ backgroundColor: ctaBg, color: ctaText, borderRadius: "9999px" }}
                            >
                              Elegir
                            </button>
                          </div>
                        </div>
                      ))}
                  </div>
                  {cartCount > 0 && (
                    <div className="sticky bottom-0 bg-white pt-2">
                      <button
                        type="button"
                        onClick={() => setSheet("cart")}
                        className="w-full min-h-[48px] text-[15px] font-semibold tabular-nums"
                        style={{ backgroundColor: ctaBg, color: ctaText, borderRadius: ctaRadius }}
                      >
                        Ver carrito ({cartCount}) · {formatCOP(total)}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* B2 · Selección completa de producto (Color, Talla y Cantidad) */}
              {sheet === "size" && (
                <>
                  <div className="w-10 h-1 rounded-full bg-[#E3E3E3] mx-auto -mt-2 mb-1" aria-hidden="true" />
                  <div className="flex items-start gap-3.5">
                    <img
                      src={activeProduct.colorImages?.[selectedColor] || activeProduct.image}
                      alt={`${activeProduct.name} ${selectedColor}`}
                      className="w-[84px] h-[84px] rounded-[12px] border border-[#E3E3E3] object-cover bg-[#F6F6F6] shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <span className="inline-flex px-2 py-0.5 rounded-[6px] bg-[#141414] text-white text-[10px] font-semibold mb-1">
                        Promo en live
                      </span>
                      <p className="text-[16px] font-semibold leading-tight text-[#141414]">{activeProduct.name}</p>
                      <p className="text-[20px] font-bold tabular-nums text-[#141414] mt-1">
                        {formatCOP(activeProduct.priceCOP)}
                      </p>
                      <p className="text-[12px] text-[#565656] line-clamp-1">{activeProduct.description}</p>
                    </div>
                  </div>

                  {/* Selector de Color */}
                  <div className="flex flex-col gap-2">
                    <p className="text-[13px] font-semibold text-[#141414]">
                      Color <span className="font-normal text-[#565656]">· {selectedColor}</span>
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {(activeProduct.colors?.length ? activeProduct.colors : ["Blanco", "Negro"]).map((color) => (
                        <button
                          key={color}
                          type="button"
                          onClick={() => setSelectedColor(color)}
                          className={`min-h-[40px] px-4 rounded-[10px] border text-[13px] font-medium transition-colors ${
                            selectedColor === color
                              ? "bg-[#141414] text-white border-[#141414]"
                              : "bg-[#F6F6F6] text-[#141414] border-[#E3E3E3] hover:bg-[#EBEBEB]"
                          }`}
                          style={selectedColor === color ? { backgroundColor: "#141414", color: "#FFFFFF", borderColor: "#141414" } : { backgroundColor: "#F6F6F6", color: "#141414" }}
                        >
                          {color}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Selector de Talla */}
                  <div className="flex flex-col gap-2">
                    <p className="text-[13px] font-semibold text-[#141414]">
                      Talla <span className="font-normal text-[#565656]">· {selectedSize}</span>
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {activeProduct.variants.map((v) => (
                        <button
                          key={v.size}
                          type="button"
                          disabled={activeProduct.trackInventory !== false && v.stock === 0}
                          onClick={() => setSelectedSize(v.size)}
                          className={`min-w-[52px] min-h-[42px] px-3 rounded-[10px] border text-[13px] font-semibold transition-colors ${
                            selectedSize === v.size
                              ? "bg-[#141414] text-white border-[#141414]"
                              : "bg-[#F6F6F6] text-[#141414] border-[#E3E3E3] hover:bg-[#EBEBEB]"
                          } disabled:opacity-40 disabled:line-through`}
                          style={selectedSize === v.size ? { backgroundColor: "#141414", color: "#FFFFFF", borderColor: "#141414" } : { backgroundColor: "#F6F6F6", color: "#141414" }}
                        >
                          {v.size}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Selector de Cantidad */}
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[13px] font-semibold text-[#141414]">Cantidad</span>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setQty((q) => Math.max(1, q - 1))}
                        aria-label="Disminuir cantidad"
                        className="w-9 h-9 rounded-full bg-[#F6F6F6] border border-[#E3E3E3] text-[16px] font-semibold inline-flex items-center justify-center hover:bg-[#EBEBEB]"
                      >
                        −
                      </button>
                      <span className="w-6 text-center text-[15px] font-semibold tabular-nums">{qty}</span>
                      <button
                        type="button"
                        onClick={() => setQty((q) => q + 1)}
                        aria-label="Aumentar cantidad"
                        className="w-9 h-9 rounded-full bg-[#F6F6F6] border border-[#E3E3E3] text-[16px] font-semibold inline-flex items-center justify-center hover:bg-[#EBEBEB]"
                      >
                        +
                      </button>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      cartTouched.current = true;
                      track("add_to_cart");
                      setIncludeMain(true);
                      setSheet("cart");
                    }}
                    className="w-full min-h-[48px] text-white text-[15px] font-semibold tabular-nums"
                    style={{ backgroundColor: ctaBg, color: ctaText, borderRadius: ctaRadius }}
                  >
                    {livePrefs.buyButtonText || "Comprar ahora"} · {formatCOP(activeProduct.priceCOP * qty)}
                  </button>
                  <p className="text-[11px] text-center text-[#565656]">
                    Al continuar aceptas las políticas de {storeInfo.name}
                    {policyLinks ? <>: {policyLinks}.</> : "."}
                  </p>
                </>
              )}

              {/* B3 · Carrito optimizado para convertir */}
              {sheet === "cart" && (
                <>
                  {/* Productos adicionales agregados con + desde Lista de productos */}
                  {extraCartItems.length > 0 && (
                    <div className="flex flex-col gap-2 pb-3 border-b border-[#E3E3E3]">
                      {extraCartItems.map((it) => (
                        <div key={it.key} className="flex items-center justify-between gap-2.5">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <img src={it.image} alt={it.name} className="w-11 h-11 rounded-[8px] border border-[#E3E3E3] object-cover shrink-0 bg-[#F6F6F6]" />
                            <div className="min-w-0">
                              <p className="text-[13px] font-semibold truncate">{it.name}</p>
                              <p className="text-[11.5px] text-[#565656] tabular-nums">
                                {it.qty} × {formatCOP(it.priceCOP)}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="text-[13px] font-semibold tabular-nums">{formatCOP(it.priceCOP * it.qty)}</span>
                            <button
                              type="button"
                              onClick={() => {
                                setExtraCartItems((prev) => prev.filter((x) => x.key !== it.key));
                              }}
                              aria-label={`Quitar ${it.name}`}
                              className="w-6 h-6 rounded-full border border-[#E3E3E3] text-[#565656] text-[12px] hover:bg-[#EBEBEB]"
                            >
                              ×
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Reserva con contador regresivo */}
                  {livePrefs.showReserveTimer && (
                    <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-[10px] bg-[#EBEBEB] text-[12px] font-medium text-[#141414]">
                      <span className="inline-flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5" /> Reservado para ti
                      </span>
                      <span className="tabular-nums font-semibold">{reserveLabel}</span>
                    </div>
                  )}

                  {cartEmpty && (
                    <div className="py-6 flex flex-col items-center gap-3 text-center">
                      <p className="text-[14px] font-semibold text-[#141414]">Tu carrito está vacío</p>
                      <p className="text-[12.5px] text-[#565656]">Agrega productos desde la lista o toca Comprar en el video.</p>
                      <button
                        type="button"
                        onClick={() => setSheet("catalog")}
                        className="min-h-[40px] px-4 rounded-[8px] border border-[#141414] bg-white text-[13px] font-medium text-[#141414]"
                      >
                        Ver lista de productos
                      </button>
                    </div>
                  )}
                  {/* Línea principal con control de cantidad */}
{includeMain && (
<>
                  <div className="flex items-center justify-between gap-3 pb-3 border-b border-[#E3E3E3]">
                    <div className="flex items-center gap-3 min-w-0">
                      <img src={mainItem.image} alt={mainItem.name} className="w-14 h-14 rounded-[8px] border border-[#E3E3E3] object-cover shrink-0" />
                      <div className="min-w-0">
                        <p className="text-[14px] font-semibold truncate">{mainItem.name}</p>
                        <p className="text-[12px] text-[#565656]">Talla {selectedSize}</p>
                        <div className="flex items-center gap-1.5 mt-1">
                          <button
                            type="button"
                            onClick={() => {
                              const next = Math.max(1, qty - 1);
                              setQty(next);
                            }}
                            className="w-6 h-6 rounded-[6px] border border-[#E3E3E3] text-[13px] font-semibold leading-none"
                          >
                            −
                          </button>
                          <span className="w-5 text-center text-[13px] tabular-nums font-medium">{qty}</span>
                          <button
                            type="button"
                            onClick={() => {
                              const next = qty + 1;
                              setQty(next);
                            }}
                            className="w-6 h-6 rounded-[6px] border border-[#E3E3E3] text-[13px] font-semibold leading-none"
                          >
                            +
                          </button>
                        </div>
                      </div>
                    </div>
                    <span className="text-[14px] font-semibold tabular-nums shrink-0">{formatCOP(mainUnitPrice * qty)}</span>
                  </div>

</>
)}
                  {/* Mejora opcional 1 clic */}
{includeMain && (
<>
                  {upsellRule?.active !== false && !upgradedToPremium && activeProduct.id === upsellFromId && activeProduct.id !== premiumProduct.id ? (
                    <div className="p-3 rounded-[12px] bg-[#F6F6F6] border border-[#E3E3E3] flex flex-col gap-2">
                      <p className="text-[13px] font-semibold tabular-nums">
                        {upsellRule?.name || `Mejora a ${premiumProduct.name}`} (+{formatCOP(upsellSurcharge)})
                      </p>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setUpgradedToPremium(true)}
                          className="min-h-[38px] px-3.5 rounded-[8px] border border-[#141414] bg-white text-[13px] font-medium"
                        >
                          Cambiar ahora
                        </button>
                        <span className="text-[12px] text-[#565656]">Misma talla {selectedSize}</span>
                      </div>
                    </div>
                  ) : upgradedToPremium ? (
                    <div className="p-3 rounded-[12px] bg-[#F6F6F6] border border-[#E3E3E3] flex items-center justify-between">
                      <span className="text-[13px] font-medium">Mejoraste a {premiumProduct.name}</span>
                      <button type="button" onClick={() => setUpgradedToPremium(false)} className="text-[13px] font-medium underline">
                        Deshacer
                      </button>
                    </div>
                  ) : null}

                  {/* Upsell complementario / Bundle */}
                  {(bumpRule?.active !== false || bundleRule?.active !== false) && (
                    <div className="p-3 rounded-[12px] bg-[#F6F6F6] border border-[#E3E3E3] flex flex-col gap-2">
                      {bumpRule?.active !== false && (
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <img src={capItem.image} alt={capItem.name} className="w-10 h-10 rounded-[6px] border border-[#E3E3E3] object-cover shrink-0" />
                            <div className="min-w-0">
                              <p className="text-[13px] font-semibold truncate">{bumpRule?.name || `Completa con ${capItem.name}`}</p>
                              <p className="text-[12px] text-[#565656] tabular-nums">+{formatCOP(bumpPrice)}</p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              const next = !addedCap;
                              setAddedCap(next);
                              if (!next) setBundleApplied(false);
                            }}
                            className={`min-h-[36px] px-3 rounded-[8px] border text-[13px] font-medium shrink-0 ${
                              addedCap
                                ? "bg-[#141414] text-white border-[#141414]"
                                : "border-[#141414] bg-white text-[#141414]"
                            }`}
                          >
                            Agregar
                          </button>
                        </div>
                      )}
                    </div>
                  )}

</>
)}
                  {/* Cupón de descuento plegado */}
                  <div className="border border-[#E3E3E3] rounded-[10px] p-3 flex flex-col gap-2">
                    <button
                      type="button"
                      onClick={() => setCouponOpen((v) => !v)}
                      className="w-full flex items-center justify-between text-[13px] font-medium text-[#141414]"
                    >
                      <span>{appliedCoupon ? `Cupón ${appliedCoupon.code} aplicado` : "¿Tienes un cupón?"}</span>
                      <span className="text-[#565656]">{couponOpen ? "Ocultar" : "Agregar"}</span>
                    </button>
                    {couponOpen && (
                      <div className="flex flex-col gap-1.5 pt-1">
                        <div className="flex gap-2">
                          <input
                            value={couponInput}
                            onChange={(e) => setCouponInput(e.target.value)}
                            placeholder="LIVE10, FIJO5000, VENCIDO"
                            className="flex-1 min-h-[40px] px-3 rounded-[8px] border border-[#E3E3E3] text-[14px]"
                          />
                          <button
                            type="button"
                            onClick={applyCoupon}
                            className="min-h-[40px] px-3.5 rounded-[8px] border border-[#141414] bg-white text-[13px] font-medium"
                          >
                            Aplicar
                          </button>
                        </div>
                        {couponMsg && <p className="text-[12px] text-[#565656]">{couponMsg}</p>}
                        {appliedCoupon && (
                          <button
                            type="button"
                            onClick={() => {
                              setAppliedCoupon(null);
                              setCouponInput("");
                              setCouponMsg("");
                            }}
                            className="text-left text-[12px] underline text-[#565656]"
                          >
                            Quitar cupón
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Resumen de total y confianza */}
                  <div className="border-t border-[#E3E3E3] pt-3 flex flex-col gap-1.5 text-[13px]">
                    <div className="flex justify-between text-[#565656] tabular-nums">
                      <span>Subtotal</span>
                      <span>{formatCOP(subtotal)}</span>
                    </div>
                    {appliedCoupon && (
                      <div className="flex justify-between text-[#141414] font-medium tabular-nums">
                        <span>Descuento ({appliedCoupon.code})</span>
                        <span>-{formatCOP(discount)}</span>
                      </div>
                    )}
                    <div className="flex justify-between text-[#565656]">
                      <span>Entrega</span>
                      <span className="font-medium text-[#141414]">Se elige en Paso 2</span>
                    </div>
                    <div className="flex justify-between text-[16px] font-semibold pt-1.5 border-t border-[#E3E3E3] tabular-nums">
                      <span>Total</span>
                      <span>{formatCOP(total)}</span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      track("begin_checkout");
                      recordEvent({ type: "begin_checkout", broadcast: BROADCAST_NAME, valueCOP: payableTotal, items: cartSummary });
                      setSheet("datos");
                    }}
                    disabled={cartEmpty}
                    className="w-full min-h-[48px] text-white text-[15px] font-semibold tabular-nums disabled:opacity-40 disabled:cursor-not-allowed"
                    style={{ backgroundColor: ctaBg, color: ctaText, borderRadius: ctaRadius }}
                  >
                    Continuar · {formatCOP(total)}
                  </button>
                  <p className="inline-flex items-center justify-center gap-1.5 text-[12px] text-[#565656]">
                    <ShieldCheck className="w-3.5 h-3.5" /> Compra sin crear una cuenta
                  </p>
                </>
              )}

              {/* Paso 2 · Tus datos */}
              {sheet === "datos" && (
                <>
                  {orderSummary}
                  <div className="flex items-center justify-between">
                    <p className="text-[13px] text-[#565656]">Compra sin crear una cuenta.</p>
                    <button
                      type="button"
                      onClick={() => {
                        setBuyerName("Laura Gómez");
                        setBuyerPhone("+57 300 555 0142");
                        setBuyerEmail("laura.demo@ejemplo.co");
                        setBuyerDepartment("Bogotá D.C.");
                        setBuyerCity("Bogotá");
                        setBuyerAddress("Calle 72 #10-34");
                        setBuyerApt("Apto 302");
                        setBuyerNeighborhood("Chapinero");
                        setBuyerNotes("Portería gris, timbre 2");
                        setFormError("");
                      }}
                      className="text-[12px] font-medium underline text-[#141414]"
                    >
                      Usar datos de prueba
                    </button>
                  </div>
                  <div className="flex flex-col gap-3">
                    <div className="flex flex-col gap-1">
                      <label className="text-[12px] font-medium text-[#565656]">Nombre completo</label>
                      <input
                        value={buyerName}
                        onChange={(e) => setBuyerName(e.target.value)}
                        autoComplete="name"
                        placeholder="Ej. Laura Gómez"
                        className="min-h-[44px] px-3 rounded-[8px] border border-[#E3E3E3] text-[14px]"
                      />
                    </div>
                    <div className="flex flex-col gap-1">
                      <label className="text-[12px] font-medium text-[#565656]">Celular (+57)</label>
                      <input
                        type="tel"
                        autoComplete="tel"
                        value={buyerPhone}
                        onChange={(e) => setBuyerPhone(e.target.value)}
                        placeholder="+57 300 000 0000"
                        className="min-h-[44px] px-3 rounded-[8px] border border-[#E3E3E3] text-[14px]"
                      />
                    </div>
                    <div className="flex flex-col gap-1">
                      <label className="text-[12px] font-medium text-[#565656]">Correo electrónico</label>
                      <input
                        type="email"
                        autoComplete="email"
                        value={buyerEmail}
                        onChange={(e) => setBuyerEmail(e.target.value)}
                        placeholder="correo@ejemplo.com"
                        className="min-h-[44px] px-3 rounded-[8px] border border-[#E3E3E3] text-[14px]"
                      />
                    </div>
                  </div>
                  {allowStorePickup && (
                    <label className="flex items-start gap-2.5 p-3 rounded-[12px] bg-[#F6F6F6] border border-[#E3E3E3] cursor-pointer text-[13px]">
                      <input
                        type="checkbox"
                        checked={effectivePickup}
                        disabled={!allowHomeDelivery}
                        onChange={(e) => setPickupInStore(e.target.checked)}
                        className="mt-0.5 w-4 h-4 accent-[#141414] shrink-0"
                      />
                      <div>
                        <p className="font-semibold text-[#141414]">Recoger en tienda · Gratis</p>
                        <p className="text-[#565656]">{storeInfo.pickupAddress}</p>
                      </div>
                    </label>
                  )}
                  {!effectivePickup && (
                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="flex flex-col gap-1">
                        <label htmlFor="buyer-department" className="text-[12px] font-medium text-[#565656]">Departamento</label>
                        <select
                          id="buyer-department"
                          value={buyerDepartment}
                          onChange={(e) => {
                            const next = e.target.value;
                            setBuyerDepartment(next);
                            const cities = COLOMBIA_DEPARTMENTS.find((d) => d.name === next)?.cities ?? [];
                            setBuyerCity(cities.length === 1 ? cities[0] : "");
                          }}
                          className="min-h-[42px] px-3 rounded-[8px] border border-[#E3E3E3] text-[14px] bg-white"
                        >
                          <option value="">Elige un departamento</option>
                          {COLOMBIA_DEPARTMENTS.map((d) => (
                            <option key={d.name} value={d.name}>{d.name}</option>
                          ))}
                        </select>
                      </div>
                      <div className="flex flex-col gap-1">
                        <label htmlFor="buyer-city" className="text-[12px] font-medium text-[#565656]">Municipio o ciudad</label>
                        <select
                          id="buyer-city"
                          value={buyerCity}
                          onChange={(e) => setBuyerCity(e.target.value)}
                          disabled={!buyerDepartment}
                          className="min-h-[42px] px-3 rounded-[8px] border border-[#E3E3E3] text-[14px] bg-white disabled:bg-[#F6F6F6] disabled:text-[#565656]"
                        >
                          <option value="">{buyerDepartment ? "Elige un municipio" : "Primero elige un departamento"}</option>
                          {(COLOMBIA_DEPARTMENTS.find((d) => d.name === buyerDepartment)?.cities ?? []).map((c) => (
                            <option key={c} value={c}>{c}</option>
                          ))}
                        </select>
                      </div>
                      <div className="col-span-2 flex flex-col gap-1">
                        <label className="text-[12px] font-medium text-[#565656]">Dirección</label>
                        <input
                          value={buyerAddress}
                          onChange={(e) => setBuyerAddress(e.target.value)}
                          autoComplete="street-address"
                          placeholder="Ej. Calle 72 #10-34"
                          className="min-h-[42px] px-3 rounded-[8px] border border-[#E3E3E3] text-[14px]"
                        />
                      </div>
                      <div className="flex flex-col gap-1">
                        <label className="text-[12px] font-medium text-[#565656]">Apartamento / Casa</label>
                        <input
                          value={buyerApt}
                          onChange={(e) => setBuyerApt(e.target.value)}
                          placeholder="Ej. Apto 302"
                          className="min-h-[42px] px-3 rounded-[8px] border border-[#E3E3E3] text-[14px]"
                        />
                      </div>
                      <div className="flex flex-col gap-1">
                        <label className="text-[12px] font-medium text-[#565656]">Barrio</label>
                        <input
                          value={buyerNeighborhood}
                          onChange={(e) => setBuyerNeighborhood(e.target.value)}
                          placeholder="Ej. Chapinero"
                          className="min-h-[42px] px-3 rounded-[8px] border border-[#E3E3E3] text-[14px]"
                        />
                      </div>
                      <div className="col-span-2 flex flex-col gap-1">
                        <label className="text-[12px] font-medium text-[#565656]">Indicaciones de llegada (opcional)</label>
                        <input
                          value={buyerNotes}
                          onChange={(e) => setBuyerNotes(e.target.value)}
                          placeholder="Ej. Portería gris, timbre 2"
                          className="min-h-[42px] px-3 rounded-[8px] border border-[#E3E3E3] text-[14px]"
                        />
                      </div>
                    </div>
                  )}
                  {(shippingCfg.coverage || shippingCfg.eta || shippingCfg.carriers || (effectivePickup && shippingCfg.pickupHours)) && (
                    <div className="text-[12px] text-[#565656] bg-[#F6F6F6] border border-[#E3E3E3] rounded-[8px] px-3 py-2 flex flex-col gap-0.5">
                      {effectivePickup ? (
                        shippingCfg.pickupHours && <span>Horario de recogida: {shippingCfg.pickupHours}</span>
                      ) : (
                        <>
                          {shippingCfg.coverage && <span>Cobertura: {shippingCfg.coverage}</span>}
                          {shippingCfg.eta && <span>Tiempo estimado: {shippingCfg.eta}</span>}
                          {shippingCfg.carriers && <span>Transportadoras: {shippingCfg.carriers}</span>}
                        </>
                      )}
                    </div>
                  )}
                  {policyLinks && (
                    <p className="text-[11.5px] text-[#565656]">Al continuar aceptas las políticas de {storeInfo.name}: {policyLinks}.</p>
                  )}
                  {formError && (
                    <p className="text-[12px] font-medium text-[#141414] bg-[#EBEBEB] px-3 py-2 rounded-[8px]">
                      {formError}
                    </p>
                  )}
                  <label className="flex items-start gap-2.5 p-3 rounded-[12px] bg-[#F6F6F6] border border-[#E3E3E3] cursor-pointer text-[12.5px] text-[#141414]">
                    <input
                      type="checkbox"
                      checked={buyerConsent}
                      onChange={(e) => { setBuyerConsent(e.target.checked); if (e.target.checked) setFormError(""); }}
                      className="mt-0.5 w-4 h-4 accent-[#141414] shrink-0"
                    />
                    <span>{CONSENT_TEXT}</span>
                  </label>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setSheet("cart")}
                      className="min-h-[48px] px-4 rounded-[8px] border border-[#E3E3E3] bg-white text-[14px] font-medium"
                    >
                      Atrás
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (!buyerName.trim() || !buyerPhone.trim() || !buyerEmail.trim()) {
                          setFormError("Completa tu nombre, celular y correo para continuar.");
                          return;
                        }
                        if (!effectivePickup && (!buyerCity.trim() || !buyerAddress.trim())) {
                          setFormError("Completa la ciudad y dirección de entrega, o marca Recoger en tienda.");
                          return;
                        }
                        if (!buyerConsent) {
                          setFormError("Acepta el tratamiento de tus datos para continuar.");
                          return;
                        }
                        setFormError("");
                        setSheet("pago");
                      }}
                      className="flex-1 min-h-[48px] text-white text-[14px] font-semibold tabular-nums"
                      style={{ backgroundColor: ctaBg, color: ctaText, borderRadius: ctaRadius }}
                    >
                      Elegir cómo pagar · {formatCOP(payableTotal)}
                    </button>
                  </div>
                </>
              )}

              {/* Paso 3 · Cierre del pedido: según el flujo elegido en Configuración → Pagos */}
              {sheet === "pago" && (
                <>
                  {orderSummary}
                  {checkoutFlow === "bold" && (
                    <>
                      <div className="flex flex-col gap-2">
                        {methodOptions.map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            aria-pressed={effectiveMethod === m.id}
                            onClick={() => setPayMethod(m.id)}
                            className={`text-left p-3 rounded-[10px] border transition-colors ${
                              effectiveMethod === m.id ? "border-[#141414] bg-[#EBEBEB]" : "border-[#E3E3E3] bg-white"
                            }`}
                          >
                            <p className="text-[14px] font-semibold">{m.title}</p>
                            <p className="text-[12px] text-[#565656] tabular-nums">{m.desc}</p>
                          </button>
                        ))}
                      </div>

                      {selectedMethodNote && (
                        <p className="text-[12.5px] text-[#141414] bg-[#F6F6F6] border border-[#E3E3E3] rounded-[8px] px-3 py-2">{selectedMethodNote}</p>
                      )}

                      {effectiveMethod === "key" && (
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText("DEMO-TIENDA");
                            setCopiedKey(true);
                            setTimeout(() => setCopiedKey(false), 2000);
                          }}
                          className="min-h-[38px] px-3 rounded-[8px] border border-[#141414] bg-white text-[13px] font-medium"
                        >
                          {copiedKey ? "Llave DEMO-TIENDA copiada" : "Copiar llave DEMO-TIENDA"}
                        </button>
                      )}

                      {/* Selector de escenario de prueba (solo demo) */}
                      <div className="p-3 rounded-[10px] border border-[#E3E3E3] bg-[#F6F6F6] flex flex-col gap-2">
                        <p className="text-[11.5px] font-semibold text-[#565656]">Escenario de prueba (demo)</p>
                        <div className="grid grid-cols-2 gap-1.5">
                          {([
                            { id: "approved", label: "Aprobado" },
                            { id: "pending", label: "Pendiente" },
                            { id: "declined", label: "Rechazado" },
                            { id: "expired", label: "Vencido" },
                          ] as const).map((sc) => (
                            <button
                              key={sc.id}
                              type="button"
                              aria-pressed={payOutcome === sc.id}
                              onClick={() => setPayOutcome(sc.id)}
                              className={`min-h-[34px] px-2 rounded-[8px] border text-[12px] font-medium transition-colors ${
                                payOutcome === sc.id
                                  ? "bg-[#141414] text-white border-[#141414]"
                                  : "bg-white text-[#565656] border-[#E3E3E3] hover:text-[#141414]"
                              }`}
                              style={payOutcome === sc.id ? { backgroundColor: "#141414", color: "#FFFFFF" } : undefined}
                            >
                              {sc.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    </>
                  )}

                  {checkoutFlow === "whatsapp" && (
                    <div className="p-3.5 rounded-[10px] border border-[#E3E3E3] bg-[#F6F6F6] text-[13px] text-[#141414] flex flex-col gap-1.5">
                      <p className="font-semibold">Cierra tu compra por WhatsApp</p>
                      <p className="text-[#565656]">
                        Se abrirá WhatsApp con el resumen de tu pedido ({cartCount} {cartCount === 1 ? "producto" : "productos"}, total {formatCOP(payableTotal)}). La tienda te confirmará el pago y la entrega por ahí.
                      </p>
                    </div>
                  )}

                  {checkoutFlow === "lety" && (
                    <div className="p-3.5 rounded-[10px] border border-[#E3E3E3] bg-[#F6F6F6] text-[13px] text-[#141414] flex flex-col gap-1.5">
                      <p className="font-semibold">Continúa con el asistente de Lety.ai</p>
                      <p className="text-[#565656]">
                        {letyLink.kind === "external"
                          ? "Se abrirá el asistente de la tienda en otra pestaña para cerrar tu pedido y darle seguimiento."
                          : "La tienda todavía no configuró el enlace de Lety.ai. Elige otro flujo en Configuración → Pagos."}
                      </p>
                    </div>
                  )}

                  {formError && (
                    <p role="alert" className="text-[12px] font-medium text-[#141414] bg-[#EBEBEB] px-3 py-2 rounded-[8px]">
                      {formError}
                    </p>
                  )}

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setSheet("datos")}
                      className="min-h-[48px] px-4 rounded-[8px] border border-[#E3E3E3] bg-white text-[14px] font-medium"
                    >
                      Atrás
                    </button>
                    <button
                      type="button"
                      disabled={paying || cartEmpty || (checkoutFlow === "lety" && letyLink.kind !== "external")}
                      onClick={() => void completeCheckout()}
                      className="flex-1 min-h-[48px] text-white text-[14px] font-semibold tabular-nums disabled:opacity-40 disabled:cursor-not-allowed"
                      style={{ backgroundColor: ctaBg, color: ctaText, borderRadius: ctaRadius }}
                    >
                      {paying
                        ? "Procesando…"
                        : checkoutFlow === "whatsapp"
                        ? `Enviar resumen por WhatsApp · ${formatCOP(payableTotal)}`
                        : checkoutFlow === "lety"
                        ? `Continuar con Lety.ai · ${formatCOP(payableTotal)}`
                        : `Simular pago · ${formatCOP(payableTotal)}`}
                    </button>
                  </div>
                </>
              )}

{/* Paso 4 · Resultado */}
              {sheet === "resultado" && (
                <div className="py-2 flex flex-col items-center text-center gap-3">
                  {storeInfo.logo ? (
                    <img
                      src={storeInfo.logo}
                      alt={storeInfo.name}
                      className="w-12 h-12 rounded-[12px] object-cover border border-[#E3E3E3]"
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-[12px] bg-[#141414] text-white text-[18px] font-bold flex items-center justify-center">
                      {(storeInfo.name || "M").charAt(0).toUpperCase()}
                    </div>
                  )}
                  <CheckCircle2 className="w-8 h-8 text-[#141414]" />
                  <div>
                    <p className="text-[16px] font-semibold">
                      {payOutcome === "approved" && `¡Gracias por tu compra en ${storeInfo.name}!`}
                      {payOutcome === "pending" && (checkoutFlow === "whatsapp" ? "Tu pedido quedó listo para cerrar por WhatsApp" : checkoutFlow === "lety" ? "Tu pedido sigue con el asistente de Lety.ai" : "Estamos verificando tu pago de prueba")}
                      {payOutcome === "declined" && "El pago de prueba fue rechazado"}
                      {payOutcome === "expired" && "La sesión de pago de prueba venció"}
                    </p>
                    {payOutcome === "approved" && (
                      <p className="text-[12px] text-[#565656] mt-0.5">
                        Tu pedido fue recibido. Pronto te contactaremos por WhatsApp para coordinar la entrega.
                      </p>
                    )}
                  </div>
                  <div className="w-full text-left p-3.5 rounded-[12px] bg-[#F6F6F6] border border-[#E3E3E3] text-[12.5px] flex flex-col gap-2 tabular-nums">
                    <div className="flex items-center justify-between pb-1.5 border-b border-[#E3E3E3]">
                      <span className="text-[#565656]">Referencia</span>
                      <div className="flex items-center gap-2">
                        <strong className="text-[#141414]">{orderRef}</strong>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(orderRef);
                            showToast("Referencia copiada");
                          }}
                          className="text-[11px] font-medium underline text-[#565656] hover:text-[#141414]"
                        >
                          Copiar
                        </button>
                      </div>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#565656]">Comprador</span>
                      <span className="font-medium text-right">{buyerName || "Comprador invitado"}</span>
                    </div>
                    {buyerPhone && (
                      <div className="flex justify-between">
                        <span className="text-[#565656]">Celular</span>
                        <span>{buyerPhone}</span>
                      </div>
                    )}
                    <div className="flex justify-between">
                      <span className="text-[#565656]">Entrega</span>
                      <span className="text-right max-w-[65%]">
                        {effectivePickup
                          ? `Retiro en tienda (${storeInfo.pickupAddress})`
                          : [buyerAddress, buyerApt, buyerNeighborhood, buyerCity, buyerDepartment].filter(Boolean).join(", ")}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#565656]">Pago</span>
                      <span>{lastMethodLabel || "Pago de prueba"}</span>
                    </div>
                    <div className="border-t border-[#E3E3E3] pt-1.5 flex flex-col gap-1">
                      {cartLines.map((line) => (
                        <div key={line.key} className="flex justify-between gap-2">
                          <span>
                            {line.name} (×{line.qty})
                          </span>
                          <span className="font-medium shrink-0">{formatCOP(line.priceCOP)}</span>
                        </div>
                      ))}
                      {(serverOrder ? serverOrder.shippingCOP > 0 : !effectivePickup && shippingCOP > 0) && (
                        <div className="flex justify-between gap-2">
                          <span>Envío</span>
                          <span className="font-medium shrink-0">{formatCOP(serverOrder ? serverOrder.shippingCOP : shippingCOP)}</span>
                        </div>
                      )}
                      {!serverOrder && bundleSavings > 0 && (
                        <div className="flex justify-between text-[#565656]">
                          <span>Descuento Bundle</span>
                          <span>-{formatCOP(bundleSavings)}</span>
                        </div>
                      )}
                      {(serverOrder ? serverOrder.discountCOP > 0 : discount > 0) && (
                        <div className="flex justify-between text-[#565656]">
                          <span>Cupón ({serverOrder?.coupon?.code ?? appliedCoupon?.code})</span>
                          <span>-{formatCOP(serverOrder ? serverOrder.discountCOP : discount)}</span>
                        </div>
                      )}
                    </div>
                    {/* El total que manda es el que confirmó la tienda, no el que calculó este navegador. */}
                    <div className="flex justify-between text-[14px] font-bold pt-1.5 border-t border-[#E3E3E3]">
                      <span>Total pagado (demo)</span>
                      <span>{formatCOP(serverOrder ? serverOrder.totalCOP : payableTotal)}</span>
                    </div>
                    {serverOrder && serverOrder.totalCOP !== payableTotal && (
                      <p className="text-[11px] text-[#565656]">
                        La tienda confirmó este total. Si no coincide con lo que viste antes, es porque algún precio o
                        promoción cambió mientras comprabas.
                      </p>
                    )}
                    <p className="text-[11px] text-[#565656] pt-0.5">No hubo cobro ni despacho real.</p>
                  </div>

                  {(() => {
                    const methodId = PAYMENT_METHODS.find((m) => m.label === lastMethodLabel)?.id ?? "";
                    const instruction = payments.instructions[methodId]?.trim();
                    return instruction ? (
                      <p className="w-full text-left text-[12.5px] bg-[#F6F6F6] border border-[#E3E3E3] rounded-[8px] px-3 py-2">{instruction}</p>
                    ) : null;
                  })()}
                  {!effectivePickup && shippingCfg.eta && payOutcome !== "declined" && payOutcome !== "expired" && (
                    <p className="w-full text-left text-[12.5px] text-[#565656]">Tiempo estimado de entrega: {shippingCfg.eta}.</p>
                  )}
                  {hasDigital && shippingCfg.digitalDelivery && payOutcome === "approved" && (
                    <p className="w-full text-left text-[12.5px] text-[#565656]">Los productos digitales llegarán a tu correo{buyerEmail ? " (" + buyerEmail + ")" : ""}.</p>
                  )}
                  {/* Oferta posterior a compra (opcional, compra separada) */}
                  {payOutcome === "approved" && postRule?.active === true && includeMain && !addedCap && (
                    <div className="w-full text-left p-3 rounded-[10px] border border-[#141414] bg-white flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-[12px] font-semibold">{postRule.name || "Oferta posterior a compra"}</p>
                        <p className="text-[12px] text-[#565656] truncate">
                          {postRule.desc || `Añade ${capItem.name} en un pedido separado`} · {formatCOP(postRule.priceCOP || capItem.priceCOP)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setAddedCap(true);
                          setSheet("pago");
                        }}
                        className="min-h-[36px] px-3 text-white text-[12px] font-medium shrink-0"
                        style={{ backgroundColor: ctaBg, color: ctaText, borderRadius: ctaRadius }}
                      >
                        Agregar
                      </button>
                    </div>
                  )}
                  <div className="flex flex-wrap gap-2 w-full">
                    {(payOutcome === "declined" || payOutcome === "expired") && (
                      <button
                        type="button"
                        onClick={() => setSheet("pago")}
                        className="flex-1 min-h-[44px] px-4 rounded-[8px] bg-[#141414] text-white text-[14px] font-medium"
                        style={{ backgroundColor: "#141414", color: "#FFFFFF" }}
                      >
                        Elegir otro método
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        const shareText = `¡Acabo de comprar ${includeMain ? mainItem.name : extraCartItems[0]?.name ?? "mis productos"} en ${storeInfo.name}! Mira el live aquí:`;
                        if (navigator.share) {
                          navigator.share({ title: storeInfo.name, text: shareText, url: liveUrl }).catch(() => {
                            navigator.clipboard?.writeText(liveUrl);
                            showToast("Enlace copiado");
                          });
                        } else {
                          navigator.clipboard?.writeText(liveUrl);
                          showToast("Enlace copiado");
                        }
                      }}
                      className="flex-1 min-h-[44px] px-4 rounded-[8px] border border-[#141414] bg-white text-[#141414] text-[14px] font-medium inline-flex items-center justify-center gap-1.5 hover:bg-[#EBEBEB]"
                    >
                      <Share2 className="w-4 h-4" /> Compartir
                    </button>
                    <button
                      type="button"
                      onClick={() => setSheet("none")}
                      className="flex-1 min-h-[44px] px-4 rounded-[8px] border border-[#E3E3E3] bg-white text-[14px] font-medium"
                    >
                      Volver al video
                    </button>
                  </div>

                  {/* Información comercial, NIT, contacto y redes sociales */}
                  <div className="w-full pt-3 mt-1 border-t border-[#E3E3E3] flex flex-col items-center gap-2 text-[11.5px] text-[#565656]">
                    <p className="font-semibold text-[#141414] tabular-nums">
                      {extraSettings.legalName} · NIT {extraSettings.taxId}
                    </p>
                    <p className="inline-flex items-center gap-1 text-center">
                      <MapPin className="w-3.5 h-3.5 shrink-0" />
                      <span>{storeInfo.pickupAddress}</span>
                    </p>
                    <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
                      <a href={`mailto:${extraSettings.email}`} className="inline-flex items-center gap-1 hover:text-[#141414]">
                        <Mail className="w-3 h-3" /> {extraSettings.email}
                      </a>
                      <a href={whatsappHref} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 hover:text-[#141414] tabular-nums">
                        <MessageCircle className="w-3 h-3" /> {extraSettings.whatsapp}
                      </a>
                    </div>
                    <p className="text-[11px]">{livePrefs.businessHours ?? "Lun–Sáb · 9:00 a. m. a 6:00 p. m."}</p>
                    {policyLinks && <div className="text-center">{policyLinks}</div>}
                    <div className="flex items-center justify-center gap-2 pt-1">
                      {extraSettings.instagram && (
                        <a
                          href={extraSettings.instagram.startsWith("http") ? extraSettings.instagram : `https://instagram.com/${extraSettings.instagram.replace(/^@/, "")}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label="Instagram"
                          className="w-8 h-8 rounded-full border border-[#E3E3E3] bg-white text-[#141414] inline-flex items-center justify-center hover:bg-[#EBEBEB]"
                        >
                          <Instagram className="w-3.5 h-3.5" />
                        </a>
                      )}
                      {extraSettings.tiktok && (
                        <a
                          href={extraSettings.tiktok.startsWith("http") ? extraSettings.tiktok : `https://tiktok.com/@${extraSettings.tiktok.replace(/^@/, "")}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label="TikTok"
                          className="w-8 h-8 rounded-full border border-[#E3E3E3] bg-white text-[#141414] inline-flex items-center justify-center hover:bg-[#EBEBEB]"
                        >
                          <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 fill-current" aria-hidden="true">
                            <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-2.88 2.5 2.89 2.89 0 0 1-2.89-2.89 2.89 2.89 0 0 1 2.89-2.89c.28 0 .54.04.79.1v-3.5a6.37 6.37 0 0 0-.79-.05A6.34 6.34 0 0 0 3.15 15a6.34 6.34 0 0 0 6.34 6.34 6.34 6.34 0 0 0 6.34-6.34V8.76a8.26 8.26 0 0 0 4.76 1.5V6.81a4.84 4.84 0 0 1-1-.12Z" />
                          </svg>
                        </a>
                      )}
                      {extraSettings.facebook && (
                        <a
                          href={extraSettings.facebook.startsWith("http") ? extraSettings.facebook : `https://${extraSettings.facebook}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label="Facebook"
                          className="w-8 h-8 rounded-full border border-[#E3E3E3] bg-white text-[#141414] inline-flex items-center justify-center hover:bg-[#EBEBEB]"
                        >
                          <Facebook className="w-3.5 h-3.5" />
                        </a>
                      )}
                      {extraSettings.youtube && (
                        <a
                          href={extraSettings.youtube.startsWith("http") ? extraSettings.youtube : `https://${extraSettings.youtube}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label="YouTube"
                          className="w-8 h-8 rounded-full border border-[#E3E3E3] bg-white text-[#141414] inline-flex items-center justify-center hover:bg-[#EBEBEB]"
                        >
                          <Youtube className="w-3.5 h-3.5" />
                        </a>
                      )}
                      <a
                        href={whatsappHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label="WhatsApp"
                        className="w-8 h-8 rounded-full border border-[#E3E3E3] bg-white text-[#141414] inline-flex items-center justify-center hover:bg-[#EBEBEB]"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  </div>
                </div>
              )}
          </aside>
        </div>
      )}
      </div>

      {/* Políticas de la tienda (texto escrito en Configuración → Políticas) */}
      {policyOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-[#141414]/55 p-4"
          onClick={() => setPolicyOpen(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Políticas de la tienda"
        >
          <div
            className="w-full max-w-[520px] max-h-[82dvh] rounded-[16px] bg-white text-[#141414] shadow-2xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 p-4 border-b border-[#E3E3E3]">
              <h2 className="text-[16px] font-semibold leading-tight">{policyOpen}</h2>
              <button
                type="button"
                onClick={() => setPolicyOpen(null)}
                aria-label="Cerrar políticas"
                className="w-[36px] h-[36px] shrink-0 rounded-[8px] border border-[#E3E3E3] inline-flex items-center justify-center hover:bg-[#EBEBEB]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {policyList.length > 1 && (
              <div className="flex flex-wrap gap-1.5 px-4 pt-3">
                {policyList.map((title) => (
                  <button
                    key={title}
                    type="button"
                    aria-pressed={policyOpen === title}
                    onClick={() => setPolicyOpen(title)}
                    className={`px-2.5 py-1 rounded-full border text-[11.5px] font-medium ${
                      policyOpen === title ? "bg-[#141414] text-white border-[#141414]" : "bg-white text-[#565656] border-[#E3E3E3]"
                    }`}
                  >
                    {title}
                  </button>
                ))}
              </div>
            )}
            <div className="p-4 overflow-y-auto text-[13.5px] leading-[21px] whitespace-pre-wrap">
              {(policiesMap[policyOpen] ?? "").trim() || "La tienda aún no publicó este texto."}
            </div>
          </div>
        </div>
      )}
      {/* Botón flotante de WhatsApp (solo cuando está activo en /configuracion, oculto en mockup móvil) */}
      {showWhatsappFloat && previewDevice !== "mobile" && (
        <a
          href={whatsappHref}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Escribir por WhatsApp"
          className={`fixed z-30 inline-flex items-center gap-2 rounded-full bg-[#141414] text-white text-[13px] font-medium border border-white/20 shadow-lg hover:opacity-90 transition-opacity lg:bottom-5 lg:right-5 lg:min-h-[44px] lg:px-4 max-lg:top-[58px] max-lg:right-3 max-lg:w-[34px] max-lg:h-[34px] max-lg:justify-center ${
            sheet !== "none" ? "max-lg:hidden" : ""
          }`}
        >
          <MessageCircle className="w-4 h-4 shrink-0" />
          <span className="hidden lg:inline">WhatsApp</span>
        </a>
      )}
    </div>
  );
}
