import { test } from "node:test";
import assert from "node:assert/strict";
import {
  abandonedCarts,
  computeDashboard,
  funnelFromEvents,
  inventorySummary,
  itemUnits,
  orderTime,
  periodRanges,
} from "../src/data/analytics.ts";

// Jueves 24-dic-2026, 3:00 p. m. (hora local del equipo que corre la prueba)
const NOW = new Date(2026, 11, 24, 15, 0, 0);
const at = (daysAgo, h = 12, m = 0) => {
  const d = new Date(NOW);
  d.setDate(d.getDate() - daysAgo);
  d.setHours(h, m, 0, 0);
  return d.toISOString();
};
const order = (over = {}) => ({
  reference: "#1",
  broadcast: "Colección Esenciales",
  createdAt: at(0, 10),
  buyerName: "Ana",
  items: [{ sku: "CAM-01", name: "Camiseta Básica", priceCOP: 69900, qty: 1 }],
  discountCOP: 0,
  totalCOP: 69900,
  paymentStatus: "Aprobado",
  pickupStatus: "Por entregar",
  ...over,
});
const ev = (sid, type, ts, extra = {}) => ({ sid, type, ts, ...extra });
const base = { now: NOW, orders: [], events: [], products: [], broadcasts: [] };

test("periodRanges: hoy compara con ayer hasta la misma hora; 7 y 30 días con el bloque anterior", () => {
  const h = periodRanges("hoy", NOW);
  assert.equal(new Date(h.cur.from).getHours(), 0);
  assert.equal(h.prev.to, NOW.getTime() - 86_400_000);
  const w = periodRanges("semana", NOW);
  assert.equal(w.days, 7);
  assert.equal(w.prev.to, w.cur.from - 1);
  assert.equal(periodRanges("mes", NOW).days, 30);
});

test("sin datos: todo en cero y sin cifras inventadas", () => {
  const d = computeDashboard({ ...base, period: "semana" });
  assert.equal(d.kpis.salesCOP.value, 0);
  assert.equal(d.kpis.conversionPct, null);
  assert.equal(d.kpis.approvalRatePct, null);
  assert.equal(d.kpis.salesCOP.deltaPct, null);
  assert.equal(d.topProducts.length, 0);
  assert.equal(d.hasEvents, false);
  assert.equal(d.bars.length, 7);
  assert.ok(d.bars.every((b) => b.value === 0));
});

test("ventas y pedidos solo cuentan aprobados y los del periodo", () => {
  const orders = [
    order({ reference: "#a", totalCOP: 100000 }),
    order({ reference: "#b", totalCOP: 50000, createdAt: at(3) }),
    order({ reference: "#c", totalCOP: 70000, paymentStatus: "Pendiente" }),
    order({ reference: "#d", totalCOP: 30000, paymentStatus: "Rechazado", pickupStatus: "Cancelado" }),
    order({ reference: "#e", totalCOP: 999999, createdAt: at(20) }),
  ];
  const hoy = computeDashboard({ ...base, period: "hoy", orders });
  assert.equal(hoy.kpis.salesCOP.value, 100000);
  assert.equal(hoy.kpis.orders.value, 1);
  const sem = computeDashboard({ ...base, period: "semana", orders });
  assert.equal(sem.kpis.salesCOP.value, 150000);
  assert.equal(sem.kpis.avgTicketCOP.value, 75000);
  assert.equal(sem.kpis.approvalRatePct, 50);
  assert.equal(sem.status.pending, 1);
  assert.equal(sem.status.rejected, 1);
  const mes = computeDashboard({ ...base, period: "mes", orders });
  assert.equal(mes.kpis.salesCOP.value, 1_149_999);
});

test("las barras suman exactamente las ventas aprobadas del periodo", () => {
  const orders = [
    order({ totalCOP: 40000, createdAt: at(0, 2) }),
    order({ totalCOP: 60000, createdAt: at(0, 13) }),
    order({ totalCOP: 25000, createdAt: at(2, 9) }),
    order({ totalCOP: 10000, createdAt: at(6, 9) }),
    order({ totalCOP: 5000, createdAt: at(15, 9) }),
  ];
  for (const period of ["hoy", "semana", "mes"]) {
    const d = computeDashboard({ ...base, period, orders });
    assert.equal(d.bars.reduce((a, b) => a + b.value, 0), d.kpis.salesCOP.value, period);
  }
  const hoy = computeDashboard({ ...base, period: "hoy", orders });
  assert.equal(hoy.bars[0].value, 40000); // 12am-4am
  assert.equal(hoy.bars[3].value, 60000); // 12pm-4pm
});

