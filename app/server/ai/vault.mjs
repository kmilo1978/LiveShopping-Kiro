// Cifrado de las claves de proveedores de IA. AES-256-GCM con una clave derivada de AI_KEYS_SECRET (solo en el servidor).
// Sin AI_KEYS_SECRET no se puede guardar ni leer ninguna clave: falla cerrado.
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

export const MIN_SECRET_LENGTH = 32;
export const isUsableSecret = (secret) => typeof secret === "string" && secret.length >= MIN_SECRET_LENGTH;

const keyFrom = (secret) => createHash("sha256").update(`liveshopping-ai-keys:${secret}`).digest();

/** Cifra una clave. Devuelve base64 de iv (12 bytes) + etiqueta (16) + texto cifrado. */
export function encryptKey(plain, secret) {
  if (!isUsableSecret(secret)) throw new Error("AI_KEYS_SECRET no está configurado");
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keyFrom(secret), iv);
  const body = Buffer.concat([cipher.update(String(plain), "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64");
}

/** Descifra. Lanza si el texto fue alterado o si el secreto no coincide. */
export function decryptKey(ciphertext, secret) {
  if (!isUsableSecret(secret)) throw new Error("AI_KEYS_SECRET no está configurado");
  const raw = Buffer.from(String(ciphertext), "base64");
  const iv = raw.subarray(0, 12);
  const tag = raw.subarray(12, 28);
  const body = raw.subarray(28);
  const decipher = createDecipheriv("aes-256-gcm", keyFrom(secret), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(body), decipher.final()]).toString("utf8");
}

/** Últimos caracteres para mostrar en pantalla (ej. "…a1b2"). Nunca la clave completa. */
export const keyHint = (plain) => String(plain).slice(-4);
