import { z } from "zod";
import { audit } from "./audit.mjs";
import { HttpError, clientIp, isMutating, originAllowed, readJson, sendJson } from "./http.mjs";
import { addMember, listMembers, removeMember, updateMember } from "./members.mjs";
import { verifyDummy, verifyPassword } from "./passwords.mjs";
import { createRateLimiter } from "./rateLimit.mjs";
import { hasRole } from "./roles.mjs";
import {
  cookieName,
  createSession,
  deleteSessionByToken,
  findSession,
  parseCookies,
  sessionCookie,
} from "./sessions.mjs";

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().min(1).max(254),
  password: z.string().min(1).max(1000),
});

const uuid = z.string().uuid();
const WINDOW_MS = 15 * 60 * 1000;

/**
 * Autenticación y permisos.
 * @param {object} options
 * @param {object|(() => object)} options.pool       Pool de pg (o función que lo devuelve).
 * @param {string|undefined} options.authSecret      Secreto para firmar los tokens de sesión.
 * @param {number} options.sessionTtlHours
 * @param {boolean} options.secureCookies
 * @param {string} options.appOrigin                 Origen permitido para peticiones que modifican datos.
 */
export function createAuth({ pool, authSecret, sessionTtlHours, secureCookies, appOrigin, loginLimits = {} }) {
  const db = () => (typeof pool === "function" ? pool() : pool);
  const configured = Boolean(authSecret);
  const cookie = cookieName(secureCookies);
  const maxAgeSeconds = sessionTtlHours * 3600;
  // Intentos fallidos: 5 por cuenta+IP y 30 por IP cada 15 minutos.
  const perAccount = createRateLimiter({ max: loginLimits.perAccount ?? 5, windowMs: WINDOW_MS });
  const perIp = createRateLimiter({ max: loginLimits.perIp ?? 30, windowMs: WINDOW_MS });

  const setCookie = (token) => sessionCookie({ name: cookie, token, maxAgeSeconds, secure: secureCookies });
  const clearCookie = () => sessionCookie({ name: cookie, token: "", maxAgeSeconds: 0, secure: secureCookies });

  async function loadMemberships(userId) {
    const { rows } = await db().query(
      `SELECT m.store_id, m.role, s.slug, s.name, s.is_demo
         FROM store_members m JOIN stores s ON s.id = m.store_id
        WHERE m.user_id = $1
        ORDER BY m.created_at, s.slug`,
      [userId],
    );
    return rows.map((r) => ({ storeId: r.store_id, storeSlug: r.slug, storeName: r.name, isDemo: r.is_demo, role: r.role }));
  }

  /** Devuelve el contexto de la sesión actual o null si no hay sesión válida. */
  async function authenticate(req) {
    if (!configured) return null;
    const token = parseCookies(req.headers.cookie)[cookie];
    if (!token) return null;
    const session = await findSession(db(), { secret: authSecret, token });
    if (!session) return null;
    const memberships = await loadMemberships(session.user_id);
    // La tienda activa sale de X-Store-Id (si viene) o es la primera del usuario.
    const wanted = req.headers["x-store-id"];
    const membership = wanted ? memberships.find((m) => m.storeId === wanted) ?? null : memberships[0] ?? null;
    return {
      token,
      sessionId: session.session_id,
      user: { id: session.user_id, email: session.email, fullName: session.full_name },
      memberships,
      membership,
      storeId: membership?.storeId ?? null,
      role: membership?.role ?? null,
      ip: clientIp(req),
    };
  }

  function fail(res, err) {
    if (err instanceof HttpError) {
      sendJson(res, err.status, { code: err.code, message: err.message }, err.headers);
      return;
    }
    const unavailable = ["ECONNREFUSED", "ETIMEDOUT", "ECONNRESET"].includes(err.code) || /timeout|terminat/i.test(err.message);
    if (unavailable) {
      console.error(`[auth] base de datos no disponible: ${err.message}`);
      sendJson(res, 503, { code: "DATABASE_UNAVAILABLE", message: "El servicio no está disponible en este momento." });
      return;
    }
    console.error("[auth] error inesperado:", err);
    sendJson(res, 500, { code: "INTERNAL_ERROR", message: "Ocurrió un error inesperado." });
  }

  /**
   * Exige sesión y rol mínimo. Si no se cumple, responde 401/403/503 y devuelve null.
   * Para métodos que modifican datos también valida el Origin (CSRF).
   */
  async function requireRole(req, res, minRole = "viewer") {
    try {
      if (!configured) throw new HttpError(503, "AUTH_NOT_CONFIGURED", "La autenticación no está configurada en el servidor.");
      if (isMutating(req.method) && !originAllowed(req, appOrigin)) {
        throw new HttpError(403, "ORIGIN_NOT_ALLOWED", "Origen no permitido.");
      }
      const ctx = await authenticate(req);
      if (!ctx) throw new HttpError(401, "NOT_AUTHENTICATED", "Inicia sesión para continuar.");
      if (!ctx.membership) throw new HttpError(403, "NO_STORE_ACCESS", "Tu cuenta no tiene acceso a esta tienda.");
      if (!hasRole(ctx.role, minRole)) throw new HttpError(403, "FORBIDDEN", "Tu rol no tiene permiso para esta acción.");
      return ctx;
    } catch (err) {
      fail(res, err);
      return null;
    }
  }

  // ---------------------------------------------------------------- login
  async function login(req, res) {
    if (!configured) throw new HttpError(503, "AUTH_NOT_CONFIGURED", "La autenticación no está configurada en el servidor.");
    const ip = clientIp(req);
    const parsed = loginSchema.safeParse(await readJson(req));
    if (!parsed.success) throw new HttpError(400, "VALIDATION_ERROR", "Escribe tu correo y tu contraseña.");
    const { email, password } = parsed.data;

    const accountKey = `${ip}|${email}`;
    for (const state of [perAccount.check(accountKey), perIp.check(ip)]) {
      if (state.blocked) {
        throw new HttpError(429, "TOO_MANY_ATTEMPTS", "Demasiados intentos. Espera unos minutos e inténtalo de nuevo.", {
          "Retry-After": String(state.retryAfterSeconds),
        });
      }
    }

    const { rows } = await db().query(
      "SELECT id, email, full_name, password_hash, is_active FROM users WHERE lower(email) = $1",
      [email],
    );
    const user = rows[0];
    let valid = false;
    if (user?.is_active) valid = await verifyPassword(password, user.password_hash);
    else await verifyDummy(password);

    if (!valid) {
      perAccount.fail(accountKey);
      perIp.fail(ip);
      await audit(db(), { userId: user?.id ?? null, action: "auth.login_failed", payload: { email }, ip });
      // Mismo mensaje exista o no la cuenta, para no revelar qué correos están registrados.
      throw new HttpError(401, "INVALID_CREDENTIALS", "Correo o contraseña incorrectos.");
    }

    const memberships = await loadMemberships(user.id);
    if (!memberships.length) {
      throw new HttpError(403, "NO_STORE_ACCESS", "Tu cuenta no tiene acceso a ninguna tienda.");
    }

    perAccount.reset(accountKey);
    const session = await createSession(db(), {
      secret: authSecret,
      userId: user.id,
      ttlHours: sessionTtlHours,
      ip,
      userAgent: req.headers["user-agent"],
    });
    await audit(db(), { storeId: memberships[0].storeId, userId: user.id, action: "auth.login", ip });
    sendJson(
      res,
      200,
      { user: { id: user.id, email: user.email, fullName: user.full_name }, memberships, activeStoreId: memberships[0].storeId },
      { "Set-Cookie": setCookie(session.token) },
    );
  }

  async function logout(req, res) {
    const ctx = await authenticate(req).catch(() => null);
    if (ctx) {
      await deleteSessionByToken(db(), { secret: authSecret, token: ctx.token });
      await audit(db(), { storeId: ctx.storeId, userId: ctx.user.id, action: "auth.logout", ip: ctx.ip });
    }
    // Siempre se borra la cookie, haya o no sesión vigente.
    sendJson(res, 200, { ok: true }, { "Set-Cookie": clearCookie() });
  }

  async function me(req, res) {
    const ctx = await requireRole(req, res, "viewer");
    if (!ctx) return;
    sendJson(res, 200, { user: ctx.user, memberships: ctx.memberships, activeStoreId: ctx.storeId, role: ctx.role });
  }

  // ------------------------------------------------------------- enrutador
  /** Atiende /api/auth/* y /api/members*. Devuelve true si la ruta era suya. */
  async function handle(req, res, url) {
    const path = url.pathname;
    const method = req.method;
    const isAuthPath = path === "/api/auth/login" || path === "/api/auth/logout" || path === "/api/auth/me";
    const memberMatch = path.match(/^\/api\/members(?:\/([^/]+))?$/);
    if (!isAuthPath && !memberMatch) return false;

    try {
      const allowed = (...methods) => {
        if (!methods.includes(method)) throw new HttpError(405, "METHOD_NOT_ALLOWED", "Método no permitido.", { Allow: methods.join(", ") });
      };

      if (isAuthPath) {
        if (path === "/api/auth/me") {
          allowed("GET");
          await me(req, res);
          return true;
        }
        allowed("POST");
        if (!originAllowed(req, appOrigin)) throw new HttpError(403, "ORIGIN_NOT_ALLOWED", "Origen no permitido.");
        if (path === "/api/auth/login") await login(req, res);
        else await logout(req, res);
        return true;
      }

      // /api/members — solo admin y owner
      const targetId = memberMatch[1];
      if (targetId === undefined) allowed("GET", "POST");
      else allowed("PATCH", "DELETE");
      const ctx = await requireRole(req, res, "admin");
      if (!ctx) return true;
      if (targetId !== undefined && !uuid.safeParse(targetId).success) {
        throw new HttpError(400, "VALIDATION_ERROR", "Identificador de miembro inválido.");
      }
      if (method === "GET") sendJson(res, 200, { members: await listMembers(db(), ctx) });
      else if (method === "POST") sendJson(res, 201, { member: await addMember(db(), ctx, await readJson(req)) });
      else if (method === "PATCH") sendJson(res, 200, { member: await updateMember(db(), ctx, targetId, await readJson(req)) });
      else {
        await removeMember(db(), ctx, targetId);
        sendJson(res, 204, null);
      }
      return true;
    } catch (err) {
      fail(res, err);
      return true;
    }
  }

  return { handle, authenticate, requireRole, configured, fail };
}
