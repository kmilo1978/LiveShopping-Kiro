// Pedidos de la tienda (demo en `localStorage` hasta el Módulo 14). Una sola fuente para Pedidos e Inicio.
export interface DemoOrder {
  reference: string;
  broadcast: string;
  date: string;
  isoDate?: string;
  /** Momento exacto (ISO). Los pedidos nuevos lo traen; sirve para las gráficas por hora. */
  createdAt?: string;
  buyerName: string;
  buyerPhone: string;
  items: Array<{ sku: string; name: string; size: string; color?: string; priceCOP: number; qty?: number }>;
  coupon?: string;
  discountCOP: number;
  shippingCOP?: number;
  paymentMethod?: string;
  /** Fuente de la visita ("instagram / live"). Vacío = directo. */
  utm?: string;
  totalCOP: number;
  paymentStatus: "Aprobado" | "Pendiente" | "Rechazado";
  pickupStatus: "Por entregar" | "Entregado" | "Cancelado";
}

/** Fecha local AAAA-MM-DD (no UTC: a las 7 p. m. en Colombia, UTC ya es el día siguiente). */
export function localIsoDate(d: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
export function getIsoOffset(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return localIsoDate(d);
}
/** Momento de hoy/ayer a una hora dada, para los pedidos de demostración. */
function stamp(daysAgo: number, h: number, m: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(h, m, 0, 0);
  // Un pedido de demostración nunca queda en el futuro (si aún no son las 7 p. m., se muestra reciente).
  const latest = Date.now() - (1 + (m % 25)) * 60_000;
  return new Date(Math.min(d.getTime(), latest)).toISOString();
}

export const SAMPLE_ORDERS: DemoOrder[] = [
  {
    reference: "#1042",
    broadcast: "Colección Esenciales",
    date: "Hoy, 7:14 p. m.",
    isoDate: getIsoOffset(0),
    createdAt: stamp(0, 19, 14),
    buyerName: "Laura Gómez",
    buyerPhone: "+57 300 555 0142",
    items: [
      { sku: "CAM-02", name: "Camiseta Premium", size: "M", color: "Negro", priceCOP: 99900 },
      { sku: "GOR-01", name: "Gorra Negra", size: "Única", color: "Negro", priceCOP: 39900 },
    ],
    discountCOP: 0,
    totalCOP: 139800,
    paymentStatus: "Aprobado",
    pickupStatus: "Por entregar",
  },
  {
    reference: "#1041",
    broadcast: "Colección Esenciales",
    date: "Hoy, 7:09 p. m.",
    isoDate: getIsoOffset(0),
    createdAt: stamp(0, 19, 9),
    buyerName: "Andrés Ramírez",
    buyerPhone: "+57 311 555 0198",
    items: [
      { sku: "CAM-01", name: "Camiseta Básica", size: "L", color: "Blanco", priceCOP: 69900 },
    ],
    coupon: "BIENVENIDO10",
    discountCOP: 6990,
    totalCOP: 62910,
    paymentStatus: "Pendiente",
    pickupStatus: "Por entregar",
  },
  {
    reference: "#1040",
    broadcast: "Accesorios de temporada",
    date: "Ayer, 6:42 p. m.",
    isoDate: getIsoOffset(1),
    createdAt: stamp(1, 18, 42),
    buyerName: "Camila Torres",
    buyerPhone: "+57 320 555 0110",
    items: [
      { sku: "CAM-02", name: "Camiseta Premium", size: "S", color: "Negro", priceCOP: 99900 },
    ],
    discountCOP: 0,
    totalCOP: 99900,
    paymentStatus: "Aprobado",
    pickupStatus: "Entregado",
  },
  {
    reference: "#1039",
    broadcast: "Accesorios de temporada",
    date: "Ayer, 6:18 p. m.",
    isoDate: getIsoOffset(1),
    createdAt: stamp(1, 18, 18),
    buyerName: "Santiago Mejía",
    buyerPhone: "+57 315 555 0175",
    items: [
      { sku: "GOR-01", name: "Gorra Negra", size: "Única", color: "Negro", priceCOP: 39900 },
    ],
    discountCOP: 0,
    totalCOP: 39900,
    paymentStatus: "Rechazado",
    pickupStatus: "Cancelado",
  },
];

export const ORDERS_KEY = "mi_tienda_orders_v1";
const isOrder = (o: unknown): o is DemoOrder =>
  !!o && typeof o === "object" && typeof (o as DemoOrder).reference === "string" && Array.isArray((o as DemoOrder).items);

/** Pedidos guardados + los de demostración que no estén repetidos. */
export function loadAllOrders(): DemoOrder[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(ORDERS_KEY) || "[]");
    if (Array.isArray(parsed) && parsed.length > 0) {
      const mine = parsed.filter(isOrder);
      const seen = new Set(mine.map((o) => o.reference));
      return [...mine, ...SAMPLE_ORDERS.filter((o) => !seen.has(o.reference))];
    }
  } catch {
    /* sin pedidos guardados */
  }
  return SAMPLE_ORDERS;
}
export const isSampleOrder = (o: Pick<DemoOrder, "reference">) => SAMPLE_ORDERS.some((s) => s.reference === o.reference);
