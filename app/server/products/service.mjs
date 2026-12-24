// Productos en base de datos (Módulo 4). Todas las consultas filtran por store_id.
import { randomBytes } from "node:crypto";
import { HttpError } from "../auth/http.mjs";
import { DEFAULT_IMAGE } from "./schema.mjs";

const newId = () => `p-${randomBytes(6).toString("hex")}`;

/** Convierte filas de la base de datos al formato que usa el panel (Product). */
function toProduct(row, variants, images, { includeCost = false } = {}) {
  const product = {
    id: row.id,
    sku: row.sku,
    name: row.name,
    category: row.category ?? undefined,
    productType: row.product_type,
    status: row.status,
    priceCOP: row.price_cop,
    compareAtPriceCOP: row.compare_at_cop ?? undefined,
    description: row.description,
    image: row.image_url || DEFAULT_IMAGE,
    gallery: images.map((i) => i.url),
    colors: row.colors ?? [],
    colorImages: row.color_images ?? {},
    carouselIntervalSec: row.carousel_interval_sec,
    cueStartSec: row.cue_start_sec,
    cueEndSec: row.cue_end_sec,
    ctaUrl: row.cta_url || undefined,
    trackInventory: row.track_inventory,
    variants: variants.map((v) => ({ size: v.size, stock: v.stock })),
  };
  if (includeCost) product.costCOP = row.cost_cop ?? undefined;
  return product;
}

async function loadMany(db, storeId, rows, opts) {
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id);
  const [{ rows: variants }, { rows: images }] = await Promise.all([
    db.query("SELECT product_id, size, stock FROM product_variants WHERE store_id = $1 AND product_id = ANY($2) ORDER BY position, size", [storeId, ids]),
    db.query("SELECT product_id, url FROM product_images WHERE store_id = $1 AND product_id = ANY($2) ORDER BY position", [storeId, ids]),
  ]);
  return rows.map((r) =>
    toProduct(
      r,
      variants.filter((v) => v.product_id === r.id),
      images.filter((i) => i.product_id === r.id),
      opts,
    ),
  );
}

export async function listProducts(db, storeId, { status, q, includeCost = true } = {}) {
  const params = [storeId];
  let where = "store_id = $1";
  if (status) {
    params.push(status);
    where += ` AND status = $${params.length}`;
  }
  if (q && q.trim()) {
    params.push(`%${q.trim().toLowerCase()}%`);
    where += ` AND (lower(name) LIKE $${params.length} OR lower(sku) LIKE $${params.length} OR lower(coalesce(category, '')) LIKE $${params.length})`;
  }
  const { rows } = await db.query(`SELECT * FROM products WHERE ${where} ORDER BY created_at, id`, params);
  return loadMany(db, storeId, rows, { includeCost });
}

export async function getProduct(db, storeId, id, opts) {
  const { rows } = await db.query("SELECT * FROM products WHERE store_id = $1 AND id = $2", [storeId, id]);
  if (!rows[0]) return null;
  return (await loadMany(db, storeId, rows, opts))[0];
}

