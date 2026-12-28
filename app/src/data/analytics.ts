// Cálculo de la analítica del negocio (Inicio, Pedidos → Carritos). Sin dependencias: se prueba con `node --test`.
// Todo sale de pedidos y eventos reales; si no hay datos, se devuelven ceros y listas vacías (nunca cifras inventadas).

export type Period = "hoy" | "semana" | "mes";

export interface OrderItemLike {
  sku: string;
  name: string;
  priceCOP: number;
  qty?: number;
}
export interface OrderLike {
  reference: string;
  broadcast: string;
  isoDate?: string;
  createdAt?: string;
  buyerName: string;
  items: OrderItemLike[];
  coupon?: string;
  discountCOP: number;
  shippingCOP?: number;
  paymentMethod?: string;
  utm?: string;
  totalCOP: number;
  paymentStatus: "Aprobado" | "Pendiente" | "Rechazado";
  pickupStatus: "Por entregar" | "Entregado" | "Cancelado";
}
export interface ProductLike {
  id: string;
  sku: string;
  name: string;
  status?: string;
  trackInventory?: boolean;
  priceCOP: number;
  costCOP?: number;
  variants: Array<{ size: string; stock: number }>;
}
export interface BroadcastLike {
  id: string;
  title: string;
  status: string;
}
export type EventType = "view" | "product_click" | "add_to_cart" | "begin_checkout" | "checkout_data" | "purchase";
export interface AnalyticsEvent {
  ts: string;
  type: EventType;
  sid: string;
  broadcast?: string;
  utm?: string;
  valueCOP?: number;
  items?: string;
  name?: string;
  phone?: string;
  orderRef?: string;
  outcome?: "approved" | "pending" | "declined" | "expired";
  /** Identificador único del evento. Permite que el servidor ignore reenvíos. Los eventos antiguos no lo tienen. */
  id?: string;
  /** Producto tocado (solo en `product_click`). */
  productId?: string;
  productSku?: string;
}

export const LOW_STOCK_UNITS = 3;
export const ABANDON_AFTER_MIN = 30;
const DAY_MS = 86_400_000;
const WEEKDAYS = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];

// ------------------------------------------------------------------ fechas
const startOfDay = (d: Date) => {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
};
const addDays = (d: Date, n: number) => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};
export const PERIOD_LABEL: Record<Period, string> = { hoy: "Hoy", semana: "7 días", mes: "30 días" };

/** Rango actual y rango anterior comparable (para "vs periodo anterior"). Límites inclusivos, en milisegundos. */
export function periodRanges(period: Period, now: Date) {
  const days = period === "hoy" ? 1 : period === "semana" ? 7 : 30;
  const start = addDays(startOfDay(now), -(days - 1));
  const cur = { from: start.getTime(), to: now.getTime() };
  const prev =
    period === "hoy"
      ? { from: addDays(start, -1).getTime(), to: addDays(now, -1).getTime() }
      : { from: addDays(start, -days).getTime(), to: start.getTime() - 1 };
  return { days, cur, prev };
}

/** Momento del pedido: `createdAt` si existe; si no, el mediodía local de `isoDate`. */
export function orderTime(o: Pick<OrderLike, "createdAt" | "isoDate">): number {
  if (o.createdAt) {
    const t = Date.parse(o.createdAt);
    if (!Number.isNaN(t)) return t;
  }
  if (o.isoDate && /^\d{4}-\d{2}-\d{2}$/.test(o.isoDate)) {
    const [y, m, d] = o.isoDate.split("-").map(Number);
    return new Date(y, m - 1, d, 12, 0, 0).getTime();
  }
  return Number.NaN;
}
const inRange = (t: number, r: { from: number; to: number }) => t >= r.from && t <= r.to;

// ---------------------------------------------------------------- helpers
export function itemUnits(it: OrderItemLike): number {
  if (typeof it.qty === "number" && it.qty > 0) return Math.floor(it.qty);
  const m = /\s[×x](\d+)$/.exec(it.name);
  return m ? Math.max(1, Number(m[1])) : 1;
}
export const itemBaseName = (name: string) => name.replace(/\s[×x]\d+$/, "").trim();
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 1000) / 10 : 0);
const delta = (cur: number, prev: number) => (prev > 0 ? Math.round(((cur - prev) / prev) * 1000) / 10 : null);

