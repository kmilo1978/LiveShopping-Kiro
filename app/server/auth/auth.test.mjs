// Pruebas del Módulo 2 (autenticación, sesiones, roles y equipo).
// Usan una base de datos temporal y un servidor HTTP en un puerto libre; no tocan tus datos.
// Requieren PostgreSQL arriba (pnpm db:up) y DATABASE_URL en .env.
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { randomBytes } from "node:crypto";
import pg from "pg";
import { config } from "../config.mjs";
import { migrateUp } from "../db/migrate.mjs";
import { seedDemo } from "../db/seed.mjs";
import { createAuth } from "./index.mjs";
import { createOwner } from "./create-owner.mjs";
import { hashPassword, passwordPolicyError, verifyPassword } from "./passwords.mjs";
import { createRateLimiter } from "./rateLimit.mjs";
import { hashToken } from "./sessions.mjs";
import { canManageRole, hasRole } from "./roles.mjs";

assert.ok(config.databaseUrl, "Falta DATABASE_URL en .env (copia .env.example a .env y ejecuta pnpm db:up).");

const SECRET = randomBytes(24).toString("hex");
const APP_ORIGIN = "http://localhost:5180";
const PW = `Pw-${randomBytes(9).toString("hex")}`; // contraseña aleatoria solo para estas pruebas
const OWNER = "dueno@prueba.test";

const dbName = `liveshopping_auth_${randomBytes(4).toString("hex")}`;
const dbUrl = (() => {
  const u = new URL(config.databaseUrl);
  u.pathname = `/${dbName}`;
  return u.toString();
})();

let admin;
let pool;
let server;
let base;
let storeId;

before(async () => {
  admin = new pg.Pool({ connectionString: config.databaseUrl, max: 1 });
  await admin.query(`CREATE DATABASE ${dbName}`);
  pool = new pg.Pool({ connectionString: dbUrl, max: 6 });
  await migrateUp(pool);
  storeId = (await seedDemo(pool, { force: true })).storeId;
  await createOwner(pool, { email: OWNER, fullName: "Dueña de Prueba", password: PW });

  const auth = createAuth({
    pool,
    authSecret: SECRET,
    sessionTtlHours: 1,
    secureCookies: false,
    appOrigin: APP_ORIGIN,
    loginLimits: { perAccount: 5, perIp: 10_000 },
  });
  server = http.createServer(async (req, res) => {
    const url = new URL(req.url, "http://localhost");
    if (await auth.handle(req, res, url)) return;
    const roleByPath = { "/api/t/viewer": "viewer", "/api/t/operator": "operator" };
    if (roleByPath[url.pathname]) {
      const ctx = await auth.requireRole(req, res, roleByPath[url.pathname]);
      if (!ctx) return;
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: true, role: ctx.role }));
      return;
    }
    res.writeHead(404).end();
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve) => (server ? server.close(resolve) : resolve()));
  await pool?.end();
  await admin?.query(`DROP DATABASE IF EXISTS ${dbName} WITH (FORCE)`);
  await admin?.end();
});

/** Llama al API de prueba. Devuelve { status, json, headers, cookie }. */
async function api(method, path, { body, cookie, headers = {}, raw } = {}) {
  const res = await fetch(`${base}${path}`, {
    method,
    headers: {
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...(cookie ? { Cookie: cookie } : {}),
      ...headers,
    },
    body: raw ?? (body !== undefined ? JSON.stringify(body) : undefined),
  });
  const text = await res.text();
  const setCookie = res.headers.getSetCookie?.()[0] ?? null;
  return {
    status: res.status,
    json: text ? JSON.parse(text) : null,
    headers: res.headers,
    setCookie,
    cookie: setCookie ? setCookie.split(";")[0] : null,
  };
}

async function login(email, password = PW) {
  const r = await api("POST", "/api/auth/login", { body: { email, password } });
  assert.equal(r.status, 200, `login de ${email} falló: ${JSON.stringify(r.json)}`);
  return r.cookie;
}

const countRows = async (sql, params = []) => Number((await pool.query(sql, params)).rows[0].count);

