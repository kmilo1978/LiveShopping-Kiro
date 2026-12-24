/** A dónde lleva el botón de un banner o de una promo. */
export type CtaLink = { kind: "none" } | { kind: "cart" } | { kind: "external"; url: string };

export const CART_ANCHOR = "#carrito";
const MAX_URL_LENGTH = 2048;

export type ParsedCtaUrl =
  | { ok: true; /** Enlace limpio listo para guardar. `undefined` si el campo está vacío. */ value: string | undefined; link: CtaLink }
  | { ok: false; message: string };

/**
 * Valida y limpia el enlace que escribe la persona.
 * - Vacío: el botón usa su comportamiento normal.
 * - `#carrito`: abre el carrito.
 * - `https://...` (o un dominio sin `https://`, que se completa solo): abre en otra pestaña.
 * Cualquier otro esquema (`javascript:`, `data:`, `http:`...) se rechaza.
 */
export function parseCtaUrl(input: string | undefined | null): ParsedCtaUrl {
  const raw = (input ?? "").trim();
  if (!raw) return { ok: true, value: undefined, link: { kind: "none" } };
  if (raw.toLowerCase() === CART_ANCHOR) return { ok: true, value: CART_ANCHOR, link: { kind: "cart" } };
  if (raw.startsWith("#")) return { ok: false, message: "Solo se admite #carrito como ancla." };
  if (raw.length > MAX_URL_LENGTH) return { ok: false, message: "El enlace es demasiado largo." };
  if (/\s/.test(raw)) return { ok: false, message: "El enlace no puede tener espacios." };
  if (raw.startsWith("//")) return { ok: false, message: "El enlace debe empezar por https://" };

  const hasScheme = /^[a-z][a-z0-9+.-]*:/i.test(raw);
  // "localhost:3000" parece un esquema; se trata como dominio sin https://.
  const looksLikeHostPort = /^[^/\s:]+:\d+(\/|$)/.test(raw);
  if (hasScheme && !looksLikeHostPort && !/^https:\/\//i.test(raw)) {
    return { ok: false, message: "El enlace debe empezar por https://" };
  }

  const candidate = hasScheme && !looksLikeHostPort ? raw : `https://${raw}`;
  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    return { ok: false, message: "El enlace no es válido." };
  }
  if (url.protocol !== "https:") return { ok: false, message: "El enlace debe empezar por https://" };
  if (url.username || url.password) return { ok: false, message: "El enlace no puede incluir usuario ni contraseña." };
  if (!url.hostname.includes(".")) return { ok: false, message: "Escribe un dominio completo, por ejemplo mitienda.co" };
  return { ok: true, value: url.href, link: { kind: "external", url: url.href } };
}

/** Para usar en la sala pública: nunca confía en lo guardado; si no es válido, el botón se comporta como si no tuviera enlace. */
export function resolveCtaLink(stored: string | undefined | null): CtaLink {
  const parsed = parseCtaUrl(stored);
  return parsed.ok ? parsed.link : { kind: "none" };
}
