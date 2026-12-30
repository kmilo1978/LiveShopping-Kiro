// Pedidos (Módulo 14, primera parte): cálculo del dinero y escritura en base de datos.
//
// Todo el dinero se calcula aquí, leyendo `products` y la configuración de envíos de la tienda.
// Del navegador solo se aceptan: qué producto, qué talla, qué color y cuántas unidades.
import { HttpError } from "../auth/http.mjs";
import { consumeStock } from "../products/service.mjs";

/**
 * Cupones que la tienda tiene de fábrica, los mismos que ofrece la sala.
 * Si la tienda guarda su propia lista en Configuración, esa manda y esta se ignora.
 */
export const DEFAULT_COUPONS = Object.freeze([
  { code: "BIENVENIDO10", kind: "percent", value: 10, active: true },
  { code: "LIVE15", kind: "percent", value: 15, active: true },
  { code: "LIVE10", kind: "percent", value: 10, active: true },
  { code: "FIJO5000", kind: "fixed", value: 5000, active: true },
]);

/**
 * Ofertas de fábrica: el mismo pack que la sala muestra por defecto (`DEFAULT_PACK` en
 * `app/src/data/offers.ts`). Hace falta porque la configuración de ofertas solo llega al servidor
 * cuando el dueño abre el panel; sin esto, un pedido con pack se cobraría a precio de lista.
 * Como el pack exige que estén todos sus productos, en una tienda con otro catálogo nunca aplica.
 */
export const DEFAULT_OFFERS = Object.freeze([
  Object.freeze({
    id: "bundle",
    type: "Bundle",
    name: "Pack completo (3 productos)",
    priceCOP: 178_245,
    compareAtCOP: 209_700,
    discountPct: 15,
    bundleProductIds: Object.freeze(["cam-01", "cam-02", "gor-01"]),
    active: true,
  }),
  // Mejora de la camiseta básica a la premium: el comprador paga de más `priceCOP` sobre la básica.
  Object.freeze({
    id: "upsell",
    type: "Upsell",
    name: "Mejora a Camiseta Premium",
    priceCOP: 30_000,
    fromProductId: "cam-01",
    productId: "cam-02",
    active: true,
  }),
]);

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

/**
 * Lee la configuración que decide el dinero de un pedido:
 *   - Envíos: Configuración → Envíos, que el panel guarda dentro de `switches_json`
 *     (`shippingBaseCOP` y `freeShippingFromCOP`), el mismo sitio del que lee la sala.
 *   - Ofertas y cupones: `commercial_json`. Si la tienda no guardó cupones, se usan los de fábrica.
 */
export async function readPricingConfig(db, storeId) {
  const { rows } = await db.query("SELECT switches_json, commercial_json FROM store_settings WHERE store_id = $1", [storeId]);
  const live = rows[0]?.switches_json ?? {};
  const commercial = rows[0]?.commercial_json ?? {};
  const savedOffers = Array.isArray(commercial.offers) && commercial.offers.length > 0 ? commercial.offers : DEFAULT_OFFERS;
  const savedCoupons = Array.isArray(commercial.coupons) && commercial.coupons.length > 0 ? commercial.coupons : DEFAULT_COUPONS;
  return {
    shipping: { baseCOP: live.shippingBaseCOP, freeFromCOP: live.freeShippingFromCOP },
    offers: savedOffers,
    coupons: savedCoupons,
  };
}

/**
 * Precio final de un pack: el número tachado menos su porcentaje de descuento.
 * Si la oferta trae `priceCOP`, ese manda (es lo que configuró la tienda).
 */
export function packPrice(offer, sumOfProducts) {
  if (Number.isInteger(offer?.priceCOP) && offer.priceCOP > 0) return offer.priceCOP;
  const compareAt = Number.isInteger(offer?.compareAtCOP) && offer.compareAtCOP > 0 ? offer.compareAtCOP : sumOfProducts;
  const pct = Math.max(0, Math.min(90, Math.round(Number(offer?.discountPct) || 0)));
  return Math.max(0, Math.round(compareAt * (1 - pct / 100)));
}

/**
 * Descuento por packs. Si el carrito trae al menos una unidad de cada producto de un pack activo,
 * ese conjunto se cobra al precio del pack. Es la misma promesa que ve el comprador en el banner.
 * Si el carrito trae dos conjuntos completos, el pack se cobra dos veces; cada conjunto usa solo las
 * unidades que le tocan, así que el precio no se encadena sobre sí mismo.
 */