/** Crea una cuenta de prueba como lector de la tienda demo (sin pasar por el API). */
async function addUser(email, role = "viewer") {
  const { rows } = await pool.query("INSERT INTO users (email, password_hash, full_name) VALUES ($1, $2, $3) RETURNING id", [
    email,
    await hashPassword(PW),
    `Cuenta ${email}`,
  ]);
  await pool.query("INSERT INTO store_members (store_id, user_id, role) VALUES ($1, $2, $3)", [storeId, rows[0].id, role]);
  return rows[0].id;
}

describe("contraseñas", () => {
  test("se guardan con scrypt y se verifican", async () => {
    const hash = await hashPassword("una-clave-larga-123");
    assert.match(hash, /^scrypt\$65536\$8\$1\$/);
    assert.equal(await verifyPassword("una-clave-larga-123", hash), true);
    assert.equal(await verifyPassword("otra-clave-larga-123", hash), false);
    assert.notEqual(hash, await hashPassword("una-clave-larga-123"), "cada hash usa una sal distinta");
  });

  test("un hash malformado o con parámetros peligrosos se rechaza sin calcular", async () => {
    assert.equal(await verifyPassword("x", "texto-plano"), false);
    assert.equal(await verifyPassword("x", "scrypt$1073741824$8$1$c2Fs$a2V5"), false);
    assert.equal(await verifyPassword("x", null), false);
  });

  test("la política exige entre 10 y 128 caracteres", () => {
    assert.match(passwordPolicyError("corta"), /al menos 10/);
    assert.match(passwordPolicyError("x".repeat(129)), /superar 128/);
    assert.equal(passwordPolicyError("x".repeat(10)), null);
  });
});

describe("roles y límite de intentos (unidad)", () => {
  test("jerarquía de roles", () => {
    assert.equal(hasRole("owner", "admin"), true);
    assert.equal(hasRole("viewer", "operator"), false);
    assert.equal(hasRole(null, "viewer"), false);
  });

  test("quién puede gestionar a quién", () => {
    assert.equal(canManageRole("owner", "owner"), true);
    assert.equal(canManageRole("admin", "operator"), true);
    assert.equal(canManageRole("admin", "admin"), false);
    assert.equal(canManageRole("admin", "owner"), false);
    assert.equal(canManageRole("operator", "viewer"), false);
  });

  test("el limitador bloquea al llegar al máximo y se libera al vencer la ventana", () => {
    let t = 0;
    const limiter = createRateLimiter({ max: 2, windowMs: 1000, now: () => t });
    limiter.fail("a");
    assert.equal(limiter.check("a").blocked, false);
    limiter.fail("a");
    assert.deepEqual(limiter.check("a"), { blocked: true, retryAfterSeconds: 1 });
    assert.equal(limiter.check("b").blocked, false);
    t = 1001;
    assert.equal(limiter.check("a").blocked, false);
    limiter.fail("a");
    limiter.reset("a");
    assert.equal(limiter.check("a").blocked, false);
  });
});

