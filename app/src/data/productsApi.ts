// Cliente de productos (Módulo 4). El panel usa /api/products (con sesión); la sala pública usa la versión pública.
import type { Product } from "./store";

export type ApiResult<T = Product> = { ok: true; data: T } | { ok: false; message: string };

/** Tienda pública de la demostración (la sala aún no tiene slug por tienda; ver Módulo 5). */
export const PUBLIC_SLUG = "essentials-store";

async function call<T>(method: string, path: string, body?: unknown): Promise<ApiResult<T>> {
  try {
    const res = await fetch(path, {
      method,
      headers: body !== undefined ? { "Content-Type": "application/json" } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    if (res.status === 204) return { ok: true, data: undefined as T };
    const data = (await res.json().catch(() => ({}))) as T & { message?: string };
    if (!res.ok) return { ok: false, message: data.message ?? `No se pudo completar (error ${res.status}).` };
    return { ok: true, data };
  } catch {
    return { ok: false, message: "Sin conexión con el servidor. Enciéndelo e inténtalo de nuevo." };
  }
}

/** Campos que acepta el servidor (nada más: el servidor rechaza campos desconocidos). */
export function toApiBody(p: Partial<Product>): Record<string, unknown> {
  return {
    sku: p.sku,
    name: p.name,
    category: p.category ?? null,
    productType: p.productType ?? "Físico",
    status: p.status ?? "Activo",
    priceCOP: p.priceCOP ?? 0,
    compareAtPriceCOP: p.compareAtPriceCOP ?? null,
    costCOP: p.costCOP ?? null,
    description: p.description ?? "",
    image: p.image ?? "",
    gallery: p.gallery ?? [],
    colors: p.colors ?? [],
    colorImages: p.colorImages ?? {},
    carouselIntervalSec: p.carouselIntervalSec ?? 3,
    cueStartSec: p.cueStartSec ?? 0,
    cueEndSec: p.cueEndSec ?? 0,
    ctaUrl: p.ctaUrl ?? "",
    trackInventory: p.trackInventory ?? true,
    variants: p.variants ?? [],
  };
}

/** Lista de productos: con sesión, la del panel; sin sesión, la pública (sin costo). */
export async function fetchProducts(): Promise<Product[] | null> {
  const panel = await call<{ products: Product[] }>("GET", "/api/products");
  if (panel.ok) return panel.data.products;
  const pub = await call<{ products: Product[] }>("GET", `/api/public/stores/${PUBLIC_SLUG}/products`);
  return pub.ok ? pub.data.products : null;
}

export const createProductApi = (p: Omit<Product, "id">) => call<{ product: Product }>("POST", "/api/products", toApiBody(p)).then(unwrap);
export const updateProductApi = (id: string, p: Partial<Product>) => call<{ product: Product }>("PUT", `/api/products/${encodeURIComponent(id)}`, toApiBody(p)).then(unwrap);
export const removeProductApi = (id: string) => call<void>("DELETE", `/api/products/${encodeURIComponent(id)}`);
export const duplicateProductApi = (id: string) => call<{ product: Product }>("POST", `/api/products/${encodeURIComponent(id)}/duplicate`).then(unwrap);

export interface CsvSummary {
  total: number;
  created: number;
  updated: number;
  errors: number;
}
export interface CsvRowResult {
  line: number;
  sku: string;
  status: "creado" | "actualizado" | "error";
  message?: string;
}
export async function importProductsCsvApi(csv: string): Promise<ApiResult<{ summary: CsvSummary; results: CsvRowResult[] }>> {
  return call("POST", "/api/products/import-csv", { csv });
}

function unwrap<T extends { product: Product }>(r: ApiResult<T>): ApiResult<Product> {
  return r.ok ? { ok: true, data: r.data.product } : r;
}
