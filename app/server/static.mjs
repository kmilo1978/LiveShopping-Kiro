// Sirve el panel compilado (carpeta dist) desde el mismo puerto que la API.
// Solo se activa con SERVE_STATIC=true (la imagen de Docker lo activa). Las rutas /api nunca pasan por aquí.
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import path from "node:path";

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".txt": "text/plain; charset=utf-8",
};

/**
 * Crea el manejador de archivos estáticos con fallback a index.html (para que las rutas del panel,
 * como /inicio o /v/:slug, funcionen al recargar).
 * @param {string} root  Carpeta compilada (absoluta).
 */
export function createStaticHandler(root) {
  const base = path.resolve(root);
  const index = path.join(base, "index.html");

  /** Devuelve la ruta absoluta del archivo solicitado, o null si intenta salir de la carpeta. */
  function resolveSafe(pathname) {
    let decoded;
    try {
      decoded = decodeURIComponent(pathname);
    } catch {
      return null;
    }
    if (decoded.includes("\0")) return null;
    const target = path.resolve(base, "." + path.posix.normalize("/" + decoded));
    if (target !== base && !target.startsWith(base + path.sep)) return null;
    return target;
  }

  async function send(res, file, method) {
    const ext = path.extname(file).toLowerCase();
    const isAsset = file !== index;
    res.writeHead(200, {
      "Content-Type": TYPES[ext] ?? "application/octet-stream",
      "Cache-Control": isAsset && file.includes(`${path.sep}assets${path.sep}`) ? "public, max-age=31536000, immutable" : "no-cache",
      "X-Content-Type-Options": "nosniff",
    });
    if (method === "HEAD") return res.end();
    createReadStream(file).pipe(res);
  }

  /**
   * Atiende GET/HEAD de archivos del panel. Devuelve true si respondió.
   * Las peticiones que no son de navegación de archivos (no GET/HEAD, o /api/*) no se atienden aquí.
   */
  return async function handle(req, res, url) {
    if (req.method !== "GET" && req.method !== "HEAD") return false;
    if (url.pathname === "/api" || url.pathname.startsWith("/api/")) return false;
    const target = resolveSafe(url.pathname);
    if (target === null) {
      res.writeHead(400, { "Content-Type": "text/plain; charset=utf-8" }).end("Ruta no válida");
      return true;
    }
    try {
      const s = await stat(target);
      if (s.isFile()) {
        await send(res, target, req.method);
        return true;
      }
    } catch {
      /* no existe: se usa index.html para las rutas del panel */
    }
    try {
      await stat(index);
    } catch {
      res.writeHead(503, { "Content-Type": "text/plain; charset=utf-8" }).end("El panel no está compilado (falta dist/).");
      return true;
    }
    // Un archivo con extensión que no existe (p. ej. /logo.png) es un 404 real, no una ruta del panel.
    if (path.extname(url.pathname) && path.extname(url.pathname) !== ".html") {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" }).end("No encontrado");
      return true;
    }
    await send(res, index, req.method);
    return true;
  };
}