test("variación contra el periodo anterior y sin base de comparación", () => {
  const orders = [
    order({ totalCOP: 150000, createdAt: at(1) }),
    order({ totalCOP: 100000, createdAt: at(9) }),
  ];
  const d = computeDashboard({ ...base, period: "semana", orders });
  assert.equal(d.kpis.salesCOP.deltaPct, 50);
  const sinBase = computeDashboard({ ...base, period: "semana", orders: [orders[0]] });
  assert.equal(sinBase.kpis.salesCOP.deltaPct, null);
});

test("embudo: cada persona cuenta en su etapa más avanzada y en las anteriores; nunca crece hacia abajo", () => {
  const t = at(0, 9);
  const events = [
    ev("s1", "view", t),
    ev("s2", "view", t),
    ev("s2", "product_click", t),
    ev("s3", "view", t),
    ev("s3", "add_to_cart", t),
    ev("s4", "add_to_cart", t),
    ev("s4", "begin_checkout", t),
    ev("s5", "view", t),
    ev("s5", "purchase", t, { outcome: "approved" }),
    ev("s6", "purchase", t, { outcome: "declined" }),
  ];
  const f = funnelFromEvents(events);
  assert.deepEqual(f.map((x) => x.count), [6, 5, 4, 3, 1]);
  for (let i = 1; i < f.length; i++) assert.ok(f[i].count <= f[i - 1].count);
  assert.equal(f[0].pct, 100);
  const d = computeDashboard({ ...base, period: "hoy", events });
  assert.equal(d.kpis.viewers.value, 6);
  assert.equal(d.kpis.conversionPct, 16.7);
});

test("carritos abandonados: esperan 30 min, descartan los comprados y conservan el contacto", () => {
  const events = [
    ev("a", "add_to_cart", at(0, 13, 0), { valueCOP: 99900, items: "Camiseta Premium" }),
    ev("a", "begin_checkout", at(0, 13, 5), { valueCOP: 99900 }),
    ev("a", "checkout_data", at(0, 13, 8), { name: "Valentina", phone: "573005550123", valueCOP: 99900 }),
    ev("b", "add_to_cart", at(0, 14, 50), { valueCOP: 50000 }), // activo hace 10 min
    ev("c", "add_to_cart", at(0, 11, 0), { valueCOP: 69900 }),
    ev("c", "purchase", at(0, 11, 10), { outcome: "approved" }),
    ev("d", "add_to_cart", at(0, 9, 0), { valueCOP: 20000 }),
    ev("d", "purchase", at(0, 9, 10), { outcome: "declined" }), // pago rechazado: sigue siendo recuperable
  ];
  const list = abandonedCarts(events, NOW);
  assert.deepEqual(list.map((c) => c.sid).sort(), ["a", "d"]);
  const a = list.find((c) => c.sid === "a");
  assert.equal(a.step, "Paso 3 · Pago");
  assert.equal(a.phone, "573005550123");
  assert.equal(a.valueCOP, 99900);
  assert.equal(a.minutesAgo, 112);
  const d = computeDashboard({ ...base, period: "hoy", events });
  assert.equal(d.abandoned.count, 2);
  assert.equal(d.abandoned.valueCOP, 119900);
});

test("productos, pagos, UTM, transmisiones y cupones salen solo de pedidos aprobados", () => {
  const orders = [
    order({
      reference: "#1",
      totalCOP: 169800,
      paymentMethod: "Tarjeta",
      utm: "instagram / live",
      coupon: "LIVE10",
      discountCOP: 10000,
      items: [
        { sku: "CAM-02", name: "Camiseta Premium", priceCOP: 199800, qty: 2 },
      ],
    }),
    order({
      reference: "#2",
      totalCOP: 39900,
      broadcast: "Accesorios",
      items: [{ sku: "GOR-01", name: "Gorra Negra ×1", priceCOP: 39900 }],
    }),
    order({ reference: "#3", totalCOP: 500000, paymentStatus: "Pendiente", paymentMethod: "Tarjeta" }),
  ];
  const d = computeDashboard({ ...base, period: "hoy", orders });
  assert.equal(d.topProducts[0].name, "Camiseta Premium");
  assert.equal(d.topProducts[0].units, 2);
  assert.equal(d.kpis.units, 3);
  assert.deepEqual(d.byPayment.map((g) => g.label).sort(), ["No registrado", "Tarjeta"]);
  assert.equal(d.byUtm.find((g) => g.label === "instagram / live").orders, 1);
  assert.equal(d.byUtm.find((g) => g.label === "directo / sin UTM").orders, 1);
  assert.equal(d.byBroadcast[0].label, "Colección Esenciales");
  assert.equal(d.coupons[0].code, "LIVE10");
  assert.equal(d.kpis.discountsCOP, 10000);
});

