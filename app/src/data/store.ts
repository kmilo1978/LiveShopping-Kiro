export interface Variant {
  size: string;
  stock: number;
}

export interface Product {
  id: string;
  sku: string;
  name: string;
  category?: "Hombre" | "Mujer" | "Niño" | "Niña" | "Unisex";
  productType?: "Físico" | "Digital" | "Servicio" | "Curso";
  status?: "Activo" | "Borrador" | "Archivado";
  compareAtPriceCOP?: number;
  costCOP?: number;
  colors?: string[];
  colorImages?: Record<string, string>;
  gallery?: string[];
  carouselIntervalSec?: number;
  /** Enlace https opcional: el botón del banner de este producto abre ese enlace en vez de pedir talla y color. */
  ctaUrl?: string;
  /** false = sin límite de unidades: la sala nunca oculta tallas y no descuenta. Por defecto true. */
  trackInventory?: boolean;
  description: string;
  priceCOP: number;
  image: string;
  variants: Variant[];
  cueStartSec: number;
  cueEndSec: number;
}

export interface Broadcast {
  id: string;
  slug: string;
  title: string;
  internalName?: string;
  mode: "Pregrabada" | "Directo";
  dateLabel: string;
  status: "Programada" | "En vivo" | "Pregrabada activa" | "Pausada" | "Finalizada" | "Borrador" | "Cancelada";
  durationSec: number;
  thumbnail: string;
  actionLabel: string;
  demoOrders?: number;
  demoRevenueCOP?: number;
}

export const STORE_INFO = {
  name: "Mi tienda",
  pickupAddress: "Cra. 13 #63-21, Local 104 · Chapinero, Bogotá",
  timezone: "America/Bogota",
  logo: "/images/demo-logo.svg",
};

export const PRODUCTS: Product[] = [
  {
    id: "cam-01",
    sku: "CAM-01",
    name: "Camiseta Básica",
    description: "Algodón blanco prelavado 100%.",
    priceCOP: 69900,
    image: "/images/product-basic.png",
    variants: [
      { size: "S", stock: 8 },
      { size: "M", stock: 12 },
      { size: "L", stock: 6 },
      { size: "XL", stock: 3 },
    ],
    cueStartSec: 0,
    cueEndSec: 30,
  },
  {
    id: "cam-02",
    sku: "CAM-02",
    name: "Camiseta Premium",
    description: "Algodón negro de mayor gramaje.",
    priceCOP: 99900,
    image: "/images/product-premium.png",
    variants: [
      { size: "S", stock: 5 },
      { size: "M", stock: 9 },
      { size: "L", stock: 4 },
      { size: "XL", stock: 0 },
    ],
    cueStartSec: 30,
    cueEndSec: 60,
  },
  {
    id: "gor-01",
    sku: "GOR-01",
    name: "Gorra Negra",
    description: "Visera curva, talla única.",
    priceCOP: 39900,
    image: "/images/product-cap.png",
    variants: [{ size: "Única", stock: 14 }],
    cueStartSec: 60,
    cueEndSec: 90,
  },
];

export const BROADCASTS: Broadcast[] = [
  {
    id: "coleccion-esenciales",
    slug: "coleccion-esenciales",
    title: "Colección Esenciales",
    mode: "Pregrabada",
    dateLabel: "Hoy 7:00 p. m.",
    status: "Programada",
    durationSec: 90,
    thumbnail: "/images/broadcast-thumb.png",
    actionLabel: "Ver detalles",
  },
  {
    id: "accesorios-temporada",
    slug: "accesorios-temporada",
    title: "Accesorios de temporada",
    mode: "Directo",
    dateLabel: "Ayer 6:00 p. m.",
    status: "Finalizada",
    durationSec: 1800,
    thumbnail: "/images/product-cap.png",
    actionLabel: "Ver pedidos",
  },
  {
    id: "nuevos-basicos",
    slug: "nuevos-basicos",
    title: "Nuevos básicos",
    mode: "Pregrabada",
    dateLabel: "Sin fecha",
    status: "Borrador",
    durationSec: 90,
    thumbnail: "/images/product-premium.png",
    actionLabel: "Continuar",
  },
];

export const COUPONS: Record<string, number> = {
  BIENVENIDO10: 10,
  LIVE15: 15,
};

export function formatCOP(value: number): string {
  return "$" + Math.round(value).toLocaleString("es-CO");
}