// -------------------------------------------------------------- embudo
const FUNNEL_LABELS = ["Espectadores únicos", "Clics en producto", "Carritos creados", "Inicios de checkout", "Compras aprobadas"];

function eventRank(e: AnalyticsEvent): number {
  switch (e.type) {
    case "view":
      return 0;
    case "product_click":
      return 1;
    case "add_to_cart":
      return 2;
    case "begin_checkout":
    case "checkout_data":
      return 3;
    case "purchase":
      return e.outcome === "approved" ? 4 : 3;
  }
}

/** Cada persona (sesión) cuenta en la etapa más avanzada que alcanzó y en todas las anteriores. */
export function funnelFromEvents(events: AnalyticsEvent[]) {
  const best = new Map<string, number>();
  for (const e of events) best.set(e.sid, Math.max(best.get(e.sid) ?? 0, eventRank(e)));
  const counts = FUNNEL_LABELS.map((_, i) => [...best.values()].filter((r) => r >= i).length);
  return FUNNEL_LABELS.map((label, i) => ({ label, count: counts[i], pct: i === 0 ? (counts[0] ? 100 : 0) : pct(counts[i], counts[0]) }));
}

// ------------------------------------------------------ carritos abandonados
export interface AbandonedCart {
  sid: string;
  lastTs: string;
  minutesAgo: number;
  valueCOP: number;
  items: string;
  step: "Paso 1 · Carrito" | "Paso 2 · Datos" | "Paso 3 · Pago";
  name?: string;
  phone?: string;
  broadcast?: string;
}
const CART_TYPES: EventType[] = ["add_to_cart", "begin_checkout", "checkout_data"];

/** Personas que armaron un carrito y no terminaron la compra (sin actividad hace más de `idleMin` minutos). */
export function abandonedCarts(events: AnalyticsEvent[], now: Date, idleMin = ABANDON_AFTER_MIN): AbandonedCart[] {
  const bySid = new Map<string, AnalyticsEvent[]>();
  for (const e of events) {
    const list = bySid.get(e.sid) ?? [];
    list.push(e);
    bySid.set(e.sid, list);
  }
  const out: AbandonedCart[] = [];
  for (const [sid, list] of bySid) {
    const sorted = [...list].sort((a, b) => Date.parse(a.ts) - Date.parse(b.ts));
    const cartEvents = sorted.filter((e) => CART_TYPES.includes(e.type));
    if (cartEvents.length === 0) continue;
    const last = cartEvents[cartEvents.length - 1];
    const lastCartTs = Date.parse(last.ts);
    const converted = sorted.filter((e) => e.type === "purchase" && (e.outcome === "approved" || e.outcome === "pending"));
    const lastBuy = converted.length ? Date.parse(converted[converted.length - 1].ts) : -Infinity;
    if (lastCartTs <= lastBuy) continue;
    const minutesAgo = Math.floor((now.getTime() - lastCartTs) / 60_000);
    if (minutesAgo < idleMin) continue;
    const afterBuy = cartEvents.filter((e) => Date.parse(e.ts) > lastBuy);
    const withValue = [...afterBuy].reverse().find((e) => (e.valueCOP ?? 0) > 0);
    const withItems = [...afterBuy].reverse().find((e) => e.items);
    const withContact = [...afterBuy].reverse().find((e) => e.phone || e.name);
    out.push({
      sid,
      lastTs: last.ts,
      minutesAgo,
      valueCOP: withValue?.valueCOP ?? 0,
      items: withItems?.items ?? "Productos del carrito",
      step: last.type === "add_to_cart" ? "Paso 1 · Carrito" : last.type === "begin_checkout" ? "Paso 2 · Datos" : "Paso 3 · Pago",
      name: withContact?.name,
      phone: withContact?.phone,
      broadcast: last.broadcast,
    });
  }
  return out.sort((a, b) => a.minutesAgo - b.minutesAgo);
}

