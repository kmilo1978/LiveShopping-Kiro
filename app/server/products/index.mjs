import { HttpError, readJson, sendJson } from "../auth/http.mjs";
import { hasRole } from "../auth/roles.mjs";
import { audit } from "../auth/audit.mjs";
import { firstIssue, productSchema } from "./schema.mjs";
import { formatProductsCsv, parseProductsCsv } from "./csv.mjs";
import { createProduct, deleteProduct, duplicateProduct, getProduct, importRows, listProducts, publicProducts, updateProduct } from "./service.mjs";

const PUBLIC_PATH = /^\/api\/public\/stores\/([^/]+)\/products$/;
const ID_RE = /^[A-Za-z0-9_\-]{1,80}$/;

/**
 * Productos (Módulo 4). Rutas:
 *   GET    /api/products                    (viewer)  lista; filtros ?status= &q=
 *   POST   /api/products                    (admin)   crea
 *   GET    /api/products/export-csv         (viewer)  descarga CSV
 *   POST   /api/products/import-csv         (admin)   importa CSV (JSON con {csv}); reporta cada fila
 *   GET    /api/products/:id                (viewer)
 *   PUT    /api/products/:id                (admin)   reemplaza el producto completo
 *   DELETE /api/products/:id                (admin)
 *   POST   /api/products/:id/duplicate      (admin)
 *   GET    /api/public/stores/:slug/products   sin sesión: solo activos, sin costo
 *
 * @param {object} options
 * @param {object} options.auth   Resultado de createAuth.
 * @param {() => object} options.pool
 */
