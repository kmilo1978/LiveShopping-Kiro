// Reglas de subida de logo, favicon y portada (Módulo 3). Fuente: ESPECIFICACION_CATALOGO_MEDIOS.md.
// Se revisa el contenido real del archivo (firma de bytes), no la extensión ni el tipo que declara el navegador.

const KB = 1024;
const MB = 1024 * KB;

export const MEDIA_RULES = Object.freeze({
  logo: Object.freeze({
    label: "logo",
    mimes: ["image/png", "image/webp", "image/jpeg"],
    maxUploadBytes: 2 * MB,
    maxSavedBytes: 150 * KB,
  }),
  favicon: Object.freeze({
    label: "favicon",
    mimes: ["image/png"],
    maxUploadBytes: 1 * MB,
    maxSavedBytes: 50 * KB,
  }),
  cover: Object.freeze({
    label: "portada",
    mimes: ["image/jpeg", "image/webp"],
    maxUploadBytes: 4 * MB,
    maxSavedBytes: 300 * KB,
  }),
});

export const MEDIA_KINDS = Object.freeze(Object.keys(MEDIA_RULES));

const EXTENSION = Object.freeze({
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
});

export function extensionFor(mime) {
  return EXTENSION[mime] ?? null;
}

/**
 * Detecta el tipo real de la imagen leyendo sus primeros bytes.
 * Devuelve "image/png", "image/jpeg", "image/webp" o null. SVG y cualquier otro formato dan null.
 */
export function sniffImage(buf) {
  if (!buf || buf.length < 12) return null;
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47 && buf[4] === 0x0d && buf[5] === 0x0a && buf[6] === 0x1a && buf[7] === 0x0a) {
    return "image/png";
  }
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  // WebP: "RIFF" .... "WEBP"
  if (buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") return "image/webp";
  return null;
}

export function formatBytes(bytes) {
  if (bytes >= MB) return `${Math.round((bytes / MB) * 10) / 10} MB`;
  return `${Math.round(bytes / KB)} KB`;
}
