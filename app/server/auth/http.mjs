// Utilidades HTTP para rutas protegidas. Sin cabeceras CORS: el panel usa el mismo origen (proxy de Vite).

export function sendJson(res, status, body, headers = {}) {
  const payload = status === 204 ? "" : JSON.stringify(body);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    ...headers,
  });
  res.end(payload);
}

export class HttpError extends Error {
  constructor(status, code, message, headers) {
    super(message);
    this.status = status;
    this.code = code;
    this.headers = headers;
  }
}

/** Lee un cuerpo JSON de hasta `limit` bytes. Exige Content-Type: application/json. */
export function readJson(req, limit = 64 * 1024) {
  return new Promise((resolve, reject) => {
    const type = String(req.headers["content-type"] ?? "").split(";")[0].trim().toLowerCase();
    if (type !== "application/json") {
      reject(new HttpError(415, "UNSUPPORTED_MEDIA_TYPE", "El cuerpo debe enviarse como application/json."));
      req.resume();
      return;
    }
    let size = 0;
    const chunks = [];
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > limit) {
        reject(new HttpError(413, "PAYLOAD_TOO_LARGE", "El cuerpo de la petición es demasiado grande."));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      try {
        const raw = Buffer.concat(chunks).toString("utf8");
        const value = raw ? JSON.parse(raw) : {};
        if (value === null || typeof value !== "object" || Array.isArray(value)) throw new Error("not object");
        resolve(value);
      } catch {
        reject(new HttpError(400, "INVALID_JSON", "El cuerpo no es un JSON válido."));
      }
    });
    req.on("error", reject);
  });
}

/** Protección CSRF para métodos que modifican datos: el Origin del navegador debe ser el de la app. */
export function originAllowed(req, appOrigin) {
  const origin = req.headers.origin;
  if (!origin) return true; // Peticiones que no vienen de un navegador, o del mismo origen sin cabecera.
  if (origin === appOrigin) return true;
  const host = req.headers.host;
  return Boolean(host) && (origin === `http://${host}` || origin === `https://${host}`);
}

export const isMutating = (method) => !["GET", "HEAD", "OPTIONS"].includes(method);

export function clientIp(req) {
  // No se confía en X-Forwarded-For: cualquiera podría falsearlo para evadir el límite de intentos.
  return req.socket.remoteAddress ?? "unknown";
}
