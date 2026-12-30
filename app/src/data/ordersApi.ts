// Cliente de pedidos (Módulo 14). La sala crea el pedido en el servidor; el panel los consulta.
//
// Importante: aquí nunca se envía dinero. Se manda qué producto, qué talla, qué color y cuántas
// unidades; el servidor pone los precios desde el catálogo y calcula descuentos, envío y total.
// Si el navegador mandara un total, el servidor rechazaría el pedido.
import { PUBLIC_SLUG } from "./productsApi";

export interface NewOrderItem {
  productId: string;
  size: string;
  color?: string;
  qty: number;
  /** Si es una mejora, la prenda base que el comprador cambia. El servidor cobra base + pago adicional. */
  upgradeFrom?: string;
}

export interface NewOrder {
  /** Identificador del intento. Repetirlo no crea un segundo pedido. */
  clientRef: string;
  items: NewOrderItem[];
  couponCode?: string;
  deliveryMethod: "envio" | "recogida";
  buyerName: string;
  buyerPhone: string;
  buyerEmail?: string;
  dept?: string;
  city?: string;
  address?: string;
  addressExtra?: string;
  neighborhood?: string;
  notes?: string;
  broadcast?: string;
  utm?: string;
  sessionId?: string;
  consent: { accepted: true; version: string; text: string };
}

export interface OrderReceiptItem {
  sku: string;
  name: string;
  size: string;
  color: string | null;
  unitPriceCOP: number;
  qty: number;
  lineTotalCOP: number;
}

/** Lo que devuelve el servidor: el pedido ya con los precios de verdad. */
export interface OrderReceipt {
  reference: string;
  createdAt: string;
  items: OrderReceiptItem[];
  subtotalCOP: number;
  discountCOP: number;
  shippingCOP: number;
  totalCOP: number;
  coupon: { code: string; percent: number | null } | null;
  paymentStatus: "Pendiente" | "Aprobado" | "Rechazado";
  pickupStatus: "Por entregar" | "Entregado" | "Cancelado";
  delivery: { method: "envio" | "recogida" };
}

export type CreateOrderResult =
  | { ok: true; order: OrderReceipt; duplicated: boolean }
  | { ok: false; code: string; message: string };

/** Identificador del intento. `randomUUID` no existe en contextos sin HTTPS, así que hay respaldo. */
export function newClientRef(): string {
  const c = globalThis.crypto;
  if (c && typeof c.randomUUID === "function") return c.randomUUID();
  const hex = (n: number) => Array.from({ length: n }, () => Math.floor(Math.random() * 16).toString(16)).join("");
  return `${hex(8)}-${hex(4)}-4${hex(3)}-a${hex(3)}-${hex(12)}`;
}

/** Quita los campos vacíos: el servidor rechaza campos desconocidos y prefiere ausencia a cadena vacía. */
function clean(order: NewOrder): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(order)) {
    if (v === undefined || v === null) continue;
    if (typeof v === "string" && v.trim() === "") continue;
    out[k] = v;
  }
  return out;
}

/** Cambia el estado de un pedido desde el panel. Requiere sesión con rol de operador o superior. */
export async function setOrderStatusApi(
  id: string,
  patch: { paymentStatus?: "Pendiente" | "Aprobado" | "Rechazado"; pickupStatus?: "Por entregar" | "Entregado" | "Cancelado" },
): Promise<{ ok: true } | { ok: false; message: string }> {
  try {
    const res = await fetch(`/api/orders/${encodeURIComponent(id)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    if (res.ok) return { ok: true };
    const body = (await res.json().catch(() => ({}))) as { message?: string };
    return { ok: false, message: body.message ?? `No se pudo actualizar el pedido (error ${res.status}).` };
  } catch {
    return { ok: false, message: "Sin conexión con el servidor. Inténtalo de nuevo." };
  }
}

export async function createOrderApi(order: NewOrder, slug: string = PUBLIC_SLUG): Promise<CreateOrderResult> {
  try {
    const res = await fetch(`/api/public/stores/${encodeURIComponent(slug)}/orders`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(clean(order)),
    });
    const data = (await res.json().catch(() => ({}))) as { order?: OrderReceipt; duplicated?: boolean; code?: string; message?: string };
    if (res.ok && data.order) return { ok: true, order: data.order, duplicated: Boolean(data.duplicated) };
    return {
      ok: false,
      code: data.code ?? `HTTP_${res.status}`,
      message: data.message ?? "No se pudo registrar el pedido. Inténtalo de nuevo.",
    };
  } catch {
    return { ok: false, code: "NETWORK", message: "Sin conexión con la tienda. Revisa tu internet e inténtalo de nuevo." };
  }
}