/** Escribe un producto completo dentro de una transacción ya abierta. */
async function writeProduct(client, storeId, id, data) {
  const v = {
    category: data.category ?? null,
    product_type: data.productType,
    status: data.status,
    price_cop: data.priceCOP,
    compare_at_cop: data.compareAtPriceCOP ?? null,
    cost_cop: data.costCOP ?? null,
    description: data.description ?? "",
    image_url: data.image ?? "",
    cta_url: data.ctaUrl ?? "",
    colors: JSON.stringify(data.colors ?? []),
    color_images: JSON.stringify(data.colorImages ?? {}),
    carousel: data.carouselIntervalSec ?? 3,
    cue_start: data.cueStartSec ?? 0,
    cue_end: data.cueEndSec ?? 0,
    track: data.trackInventory ?? true,
  };
  await client.query(
    `INSERT INTO products (store_id, id, sku, name, category, product_type, status, price_cop, compare_at_cop, cost_cop,
        description, image_url, cta_url, colors, color_images, carousel_interval_sec, cue_start_sec, cue_end_sec, track_inventory)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14::jsonb, $15::jsonb, $16, $17, $18, $19)
     ON CONFLICT (store_id, id) DO UPDATE SET
        sku = EXCLUDED.sku, name = EXCLUDED.name, category = EXCLUDED.category, product_type = EXCLUDED.product_type,
        status = EXCLUDED.status, price_cop = EXCLUDED.price_cop, compare_at_cop = EXCLUDED.compare_at_cop,
        cost_cop = EXCLUDED.cost_cop, description = EXCLUDED.description, image_url = EXCLUDED.image_url,
        cta_url = EXCLUDED.cta_url, colors = EXCLUDED.colors, color_images = EXCLUDED.color_images,
        carousel_interval_sec = EXCLUDED.carousel_interval_sec, cue_start_sec = EXCLUDED.cue_start_sec,
        cue_end_sec = EXCLUDED.cue_end_sec, track_inventory = EXCLUDED.track_inventory`,
    [storeId, id, data.sku, data.name, v.category, v.product_type, v.status, v.price_cop, v.compare_at_cop, v.cost_cop,
      v.description, v.image_url, v.cta_url, v.colors, v.color_images, v.carousel, v.cue_start, v.cue_end, v.track],
  );
  await client.query("DELETE FROM product_variants WHERE store_id = $1 AND product_id = $2", [storeId, id]);
  for (const [position, variant] of data.variants.entries()) {
    await client.query(
      "INSERT INTO product_variants (store_id, product_id, size, stock, position) VALUES ($1, $2, $3, $4, $5)",
      [storeId, id, variant.size, variant.stock, position],
    );
  }
  await client.query("DELETE FROM product_images WHERE store_id = $1 AND product_id = $2", [storeId, id]);
  for (const [position, url] of (data.gallery ?? []).entries()) {
    await client.query("INSERT INTO product_images (store_id, product_id, position, url) VALUES ($1, $2, $3, $4)", [storeId, id, position, url]);
  }
}

async function withTx(pool, fn) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw mapDbError(err);
  } finally {
    client.release();
  }
}

/** Traduce errores de restricciones de la base de datos a mensajes del panel. */
export function mapDbError(err) {
  if (err instanceof HttpError) return err;
  if (err.code === "23505" && /products_store_sku_key/.test(err.constraint ?? err.message)) {
    return new HttpError(409, "SKU_TAKEN", "Ya existe un producto con ese SKU en esta tienda.");
  }
  if (err.code === "23505") return new HttpError(409, "DUPLICATE", "Ya existe un registro igual.");
  if (err.code === "23514") return new HttpError(400, "VALIDATION_ERROR", "Un valor no cumple las reglas (precio, stock o estado).");
  return err;
}

export async function createProduct(pool, storeId, data) {
  return withTx(pool, async (client) => {
    const dup = await client.query("SELECT 1 FROM products WHERE store_id = $1 AND lower(sku) = lower($2)", [storeId, data.sku]);
    if (dup.rowCount) throw new HttpError(409, "SKU_TAKEN", "Ya existe un producto con ese SKU en esta tienda.");
    const id = newId();
    await writeProduct(client, storeId, id, data);
    return id;
  });
}

export async function updateProduct(pool, storeId, id, data) {
  return withTx(pool, async (client) => {
    const current = await client.query("SELECT id FROM products WHERE store_id = $1 AND id = $2 FOR UPDATE", [storeId, id]);
    if (!current.rowCount) throw new HttpError(404, "PRODUCT_NOT_FOUND", "Producto no encontrado.");
    const dup = await client.query("SELECT 1 FROM products WHERE store_id = $1 AND lower(sku) = lower($2) AND id <> $3", [storeId, data.sku, id]);
    if (dup.rowCount) throw new HttpError(409, "SKU_TAKEN", "Ya existe otro producto con ese SKU en esta tienda.");
    await writeProduct(client, storeId, id, data);
    return id;
  });
}

export async function deleteProduct(pool, storeId, id) {
  const { rowCount } = await pool.query("DELETE FROM products WHERE store_id = $1 AND id = $2", [storeId, id]);
  if (!rowCount) throw new HttpError(404, "PRODUCT_NOT_FOUND", "Producto no encontrado.");
}

