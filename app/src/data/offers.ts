import type { Product } from "./store";

export type OfferType = "Upsell" | "Order bump" | "Bundle" | "Poscompra";

export interface OfferRule {
  id: string;
  type?: OfferType;
  /** Nombre visible. En un pack es el título que ve el comprador en el banner. */
  name: string;
  desc: string;
  /** Precio final. En un pack se recalcula siempre desde `compareAtCOP` y `discountPct`. */
  priceCOP: number;
  productId: string;
  /**
   * Solo en mejoras (Upsell): la prenda que el comprador cambia por `productId`.
   * `priceCOP` es lo que paga de más sobre esta prenda base.
   */
  fromProductId?: string;
  bundleProductIds?: string[];
  /** Porcentaje de descuento del pack (0 a 90). */
  discountPct?: number;
  /** Precio "tachado" del pack. Si falta, se usa la suma de los productos incluidos. */
  compareAtCOP?: number;
  image?: string;
  /** Texto de la etiqueta del banner del pack. El porcentaje se agrega solo. Ej. "Pack ahorro". */
  badgeLabel?: string;
  /** Texto del botón del banner del pack. Ej. "Ver pack". */
  ctaLabel?: string;
  /** Color de fondo del botón del pack. Si falta, usa el estilo de tarjeta de la tienda. */
  ctaColor?: string;
  /** Enlace https opcional: el botón del banner abre ese enlace en vez de agregar el pack al carrito. */
  ctaUrl?: string;
  active: boolean;
}

export const OFFERS_STORAGE_KEY = "mi_tienda_offers_v1";
export const DEFAULT_BADGE_LABEL = "Pack ahorro";
export const DEFAULT_PACK_CTA = "Ver pack";
export const MAX_DISCOUNT_PCT = 90;

export const DEFAULT_PACK: OfferRule = {
  id: "bundle",
  type: "Bundle",
  name: "Pack completo (3 productos)",
  desc: "Precio especial en combo.",
  priceCOP: 178245,
  productId: "cam-01",
  bundleProductIds: ["cam-01", "cam-02", "gor-01"],
  discountPct: 15,
  compareAtCOP: 209700,
  badgeLabel: DEFAULT_BADGE_LABEL,
  ctaLabel: DEFAULT_PACK_CTA,
  active: true,
};

export const DEFAULT_RULES: OfferRule[] = [
  { id: "upsell", type: "Upsell", name: "Upsell: Básica → Premium", desc: "Sustituye la prenda conservando talla.", priceCOP: 30000, fromProductId: "cam-01", productId: "cam-02", active: true },
  { id: "bump", name: "Order bump: Gorra Negra", desc: "Complemento discreto en Paso 1.", priceCOP: 39900, productId: "gor-01", active: true },
  DEFAULT_PACK,
  { id: "post", name: "Upsell poscompra", desc: "Oferta opcional en confirmación, pago separado.", priceCOP: 39900, productId: "gor-01", active: false },
];

export const clampPct = (value: number): number => Math.max(0, Math.min(MAX_DISCOUNT_PCT, Math.round(Number(value) || 0)));

/** Precio final de un pack a partir del número tachado y el porcentaje. */
export function packPrice(compareAtCOP: number, discountPct: number): number {
  return Math.max(0, Math.round((Number(compareAtCOP) || 0) * (1 - clampPct(discountPct) / 100)));
}

export const isPackOffer = (rule: OfferRule): boolean => rule.type === "Bundle" && (rule.bundleProductIds?.length ?? 0) >= 2;

export function packBadgeText(rule: Pick<OfferRule, "badgeLabel" | "discountPct">): string {
  const label = rule.badgeLabel?.trim() || DEFAULT_BADGE_LABEL;
  const pct = clampPct(rule.discountPct ?? 0);
  return pct > 0 ? `${label} -${pct}%` : label;
}

/** Suma de los precios normales de los productos indicados. */
export function sumProducts(ids: string[], products: Product[]): number {
  return products.filter((p) => ids.includes(p.id)).reduce((acc, p) => acc + p.priceCOP, 0);
}

export interface ResolvedPack {
  rule: OfferRule;
  products: Product[];
  compareAtCOP: number;
  discountPct: number;
  priceCOP: number;
}

/** Devuelve el pack listo para mostrar, o null si ya no quedan al menos 2 de sus productos en el catálogo. */
export function resolvePack(rule: OfferRule, products: Product[]): ResolvedPack | null {
  const included = (rule.bundleProductIds ?? [])
    .map((id) => products.find((p) => p.id === id))
    .filter((p): p is Product => Boolean(p));
  if (included.length < 2) return null;
  const compareAtCOP = rule.compareAtCOP && rule.compareAtCOP > 0 ? rule.compareAtCOP : included.reduce((acc, p) => acc + p.priceCOP, 0);
  const discountPct = clampPct(rule.discountPct ?? 0);
  return { rule, products: included, compareAtCOP, discountPct, priceCOP: packPrice(compareAtCOP, discountPct) };
}

/**
 * Las ofertas guardadas antes de existir los campos de pack traen el bundle viejo ("Premium + Gorra").
 * Se reemplaza por el pack por defecto conservando su interruptor y su imagen.
 */
export function normalizeOffers(rules: OfferRule[]): OfferRule[] {
  return rules.map((rule) =>
    rule.id === "bundle" && !rule.bundleProductIds ? { ...DEFAULT_PACK, active: rule.active, image: rule.image } : rule,
  );
}

export function loadOffers(): OfferRule[] {
  try {
    const saved = localStorage.getItem(OFFERS_STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed)) return normalizeOffers(parsed as OfferRule[]);
    }
  } catch {
    /* usa los valores por defecto */
  }
  return DEFAULT_RULES;
}

export function saveOffers(rules: OfferRule[]): void {
  try {
    localStorage.setItem(OFFERS_STORAGE_KEY, JSON.stringify(rules));
  } catch {
    /* sin espacio o modo privado: se ignora */
  }
}
