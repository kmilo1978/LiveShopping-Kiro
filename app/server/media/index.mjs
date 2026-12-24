import { randomUUID } from "node:crypto";
import { HttpError, sendJson } from "../auth/http.mjs";
import { audit } from "../auth/audit.mjs";
import { MEDIA_KINDS, MEDIA_RULES, extensionFor, formatBytes, sniffImage } from "./rules.mjs";
import { prepareImage } from "./prepare.mjs";

const PATH_RE = /^\/api\/store\/media\/([a-z]+)$/;

/**
 * Cliente mínimo del almacenamiento de Supabase. Sube objetos con la clave de servicio (solo en el servidor).
 * @param {object} cfg { url, serviceKey, bucket, publicUrl }
 */
export function createSupabaseStorage({ url, serviceKey, bucket, publicUrl }) {
  const base = String(url).replace(/\/+$/, "");
  const pub = String(publicUrl).replace(/\/+$/, "");
  return {
    async upload(objectPath, buffer, mime) {
      const res = await fetch(`${base}/object/${bucket}/${objectPath}`, {
        method: "POST",
        headers: { Authorization: `Bearer ${serviceKey}`, apikey: serviceKey, "Content-Type": mime, "x-upsert": "false" },
        body: buffer,
        signal: AbortSignal.timeout(20000),
      });
      if (!res.ok) throw new Error(`Supabase Storage respondió ${res.status}`);
      return `${pub}/storage/v1/object/public/${bucket}/${objectPath}`;
    },
  };
}

/**
 * Subida de logo, favicon y portada (Módulo 3). Ruta:
 *   POST /api/store/media/:kind   (admin)   kind = logo | favicon | cover ; cuerpo = bytes de la imagen
 * Responde { kind, url }. La URL queda guardada en la configuración de la tienda (branding_json).
 *
 * @param {object} options
 * @param {object} options.auth      Resultado de createAuth.
 * @param {() => object} options.pool
 * @param {object|null} options.storage  Cliente de almacenamiento (createSupabaseStorage) o null si no está configurado.
 */
export function createMediaApi({ auth, pool, storage }) {
  const db = () => (typeof pool === "function" ? pool() : pool);

  function readBody(req, limit) {
    return new Promise((resolve, reject) => {
      const chunks = [];
      let size = 0;
      let tooBig = false;
      req.on("data", (chunk) => {
        if (tooBig) return;
        size += chunk.length;
        if (size > limit) {
          tooBig = true;
          chunks.length = 0;
          return;
        }
        chunks.push(chunk);
      });
      req.on("end", () => resolve({ buffer: Buffer.concat(chunks), tooBig }));
      req.on("error", reject);
    });
  }

  async function handle(req, res, url) {
    const match = url.pathname.match(PATH_RE);
    if (!match) return false;
    try {
      if (req.method !== "POST") throw new HttpError(405, "METHOD_NOT_ALLOWED", "Método no permitido.", { Allow: "POST" });
      const kind = match[1];
      if (!MEDIA_KINDS.includes(kind)) throw new HttpError(404, "NOT_FOUND", "Tipo de imagen no existe. Usa logo, favicon o cover.");
      const ctx = await auth.requireRole(req, res, "admin");
      if (!ctx) return true;
      const rule = MEDIA_RULES[kind];

      const { buffer, tooBig } = await readBody(req, rule.maxUploadBytes);
      if (tooBig) {
        throw new HttpError(413, "FILE_TOO_LARGE", `La ${rule.label} pesa más de ${formatBytes(rule.maxUploadBytes)}. Súbela más pequeña.`);
      }
      if (buffer.length === 0) throw new HttpError(400, "VALIDATION_ERROR", "Elige un archivo.");

      const mime = sniffImage(buffer);
      if (!mime || !rule.mimes.includes(mime)) {
        const allowed = rule.mimes.map((m) => extensionFor(m).toUpperCase()).join(", ");
        throw new HttpError(415, "UNSUPPORTED_MEDIA", `Formato no permitido para la ${rule.label}. Usa ${allowed}.`);
      }
      let prepared;
      try {
        prepared = await prepareImage(buffer, kind);
      } catch {
        throw new HttpError(415, "UNSUPPORTED_MEDIA", `No pudimos leer la ${rule.label}. Revisa que el archivo no esté dañado.`);
      }
      if (!prepared) {
        throw new HttpError(413, "FILE_TOO_HEAVY", `La ${rule.label} sigue pesando más de ${formatBytes(rule.maxSavedBytes)} aunque la reducimos. Usa una imagen más sencilla, con menos detalle o más pequeña.`);
      }
      if (!storage) throw new HttpError(503, "STORAGE_NOT_CONFIGURED", "El almacenamiento de imágenes no está configurado. Revisa SUPABASE_URL y SUPABASE_SERVICE_KEY.");

      const objectPath = `${ctx.storeId}/branding/${kind}-${randomUUID()}.${prepared.ext}`;
      let publicUrl;
      try {
        publicUrl = await storage.upload(objectPath, prepared.buffer, prepared.mime);
      } catch {
        throw new HttpError(502, "STORAGE_ERROR", "No se pudo guardar la imagen. Intenta de nuevo en unos minutos.");
      }

      const key = `${kind}Url`;
      await db().query(
        `INSERT INTO store_settings (store_id, branding_json) VALUES ($1, jsonb_build_object($2::text, $3::text))
         ON CONFLICT (store_id) DO UPDATE SET branding_json = COALESCE(store_settings.branding_json, '{}'::jsonb) || EXCLUDED.branding_json`,
        [ctx.storeId, key, publicUrl],
      );
      try {
        await audit(db(), { storeId: ctx.storeId, userId: ctx.user.id, action: "media.upload", entityType: "store_media", entityId: kind, payload: { bytes: prepared.buffer.length, originalBytes: buffer.length, mime: prepared.mime }, ip: ctx.ip });
      } catch {
        /* la auditoría nunca bloquea */
      }
      sendJson(res, 200, { kind, url: publicUrl });
      return true;
    } catch (err) {
      auth.fail(res, err);
      return true;
    }
  }

  return { handle };
}