export function createProductsApi({ auth, pool }) {
  const db = () => (typeof pool === "function" ? pool() : pool);

  async function safeAudit(ctx, action, entityId, payload = {}) {
    try {
      await audit(db(), { storeId: ctx.storeId, userId: ctx.user.id, action, entityType: "product", entityId, payload, ip: ctx.ip });
    } catch {
      /* la auditoría nunca bloquea */
    }
  }

  function parseBody(body) {
    const parsed = productSchema.safeParse(body);
    if (!parsed.success) throw new HttpError(400, "VALIDATION_ERROR", firstIssue(parsed.error));
    return parsed.data;
  }

  function checkId(id) {
    if (!ID_RE.test(id)) throw new HttpError(400, "VALIDATION_ERROR", "Identificador de producto no válido.");
  }

  async function handle(req, res, url) {
    const path = url.pathname;
    const publicMatch = path.match(PUBLIC_PATH);
    const isProducts = path === "/api/products" || path === "/api/products/export-csv" || path === "/api/products/import-csv" || /^\/api\/products\/[^/]+(\/duplicate)?$/.test(path);
    if (!publicMatch && !isProducts) return false;
    try {
      if (publicMatch) {
        if (req.method !== "GET") throw new HttpError(405, "METHOD_NOT_ALLOWED", "Método no permitido.", { Allow: "GET" });
        const slug = decodeURIComponent(publicMatch[1]);
        const { rows } = await db().query("SELECT id FROM stores WHERE slug = $1", [slug]);
        if (!rows[0]) throw new HttpError(404, "STORE_NOT_FOUND", "Tienda no encontrada.");
        const products = await publicProducts(db(), rows[0].id);
        sendJson(res, 200, { products }, { "Cache-Control": "public, max-age=15" });
        return true;
      }

      if (path === "/api/products") {
        if (req.method === "GET") {
          const ctx = await auth.requireRole(req, res, "viewer");
          if (!ctx) return true;
          const status = url.searchParams.get("status") ?? undefined;
          const q = url.searchParams.get("q") ?? undefined;
          sendJson(res, 200, { products: await listProducts(db(), ctx.storeId, { status, q, includeCost: hasRole(ctx.role, "admin") }) });
          return true;
        }
        if (req.method === "POST") {
          const ctx = await auth.requireRole(req, res, "admin");
          if (!ctx) return true;
          const data = parseBody(await readJson(req));
          const id = await createProduct(db(), ctx.storeId, data);
          await safeAudit(ctx, "product.created", id, { sku: data.sku });
          sendJson(res, 201, { product: await getProduct(db(), ctx.storeId, id, { includeCost: true }) });
          return true;
        }
        throw new HttpError(405, "METHOD_NOT_ALLOWED", "Método no permitido.", { Allow: "GET, POST" });
      }

      if (path === "/api/products/export-csv") {
        if (req.method !== "GET") throw new HttpError(405, "METHOD_NOT_ALLOWED", "Método no permitido.", { Allow: "GET" });
        const ctx = await auth.requireRole(req, res, "viewer");
        if (!ctx) return true;
        const csv = formatProductsCsv(await listProducts(db(), ctx.storeId, { includeCost: false }));
        res.writeHead(200, {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": 'attachment; filename="productos.csv"',
          "Cache-Control": "no-store",
          "X-Content-Type-Options": "nosniff",
        });
        res.end("\uFEFF" + csv);
        return true;
      }

      if (path === "/api/products/import-csv") {
        if (req.method !== "POST") throw new HttpError(405, "METHOD_NOT_ALLOWED", "Método no permitido.", { Allow: "POST" });
        const ctx = await auth.requireRole(req, res, "admin");
        if (!ctx) return true;
        const body = await readJson(req, 600 * 1024);
        if (typeof body.csv !== "string") throw new HttpError(400, "VALIDATION_ERROR", "Envía el contenido del archivo en el campo csv.");
        const parsed = parseProductsCsv(body.csv);
        if (parsed.fatal) throw new HttpError(400, "CSV_INVALID", parsed.fatal);
        const results = await importRows(db(), ctx.storeId, parsed.rows);
        const summary = {
          total: results.length,
          created: results.filter((r) => r.status === "creado").length,
          updated: results.filter((r) => r.status === "actualizado").length,
          errors: results.filter((r) => r.status === "error").length,
        };
        await safeAudit(ctx, "product.imported", "csv", summary);
        sendJson(res, 200, { summary, results });
        return true;
      }

      const [, rawId, action] = path.match(/^\/api\/products\/([^/]+)(?:\/(duplicate))?$/);
      const id = decodeURIComponent(rawId);
      checkId(id);

      if (action === "duplicate") {
        if (req.method !== "POST") throw new HttpError(405, "METHOD_NOT_ALLOWED", "Método no permitido.", { Allow: "POST" });
        const ctx = await auth.requireRole(req, res, "admin");
        if (!ctx) return true;
        const newId = await duplicateProduct(db(), ctx.storeId, id);
        await safeAudit(ctx, "product.duplicated", id, { newId });
        sendJson(res, 201, { product: await getProduct(db(), ctx.storeId, newId, { includeCost: true }) });
        return true;
      }

      if (req.method === "GET") {
        const ctx = await auth.requireRole(req, res, "viewer");
        if (!ctx) return true;
        const product = await getProduct(db(), ctx.storeId, id, { includeCost: hasRole(ctx.role, "admin") });
        if (!product) throw new HttpError(404, "PRODUCT_NOT_FOUND", "Producto no encontrado.");
        sendJson(res, 200, { product });
        return true;
      }
      if (req.method === "PUT") {
        const ctx = await auth.requireRole(req, res, "admin");
        if (!ctx) return true;
        const data = parseBody(await readJson(req));
        await updateProduct(db(), ctx.storeId, id, data);
        await safeAudit(ctx, "product.updated", id, { sku: data.sku });
        sendJson(res, 200, { product: await getProduct(db(), ctx.storeId, id, { includeCost: true }) });
        return true;
      }
      if (req.method === "DELETE") {
        const ctx = await auth.requireRole(req, res, "admin");
        if (!ctx) return true;
        await deleteProduct(db(), ctx.storeId, id);
        await safeAudit(ctx, "product.deleted", id);
        sendJson(res, 204, null);
        return true;
      }
      throw new HttpError(405, "METHOD_NOT_ALLOWED", "Método no permitido.", { Allow: "GET, PUT, DELETE" });
    } catch (err) {
      auth.fail(res, err);
      return true;
    }
  }

  return { handle };
}
