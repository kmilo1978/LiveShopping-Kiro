// Validación de productos (Módulo 4). Todo lo que entra por la API pasa por aquí antes de la base de datos.
import { z } from "zod";

export const CATEGORIES = ["Hombre", "Mujer", "Niño", "Niña", "Unisex"];
export const PRODUCT_TYPES = ["Físico", "Digital", "Servicio", "Curso"];
export const STATUSES = ["Activo", "Borrador", "Archivado"];
export const MAX_GALLERY = 5;
export const MAX_VARIANTS = 30;
export const DEFAULT_IMAGE = "/images/product-basic.png";

/** Imagen o enlace: ruta relativa del panel (/images/...) o https. Nada de javascript: ni data:. */
export function isSafeImage(value) {
  if (value === "") return true;
  if (value.startsWith("/") && !value.startsWith("//")) return /^\/[A-Za-z0-9._\-/]*$/.test(value);
  return /^https:\/\/[^\s]+$/i.test(value);
}
/** Enlace de compra: solo https o vacío (la regla de CTA de la sala). */
export const isSafeLink = (value) => value === "" || /^https:\/\/[^\s]+$/i.test(value);

const money = z.number({ message: "El precio debe ser un número" }).int("El precio debe ser un número entero de pesos").min(0, "El precio no puede ser negativo").max(100_000_000, "El precio es demasiado alto (máximo $100.000.000)");
const units = z.number({ message: "Las unidades deben ser un número" }).int("Las unidades deben ser un número entero").min(0, "Las unidades no pueden ser negativas").max(1_000_000, "Las unidades son demasiadas (máximo 1.000.000)");
const text = (max) => z.string().max(max).transform((s) => s.trim());

export const variantSchema = z.object({
  size: z.string().trim().min(1, "Cada talla necesita un nombre").max(20),
  stock: units,
});

export const productSchema = z
  .object({
    // El identificador viaja en las ediciones (la ficha completa del panel); se ignora: el servidor decide el id.
    id: z.string().max(80).optional(),
    sku: z.string().trim().min(1, "El SKU es obligatorio").max(40).regex(/^[A-Za-z0-9._\-]+$/, "El SKU solo admite letras, números, punto, guion y guion bajo"),
    name: z.string().trim().min(1, "El nombre es obligatorio").max(120),
    category: z.enum(CATEGORIES).nullable().optional(),
    productType: z.enum(PRODUCT_TYPES).default("Físico"),
    status: z.enum(STATUSES).default("Activo"),
    priceCOP: money,
    compareAtPriceCOP: money.nullable().optional(),
    costCOP: money.nullable().optional(),
    description: text(2000).default(""),
    image: z.string().trim().max(500).default(DEFAULT_IMAGE).refine(isSafeImage, "La imagen debe ser una ruta /images/... o un enlace https"),
    gallery: z.array(z.string().trim().max(500).refine(isSafeImage, "Cada imagen debe ser una ruta /images/... o un enlace https")).max(MAX_GALLERY, `La galería admite hasta ${MAX_GALLERY} imágenes`).default([]),
    colors: z.array(z.string().trim().min(1).max(30)).max(20).default([]),
    colorImages: z.record(z.string().trim().max(30), z.string().trim().max(500).refine(isSafeImage, "Imagen de color no válida")).default({}),
    carouselIntervalSec: z.number().int().min(1).max(30).default(3),
    cueStartSec: z.number().int().min(0).max(86_400).default(0),
    cueEndSec: z.number().int().min(0).max(86_400).default(0),
    ctaUrl: z.string().trim().max(500).default("").refine(isSafeLink, "El enlace debe empezar con https://"),
    trackInventory: z.boolean().default(true),
    variants: z.array(variantSchema).min(1, "Agrega al menos una talla").max(MAX_VARIANTS, `Máximo ${MAX_VARIANTS} tallas`).default([{ size: "Única", stock: 0 }]),
  })
  .strict()
  .superRefine((p, ctx) => {
    const sizes = p.variants.map((v) => v.size.toLowerCase());
    if (new Set(sizes).size !== sizes.length) ctx.addIssue({ code: "custom", path: ["variants"], message: "Hay tallas repetidas" });
    if (p.compareAtPriceCOP != null && p.compareAtPriceCOP < p.priceCOP) {
      ctx.addIssue({ code: "custom", path: ["compareAtPriceCOP"], message: "El precio tachado debe ser igual o mayor al precio" });
    }
    if (p.cueEndSec < p.cueStartSec) ctx.addIssue({ code: "custom", path: ["cueEndSec"], message: "El fin del carrusel debe ser después del inicio" });
  });

/** Mensaje claro del primer error, con el campo. */
export function firstIssue(zerr) {
  const i = zerr.issues[0];
  const where = i.path.join(".");
  return `${where ? where + ": " : ""}${i.message}`;
}