// ------------------------------------------------------------- inventario
export function inventorySummary(products: ProductLike[]) {
  const active = products.filter((p) => (p.status ?? "Activo") === "Activo");
  // Sin control de inventario no hay agotados ni alertas; su valor no se suma al inventario.
  const tracked = active.filter((p) => p.trackInventory !== false);
  const outOfStock: Array<{ id: string; name: string; sizes: string[] }> = [];
  const low: Array<{ id: string; name: string; sizes: string[]; units: number }> = [];
  let units = 0;
  let valueAtPrice = 0;
  let valueAtCost = 0;
  let allHaveCost = active.length > 0;
  for (const p of tracked) {
    const stock = sum(p.variants.map((v) => Math.max(0, v.stock)));
    units += stock;
    valueAtPrice += stock * p.priceCOP;
    if (typeof p.costCOP === "number" && p.costCOP > 0) valueAtCost += stock * p.costCOP;
    else allHaveCost = false;
    const zero = p.variants.filter((v) => v.stock <= 0).map((v) => v.size);
    const few = p.variants.filter((v) => v.stock > 0 && v.stock <= LOW_STOCK_UNITS);
    if (zero.length) outOfStock.push({ id: p.id, name: p.name, sizes: zero });
    if (few.length) low.push({ id: p.id, name: p.name, sizes: few.map((v) => `${v.size} (${v.stock})`), units: sum(few.map((v) => v.stock)) });
  }
  return { activeProducts: active.length, units, valueAtPrice, valueAtCost: allHaveCost ? valueAtCost : null, outOfStock, low };
}

// -------------------------------------------------------------- dashboard
export interface AlertItem {
  id: string;
  level: "alto" | "medio" | "info";
  text: string;
  to?: string;
}
export interface DashboardInput {
  period: Period;
  now: Date;
  orders: OrderLike[];
  events: AnalyticsEvent[];
  products: ProductLike[];
  broadcasts: BroadcastLike[];
  isSampleOrder?: (o: OrderLike) => boolean;
  flags?: { trackingConfigured?: boolean };
}
interface Group {
  label: string;
  orders: number;
  salesCOP: number;
  pct: number;
}

function groupApproved(orders: OrderLike[], key: (o: OrderLike) => string): Group[] {
  const map = new Map<string, { orders: number; salesCOP: number }>();
  for (const o of orders) {
    const k = key(o);
    const cur = map.get(k) ?? { orders: 0, salesCOP: 0 };
    cur.orders += 1;
    cur.salesCOP += o.totalCOP;
    map.set(k, cur);
  }
  const total = orders.length;
  return [...map.entries()]
    .map(([label, v]) => ({ label, orders: v.orders, salesCOP: v.salesCOP, pct: pct(v.orders, total) }))
    .sort((a, b) => b.salesCOP - a.salesCOP || a.label.localeCompare(b.label));
}

function buildBars(period: Period, now: Date, approved: OrderLike[]) {
  const today0 = startOfDay(now).getTime();
  if (period === "hoy") {
    const labels = ["12am", "4am", "8am", "12pm", "4pm", "8pm"];
    const bars = labels.map((label) => ({ label, value: 0 }));
    for (const o of approved) bars[Math.min(5, Math.floor((orderTime(o) - today0) / (4 * 3_600_000)))].value += o.totalCOP;
    return bars;
  }
  if (period === "semana") {
    const bars = Array.from({ length: 7 }, (_, i) => {
      const d = addDays(startOfDay(now), i - 6);
      return { label: WEEKDAYS[d.getDay()], value: 0, from: d.getTime() };
    });
    for (const o of approved) {
      const idx = Math.min(6, Math.max(0, Math.floor((orderTime(o) - bars[0].from) / DAY_MS)));
      bars[idx].value += o.totalCOP;
    }
    return bars.map(({ label, value }) => ({ label, value }));
  }
  const first = addDays(startOfDay(now), -29);
  const bars = Array.from({ length: 6 }, (_, i) => {
    const d = addDays(first, i * 5);
    return { label: `${d.getDate()}/${d.getMonth() + 1}`, value: 0 };
  });
  for (const o of approved) {
    const idx = Math.min(5, Math.max(0, Math.floor((orderTime(o) - first.getTime()) / (5 * DAY_MS))));
    bars[idx].value += o.totalCOP;
  }
  return bars;
}

