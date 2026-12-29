// Pedidos (Módulo 14, primera parte): cálculo del dinero y escritura en base de datos.
//
// Todo el dinero se calcula aquí, leyendo `products` y la configuración de envíos de la tienda.
// Del navegador solo se aceptan: qué producto, qué talla, qué color y cuántas unidades.
import { HttpError } from "../auth/http.mjs";
import { consumeStock } from "../products/service.mjs";

/**
 * Cupones válidos mientras no exista el módulo de cupones. Porcentaje de descuento sobre el subtotal.
 * Vive en el servidor a propósito: el navegador nunca decide cuánto se descuenta.
 */
export const COUPONS = Object.freeze({ BIENVENIDO10: 10, LIVE15: 15 });

/** Configuración de envíos por defecto cuando la tienda todavía no la guardó. */
export const DEFAULT_SHIPPING = Object.freeze({ baseCOP: 0, freeFromCOP: 0 });

/**
 * Costo de envío, con la misma regla que ve el comprador en la sala:
 * recoger en tienda no cuesta; si el pedido llega al mínimo de envío gratis, tampoco.
 */
export function shippingFor(shipping, { deliveryMethod, payableBeforeShipping }) {
  const base = Math.max(0, Math.round(Number(shipping?.baseCOP) || 0));
  const freeFrom = Math.max(0, Math.round(Number(shipping?.freeFromCOP) || 0));
  if (deliveryMethod === "recogida" || payableBeforeShipping <= 0) return 0;
  if (freeFrom > 0 && payableBeforeShipping >= freeFrom) return 0;
  return base;
}

/** Lee la configuración de envíos guardada por la tienda (Configuración → Envíos). */
export async function readShippingConfig(db, storeId) {
  const { rows } = await db.query("SELECT commercial_json FROM store_settings WHERE store_id = $1", [storeId]);
  const s = rows[0]?.commercial_json?.shipping;
  return s && typeof s === "object" ? s : DEFAULT_SHIPPING;
}

/**
 * Convierte las líneas que pidió el navegador en líneas de pedido con precios reales,
 * y calcula subtotal, descuento, envío y total.
 *
 * Rechaza con un mensaje claro si un producto no existe, no está activo, la talla no existe
 * o no hay unidades suficientes.
 */
export async function priceOrder(db, storeId, data, shipping) {
  const ids = [...new Set(data.items.map((i) => i.productId))];
  const { rows } = await db.query(
    `SELECT p.id, p.sku, p.name, p.price_cop, p.status, p.track_inventory,
            COALESCE(json_agg(json_build_object('size', v.size, 'stock', v.stock)) FILTER (WHERE v.size IS NOT NULL), '[]') AS variants
       FROM products p
       LEFT JOIN product_variants v ON v.store_id = p.store_id AND v.product_id = p.id
      WHERE p.store_id = $1 AND p.id = ANY($2::text[])
      GROUP BY p.id, p.sku, p.name, p.price_cop, p.status, p.track_inventory`,
    [storeId, ids],
  );
  const byId = new Map(rows.map((r) => [r.id, r]));

  const lines = data.items.map((item, position) => {
    const p = byId.get(item.productId);
    if (!p) throw new HttpError(409, "PRODUCT_NOT_AVAILABLE", `El producto ya no está disponible (${item.productId}).`);
    if (p.status !== "Activo") throw new HttpError(409, "PRODUCT_NOT_AVAILABLE", `"${p.name}" ya no está a la venta.`);
    const variant = p.variants.find((v) => v.size.toLowerCase() === item.size.toLowerCase());
    if (!variant) throw new HttpError(409, "SIZE_NOT_AVAILABLE", `La talla ${item.size} de "${p.name}" ya no existe.`);
    if (p.track_inventory && variant.stock < item.qty) {
      throw new HttpError(409, "OUT_OF_STOCK", `No quedan ${item.qty} unidades de "${p.name}" en talla ${variant.size}. Disponibles: ${variant.stock}.`);
    }
    return {
      position,
      productId: p.id,
      sku: p.sku,
      name: p.name,
      // Se guarda la talla tal como está en el catálogo, no como la escribió el navegador.
      size: variant.size,
      color: item.color,
      unitPriceCOP: p.price_cop,
      qty: item.qty,
      lineTotalCOP: p.price_cop * item.qty,
    };
  });

  const subtotalCOP = lines.reduce((sum, l) => sum + l.lineTotalCOP, 0);
  const code = data.couponCode ? data.couponCode.toUpperCase() : null;
  const couponPercent = code && Object.hasOwn(COUPONS, code) ? COUPONS[code] : null;
  const discountCOP = couponPercent ? Math.round(subtotalCOP * (couponPercent / 100)) : 0;
  const shippingCOP = shippingFor(shipping, { deliveryMethod: data.deliveryMethod, payableBeforeShipping: subtotalCOP - discountCOP });

  return {
    lines,
    subtotalCOP,
    discountCOP,
    shippingCOP,
    totalCOP: subtotalCOP - discountCOP + shippingCOP,
    couponCode: couponPercent ? code : null,
    couponPercent,
  };
}

