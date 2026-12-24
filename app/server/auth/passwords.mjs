import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const scryptAsync = promisify(scrypt);

// Parámetros de scrypt (OWASP: N=2^16 con r=8 es un mínimo razonable). Cuesta ~64 MB y ~100-200 ms por intento.
const N = 65_536;
const R = 8;
const P = 1;
const KEY_LENGTH = 64;
const MAX_MEMORY = 256 * 1024 * 1024;

export const PASSWORD_MIN_LENGTH = 10;
export const PASSWORD_MAX_LENGTH = 128;

/** Devuelve un hash con formato `scrypt$N$r$p$sal$clave` (base64). */
export async function hashPassword(password) {
  const salt = randomBytes(16);
  const key = await scryptAsync(password, salt, KEY_LENGTH, { N, r: R, p: P, maxmem: MAX_MEMORY });
  return `scrypt$${N}$${R}$${P}$${salt.toString("base64")}$${key.toString("base64")}`;
}

function parseHash(stored) {
  if (typeof stored !== "string") return null;
  const parts = stored.split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") return null;
  const [, n, r, p, salt, key] = parts;
  const params = { N: Number(n), r: Number(r), p: Number(p) };
  // Límites para que un hash manipulado no pueda agotar la memoria del servidor.
  const validN = Number.isInteger(params.N) && params.N >= 1024 && params.N <= 2 ** 17 && (params.N & (params.N - 1)) === 0;
  if (!validN || !(params.r >= 1 && params.r <= 16) || !(params.p >= 1 && params.p <= 4)) return null;
  const saltBuf = Buffer.from(salt, "base64");
  const keyBuf = Buffer.from(key, "base64");
  if (saltBuf.length < 8 || keyBuf.length < 16) return null;
  return { params, saltBuf, keyBuf };
}

/** Compara en tiempo constante. Devuelve false si el hash guardado es inválido. */
export async function verifyPassword(password, stored) {
  const parsed = parseHash(stored);
  if (!parsed) return false;
  const { params, saltBuf, keyBuf } = parsed;
  const derived = await scryptAsync(password, saltBuf, keyBuf.length, { ...params, maxmem: MAX_MEMORY });
  return derived.length === keyBuf.length && timingSafeEqual(derived, keyBuf);
}

let dummyHash;
/** Verifica contra un hash falso para que "usuario inexistente" tarde lo mismo que "clave incorrecta". */
export async function verifyDummy(password) {
  dummyHash ??= hashPassword(randomBytes(12).toString("hex"));
  await verifyPassword(password, await dummyHash);
}

/** Devuelve un mensaje de error en español si la contraseña no cumple la política, o null si es válida. */
export function passwordPolicyError(password) {
  if (typeof password !== "string") return "La contraseña es obligatoria.";
  if (password.length < PASSWORD_MIN_LENGTH) return `La contraseña debe tener al menos ${PASSWORD_MIN_LENGTH} caracteres.`;
  if (password.length > PASSWORD_MAX_LENGTH) return `La contraseña no puede superar ${PASSWORD_MAX_LENGTH} caracteres.`;
  return null;
}
