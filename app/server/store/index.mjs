import { HttpError, readJson, sendJson } from "../auth/http.mjs";
import { getPublicSettings, getSettings, putSettings, resetDemo, verifyDomain } from "./settings.mjs";

const PUBLIC_PATH = /^\/api\/public\/stores\/([^/]+)\/settings$/;

/**
 * Rutas del Módulo 3:
 *   GET  /api/store/settings            (viewer)  documento completo + dominio
 *   PUT  /api/store/settings            (admin)   guarda una o varias secciones
 *   POST /api/store/domains/verify      (admin)   comprueba el CNAME del dominio propio
 *   POST /api/store/demo/reset          (owner)   solo tiendas demo, pide confirmación
 *   GET  /api/public/stores/:slug/settings        sin sesión: solo lo que necesita la sala pública
 * @param {object} options
 * @param {() => object} options.pool
 * @param {object} options.auth   Resultado de createAuth (requireRole, fail).
 * @param {string|undefined} options.cnameTarget
 * @param {(host: string) => Promise<string[]>} options.resolveCname
 */
export function createStoreApi({ pool, auth, cnameTarget, resolveCname }) {
  const db = () => (typeof pool === "function" ? pool() : pool);

  async function handle(req, res, url) {
    const path = url.pathname;
    const publicMatch = path.match(PUBLIC_PATH);
    const isStorePath = path === "/api/store/settings" || path === "/api/store/domains/verify" || path === "/api/store/demo/reset";
    if (!publicMatch && !isStorePath) return false;
    try {
      const only = (...methods) => {
        if (!methods.includes(req.method)) throw new HttpError(405, "METHOD_NOT_ALLOWED", "Método no permitido.", { Allow: methods.join(", ") });
      };
      if (publicMatch) {
        only("GET");
        let slug;
        try {
          slug = decodeURIComponent(publicMatch[1]);
        } catch {
          throw new HttpError(404, "STORE_NOT_FOUND", "Tienda no encontrada.");
        }
        const { body, cacheSeconds } = await getPublicSettings(db(), slug);
        sendJson(res, 200, body, { "Cache-Control": `public, max-age=${cacheSeconds}` });
        return true;
      }
      if (path === "/api/store/settings") {
        only("GET", "PUT");
        const ctx = await auth.requireRole(req, res, req.method === "GET" ? "viewer" : "admin");
        if (!ctx) return true;
        if (req.method === "GET") {
          sendJson(res, 200, await getSettings(db(), ctx, { cnameTarget }));
        } else {
          await putSettings(db(), ctx, await readJson(req, 512 * 1024));
          sendJson(res, 200, await getSettings(db(), ctx, { cnameTarget }));
        }
        return true;
      }
      if (path === "/api/store/domains/verify") {
        only("POST");
        const ctx = await auth.requireRole(req, res, "admin");
        if (!ctx) return true;
        sendJson(res, 200, await verifyDomain(db(), ctx, { cnameTarget, resolveCname }));
        return true;
      }
      only("POST");
      const ctx = await auth.requireRole(req, res, "owner");
      if (!ctx) return true;
      await resetDemo(db(), ctx, await readJson(req));
      sendJson(res, 200, await getSettings(db(), ctx, { cnameTarget }));
      return true;
    } catch (err) {
      auth.fail(res, err);
      return true;
    }
  }
  return { handle };
}
