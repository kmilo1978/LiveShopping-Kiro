import sharp from "sharp";
import { MEDIA_RULES } from "./rules.mjs";

// Lado más largo máximo que se guarda, en píxeles. Lo que sea más grande se reduce manteniendo la proporción.
const MAX_SIDE = Object.freeze({ logo: 512, favicon: 512, cover: 1600 });

/**
 * Reduce y convierte la imagen a su formato final:
 *   - favicon: PNG (los navegadores lo piden así).
 *   - logo y portada: WebP (menos peso, conserva transparencia).
 * Baja la calidad por pasos hasta entrar en el peso máximo guardado.
 *
 * @returns {Promise<{buffer: Buffer, mime: string, ext: string} | null>}  null si no cabe ni con la calidad más baja.
 * @throws si el archivo no se puede leer como imagen.
 */
export async function prepareImage(input, kind) {
  const rule = MEDIA_RULES[kind];
  const maxSide = MAX_SIDE[kind];
  const pipeline = () =>
    sharp(input, { failOn: "error", limitInputPixels: 40_000_000 })
      .rotate()
      .resize({ width: maxSide, height: maxSide, fit: "inside", withoutEnlargement: true });

  if (kind === "favicon") {
    for (const attempt of [{ palette: true, quality: 90 }, { palette: true, quality: 60 }]) {
      const out = await pipeline().png({ compressionLevel: 9, palette: true, quality: attempt.quality }).toBuffer();
      if (out.length <= rule.maxSavedBytes) return { buffer: out, mime: "image/png", ext: "png" };
    }
    return null;
  }

  for (const quality of [82, 72, 62, 52]) {
    const out = await pipeline().webp({ quality }).toBuffer();
    if (out.length <= rule.maxSavedBytes) return { buffer: out, mime: "image/webp", ext: "webp" };
  }
  return null;
}