describe("inicio y cierre de sesión", () => {
  test("sin sesión, /me responde 401", async () => {
    const r = await api("GET", "/api/auth/me");
    assert.equal(r.status, 401);
    assert.equal(r.json.code, "NOT_AUTHENTICATED");
  });

  test("contraseña incorrecta y correo inexistente dan el mismo 401 genérico", async () => {
    const wrong = await api("POST", "/api/auth/login", { body: { email: OWNER, password: "incorrecta-123456" } });
    const unknown = await api("POST", "/api/auth/login", { body: { email: "nadie@prueba.test", password: "incorrecta-123456" } });
    assert.equal(wrong.status, 401);
    assert.equal(unknown.status, 401);
    assert.deepEqual(wrong.json, unknown.json);
    assert.equal(wrong.cookie, null);
  });

  test("login correcto entrega una cookie HttpOnly + SameSite=Lax y /me devuelve el usuario sin secretos", async () => {
    const r = await api("POST", "/api/auth/login", { body: { email: OWNER.toUpperCase(), password: PW } });
    assert.equal(r.status, 200);
    assert.match(r.setCookie, /^ls_session=[A-Za-z0-9_-]{40,}/);
    assert.match(r.setCookie, /HttpOnly/);
    assert.match(r.setCookie, /SameSite=Lax/);
    assert.match(r.setCookie, /Max-Age=3600/);
    assert.doesNotMatch(r.setCookie, /Secure/, "sin HTTPS la cookie no lleva Secure");
    assert.equal(r.headers.get("cache-control"), "no-store");

    const me = await api("GET", "/api/auth/me", { cookie: r.cookie });
    assert.equal(me.status, 200);
    assert.equal(me.json.user.email, OWNER);
    assert.equal(me.json.role, "owner");
    assert.equal(me.json.activeStoreId, storeId);
    assert.equal(me.json.memberships[0].storeSlug, "essentials-store");
    assert.equal(me.json.memberships[0].isDemo, true);
    assert.doesNotMatch(JSON.stringify(me.json), /password|hash/i);
  });

  test("el token no se guarda en claro: la base solo tiene su HMAC", async () => {
    const cookie = await login(OWNER);
    const token = cookie.split("=")[1];
    const rows = (await pool.query("SELECT token_hash FROM sessions")).rows.map((r) => r.token_hash);
    assert.ok(!rows.includes(token));
    assert.ok(rows.includes(hashToken(SECRET, token)));
  });

  test("una sesión vencida deja de servir", async () => {
    const cookie = await login(OWNER);
    await pool.query("UPDATE sessions SET expires_at = now() - interval '1 minute' WHERE token_hash = $1", [
      hashToken(SECRET, cookie.split("=")[1]),
    ]);
    assert.equal((await api("GET", "/api/auth/me", { cookie })).status, 401);
  });

  test("cerrar sesión la borra en el servidor y limpia la cookie", async () => {
    const cookie = await login(OWNER);
    const out = await api("POST", "/api/auth/logout", { cookie });
    assert.equal(out.status, 200);
    assert.match(out.setCookie, /Max-Age=0/);
    assert.equal((await api("GET", "/api/auth/me", { cookie })).status, 401);
    assert.equal(await countRows("SELECT count(*) FROM sessions WHERE token_hash = $1", [hashToken(SECRET, cookie.split("=")[1])]), 0);
  });

  test("cerrar sesión sin sesión no falla", async () => {
    assert.equal((await api("POST", "/api/auth/logout")).status, 200);
  });

  test("una cuenta desactivada no entra y pierde su sesión abierta", async () => {
    await addUser("baja@prueba.test");
    const cookie = await login("baja@prueba.test");
    await pool.query("UPDATE users SET is_active = false WHERE email = 'baja@prueba.test'");
    assert.equal((await api("GET", "/api/auth/me", { cookie })).status, 401);
    const again = await api("POST", "/api/auth/login", { body: { email: "baja@prueba.test", password: PW } });
    assert.equal(again.status, 401);
  });

  test("una cuenta sin tienda no puede entrar (403)", async () => {
    await pool.query("INSERT INTO users (email, password_hash, full_name) VALUES ('sintienda@prueba.test', $1, 'Sin tienda')", [await hashPassword(PW)]);
    const r = await api("POST", "/api/auth/login", { body: { email: "sintienda@prueba.test", password: PW } });
    assert.equal(r.status, 403);
    assert.equal(r.json.code, "NO_STORE_ACCESS");
    assert.equal(r.cookie, null);
  });
});