/**
 * Crea el pedido. El estado de pago siempre nace en "Pendiente": el navegador no decide
 * si un pago está aprobado. Eso lo hará la pasarela (Módulo 11) o el panel.
 *
 * Si el mismo `clientRef` ya existe, devuelve el pedido que ya se había creado
 * (la persona pulsó dos veces o se le fue la señal), sin cobrar ni duplicar nada.
 */
export async function createOrder(pool, store, data, { ip = null } = {}) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    // Serializa la numeración por tienda: dos compras simultáneas no toman el mismo número.
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [`orders:${store.id}`]);

    const existing = await client.query("SELECT id FROM orders WHERE store_id = $1 AND client_ref = $2", [store.id, data.clientRef]);
    if (existing.rowCount) {
      await client.query("COMMIT");
      return { duplicated: true, id: existing.rows[0].id };
    }

    const shipping = await readShippingConfig(client, store.id);
    const priced = await priceOrder(client, store.id, data, shipping);

    const { rows: nextRows } = await client.query(
      "SELECT COALESCE(MAX(reference_number), 1042) + 1 AS next FROM orders WHERE store_id = $1",
      [store.id],
    );
    const referenceNumber = nextRows[0].next;

    const { rows } = await client.query(
      `INSERT INTO orders (
         store_id, reference_number, client_ref, broadcast,
         buyer_name, buyer_phone, buyer_email,
         delivery_method, dept, city, address, address_extra, neighborhood, notes,
         subtotal_cop, discount_cop, shipping_cop, total_cop, coupon_code, coupon_percent,
         utm, session_id,
         consent_accepted, consent_version, consent_text, consent_at, consent_ip,
         is_demo
       ) VALUES (
         $1, $2, $3, $4,
         $5, $6, $7,
         $8, $9, $10, $11, $12, $13, $14,
         $15, $16, $17, $18, $19, $20,
         $21, $22,
         true, $23, $24, now(), $25,
         $26
       ) RETURNING id`,
      [
        store.id, referenceNumber, data.clientRef, data.broadcast,
        data.buyerName, data.buyerPhone, data.buyerEmail,
        data.deliveryMethod, data.dept, data.city, data.address, data.addressExtra, data.neighborhood, data.notes,
        priced.subtotalCOP, priced.discountCOP, priced.shippingCOP, priced.totalCOP, priced.couponCode, priced.couponPercent,
        data.utm, data.sessionId,
        data.consent.version, data.consent.text, ip,
        store.isDemo,
      ],
    );
    const orderId = rows[0].id;

    for (const l of priced.lines) {
      await client.query(
        `INSERT INTO order_items (store_id, order_id, position, product_id, sku, name, size, color, unit_price_cop, qty, line_total_cop)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
        [store.id, orderId, l.position, l.productId, l.sku, l.name, l.size, l.color, l.unitPriceCOP, l.qty, l.lineTotalCOP],
      );
    }

    await client.query("COMMIT");
    return { duplicated: false, id: orderId };
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

const ORDER_COLUMNS = `
  o.id, o.reference_number, o.broadcast, o.buyer_name, o.buyer_phone, o.buyer_email,
  o.delivery_method, o.dept, o.city, o.address, o.address_extra, o.neighborhood, o.notes,
  o.subtotal_cop, o.discount_cop, o.shipping_cop, o.total_cop, o.coupon_code, o.coupon_percent,
  o.payment_method, o.payment_status, o.pickup_status, o.paid_at, o.utm, o.session_id,
  o.consent_version, o.consent_at, o.is_demo, o.created_at`;

function mapOrder(row, items) {
  return {
    id: row.id,
    reference: `#${row.reference_number}`,
    referenceNumber: row.reference_number,
    broadcast: row.broadcast,
    createdAt: row.created_at,
    buyerName: row.buyer_name,
    buyerPhone: row.buyer_phone,
    buyerEmail: row.buyer_email,
    delivery: {
      method: row.delivery_method,
      dept: row.dept,
      city: row.city,
      address: row.address,
      addressExtra: row.address_extra,
      neighborhood: row.neighborhood,
      notes: row.notes,
    },
    items,
    subtotalCOP: row.subtotal_cop,
    discountCOP: row.discount_cop,
    shippingCOP: row.shipping_cop,
    totalCOP: row.total_cop,
    coupon: row.coupon_code ? { code: row.coupon_code, percent: row.coupon_percent } : null,
    paymentMethod: row.payment_method,
    paymentStatus: row.payment_status,
    pickupStatus: row.pickup_status,
    paidAt: row.paid_at,
    utm: row.utm,
    sessionId: row.session_id,
    consent: { version: row.consent_version, acceptedAt: row.consent_at },
    isDemo: row.is_demo,
  };
}

const mapItem = (r) => ({
  productId: r.product_id,
  sku: r.sku,
  name: r.name,
  size: r.size,
  color: r.color,
  unitPriceCOP: r.unit_price_cop,
  qty: r.qty,
  lineTotalCOP: r.line_total_cop,
});

