// Datos que se envían a los Agentes IA. Solo información de la tienda: productos, precios, packs, envíos, pagos,
// políticas y cifras agregadas. Nunca nombres, teléfonos ni correos de compradores.
import type { Product } from "./store";
import { isPackOffer, loadOffers, resolvePack } from "./offers";
import { PAYMENT_METHODS, loadPayments, shippingFromPrefs, type ShippingConfig } from "./settings";
import { computeDashboard, type DashboardData, type Period } from "./analytics";
import { loadAllOrders } from "./orders";
import { loadEvents } from "./events";

const EXTRA_KEY = "mi_tienda_extra_settings_v1";
const LIVE_KEY = "mi_tienda_live_prefs_v1";

function readObject(key: string): Record<string, unknown> {
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? "null");
    return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}
const text = (v: unknown) => (typeof v === "string" ? v : "");

export interface StoreFacts {
  storeName: string;
  legalName: string;
  taxId: string;
  whatsapp: string;
  email: string;
  shipping: ShippingConfig;
  paymentMethods: string[];
  products: Array<{ name: string; price: number; description: string; sizes: Array<{ size: string; stock: number }>; tracked: boolean }>;
  packs: Array<{ name: string; price: number; compareAt: number; pct: number }>;
}

/** Lo que la tienda ya tiene configurado. Lo usan los dos agentes para no pedir de nuevo lo que ya existe. */
export function storeFacts(storeName: string, products: Product[]): StoreFacts {
  const extra = readObject(EXTRA_KEY);
  const prefs = readObject(LIVE_KEY);
  const payments = loadPayments();
  const offers = loadOffers();
  const packs = offers
    .filter((o) => o.active && isPackOffer(o))
    .map((rule) => resolvePack(rule, products))
    .filter((p): p is NonNullable<typeof p> => p !== null)
    .map((p) => ({ name: p.rule.name, price: p.priceCOP, compareAt: p.compareAtCOP, pct: p.discountPct }));
  return {
    storeName,
    legalName: text(extra.legalName),
    taxId: text(extra.taxId),
    whatsapp: text(extra.whatsapp),
    email: text(extra.email),
    shipping: shippingFromPrefs(prefs),
    paymentMethods: PAYMENT_METHODS.filter((m) => payments.enabled[m.id]).map((m) => m.label),
    products: products.map((p) => ({
      name: p.name,
      price: p.priceCOP,
      description: p.description,
      sizes: p.variants.map((v) => ({ size: v.size, stock: v.stock })),
      tracked: p.trackInventory !== false,
    })),
    packs,
  };
}

/** Entrada del agente de políticas: datos reales de la tienda y las decisiones que pide el asistente. */
export function policyInput(facts: StoreFacts, decisions: { city: string; returnDays: number; warrantyMonths: number }) {
  return {
    storeName: facts.storeName,
    legalName: facts.legalName,
    taxId: facts.taxId,
    whatsapp: facts.whatsapp,
    email: facts.email,
    city: decisions.city,
    returnDays: decisions.returnDays,
    warrantyMonths: decisions.warrantyMonths,
    shipping: facts.shipping,
    paymentMethods: facts.paymentMethods,
  };
}

/** Entrada del agente de ventas: catálogo, packs, envíos, pagos y política de cambios. */
export function salesInput(facts: StoreFacts, liveTitle: string, returnDays: number) {
  return {
    storeName: facts.storeName,
    whatsapp: facts.whatsapp,
    liveTitle,
    returnDays,
    products: facts.products,
    packs: facts.packs,
    shipping: facts.shipping,
    paymentMethods: facts.paymentMethods,
  };
}

/** Políticas ya publicadas, recortadas: el agente de ventas puede citarlas sin copiarlas enteras. */
export function publishedPolicySummary(): Record<string, string> {
  const raw = readObject("mi_tienda_policies_v1");
  return Object.fromEntries(Object.entries(raw).filter(([, v]) => typeof v === "string").map(([k, v]) => [k, (v as string).slice(0, 300)]));
}

/** Cifras del periodo para el análisis de informes. Sin datos de compradores. */
export function reportSnapshot(period: Period, products: Product[], broadcasts: Array<{ id: string; title: string; status: string }>, now = new Date()) {
  const d: DashboardData = computeDashboard({
    period,
    now,
    orders: loadAllOrders(),
    events: loadEvents(),
    products,
    broadcasts,
  });
  return {
    period: d.label,
    viewers: d.kpis.viewers.value,
    orders: d.kpis.orders.value,
    salesCOP: d.kpis.salesCOP.value,
    conversionPct: d.kpis.conversionPct,
    approvalRatePct: d.kpis.approvalRatePct,
    avgTicketCOP: d.kpis.avgTicketCOP.value,
    discountsCOP: d.kpis.discountsCOP,
    funnelCarts: d.funnel[2]?.count ?? 0,
    abandonedCount: d.abandoned.count,
    abandonedValueCOP: d.abandoned.valueCOP,
    outOfStock: d.inventory.outOfStock.map((p) => `${p.name} (${p.sizes.join(", ")})`),
    lowStock: d.inventory.low.map((p) => `${p.name} (${p.sizes.join(", ")})`),
    topProducts: d.topProducts.map((p) => ({ name: p.name, units: p.units, revenueCOP: p.revenueCOP })),
    byPayment: d.byPayment.map((g) => ({ label: g.label, orders: g.orders, pct: g.pct })),
    byUtm: d.byUtm.map((g) => ({ label: g.label, orders: g.orders, pct: g.pct })),
    coupons: d.coupons.map((c) => ({ code: c.code, uses: c.uses })),
  };
}