describe("protecciones del login", () => {
  test("rechaza orígenes ajenos (CSRF) y cuerpos que no son JSON", async () => {
    const evil = await api("POST", "/api/auth/login", {
      body: { email: OWNER, password: PW },
      headers: { Origin: "https://sitio-malo.example" },
    });
    assert.equal(evil.status, 403);
    assert.equal(evil.json.code, "ORIGIN_NOT_ALLOWED");

    const ok = await api("POST", "/api/auth/login", { body: { email: OWNER, password: PW }, headers: { Origin: APP_ORIGIN } });
    assert.equal(ok.status, 200);

    const text = await api("POST", "/api/auth/login", { raw: `{"email":"${OWNER}","password":"x"}`, headers: { "Content-Type": "text/plain" } });
    assert.equal(text.status, 415);
  });

  test("JSON inválido o campos faltantes dan 400", async () => {
    const bad = await api("POST", "/api/auth/login", { raw: "{no es json", headers: { "Content-Type": "application/json" } });
    assert.equal(bad.status, 400);
    assert.equal((await api("POST", "/api/auth/login", { body: { email: OWNER } })).status, 400);
  });

  test("tras 5 fallos seguidos bloquea con 429 y Retry-After, incluso con la clave correcta", async () => {
    await addUser("limite@prueba.test");
    for (let i = 0; i < 5; i++) {
      const r = await api("POST", "/api/auth/login", { body: { email: "limite@prueba.test", password: "incorrecta-123456" } });
      assert.equal(r.status, 401, `intento ${i + 1}`);
    }
    const blocked = await api("POST", "/api/auth/login", { body: { email: "limite@prueba.test", password: PW } });
    assert.equal(blocked.status, 429);
    assert.ok(Number(blocked.headers.get("retry-after")) > 0);
    // Otra cuenta desde la misma IP no se ve afectada.
    assert.equal((await api("POST", "/api/auth/login", { body: { email: OWNER, password: PW } })).status, 200);
  });

  test("un login correcto reinicia el contador de fallos", async () => {
    await addUser("reinicio@prueba.test");
    for (let i = 0; i < 4; i++) {
      await api("POST", "/api/auth/login", { body: { email: "reinicio@prueba.test", password: "incorrecta-123456" } });
    }
    assert.equal((await api("POST", "/api/auth/login", { body: { email: "reinicio@prueba.test", password: PW } })).status, 200);
    for (let i = 0; i < 4; i++) {
      assert.equal((await api("POST", "/api/auth/login", { body: { email: "reinicio@prueba.test", password: "incorrecta-123456" } })).status, 401);
    }
  });
});

