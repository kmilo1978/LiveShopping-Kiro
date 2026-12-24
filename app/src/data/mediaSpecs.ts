// Reglas de imágenes y videos que se muestran en el pop-up "Ver medidas".
// Fuente: ESPECIFICACION_CATALOGO_MEDIOS.md. Un solo lugar para que pantallas y servidor usen los mismos números.

export interface MediaSpec {
  title: string;
  /** Medidas recomendadas en píxeles. */
  size: string;
  /** Formatos aceptados. */
  formats: string;
  /** Mínimo aceptado en píxeles, si aplica. */
  minimum?: string;
  /** Peso máximo que queda guardado después de comprimir. */
  savedWeight: string;
  /** Peso máximo que se acepta al subir. */
  uploadWeight: string;
  /** Duración máxima, solo para video. */
  duration?: string;
  /** Consejo corto para quien sube el archivo. */
  tip: string;
}

export const MEDIA_SPECS: Record<MediaSpecKey, MediaSpec> = {
  productPhoto: {
    title: "Foto principal del producto",
    size: "1000 × 1000 px (cuadrada)",
    formats: "JPG, PNG o WebP",
    minimum: "600 × 600 px",
    savedWeight: "250 KB",
    uploadWeight: "5 MB",
    tip: "Fondo liso o claro y el producto centrado.",
  },
  productGallery: {
    title: "Fotos extra del producto",
    size: "1000 × 1000 px (cuadradas)",
    formats: "JPG, PNG o WebP",
    minimum: "600 × 600 px",
    savedWeight: "250 KB por foto",
    uploadWeight: "5 MB por foto",
    tip: "Hasta 4 fotos extra (5 en total). Muestra detalle, espalda o uso.",
  },
  productColorPhoto: {
    title: "Foto de color",
    size: "200 × 200 px (cuadrada)",
    formats: "JPG, PNG o WebP",
    savedWeight: "50 KB",
    uploadWeight: "1 MB",
    tip: "Solo para identificar el color en el selector. No reemplaza la foto principal.",
  },
  packBanner: {
    title: "Banner del pack",
    size: "1200 × 600 px",
    formats: "JPG o WebP",
    minimum: "800 × 400 px",
    savedWeight: "300 KB",
    uploadWeight: "4 MB",
    tip: "Deja el texto importante en el centro. Se ve también en el celular.",
  },
  liveBanner: {
    title: "Banner de la transmisión",
    size: "1200 × 400 px",
    formats: "JPG o WebP",
    minimum: "800 × 267 px",
    savedWeight: "300 KB",
    uploadWeight: "4 MB",
    tip: "Evita texto cerca de los bordes; el celular recorta los lados.",
  },
  logo: {
    title: "Logo de la tienda",
    size: "512 × 512 px",
    formats: "PNG (fondo transparente), WebP o JPG",
    minimum: "200 × 200 px",
    savedWeight: "150 KB",
    uploadWeight: "2 MB",
    tip: "Usa el logo sin márgenes grandes alrededor.",
  },
  favicon: {
    title: "Favicon (ícono de la pestaña)",
    size: "512 × 512 px",
    formats: "PNG",
    minimum: "512 × 512 px",
    savedWeight: "50 KB",
    uploadWeight: "1 MB",
    tip: "Usa un símbolo simple: se ve en pestañas de 16 px.",
  },
  cover: {
    title: "Portada de la tienda",
    size: "1600 × 500 px (proporción 16:5)",
    formats: "JPG o WebP",
    minimum: "1200 × 375 px",
    savedWeight: "300 KB",
    uploadWeight: "4 MB",
    tip: "Deja las partes importantes en el centro.",
  },
  productVideo: {
    title: "Video del producto",
    size: "1080 × 1920 px (vertical 9:16)",
    formats: "MP4 o WebM",
    savedWeight: "20 MB",
    uploadWeight: "50 MB",
    duration: "30 segundos",
    tip: "Si pegas un enlace (YouTube, Vimeo), no se guarda el archivo.",
  },
  liveVideo: {
    title: "Video de la transmisión",
    size: "1080 × 1920 px (vertical 9:16)",
    formats: "MP4 o WebM",
    savedWeight: "20 MB",
    uploadWeight: "50 MB",
    duration: "2 minutos",
    tip: "Si pegas un enlace (YouTube, Vimeo), no se guarda el archivo.",
  },
};

export type MediaSpecKey =
  | "productPhoto"
  | "productGallery"
  | "productColorPhoto"
  | "packBanner"
  | "liveBanner"
  | "logo"
  | "favicon"
  | "cover"
  | "productVideo"
  | "liveVideo";