/** Copia un producto con otro SKU (sufijo -COPIA) y estado Borrador, como hace el panel. */
export async function duplicateProduct(pool, storeId, id) {
  const original = await getProduct(pool, storeId, id, { includeCost: true });
  if (!original) throw new HttpError(404, "PRODUCT_NOT_FOUND", "Producto no encontrado.");
  let sku = `${original.sku}-COPIA`;
  for (let n = 2; ; n++) {
    const { rowCount } = await pool.query("SELECT 1 FROM products WHERE store_id = $1 AND lower(sku) = lower($2)", [storeId, sku]);
    if (!rowCount) break;
    sku = `${original.sku}-COPIA-${n}`;
  }
  const data = {
    sku,
    name: `${original.name} (Copia)`,
    category: original.category ?? null,
    productType: original.productType,
    status: "Borrador",
    priceCOP: original.priceCOP,
    compareAtPriceCOP: original.compareAtPriceCOP ?? null,
    costCOP: original.costCOP ?? null,
    description: original.description,
    image: original.image,
    gallery: original.gallery,
    colors: original.colors,
    colorImages: original.colorImages,
    carouselIntervalSec: original.carouselIntervalSec,
    cueStartSec: original.cueStartSec,
    cueEndSec: original.cueEndSec,
    ctaUrl: original.ctaUrl ?? "",
    trackInventory: original.trackInventory,
    variants: original.variants,
  };
  return createProduct(pool, storeId, data);
}

/**
 * Importa filas ya validadas. Cada fila va en su propia transacción: un error en una no revierte las demás.
 * Devuelve el resultado por línea.
 */
export async function importRows(pool, storeId, rows) {
  const results = [];
  for (const row of rows) {
    if (!row.ok) {
      results.push({ line: row.line, sku: row.sku ?? "", status: "error", message: row.error });
      continue;
    }
    try {
      const outcome = await withTx(pool, async (client) => {
        const found = await client.query("SELECT id FROM products WHERE store_id = $1 AND lower(sku) = lower($2) FOR UPDATE", [storeId, row.product.sku]);
        if (found.rowCount) {
          const id = found.rows[0].id;
          const current = await getProductTx(client, storeId, id);
          const merged = {
            ...current,
            sku: current.sku,
            name: row.product.name,
            category: row.product.category,
            priceCOP: row.product.priceCOP,
            variants: row.product.variants,
          };
          await writeProduct(client, storeId, id, merged);
          return "actualizado";
        }
        await writeProduct(client, storeId, newId(), {
          status: "Activo",
          productType: "Físico",
          description: "",
          image: DEFAULT_IMAGE,
          gallery: [],
          colors: [],
          colorImages: {},
          carouselIntervalSec: 3,
          cueStartSec: 0,
          cueEndSec: 0,
          trackInventory: true,
          ...row.product,
        });
        return "creado";
      });
      results.push({ line: row.line, sku: row.sku, status: outcome });
    } catch (err) {
      const mapped = mapDbError(err);
      results.push({ line: row.line, sku: row.sku, status: "error", message: mapped.message ?? "no se pudo guardar" });
    }
  }
  return results;
}

async function getProductTx(client, storeId, id) {
  const { rows } = await client.query("SELECT * FROM products WHERE store_id = $1 AND id = $2", [storeId, id]);
  const variants = (await client.query("SELECT size, stock FROM product_variants WHERE store_id = $1 AND product_id = $2 ORDER BY position, size", [storeId, id])).rows;
  const images = (await client.query("SELECT url FROM product_images WHERE store_id = $1 AND product_id = $2 ORDER BY position", [storeId, id])).rows;
  const p = toProduct(rows[0], variants, images, { includeCost: true });
  return { ...p, gallery: p.gallery, sku: p.sku };
}

/** Productos para la sala pública: solo activos, sin costo. */
export async function publicProducts(db, storeId) {
  return listProducts(db, storeId, { status: "Activo", includeCost: false });
}

/**
 * Descuenta unidades de una talla si hay suficientes (operación atómica). Devuelve true si se descontó.
 * Lo usará el checkout (Módulo 11): nunca deja un stock negativo, aunque dos compras lleguen a la vez.
 */
export async function consumeStock(client, storeId, productId, size, quantity) {
  if (!Number.isInteger(quantity) || quantity <= 0) throw new Error("La cantidad debe ser un entero positivo");
  const product = await client.query("SELECT track_inventory FROM products WHERE store_id = $1 AND id = $2", [storeId, productId]);
  if (!product.rowCount) return false;
  // Sin control de inventario la venta siempre procede y no se descuenta nada.
  if (!product.rows[0].track_inventory) return true;
  const { rowCount } = await client.query(
    `UPDATE product_variants SET stock = stock - $4
      WHERE store_id = $1 AND product_id = $2 AND size = $3 AND stock >= $4`,
    [storeId, productId, size, quantity],
  );
  return rowCount === 1;
}