/** Lista los pedidos de la tienda, del más reciente al más antiguo, con sus líneas. */
export async function listOrders(db, storeId, { paymentStatus, q, limit = 100 } = {}) {
  const params = [storeId];
  const where = ["o.store_id = $1"];
  if (paymentStatus) {
    params.push(paymentStatus);
    where.push(`o.payment_status = $${params.length}`);
  }
  if (q) {
    params.push(`%${q.trim().toLowerCase()}%`);
    where.push(`(lower(o.buyer_name) LIKE $${params.length} OR o.buyer_phone LIKE $${params.length} OR ('#' || o.reference_number) LIKE $${params.length})`);
  }
  params.push(Math.min(Math.max(Number(limit) || 100, 1), 500));
  const { rows } = await db.query(
    `SELECT ${ORDER_COLUMNS} FROM orders o WHERE ${where.join(" AND ")} ORDER BY o.created_at DESC, o.reference_number DESC LIMIT $${params.length}`,
    params,
  );
  if (rows.length === 0) return [];
  const { rows: itemRows } = await db.query(
    "SELECT order_id, product_id, sku, name, size, color, unit_price_cop, qty, line_total_cop FROM order_items WHERE store_id = $1 AND order_id = ANY($2::uuid[]) ORDER BY order_id, position",
    [storeId, rows.map((r) => r.id)],
  );
  const itemsByOrder = new Map();
  for (const r of itemRows) {
    if (!itemsByOrder.has(r.order_id)) itemsByOrder.set(r.order_id, []);
    itemsByOrder.get(r.order_id).push(mapItem(r));
  }
  return rows.map((r) => mapOrder(r, itemsByOrder.get(r.id) ?? []));
}

/** Un pedido con sus líneas, o null si no existe en esta tienda. */
export async function getOrder(db, storeId, id) {
  const { rows } = await db.query(`SELECT ${ORDER_COLUMNS} FROM orders o WHERE o.store_id = $1 AND o.id = $2`, [storeId, id]);
  if (!rows[0]) return null;
  const { rows: itemRows } = await db.query(
    "SELECT product_id, sku, name, size, color, unit_price_cop, qty, line_total_cop FROM order_items WHERE store_id = $1 AND order_id = $2 ORDER BY position",
    [storeId, id],
  );
  return mapOrder(rows[0], itemRows.map(mapItem));
}

/** Resumen para el panel: solo cuenta como venta lo aprobado. */
export async function ordersSummary(db, storeId) {
  const { rows } = await db.query(
    `SELECT COUNT(*)::int AS total,
            COUNT(*) FILTER (WHERE payment_status = 'Aprobado')::int AS approved,
            COUNT(*) FILTER (WHERE payment_status = 'Pendiente')::int AS pending,
            COALESCE(SUM(total_cop) FILTER (WHERE payment_status = 'Aprobado'), 0)::bigint AS approved_total_cop
       FROM orders WHERE store_id = $1`,
    [storeId],
  );
  const r = rows[0];
  return { total: r.total, approved: r.approved, pending: r.pending, approvedTotalCOP: Number(r.approved_total_cop) };
}

/**
 * Cambia el estado del pedido desde el panel.
 *
 * Al pasar a "Aprobado" se descuentan las unidades una sola vez (`stock_consumed`).
 * Si ya no hay unidades, no se aprueba: así el inventario nunca queda negativo.
 */
export async function setOrderStatus(pool, storeId, id, patch) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { rows } = await client.query(
      "SELECT payment_status, pickup_status, stock_consumed FROM orders WHERE store_id = $1 AND id = $2 FOR UPDATE",
      [storeId, id],
    );
    if (!rows[0]) throw new HttpError(404, "ORDER_NOT_FOUND", "Pedido no encontrado.");
    const current = rows[0];
    const paymentStatus = patch.paymentStatus ?? current.payment_status;
    const pickupStatus = patch.pickupStatus ?? current.pickup_status;

    let consumed = current.stock_consumed;
    if (paymentStatus === "Aprobado" && !consumed) {
      const { rows: items } = await client.query(
        "SELECT product_id, name, size, qty FROM order_items WHERE store_id = $1 AND order_id = $2 ORDER BY position",
        [storeId, id],
      );
      for (const it of items) {
        if (!it.product_id) continue; // producto borrado del catálogo: no hay inventario que descontar
        const ok = await consumeStock(client, storeId, it.product_id, it.size, it.qty);
        if (!ok) {
          throw new HttpError(409, "OUT_OF_STOCK", `No se pudo aprobar: no quedan ${it.qty} unidades de "${it.name}" en talla ${it.size}.`);
        }
      }
      consumed = true;
    }

    await client.query(
      `UPDATE orders
          SET payment_status = $3,
              pickup_status = $4,
              stock_consumed = $5,
              paid_at = CASE WHEN $3 = 'Aprobado' THEN COALESCE(paid_at, now()) ELSE NULL END
        WHERE store_id = $1 AND id = $2`,
      [storeId, id, paymentStatus, pickupStatus, consumed],
    );
    await client.query("COMMIT");
    return { paymentStatus, pickupStatus };
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}
