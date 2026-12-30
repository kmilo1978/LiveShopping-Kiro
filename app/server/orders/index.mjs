import { HttpError, clientIp, readJson, sendJson } from "../auth/http.mjs";
import { createRateLimiter } from "../auth/rateLimit.mjs";
import { audit } from "../auth/audit.mjs";
import { firstIssue, newOrderSchema, orderStatusSchema } from "./schema.mjs";
import { createOrder, getOrder, listOrders, ordersSummary, setOrderStatus } from "./service.mjs";

const PUBLIC_PATH = /^\/api\/public\/stores\/([^/]+)\/orders$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SLUG_RE = /^[a-z0-9][a-z0-9-]{1,62}$/;

/**
 * Pedidos (Módulo 14, primera parte). Rutas:
 *   POST  /api/public/stores/:slug/orders   sin sesión: la sala crea el pedido.
 *       Cuerpo: { clientRef, items:[{ productId, size, color?, qty }], couponCode?, deliveryMethod,
 *                 buyerName, buyerPhone, buyerEmail?, dept?, city?, address?, addressExtra?,
 *                 neighborhood?, notes?, broadcast?, utm?, sessionId?, consent:{ accepted, version, text } }
 *       Respuesta 201: { order: { reference, totalCOP, ... } }. Repetir el mismo clientRef devuelve 200.
 *   GET   /api/orders              (viewer)   lista con resumen; filtros ?paymentStatus= &q= &limit=
 *   GET   /api/orders/:id          (viewer)   un pedido con sus líneas
 *   PATCH /api/orders/:id          (operator) cambia el estado de pago o de entrega
 *
 * El dinero no se acepta del navegador: lo calcula `service.mjs` desde la base de datos.
 *
 * @param {object} options
 * @param {object} options.auth   Resultado de createAuth.
 * @param {() => object} options.pool
 * @param {{ max?: number, windowMs?: number }} [options.rateLimit]  Pedidos por IP y ventana. Por defecto 20 por minuto.
 */
export function createOrdersApi({ auth, pool, rateLimit = {} }) {
  const db = () => (typeof pool === "function" ? pool() : pool);
  const limiter = createRateLimiter({ max: rateLimit.max ?? 20, windowMs: rateLimit.windowMs ?? 60_000 });

  /** Comprobante para el comprador: sin repetirle sus datos personales. */
  const receipt = (order) => ({
    reference: order.reference,
    createdAt: order.createdAt,
    items: order.items.map(({ sku, name, size, color, unitPriceCOP, qty, lineTotalCOP }) => ({ sku, name, size, color, unitPriceCOP, qty, lineTotalCOP })),
    subtotalCOP: order.subtotalCOP,
    discountCOP: order.discountCOP,
    shippingCOP: order.shippingCOP,
    totalCOP: order.totalCOP,
    coupon: order.coupon,
    paymentStatus: order.paymentStatus,
    pickupStatus: order.pickupStatus,
    delivery: { method: order.delivery.method },
  });

  async function handlePublicCreate(req, res, slug) {
    if (req.method !== "POST") throw new HttpError(405, "METHOD_NOT_ALLOWED", "Método no permitido.", { Allow: "POST" });
    if (!SLUG_RE.test(slug)) throw new HttpError(404, "STORE_NOT_FOUND", "Tienda no encontrada.");

    const ip = clientIp(req);
    const limit = limiter.check(ip);
    if (limit.blocked) {
      throw new HttpError(429, "RATE_LIMITED", "Demasiados intentos. Espera un momento antes de volver a enviar el pedido.", { "Retry-After": String(limit.retryAfterSeconds) });
    }
    limiter.fail(ip); // cuenta cada envío, no solo los fallidos

    const parsed = newOrderSchema.safeParse(await readJson(req, 16 * 1024));
    if (!parsed.success) throw new HttpError(400, "VALIDATION_ERROR", firstIssue(parsed.error));

    const { rows } = await db().query("SELECT id, is_demo FROM stores WHERE slug = $1", [slug]);
    if (!rows[0]) throw new HttpError(404, "STORE_NOT_FOUND", "Tienda no encontrada.");
    const store = { id: rows[0].id, isDemo: rows[0].is_demo };

    const { duplicated, id } = await createOrder(db(), store, parsed.data, { ip });
    const order = await getOrder(db(), store.id, id);
    if (!duplicated) {
      // Queda constancia de quién creó el pedido y desde dónde, sin guardar el carrito completo.
      await audit(db(), {
        storeId: store.id,
        action: "order.created",
        entityType: "order",
        entityId: order.reference,
        payload: { totalCOP: order.totalCOP, items: order.items.length, delivery: order.delivery.method, isDemo: store.isDemo },
        ip,
      });
    }
    sendJson(res, duplicated ? 200 : 201, { order: receipt(order), duplicated });
  }

  async function handle(req, res, url) {
    const path = url.pathname;
    const publicMatch = path.match(PUBLIC_PATH);
    const isPanel = path === "/api/orders" || /^\/api\/orders\/[^/]+$/.test(path);
    if (!publicMatch && !isPanel) return false;

    try {
      if (publicMatch) {
        await handlePublicCreate(req, res, decodeURIComponent(publicMatch[1]));
        return true;
      }

      if (path === "/api/orders") {
        if (req.method !== "GET") throw new HttpError(405, "METHOD_NOT_ALLOWED", "Método no permitido.", { Allow: "GET" });
        const ctx = await auth.requireRole(req, res, "viewer");
        if (!ctx) return true;
        const [orders, summary] = await Promise.all([
          listOrders(db(), ctx.storeId, {
            paymentStatus: url.searchParams.get("paymentStatus") ?? undefined,
            q: url.searchParams.get("q") ?? undefined,
            limit: url.searchParams.get("limit") ?? undefined,
          }),
          ordersSummary(db(), ctx.storeId),
        ]);
        sendJson(res, 200, { orders, summary });
        return true;
      }

      const id = decodeURIComponent(path.slice("/api/orders/".length));
      if (!UUID_RE.test(id)) throw new HttpError(404, "ORDER_NOT_FOUND", "Pedido no encontrado.");

      if (req.method === "GET") {
        const ctx = await auth.requireRole(req, res, "viewer");
        if (!ctx) return true;
        const order = await getOrder(db(), ctx.storeId, id);
        if (!order) throw new HttpError(404, "ORDER_NOT_FOUND", "Pedido no encontrado.");
        sendJson(res, 200, { order });
        return true;
      }
      if (req.method === "PATCH") {
        const ctx = await auth.requireRole(req, res, "operator");
        if (!ctx) return true;
        const parsed = orderStatusSchema.safeParse(await readJson(req));
        if (!parsed.success) throw new HttpError(400, "VALIDATION_ERROR", firstIssue(parsed.error));
        const result = await setOrderStatus(db(), ctx.storeId, id, parsed.data);
        await audit(db(), {
          storeId: ctx.storeId,
          userId: ctx.user.id,
          action: "order.status_changed",
          entityType: "order",
          entityId: id,
          payload: result,
          ip: ctx.ip,
        });
        sendJson(res, 200, { order: await getOrder(db(), ctx.storeId, id) });
        return true;
      }
      throw new HttpError(405, "METHOD_NOT_ALLOWED", "Método no permitido.", { Allow: "GET, PATCH" });
    } catch (err) {
      auth.fail(res, err);
      return true;
    }
  }

  return { handle };
}
