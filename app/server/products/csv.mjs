// CSV de productos (Módulo 4). Formato: sku,nombre,categoria,precio,stock,tallas
//  - `stock` aplica a todas las tallas cuando no hay columna `tallas` (o está vacía).
//  - `tallas` define unidades por talla con el formato S:4|M:9|L:0 y tiene prioridad sobre `stock`.
//  - Cada fila se valida por separado: las filas con error se reportan y no frenan a las demás.
import { CATEGORIES, MAX_VARIANTS } from "./schema.mjs";

export const CSV_HEADER = ["sku", "nombre", "categoria", "precio", "stock", "tallas"];
export const MAX_CSV_BYTES = 512 * 1024;
export const MAX_CSV_ROWS = 500;

/** Separa una línea CSV respetando comillas dobles ("a, b" y "") . */
export function splitCsvLine(line) {
  const out = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cur += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      out.push(cur.trim());
      cur = "";
    } else cur += ch;
  }
  out.push(cur.trim());
  return out;
}

const isInt = (s) => /^-?\d+$/.test(s);

/** Lee "S:4|M:9" y devuelve [{size, stock}] o lanza un mensaje claro. */
export function parseSizes(raw) {
  const parts = raw.split("|").map((p) => p.trim()).filter(Boolean);
  if (parts.length === 0) throw new Error("la columna tallas está vacía");
  if (parts.length > MAX_VARIANTS) throw new Error(`máximo ${MAX_VARIANTS} tallas`);
  const seen = new Set();
  return parts.map((part) => {
    const idx = part.lastIndexOf(":");
    if (idx <= 0) throw new Error(`talla mal escrita "${part}" (usa Talla:unidades, por ejemplo M:9)`);
    const size = part.slice(0, idx).trim();
    const value = part.slice(idx + 1).trim();
    if (!size) throw new Error(`talla vacía en "${part}"`);
    if (size.length > 20) throw new Error(`talla demasiado larga "${size}"`);
    if (!isInt(value) || Number(value) < 0) throw new Error(`unidades no válidas en "${part}" (deben ser enteros de 0 o más)`);
    const key = size.toLowerCase();
    if (seen.has(key)) throw new Error(`talla repetida "${size}"`);
    seen.add(key);
    return { size, stock: Number(value) };
  });
}

/**
 * Lee el texto completo y devuelve una lista de resultados por fila.
 * Cada resultado: { line, ok, error?, product? } donde product es lo que se guardará.
 */
export function parseProductsCsv(text) {
  if (Buffer.byteLength(String(text ?? ""), "utf8") > MAX_CSV_BYTES) {
    return { fatal: "El archivo supera 512 KB. Divídelo en partes más pequeñas.", rows: [] };
  }
  const lines = String(text ?? "").replace(/^\uFEFF/, "").split(/\r?\n/).filter((l) => l.trim() !== "");
  if (lines.length === 0) return { fatal: "El archivo está vacío.", rows: [] };
  const header = splitCsvLine(lines[0]).map((h) => h.toLowerCase());
  const col = (name) => header.indexOf(name);
  const required = ["sku", "nombre", "precio"];
  const missing = required.filter((r) => col(r) < 0);
  if (missing.length) return { fatal: `Faltan columnas obligatorias: ${missing.join(", ")}. La primera fila debe ser: ${CSV_HEADER.join(",")}`, rows: [] };
  const body = lines.slice(1);
  if (body.length > MAX_CSV_ROWS) return { fatal: `Máximo ${MAX_CSV_ROWS} filas por archivo.`, rows: [] };

  const rows = body.map((raw, i) => {
    const line = i + 2; // número de línea en el archivo (la 1 es el encabezado)
    const cells = splitCsvLine(raw);
    const get = (name) => (col(name) >= 0 ? (cells[col(name)] ?? "") : "");
    const sku = get("sku");
    const name = get("nombre");
    const category = get("categoria");
    const price = get("precio");
    const stock = get("stock");
    const tallas = get("tallas");
    if (!sku) return { line, ok: false, error: "falta el SKU" };
    if (!/^[A-Za-z0-9._\-]{1,40}$/.test(sku)) return { line, ok: false, sku, error: "el SKU solo admite letras, números, punto, guion y guion bajo" };
    if (!name) return { line, ok: false, sku, error: "falta el nombre" };
    if (name.length > 120) return { line, ok: false, sku, error: "el nombre supera 120 caracteres" };
    if (!isInt(price) || Number(price) < 0) return { line, ok: false, sku, error: `precio no válido "${price}" (pesos enteros, sin puntos ni símbolos)` };
    if (category && !CATEGORIES.includes(category)) return { line, ok: false, sku, error: `categoría no válida "${category}" (usa ${CATEGORIES.join(", ")} o déjala vacía)` };
    let variants;
    try {
      if (tallas) variants = parseSizes(tallas);
      else {
        if (!stock) return { line, ok: false, sku, error: "falta el stock o la columna tallas" };
        if (!isInt(stock) || Number(stock) < 0) return { line, ok: false, sku, error: `stock no válido "${stock}" (enteros de 0 o más)` };
        variants = [{ size: "Única", stock: Number(stock) }];
      }
    } catch (err) {
      return { line, ok: false, sku, error: err.message };
    }
    return {
      line,
      ok: true,
      sku,
      product: { sku, name, category: category || null, priceCOP: Number(price), variants },
    };
  });
  return { rows };
}

const csvCell = (v) => {
  const s = v === null || v === undefined ? "" : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** Exporta productos al mismo formato que se importa (el archivo exportado se puede volver a importar). */
export function formatProductsCsv(products) {
  const lines = [CSV_HEADER.join(",")];
  for (const p of products) {
    lines.push(
      [
        p.sku,
        p.name,
        p.category ?? "",
        p.priceCOP,
        p.variants.length === 1 ? p.variants[0].stock : "",
        p.variants.map((v) => `${v.size}:${v.stock}`).join("|"),
      ].map(csvCell).join(","),
    );
  }
  return lines.join("\r\n") + "\r\n";
}
