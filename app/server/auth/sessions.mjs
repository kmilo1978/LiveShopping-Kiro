import { createHmac, randomBytes } from "node:crypto";

/** En la base solo se guarda el HMAC del token: si se filtra la tabla, las sesiones no sirven. */
export function hashToken(secret, token) {
  return createHmac("sha256", secret).update(token).digest("hex");
}

export async function createSession(db, { secret, userId, ttlHours, ip, userAgent }) {
  const token = randomBytes(32).toString("base64url");
  const { rows } = await db.query(
    `INSERT INTO sessions (user_id, token_hash, expires_at, ip, user_agent)
     VALUES ($1, $2, now() + make_interval(hours => $3), $4, $5)
     RETURNING id, expires_at`,
    [userId, hashToken(secret, token), ttlHours, ip ?? null, userAgent ? String(userAgent).slice(0, 300) : null],
  );
  // Limpieza oportunista de sesiones vencidas de este usuario.
  await db.query("DELETE FROM sessions WHERE user_id = $1 AND expires_at <= now()", [userId]);
  return { token, sessionId: rows[0].id, expiresAt: rows[0].expires_at };
}

/** Busca una sesión vigente de un usuario activo. Devuelve null si no existe o venció. */
export async function findSession(db, { secret, token }) {
  const { rows } = await db.query(
    `SELECT s.id AS session_id, s.expires_at, u.id AS user_id, u.email, u.full_name
       FROM sessions s
       JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = $1 AND s.expires_at > now() AND u.is_active`,
    [hashToken(secret, token)],
  );
  return rows[0] ?? null;
}

export async function deleteSessionByToken(db, { secret, token }) {
  const { rows } = await db.query("DELETE FROM sessions WHERE token_hash = $1 RETURNING user_id", [hashToken(secret, token)]);
  return rows[0]?.user_id ?? null;
}

export async function deleteUserSessions(db, userId) {
  await db.query("DELETE FROM sessions WHERE user_id = $1", [userId]);
}

// ------------------------------------------------------------------ cookies
export function parseCookies(header) {
  const out = {};
  if (!header) return out;
  for (const part of header.split(";")) {
    const i = part.indexOf("=");
    if (i < 0) continue;
    const name = part.slice(0, i).trim();
    if (name && !(name in out)) out[name] = part.slice(i + 1).trim();
  }
  return out;
}

/** Cookie de sesión: HttpOnly (JavaScript no la lee) y SameSite=Lax. Con HTTPS agrega Secure y el prefijo __Host-. */
export function sessionCookie({ name, token, maxAgeSeconds, secure }) {
  const parts = [`${name}=${token}`, "Path=/", "HttpOnly", "SameSite=Lax", `Max-Age=${maxAgeSeconds}`];
  if (secure) parts.push("Secure");
  return parts.join("; ");
}

export const cookieName = (secure) => (secure ? "__Host-ls_session" : "ls_session");