describe("rutas protegidas por rol", () => {
  const cookies = {};

  before(async () => {
    const ownerCookie = await login(OWNER);
    cookies.owner = ownerCookie;
    for (const [role, email] of [["admin", "admin@prueba.test"], ["operator", "operador@prueba.test"], ["viewer", "lector@prueba.test"]]) {
      const r = await api("POST", "/api/members", { cookie: ownerCookie, body: { email, fullName: `Persona ${role}`, role, password: PW } });
      assert.equal(r.status, 201, JSON.stringify(r.json));
      cookies[role] = await login(email);
    }
  });

  test("sin sesión: 401 en rutas protegidas y en /api/members", async () => {
    assert.equal((await api("GET", "/api/t/viewer")).status, 401);
    assert.equal((await api("GET", "/api/members")).status, 401);
    assert.equal((await api("POST", "/api/members", { body: {} })).status, 401);
  });

  test("con rol insuficiente: 403", async () => {
    assert.equal((await api("GET", "/api/t/viewer", { cookie: cookies.viewer })).status, 200);
    assert.equal((await api("GET", "/api/t/operator", { cookie: cookies.viewer })).status, 403);
    assert.equal((await api("GET", "/api/t/operator", { cookie: cookies.operator })).status, 200);
    assert.equal((await api("GET", "/api/members", { cookie: cookies.operator })).status, 403);
    assert.equal((await api("GET", "/api/members", { cookie: cookies.viewer })).status, 403);
  });

  test("admin y owner pueden listar el equipo", async () => {
    for (const who of ["admin", "owner"]) {
      const r = await api("GET", "/api/members", { cookie: cookies[who] });
      assert.equal(r.status, 200);
      assert.ok(r.json.members.length >= 4);
      assert.doesNotMatch(JSON.stringify(r.json), /password|hash/i);
    }
  });

  test("una tienda que no es tuya (X-Store-Id) da 403", async () => {
    const r = await api("GET", "/api/t/viewer", {
      cookie: cookies.owner,
      headers: { "X-Store-Id": "00000000-0000-4000-8000-000000000000" },
    });
    assert.equal(r.status, 403);
    assert.equal(r.json.code, "NO_STORE_ACCESS");
  });

  test("las rutas que modifican datos rechazan Origin ajeno", async () => {
    const r = await api("POST", "/api/members", {
      cookie: cookies.owner,
      headers: { Origin: "https://sitio-malo.example" },
      body: { email: "x@prueba.test", fullName: "X", role: "viewer", password: PW },
    });
    assert.equal(r.status, 403);
    assert.equal(r.json.code, "ORIGIN_NOT_ALLOWED");
  });

  test("un admin no puede crear admins ni owners, pero sí operadores", async () => {
    const mk = (role, email) => api("POST", "/api/members", { cookie: cookies.admin, body: { email, fullName: "Nuevo", role, password: PW } });
    assert.equal((await mk("admin", "otro-admin@prueba.test")).status, 403);
    assert.equal((await mk("owner", "otro-owner@prueba.test")).status, 403);
    assert.equal((await mk("operator", "otro-op@prueba.test")).status, 201);
  });

  test("correo repetido en el equipo da 409 y una clave débil para cuenta nueva da 400", async () => {
    const dup = await api("POST", "/api/members", { cookie: cookies.owner, body: { email: "lector@prueba.test", fullName: "Dup", role: "viewer" } });
    assert.equal(dup.status, 409);
    const weak = await api("POST", "/api/members", { cookie: cookies.owner, body: { email: "debil@prueba.test", fullName: "Débil", role: "viewer", password: "corta" } });
    assert.equal(weak.status, 400);
    assert.equal(weak.json.code, "WEAK_PASSWORD");
    const bad = await api("POST", "/api/members", { cookie: cookies.owner, body: { email: "no-es-correo", fullName: "X", role: "viewer" } });
    assert.equal(bad.status, 400);
  });

  test("cambiar roles: el admin no toca admins ni se cambia a sí mismo; el owner sí", async () => {
    const members = (await api("GET", "/api/members", { cookie: cookies.owner })).json.members;
    const id = (email) => members.find((m) => m.email === email).userId;

    const adminOnAdmin = await api("PATCH", `/api/members/${id("admin@prueba.test")}`, { cookie: cookies.admin, body: { role: "viewer" } });
    assert.equal(adminOnAdmin.status, 400, "cambiarse a sí mismo se rechaza primero");
    assert.equal(adminOnAdmin.json.code, "CANNOT_CHANGE_SELF");

    const adminOnOwner = await api("PATCH", `/api/members/${id(OWNER)}`, { cookie: cookies.admin, body: { role: "viewer" } });
    assert.equal(adminOnOwner.status, 403);

    const promote = await api("PATCH", `/api/members/${id("lector@prueba.test")}`, { cookie: cookies.admin, body: { role: "admin" } });
    assert.equal(promote.status, 403);

    const ok = await api("PATCH", `/api/members/${id("lector@prueba.test")}`, { cookie: cookies.admin, body: { role: "operator" } });
    assert.equal(ok.status, 200);
    assert.equal(ok.json.member.role, "operator");
    const back = await api("PATCH", `/api/members/${id("lector@prueba.test")}`, { cookie: cookies.owner, body: { role: "viewer" } });
    assert.equal(back.status, 200);

    assert.equal((await api("PATCH", `/api/members/${id("lector@prueba.test")}`, { cookie: cookies.owner, body: { role: "superjefe" } })).status, 400);
    assert.equal((await api("PATCH", "/api/members/no-es-uuid", { cookie: cookies.owner, body: { role: "viewer" } })).status, 400);
    assert.equal((await api("PATCH", "/api/members/00000000-0000-4000-8000-000000000000", { cookie: cookies.owner, body: { role: "viewer" } })).status, 404);
  });

  test("quitar a un miembro corta su acceso en el acto, aunque su sesión siga abierta", async () => {
    const members = (await api("GET", "/api/members", { cookie: cookies.owner })).json.members;
    const viewer = members.find((m) => m.email === "lector@prueba.test");
    assert.equal((await api("GET", "/api/t/viewer", { cookie: cookies.viewer })).status, 200);

    const self = await api("DELETE", `/api/members/${members.find((m) => m.email === OWNER).userId}`, { cookie: cookies.owner });
    assert.equal(self.status, 400);
    assert.equal(self.json.code, "CANNOT_REMOVE_SELF");

    const del = await api("DELETE", `/api/members/${viewer.userId}`, { cookie: cookies.admin });
    assert.equal(del.status, 204);
    const after = await api("GET", "/api/t/viewer", { cookie: cookies.viewer });
    assert.equal(after.status, 403);
    assert.equal(after.json.code, "NO_STORE_ACCESS");
    assert.equal((await api("DELETE", `/api/members/${viewer.userId}`, { cookie: cookies.admin })).status, 404);
  });

  test("dos dueños que se degradan a la vez: solo uno lo logra y la tienda siempre conserva un dueño", async () => {
    const second = await api("POST", "/api/members", {
      cookie: cookies.owner,
      body: { email: "dueno2@prueba.test", fullName: "Segundo dueño", role: "owner", password: PW },
    });
    assert.equal(second.status, 201);
    const cookie2 = await login("dueno2@prueba.test");
    const members = (await api("GET", "/api/members", { cookie: cookies.owner })).json.members;
    const idA = members.find((m) => m.email === OWNER).userId;
    const idB = members.find((m) => m.email === "dueno2@prueba.test").userId;

    const [r1, r2] = await Promise.all([
      api("PATCH", `/api/members/${idB}`, { cookie: cookies.owner, body: { role: "admin" } }),
      api("PATCH", `/api/members/${idA}`, { cookie: cookie2, body: { role: "admin" } }),
    ]);
    // Uno gana (200). El otro pierde: 403 si ya lo degradaron antes de actuar, 409 si era el último dueño.
    const statuses = [r1.status, r2.status].sort();
    assert.equal(statuses[0], 200);
    assert.ok([403, 409].includes(statuses[1]), `estado inesperado: ${statuses}`);
    assert.equal(await countRows("SELECT count(*) FROM store_members WHERE store_id = $1 AND role = 'owner'", [storeId]), 1);
  });

  test("las acciones quedan en audit_logs y sin contraseñas", async () => {
    const { rows } = await pool.query("SELECT action FROM audit_logs");
    const actions = new Set(rows.map((r) => r.action));
    for (const a of ["auth.owner_created", "auth.login", "auth.login_failed", "auth.logout", "member.added", "member.role_changed", "member.removed"]) {
      assert.ok(actions.has(a), `falta la acción ${a}`);
    }
    const all = JSON.stringify((await pool.query("SELECT payload_json FROM audit_logs")).rows);
    assert.ok(!all.includes(PW));
  });
});