export function packDiscountFor(offers, lines) {
  // Unidades de cada producto en todo el pedido, sumando las líneas de distintas tallas o colores.
  const unitsById = new Map();
  for (const l of lines) unitsById.set(l.productId, (unitsById.get(l.productId) ?? 0) + l.qty);

  const applied = [];
  let total = 0;
  for (const offer of offers) {
    if (offer?.active === false) continue;
    const ids = Array.isArray(offer?.bundleProductIds) ? offer.bundleProductIds : [];
    if (ids.length < 2) continue;
    // Cuántos conjuntos completos hay: manda el producto del que menos unidades tenga.
    const sets = Math.min(...ids.map((id) => unitsById.get(id) ?? 0));
    if (sets <= 0) continue;
    // Precio de cada producto del pack sin el pago adicional de la mejora. Si el producto aparece sin
    // mejora, manda esa línea (es su precio de catálogo).
    const basePrice = (id) => {
      const sinMejora = lines.find((l) => l.productId === id && !l.surchargeCOP);
      const l = sinMejora ?? lines.find((x) => x.productId === id);
      return l.unitPriceCOP - (l.surchargeCOP ?? 0);
    };
    const sum = ids.reduce((acc, id) => acc + basePrice(id), 0);
    const savingPerSet = Math.max(0, sum - packPrice(offer, sum));
    if (savingPerSet <= 0) continue;
    const saving = savingPerSet * sets;
    applied.push({ id: offer.id, name: offer.name ?? offer.id, sets, savingCOP: saving });
    total += saving;
  }
  return { packDiscountCOP: total, packs: applied };
}

/** Descuento del cupón sobre una base. Devuelve null si el código no existe o está apagado. */
export function couponDiscountFor(coupons, code, base) {
  if (!code) return null;
  const clean = code.trim().toUpperCase();
  const found = (coupons ?? []).find((c) => String(c?.code ?? "").toUpperCase() === clean && c?.active !== false);
  if (!found) return null;
  const value = Math.max(0, Math.round(Number(found.value) || 0));
  if (value === 0) return null;
  const amount = found.kind === "fixed" ? Math.min(value, base) : Math.round(base * (Math.min(90, value) / 100));
  return { code: clean, kind: found.kind === "fixed" ? "fixed" : "percent", value, amountCOP: amount };
}

/**
 * Convierte las líneas que pidió el navegador en líneas de pedido con precios reales,
 * y calcula subtotal, descuentos (pack y cupón), envío y total.
 *
 * Rechaza con un mensaje claro si un producto no existe, no está activo, la talla no existe
 * o no hay unidades suficientes.
 */
export async function priceOrder(db, storeId, data, pricing) {
  const { shipping, offers = [], coupons = [] } = pricing ?? {};
  const ids = [...new Set([...data.items.map((i) => i.productId), ...data.items.map((i) => i.upgradeFrom).filter(Boolean)])];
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
    // Precio unitario. Si es una mejora, el comprador paga el precio de la prenda base más el pago
    // adicional que configuró la tienda, y solo si esa mejora está activa para esa base y esa prenda.
    let unitPriceCOP = p.price_cop;
    let surchargeCOP = 0;
    if (item.upgradeFrom) {
      const up = offers.find(
        // Sin prenda base configurada, la mejora aplica desde cualquier prenda (igual que en la sala).
        (o) =>
          o?.type === "Upsell" &&
          o.active !== false &&
          o.productId === item.productId &&
          (!o.fromProductId || o.fromProductId === item.upgradeFrom),
      );
      const base = byId.get(item.upgradeFrom);
      if (!up || !base || base.status !== "Activo") {
        throw new HttpError(409, "UPSELL_NOT_AVAILABLE", `La mejora de "${p.name}" ya no está disponible. Vuelve a elegir la prenda.`);
      }
      surchargeCOP = Math.max(0, Math.round(Number(up.priceCOP) || 0));
      unitPriceCOP = base.price_cop + surchargeCOP;
    }
    return {
      position,
      productId: p.id,
      sku: p.sku,
      name: p.name,
      // Se guarda la talla tal como está en el catálogo, no como la escribió el navegador.
      size: variant.size,
      color: item.color,
      unitPriceCOP,
      // Pago adicional de la mejora. El pack no lo descuenta: se cobra aparte, siempre.
      surchargeCOP,
      qty: item.qty,
      lineTotalCOP: unitPriceCOP * item.qty,
    };
  });

  const listTotalCOP = lines.reduce((sum, l) => sum + l.lineTotalCOP, 0);
  // Primero el pack (es un precio de conjunto), después el cupón sobre lo que queda.
  const { packDiscountCOP, packs } = packDiscountFor(offers, lines);
  const subtotalCOP = Math.max(0, listTotalCOP - packDiscountCOP);
  const coupon = couponDiscountFor(coupons, data.couponCode, subtotalCOP);
  const couponCOP = coupon ? Math.min(coupon.amountCOP, subtotalCOP) : 0;
  const shippingCOP = shippingFor(shipping, { deliveryMethod: data.deliveryMethod, payableBeforeShipping: subtotalCOP - couponCOP });

  return {
    lines,
    // El subtotal que se guarda ya tiene aplicado el precio del pack, para que el total cuadre
    // con lo que el comprador vio: subtotal − cupón + envío.
    subtotalCOP,
    listTotalCOP,
    packDiscountCOP,
    packs,
    discountCOP: couponCOP,
    shippingCOP,
    totalCOP: subtotalCOP - couponCOP + shippingCOP,
    couponCode: coupon ? coupon.code : null,
    couponPercent: coupon && coupon.kind === "percent" ? coupon.value : null,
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

    const pricing = await readPricingConfig(client, store.id);
    const priced = await priceOrder(client, store.id, data, pricing);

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