test("margen estimado solo con productos que tienen costo, y avisa la cobertura", () => {
  const orders = [
    order({
      totalCOP: 169700,
      items: [
        { sku: "CAM-02", name: "Camiseta Premium", priceCOP: 99900, qty: 1 },
        { sku: "GOR-01", name: "Gorra Negra", priceCOP: 69800, qty: 2 },
      ],
    }),
  ];
  const products = [
    { id: "p1", sku: "CAM-02", name: "Camiseta Premium", priceCOP: 99900, costCOP: 40000, variants: [{ size: "M", stock: 5 }] },
    { id: "p2", sku: "GOR-01", name: "Gorra Negra", priceCOP: 34900, variants: [{ size: "Única", stock: 5 }] },
  ];
  const d = computeDashboard({ ...base, period: "hoy", orders, products });
  assert.equal(d.margin.marginCOP, 59900);
  assert.equal(d.margin.coveragePct, 58.9);
  assert.equal(computeDashboard({ ...base, period: "hoy", orders }).margin, null);
});

test("inventario: agotado, stock bajo, productos archivados fuera y valor sin inventar costos", () => {
  const products = [
    { id: "a", sku: "A", name: "A", priceCOP: 1000, costCOP: 400, variants: [{ size: "S", stock: 0 }, { size: "M", stock: 2 }, { size: "L", stock: 10 }] },
    { id: "b", sku: "B", name: "B", priceCOP: 2000, status: "Archivado", variants: [{ size: "U", stock: 0 }] },
    { id: "c", sku: "C", name: "C", priceCOP: 500, variants: [{ size: "U", stock: 4 }] },
  ];
  const inv = inventorySummary(products);
  assert.equal(inv.activeProducts, 2);
  assert.deepEqual(inv.outOfStock.map((p) => p.id), ["a"]);
  assert.deepEqual(inv.low.map((p) => p.id), ["a"]);
  assert.equal(inv.units, 16);
  assert.equal(inv.valueAtPrice, 12 * 1000 + 4 * 500);
  assert.equal(inv.valueAtCost, null); // falta el costo de C
});

test("alertas de control: pagos pendientes, por entregar, stock, carritos y transmisión", () => {
  const orders = [
    order({ reference: "#p", paymentStatus: "Pendiente" }),
    order({ reference: "#d" }),
  ];
  const products = [{ id: "a", sku: "A", name: "Camiseta", priceCOP: 1, variants: [{ size: "XL", stock: 0 }] }];
  const events = [ev("x", "add_to_cart", at(0, 8), { valueCOP: 1000 })];
  const broadcasts = [{ id: "live-1", title: "Show", status: "En vivo" }];
  const d = computeDashboard({ ...base, period: "hoy", orders, products, events, broadcasts, flags: { trackingConfigured: false } });
  const ids = d.alerts.map((a) => a.id);
  for (const id of ["pending", "dispatch", "oos-a", "abandoned", "live", "tracking"]) assert.ok(ids.includes(id), id);
  assert.equal(d.alerts.find((a) => a.id === "live").to, "/transmisiones/live-1");
});

test("utilidades: unidades por pedido y fecha solo con isoDate", () => {
  assert.equal(itemUnits({ sku: "x", name: "Pack ×3", priceCOP: 1 }), 3);
  assert.equal(itemUnits({ sku: "x", name: "Pack", priceCOP: 1, qty: 4 }), 4);
  assert.equal(itemUnits({ sku: "x", name: "Pack", priceCOP: 1 }), 1);
  const t = orderTime({ isoDate: "2026-12-24" });
  assert.equal(new Date(t).getHours(), 12);
  assert.ok(Number.isNaN(orderTime({})));
});

test("inventario: un producto sin control de unidades no genera agotados ni alertas", () => {
  const products = [
    { id: "x", sku: "X", name: "Sin límite", priceCOP: 1000, trackInventory: false, variants: [{ size: "S", stock: 0 }] },
    { id: "y", sku: "Y", name: "Controlado", priceCOP: 1000, variants: [{ size: "S", stock: 0 }] },
  ];
  const inv = inventorySummary(products);
  assert.deepEqual(inv.outOfStock.map((p) => p.id), ["y"]);
  assert.equal(inv.activeProducts, 2);
});