describe("crear o restablecer al dueño (CLI)", () => {
  test("no pisa una cuenta existente sin --reset-password", async () => {
    await assert.rejects(createOwner(pool, { email: OWNER, fullName: "X", password: PW }), /--reset-password/);
  });

  test("restablecer cambia la clave y cierra las sesiones abiertas", async () => {
    await createOwner(pool, { email: "reset@prueba.test", fullName: "Reset", password: PW });
    const cookie = await login("reset@prueba.test");
    const nueva = `Nueva-${randomBytes(6).toString("hex")}`;
    const r = await createOwner(pool, { email: "reset@prueba.test", password: nueva, resetPassword: true });
    assert.equal(r.created, false);
    assert.equal((await api("GET", "/api/auth/me", { cookie })).status, 401);
    assert.equal((await api("POST", "/api/auth/login", { body: { email: "reset@prueba.test", password: PW } })).status, 401);
    assert.equal((await api("POST", "/api/auth/login", { body: { email: "reset@prueba.test", password: nueva } })).status, 200);
  });

  test("valida correo, clave y tienda", async () => {
    await assert.rejects(createOwner(pool, { email: "malo", fullName: "X", password: PW }), /correo/);
    await assert.rejects(createOwner(pool, { email: "a@prueba.test", fullName: "X", password: "corta" }), /al menos 10/);
    await assert.rejects(createOwner(pool, { email: "a@prueba.test", fullName: "X", password: PW, storeSlug: "no-existe" }), /No existe la tienda/);
  });
});

describe("falla cerrado sin configuración", () => {
  test("sin AUTH_SECRET el login y las rutas protegidas responden 503", async () => {
    const off = createAuth({ pool, authSecret: undefined, sessionTtlHours: 1, secureCookies: false, appOrigin: APP_ORIGIN });
    const srv = http.createServer(async (req, res) => {
      const url = new URL(req.url, "http://localhost");
      if (await off.handle(req, res, url)) return;
      if (!(await off.requireRole(req, res, "viewer"))) return;
      res.writeHead(200).end("{}");
    });
    await new Promise((resolve) => srv.listen(0, "127.0.0.1", resolve));
    try {
      const port = srv.address().port;
      const login503 = await fetch(`http://127.0.0.1:${port}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: OWNER, password: PW }),
      });
      assert.equal(login503.status, 503);
      assert.equal((await fetch(`http://127.0.0.1:${port}/algo-protegido`)).status, 503);
    } finally {
      await new Promise((resolve) => srv.close(resolve));
    }
  });
});
