// Pedidos de la tienda. Una sola fuente para Pedidos, Inicio y los agentes.
//
// Desde el Módulo 14 los pedidos de verdad viven en el servidor. `refreshOrdersFromServer()` los baja
// y los deja en memoria; a partir de ahí `loadAllOrders()` devuelve esos. Mientras el servidor no
// responda se sigue usando lo que haya en este navegador, para no dejar la pantalla en blanco.
export interface DemoOrder {
  /** Identificador del pedido en la tienda. Solo lo traen los que vienen del servidor. */
  id?: string;
  /** De dónde salió: la tienda, este navegador (pedidos viejos) o un ejemplo de demostración. */
  source?: "servidor" | "navegador" | "ejemplo";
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

// ------------------------------------------------------- pedidos que vienen del servidor
export interface ServerOrderItem {
  sku: string;
  name: string;
  size: string;
  color: string | null;
  unitPriceCOP: number;
  qty: number;
  lineTotalCOP: number;
}
export interface ServerOrder {
  id: string;
  reference: string;
  broadcast: string | null;
  createdAt: string;
  buyerName: string;
  buyerPhone: string;
  buyerEmail: string | null;
  delivery: { method: "envio" | "recogida"; dept: string | null; city: string | null; address: string | null; addressExtra: string | null; neighborhood: string | null; notes: string | null };
  items: ServerOrderItem[];
  subtotalCOP: number;
  discountCOP: number;
  shippingCOP: number;
  totalCOP: number;
  coupon: { code: string; percent: number | null } | null;
  paymentMethod: string;
  paymentStatus: DemoOrder["paymentStatus"];
  pickupStatus: DemoOrder["pickupStatus"];
  paidAt: string | null;
  utm: string | null;
  isDemo: boolean;
}

/** Etiqueta de fecha legible, como la que ya usan las pantallas ("Hoy, 7:14 p. m."). */
export function dateLabel(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Sin fecha";
  const hora = d.toLocaleTimeString("es-CO", { hour: "numeric", minute: "2-digit", hour12: true });
  const hoy = localIsoDate();
  const dia = localIsoDate(d);
  if (dia === hoy) return `Hoy, ${hora}`;
  if (dia === getIsoOffset(1)) return `Ayer, ${hora}`;
  return `${d.toLocaleDateString("es-CO", { day: "numeric", month: "short" })}, ${hora}`;
}

/** Traduce un pedido del servidor a la forma que ya usan las pantallas. */
export function fromServerOrder(o: ServerOrder): DemoOrder {
  return {
    id: o.id,
    source: "servidor",
    reference: o.reference,
    broadcast: o.broadcast ?? "",
    date: dateLabel(o.createdAt),
    isoDate: localIsoDate(new Date(o.createdAt)),
    createdAt: o.createdAt,
    buyerName: o.buyerName,
    buyerPhone: o.buyerPhone,
    items: o.items.map((i) => ({ sku: i.sku, name: i.name, size: i.size, ...(i.color ? { color: i.color } : {}), priceCOP: i.lineTotalCOP, qty: i.qty })),
    ...(o.coupon ? { coupon: o.coupon.code } : {}),
    discountCOP: o.discountCOP,
    shippingCOP: o.shippingCOP,
    paymentMethod: o.paymentMethod,
    ...(o.utm ? { utm: o.utm } : {}),
    totalCOP: o.totalCOP,
    paymentStatus: o.paymentStatus,
    pickupStatus: o.pickupStatus,
  };
}

/** Pedidos de la tienda, ya bajados del servidor. `null` mientras no se haya podido consultar. */
let serverOrders: DemoOrder[] | null = null;
const subscribers = new Set<() => void>();

/** Avisa a las pantallas abiertas que la lista cambió. */
function notify() {
  subscribers.forEach((fn) => fn());
}
export function onOrdersChanged(fn: () => void): () => void {
  subscribers.add(fn);
  return () => subscribers.delete(fn);
}

/** Pedidos guardados en este navegador (los de antes de conectar el servidor). */
export function localOrders(): DemoOrder[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(ORDERS_KEY) || "[]");
    if (Array.isArray(parsed)) return parsed.filter(isOrder).map((o) => ({ ...o, source: "navegador" as const }));
  } catch {
    /* sin pedidos guardados */
  }
  return [];
}

/**
 * Baja los pedidos de la tienda. Requiere sesión (es el panel quien consulta).
 * Si falla, deja la lista como estaba y lo informa, sin romper la pantalla.
 */
export async function refreshOrdersFromServer(): Promise<{ ok: boolean; count: number; message?: string }> {
  try {
    const res = await fetch("/api/orders", { headers: { Accept: "application/json" } });
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { message?: string };
      return { ok: false, count: 0, message: body.message ?? `No se pudieron cargar los pedidos (error ${res.status}).` };
    }
    const data = (await res.json()) as { orders: ServerOrder[] };
    serverOrders = (data.orders ?? []).map(fromServerOrder);
    notify();
    return { ok: true, count: serverOrders.length };
  } catch {
    return { ok: false, count: 0, message: "Sin conexión con el servidor. Los pedidos que ves son los guardados en este navegador." };
  }
}

/** true cuando ya se pudo consultar la tienda al menos una vez. */
export const ordersComeFromServer = () => serverOrders !== null;

/**
 * Lista que usan las pantallas.
 * Con el servidor conectado: los pedidos de la tienda más los viejos de este navegador, marcados.
 * Sin servidor: lo de este navegador y, si no hay nada, los ejemplos de demostración.
 */
export function loadAllOrders(): DemoOrder[] {
  const mine = localOrders();
  if (serverOrders !== null) {
    const seen = new Set(serverOrders.map((o) => o.reference));
    return [...serverOrders, ...mine.filter((o) => !seen.has(o.reference))];
  }
  const ejemplos = SAMPLE_ORDERS.map((o) => ({ ...o, source: "ejemplo" as const }));
  if (mine.length > 0) {
    const seen = new Set(mine.map((o) => o.reference));
    return [...mine, ...ejemplos.filter((o) => !seen.has(o.reference))];
  }
  return ejemplos;
}
export const isSampleOrder = (o: Pick<DemoOrder, "reference">) => SAMPLE_ORDERS.some((s) => s.reference === o.reference);