export function computeDashboard(input: DashboardInput) {
  const { period, now, orders, events, products, broadcasts } = input;
  const { cur, prev } = periodRanges(period, now);
  const inCur = orders.filter((o) => inRange(orderTime(o), cur));
  const inPrev = orders.filter((o) => inRange(orderTime(o), prev));
  const approved = inCur.filter((o) => o.paymentStatus === "Aprobado");
  const approvedPrev = inPrev.filter((o) => o.paymentStatus === "Aprobado");

  const sales = sum(approved.map((o) => o.totalCOP));
  const salesPrev = sum(approvedPrev.map((o) => o.totalCOP));
  const avgTicket = approved.length ? Math.round(sales / approved.length) : 0;
  const avgTicketPrev = approvedPrev.length ? Math.round(salesPrev / approvedPrev.length) : 0;

  const evCur = events.filter((e) => inRange(Date.parse(e.ts), cur));
  const evPrev = events.filter((e) => inRange(Date.parse(e.ts), prev));
  const funnel = funnelFromEvents(evCur);
  const funnelPrev = funnelFromEvents(evPrev);
  const viewers = funnel[0].count;
  const conversionPct = viewers > 0 ? pct(funnel[4].count, viewers) : null;

  // Productos vendidos (pedidos aprobados)
  const products$ = new Map<string, { units: number; revenueCOP: number }>();
  for (const o of approved)
    for (const it of o.items) {
      const k = itemBaseName(it.name);
      const c = products$.get(k) ?? { units: 0, revenueCOP: 0 };
      c.units += itemUnits(it);
      c.revenueCOP += it.priceCOP;
      products$.set(k, c);
    }
  const totalRevenue = sum([...products$.values()].map((v) => v.revenueCOP));
  const topProducts = [...products$.entries()]
    .map(([name, v]) => ({ name, units: v.units, revenueCOP: v.revenueCOP, pct: pct(v.revenueCOP, totalRevenue) }))
    .sort((a, b) => b.revenueCOP - a.revenueCOP || a.name.localeCompare(b.name))
    .slice(0, 5);

  // Margen estimado: solo con los productos que tienen costo cargado
  const costBySku = new Map(products.filter((p) => (p.costCOP ?? 0) > 0).map((p) => [p.sku, p.costCOP as number]));
  const costByName = new Map(products.filter((p) => (p.costCOP ?? 0) > 0).map((p) => [p.name, p.costCOP as number]));
  let revWithCost = 0;
  let costTotal = 0;
  for (const o of approved)
    for (const it of o.items) {
      const cost = costBySku.get(it.sku) ?? costByName.get(itemBaseName(it.name));
      if (cost === undefined) continue;
      revWithCost += it.priceCOP;
      costTotal += cost * itemUnits(it);
    }
  const margin = revWithCost > 0 ? { marginCOP: revWithCost - costTotal, coveragePct: pct(revWithCost, totalRevenue) } : null;

  const couponMap = new Map<string, { uses: number; discountCOP: number }>();
  for (const o of approved) {
    if (!o.coupon) continue;
    const c = couponMap.get(o.coupon) ?? { uses: 0, discountCOP: 0 };
    c.uses += 1;
    c.discountCOP += o.discountCOP;
    couponMap.set(o.coupon, c);
  }
  const coupons = [...couponMap.entries()].map(([code, v]) => ({ code, ...v })).sort((a, b) => b.uses - a.uses);

  // Estado operativo (no depende del periodo: es lo que hay que atender hoy)
  const toDispatch = orders.filter((o) => o.paymentStatus === "Aprobado" && o.pickupStatus === "Por entregar").length;
  const pendingPayments = orders.filter((o) => o.paymentStatus === "Pendiente");
  const abandonedAll = abandonedCarts(events, now);
  const abandonedInPeriod = abandonedAll.filter((c) => inRange(Date.parse(c.lastTs), cur));
  const inventory = inventorySummary(products);

  const alerts: AlertItem[] = [];
  if (pendingPayments.length)
    alerts.push({ id: "pending", level: "alto", text: `${pendingPayments.length} pago(s) pendiente(s) por confirmar`, to: "/pedidos" });
  if (toDispatch) alerts.push({ id: "dispatch", level: "alto", text: `${toDispatch} pedido(s) pagado(s) por entregar`, to: "/pedidos" });
  for (const p of inventory.outOfStock)
    alerts.push({ id: `oos-${p.id}`, level: "alto", text: `Agotado: ${p.name} (${p.sizes.join(", ")})`, to: "/productos" });
  for (const p of inventory.low)
    alerts.push({ id: `low-${p.id}`, level: "medio", text: `Stock bajo: ${p.name} · ${p.sizes.join(", ")}`, to: "/productos" });
  if (abandonedAll.length) {
    const value = sum(abandonedAll.map((c) => c.valueCOP));
    alerts.push({ id: "abandoned", level: "medio", text: `${abandonedAll.length} carrito(s) abandonado(s) · ${value ? "$" + Math.round(value).toLocaleString("es-CO") : "sin valor registrado"}`, to: "/pedidos" });
  }
  const live = broadcasts.find((b) => b.status === "En vivo" || b.status === "Pregrabada activa");
  if (live) alerts.push({ id: "live", level: "info", text: `Transmisión activa: ${live.title}`, to: `/transmisiones/${live.id}` });
  else {
    const next = broadcasts.find((b) => b.status === "Programada");
    if (next) alerts.push({ id: "next", level: "info", text: `Próxima transmisión: ${next.title}`, to: `/transmisiones/${next.id}` });
  }
  if (input.flags?.trackingConfigured === false)
    alerts.push({ id: "tracking", level: "info", text: "Aún no configuras ningún pixel de seguimiento", to: "/configuracion?tab=tracking" });

  return {
    period,
    label: PERIOD_LABEL[period],
    kpis: {
      salesCOP: { value: sales, deltaPct: delta(sales, salesPrev) },
      orders: { value: approved.length, deltaPct: delta(approved.length, approvedPrev.length) },
      avgTicketCOP: { value: avgTicket, deltaPct: delta(avgTicket, avgTicketPrev) },
      viewers: { value: viewers, deltaPct: delta(viewers, funnelPrev[0].count) },
      conversionPct,
      approvalRatePct: inCur.length ? pct(approved.length, inCur.length) : null,
      discountsCOP: sum(approved.map((o) => o.discountCOP)),
      shippingCOP: sum(approved.map((o) => o.shippingCOP ?? 0)),
      units: sum(approved.flatMap((o) => o.items.map(itemUnits))),
    },
    margin,
    bars: buildBars(period, now, approved),
    funnel,
    hasEvents: viewers > 0 || funnel.some((f) => f.count > 0),
    status: {
      approved: approved.length,
      pending: inCur.filter((o) => o.paymentStatus === "Pendiente").length,
      rejected: inCur.filter((o) => o.paymentStatus === "Rechazado").length,
      delivered: inCur.filter((o) => o.pickupStatus === "Entregado").length,
      toDispatch,
      pendingPayments: pendingPayments.length,
    },
    topProducts,
    byBroadcast: groupApproved(approved, (o) => o.broadcast || "Sin transmisión"),
    byPayment: groupApproved(approved, (o) => o.paymentMethod || "No registrado"),
    byUtm: groupApproved(approved, (o) => o.utm || "directo / sin UTM"),
    coupons,
    abandoned: { count: abandonedInPeriod.length, valueCOP: sum(abandonedInPeriod.map((c) => c.valueCOP)), totalNow: abandonedAll.length },
    inventory,
    alerts,
    includesSamples: input.isSampleOrder ? inCur.some(input.isSampleOrder) : false,
  };
}
export type DashboardData = ReturnType<typeof computeDashboard>;
