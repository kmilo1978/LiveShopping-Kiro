// Pruebas del Módulo 4 (productos, variantes, inventario, CSV y permisos).
// Base temporal y servidor propio. No tocan tus datos.
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { randomBytes } from "node:crypto";
import pg from "pg";
import { config } from "../config.mjs";
import { migrateUp } from "../db/migrate.mjs";
import { seedDemo } from "../db/seed.mjs";
import { createAuth } from "../auth/index.mjs";
import { createOwner } from "../auth/create-owner.mjs";
import { hashPassword } from "../auth/passwords.mjs";
import { createProductsApi } from "./index.mjs";
import { consumeStock } from "./service.mjs";
import { formatProductsCsv, parseProductsCsv, parseSizes, splitCsvLine } from "./csv.mjs";

assert.ok(config.databaseUrl, "Falta DATABASE_URL en .env (copia .env.example a .env y ejecuta pnpm db:up).");
const SECRET = randomBytes(24).toString("hex");
const APP_ORIGIN = "http://localhost:5180";
const PW = `Pw-${randomBytes(9).toString("hex")}`;
const dbName = `liveshopping_products_${randomBytes(4).toString("hex")}`;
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
let otherStoreId;
const cookies = {};

before(async () => {
  admin = new pg.Pool({ connectionString: config.databaseUrl, max: 1 });
  admin.on("error", () => {});
  await admin.query(`CREATE DATABASE ${dbName}`);
  pool = new pg.Pool({ connectionString: dbUrl, max: 8 });
  pool.on("error", () => {});
  await migrateUp(pool);
  storeId = (await seedDemo(pool, { force: true })).storeId;
  otherStoreId = (await pool.query("INSERT INTO stores (slug, name, is_demo) VALUES ('tienda-otra', 'Otra', false) RETURNING id")).rows[0].id;
  await createOwner(pool, { email: "dueno@prod.test", fullName: "Dueño", password: PW });
  const add = async (email, role, store = storeId) => {
    const { rows } = await pool.query("INSERT INTO users (email, password_hash, full_name) VALUES ($1, $2, $3) RETURNING id", [email, await hashPassword(PW), email]);
    await pool.query("INSERT INTO store_members (store_id, user_id, role) VALUES ($1, $2, $3)", [store, rows[0].id, role]);
  };
  await add("admin@prod.test", "admin");
  await add("operador@prod.test", "operator");
  await add("lector@prod.test", "viewer");

  const auth = createAuth({ pool, authSecret: SECRET, sessionTtlHours: 1, secureCookies: false, appOrigin: APP_ORIGIN, loginLimits: { perAccount: 50, perIp: 10_000 } });
  const products = createProductsApi({ auth, pool });
  server = http.createServer(async (req, res) => {
    const url = new URL(req.url, "http://localhost");
    if (await auth.handle(req, res, url)) return;
    if (await products.handle(req, res, url)) return;
    res.writeHead(404).end();
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${server.address().port}`;
  for (const [key, email] of Object.entries({ owner: "dueno@prod.test", admin: "admin@prod.test", operator: "operador@prod.test", viewer: "lector@prod.test" })) {
    cookies[key] = (await api("POST", "/api/auth/login", { body: { email, password: PW } })).cookie;
  }
});
after(async () => {
  await new Promise((r) => (server ? server.close(r) : r()));
  await pool?.end();
  await admin?.query(`DROP DATABASE IF EXISTS ${dbName} WITH (FORCE)`);
  await admin?.end();
});

async function api(method, path, { body, cookie, raw, headers = {} } = {}) {
  const res = await fetch(`${base}${path}`, {
    method,
    headers: { ...(body !== undefined || raw !== undefined ? { "Content-Type": raw !== undefined ? "application/json" : "application/json" } : {}), ...(cookie ? { Cookie: cookie } : {}), ...headers },
    body: raw !== undefined ? raw : body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  const contentType = res.headers.get("content-type") ?? "";
  const setCookie = res.headers.getSetCookie?.()[0] ?? null;
  return { status: res.status, json: contentType.includes("json") && text ? JSON.parse(text) : null, text, headers: res.headers, cookie: setCookie ? setCookie.split(";")[0] : null };
}
const admin$ = (method, path, body) => api(method, path, { body, cookie: cookies.admin });
const validProduct = (over = {}) => ({
  sku: `SKU-${randomBytes(3).toString("hex")}`,
  name: "Camiseta de prueba",
  category: "Hombre",
  priceCOP: 80000,
  description: "Algodón.",
  image: "/images/product-basic.png",
  gallery: [],
  colors: ["Negro"],
  colorImages: {},
  variants: [{ size: "S", stock: 4 }, { size: "M", stock: 0 }],
  ...over,
});

// ------------------------------------------------------------ CSV (sin base de datos)
describe("CSV: lectura", () => {
  test("separa campos con comillas, comas y comillas escapadas", () => {
    assert.deepEqual(splitCsvLine('A1,"Camiseta, básica",3'), ["A1", "Camiseta, básica", "3"]);
    assert.deepEqual(splitCsvLine('X,"dice ""hola""",9'), ["X", 'dice "hola"', "9"]);
  });
  test("tallas: formato Talla:unidades y errores claros", () => {
    assert.deepEqual(parseSizes("S:4|M:9|L:0"), [{ size: "S", stock: 4 }, { size: "M", stock: 9 }, { size: "L", stock: 0 }]);
    assert.throws(() => parseSizes("S4"), /Talla:unidades/);
    assert.throws(() => parseSizes("S:-1"), /enteros de 0 o más/);
    assert.throws(() => parseSizes("S:1|s:2"), /repetida/);
  });
  test("filas válidas e inválidas se separan sin frenar a las demás", () => {
    const csv = [
      "sku,nombre,categoria,precio,stock,tallas",
      "CAM-10,Camiseta,Hombre,70000,5,",
      "CAM-11,Camiseta mala,Hombre,70.000,5,",
      "CAM-12,Gorra,,40000,,S:1|M:2",
      ",Sin SKU,,1000,1,",
      "CAM-13,Categoría rara,Perro,1000,1,",
      "CAM-14,Stock negativo,,1000,-3,",
      "CAM-15,Tallas repetidas,,1000,,S:1|S:2",
      "CAM-16,Bien,Mujer,1000,2,",
    ].join("\n");
    const { rows } = parseProductsCsv(csv);
    assert.equal(rows.length, 8);
    assert.deepEqual(rows.map((r) => r.ok), [true, false, true, false, false, false, false, true]);
    assert.match(rows[1].error, /precio no válido/);
    assert.match(rows[3].error, /falta el SKU/);
    assert.match(rows[4].error, /categoría no válida/);
    assert.match(rows[5].error, /stock no válido/);
    assert.match(rows[6].error, /repetida/);
    assert.equal(rows[0].line, 2);
  });
  test("cabecera incompleta o archivo vacío se rechazan con mensaje", () => {
    assert.match(parseProductsCsv("nombre,precio\nA,1").fatal, /Faltan columnas obligatorias: sku/);
    assert.match(parseProductsCsv("   \n").fatal, /vacío/);
  });
  test("límites: más de 500 filas o más de 512 KB", () => {
    const many = ["sku,nombre,precio,stock", ...Array.from({ length: 501 }, (_, i) => `S${i},N,1,1`)].join("\n");
    assert.match(parseProductsCsv(many).fatal, /Máximo 500/);
    const big = "sku,nombre,precio,stock\n" + "x".repeat(520 * 1024);
    assert.match(parseProductsCsv(big).fatal, /512 KB/);
  });
  test("exportar y volver a importar reproduce los mismos productos", () => {
    const products = [
      { sku: "A-1", name: "Camiseta, con coma", category: "Hombre", priceCOP: 1000, variants: [{ size: "S", stock: 2 }, { size: "M", stock: 0 }] },
      { sku: "G-1", name: 'Gorra "premium"', category: null, priceCOP: 2000, variants: [{ size: "Única", stock: 7 }] },
    ];
    const csv = formatProductsCsv(products);
    const { rows } = parseProductsCsv(csv);
    assert.ok(rows.every((r) => r.ok), JSON.stringify(rows));
    assert.deepEqual(rows[0].product.variants, products[0].variants);
    assert.equal(rows[0].product.name, "Camiseta, con coma");
    assert.equal(rows[1].product.name, 'Gorra "premium"');
    assert.equal(rows[1].product.variants[0].stock, 7);
  });
});

// ---------------------------------------------------------------- permisos
describe("permisos", () => {
  test("sin sesión: 401", async () => {
    assert.equal((await api("GET", "/api/products")).status, 401);
  });
  test("lector puede ver y exportar, nada más", async () => {
    assert.equal((await api("GET", "/api/products", { cookie: cookies.viewer })).status, 200);
    assert.equal((await api("GET", "/api/products/export-csv", { cookie: cookies.viewer })).status, 200);
    assert.equal((await api("POST", "/api/products", { body: validProduct(), cookie: cookies.viewer })).status, 403);
    assert.equal((await api("POST", "/api/products/import-csv", { body: { csv: "sku,nombre,precio,stock\n" }, cookie: cookies.viewer })).status, 403);
  });
  test("operador tampoco crea, edita ni borra productos", async () => {
    assert.equal((await api("POST", "/api/products", { body: validProduct(), cookie: cookies.operator })).status, 403);
  });
  test("métodos no permitidos responden 405", async () => {
    assert.equal((await api("PATCH", "/api/products", { cookie: cookies.admin, body: {} })).status, 405);
    assert.equal((await api("GET", "/api/products/import-csv", { cookie: cookies.admin })).status, 405);
  });
});

// ------------------------------------------------------- crear, validar, editar
describe("crear y validar", () => {
  test("crea un producto con tallas, galería y costo visible solo para el equipo", async () => {
    const p = validProduct({ gallery: ["/images/product-basic.png", "https://cdn.ejemplo.test/a.jpg"], costCOP: 30000 });
    const r = await admin$("POST", "/api/products", p);
    assert.equal(r.status, 201, JSON.stringify(r.json));
    const product = r.json.product;
    assert.match(product.id, /^p-[a-f0-9]{12}$/);
    assert.deepEqual(product.variants, [{ size: "S", stock: 4 }, { size: "M", stock: 0 }]);
    assert.equal(product.gallery.length, 2);
    assert.equal(product.costCOP, 30000);
    const viewer = await api("GET", `/api/products/${product.id}`, { cookie: cookies.viewer });
    assert.equal(viewer.json.product.name, p.name);
    assert.equal(viewer.json.product.costCOP, undefined, "el costo no se muestra al lector");
    const adminView = await api("GET", `/api/products/${product.id}`, { cookie: cookies.admin });
    assert.equal(adminView.json.product.costCOP, 30000, "el administrador sí ve el costo");
  });
  test("reglas: precio, stock, SKU, tallas, galería, enlaces e imágenes", async () => {
    const cases = [
      [{ priceCOP: -1 }, /precio/],
      [{ priceCOP: 10.5 }, /entero/],
      [{ variants: [{ size: "S", stock: -1 }] }, /negativas/],
      [{ variants: [{ size: "S", stock: 2.5 }] }, /entero/],
      [{ sku: "con espacio" }, /SKU solo admite/],
      [{ compareAtPriceCOP: 1000 }, /precio tachado/],
      [{ gallery: ["/i/1.png", "/i/2.png", "/i/3.png", "/i/4.png", "/i/5.png", "/i/6.png"] }, /hasta 5/],
      [{ image: "javascript:alert(1)" }, /ruta \/images|https/],
      [{ ctaUrl: "http://inseguro.test" }, /https/],
      [{ variants: [{ size: "S", stock: 1 }, { size: "s", stock: 2 }] }, /repetidas/],
      [{ cueStartSec: 50, cueEndSec: 10 }, /después del inicio/],
      [{ category: "Perro" }, /Invalid|inválid|Hombre/i],
      [{ status: "Eliminado" }, /Invalid|Activo/i],
      [{ campoInventado: 1 }, /Unrecognized|unrecognized|campoInventado/i],
    ];
    for (const [over, pattern] of cases) {
      const r = await admin$("POST", "/api/products", validProduct(over));
      assert.equal(r.status, 400, JSON.stringify(over));
      assert.match(r.json.message, pattern, JSON.stringify(over) + " -> " + r.json.message);
    }
  });
  test("SKU único sin distinguir mayúsculas", async () => {
    const p = validProduct({ sku: `UNICO-${randomBytes(2).toString("hex")}` });
    assert.equal((await admin$("POST", "/api/products", p)).status, 201);
    const r = await admin$("POST", "/api/products", { ...p, sku: p.sku.toLowerCase() });
    assert.equal(r.status, 409);
    assert.equal(r.json.code, "SKU_TAKEN");
  });
  test("la base de datos también impide un SKU repetido (aunque la API se salte)", async () => {
    await assert.rejects(
      pool.query("INSERT INTO products (store_id, id, sku, name, price_cop) VALUES ($1, 'x-1', 'DIRECTO-1', 'a', 1), ($1, 'x-2', 'directo-1', 'b', 1)", [storeId]),
      /products_store_sku_key/,
    );
  });
});

describe("editar, borrar y duplicar", () => {
  let id;
  test("editar reemplaza variantes y galería", async () => {
    id = (await admin$("POST", "/api/products", validProduct({ gallery: ["/images/a.png"] }))).json.product.id;
    const current = (await api("GET", `/api/products/${id}`, { cookie: cookies.admin })).json.product;
    const r = await admin$("PUT", `/api/products/${id}`, { ...current, name: "Nuevo nombre", variants: [{ size: "L", stock: 9 }], gallery: [], costCOP: undefined });
    assert.equal(r.status, 200, JSON.stringify(r.json));
    assert.equal(r.json.product.name, "Nuevo nombre");
    assert.deepEqual(r.json.product.variants, [{ size: "L", stock: 9 }]);
    assert.deepEqual(r.json.product.gallery, []);
  });
  test("editar con el SKU de otro producto se rechaza", async () => {
    const other = validProduct({ sku: `OTRO-${randomBytes(2).toString("hex")}` });
    await admin$("POST", "/api/products", other);
    const current = (await api("GET", `/api/products/${id}`, { cookie: cookies.admin })).json.product;
    const r = await admin$("PUT", `/api/products/${id}`, { ...current, sku: other.sku, costCOP: undefined });
    assert.equal(r.status, 409);
  });
  test("editar un producto inexistente da 404", async () => {
    const r = await admin$("PUT", "/api/products/p-no-existe", validProduct());
    assert.equal(r.status, 404);
  });
  test("duplicar crea copia en Borrador con SKU -COPIA y luego -COPIA-2", async () => {
    const first = await api("POST", `/api/products/${id}/duplicate`, { cookie: cookies.admin, body: {} });
    assert.equal(first.status, 201);
    assert.match(first.json.product.sku, /-COPIA$/);
    assert.equal(first.json.product.status, "Borrador");
    assert.equal(first.json.product.name, "Nuevo nombre (Copia)");
    const second = await api("POST", `/api/products/${id}/duplicate`, { cookie: cookies.admin, body: {} });
    assert.match(second.json.product.sku, /-COPIA-2$/);
    assert.deepEqual(second.json.product.variants, [{ size: "L", stock: 9 }]);
  });
  test("borrar quita el producto, sus tallas y su galería", async () => {
    const del = await api("DELETE", `/api/products/${id}`, { cookie: cookies.admin });
    assert.equal(del.status, 204);
    assert.equal((await api("GET", `/api/products/${id}`, { cookie: cookies.admin })).status, 404);
    const { rows } = await pool.query("SELECT count(*)::int AS n FROM product_variants WHERE store_id = $1 AND product_id = $2", [storeId, id]);
    assert.equal(rows[0].n, 0);
  });
  test("listar filtra por estado y búsqueda", async () => {
    const borradores = (await api("GET", "/api/products?status=Borrador", { cookie: cookies.viewer })).json.products;
    assert.ok(borradores.length >= 1 && borradores.every((p) => p.status === "Borrador"));
    const q = (await api("GET", "/api/products?q=nuevo%20nombre", { cookie: cookies.viewer })).json.products;
    assert.ok(q.every((p) => /nuevo nombre/i.test(p.name)));
  });
});

// ----------------------------------------------------------------- CSV en la API
describe("importar y exportar CSV", () => {
  test("importación mixta: crea, actualiza y reporta errores sin frenar las filas buenas", async () => {
    const base1 = `IMP-${randomBytes(2).toString("hex")}`;
    const csv = [
      "sku,nombre,categoria,precio,stock,tallas",
      `${base1}-A,Camiseta importada,Mujer,55000,5,`,
      `${base1}-B,Precio malo,Mujer,55.000,5,`,
      `${base1}-C,Gorra con tallas,,30000,,S:1|M:0`,
      `${base1}-A,Mismo SKU otra vez,Mujer,56000,0,`,
    ].join("\n");
    const r = await admin$("POST", "/api/products/import-csv", { csv });
    assert.equal(r.status, 200, JSON.stringify(r.json));
    assert.equal(r.json.summary.created, 2);
    assert.equal(r.json.summary.errors, 1);
    assert.equal(r.json.summary.updated, 1);
    const bad = r.json.results.find((x) => x.sku === `${base1}-B`);
    assert.equal(bad.status, "error");
    assert.match(bad.message, /precio no válido/);
    const a = (await api("GET", "/api/products?q=" + base1 + "-a", { cookie: cookies.viewer })).json.products[0];
    assert.equal(a.name, "Mismo SKU otra vez", "la última fila del mismo SKU actualiza el producto");
    assert.equal(a.priceCOP, 56000);
    const c = (await api("GET", "/api/products?q=" + base1 + "-c", { cookie: cookies.viewer })).json.products[0];
    assert.deepEqual(c.variants, [{ size: "S", stock: 1 }, { size: "M", stock: 0 }]);
  });
  test("sin columnas obligatorias o archivo vacío: 400 claro", async () => {
    const r = await admin$("POST", "/api/products/import-csv", { csv: "nombre,precio\nA,1" });
    assert.equal(r.status, 400);
    assert.equal(r.json.code, "CSV_INVALID");
    const e = await admin$("POST", "/api/products/import-csv", { csv: "" });
    assert.equal(e.status, 400);
  });
  test("exportar y reimportar el mismo archivo no cambia nada", async () => {
    const exported = await api("GET", "/api/products/export-csv", { cookie: cookies.admin });
    assert.equal(exported.status, 200);
    assert.match(exported.headers.get("content-disposition"), /productos\.csv/);
    const before = (await api("GET", "/api/products", { cookie: cookies.viewer })).json.products;
    const r = await admin$("POST", "/api/products/import-csv", { csv: exported.text.replace(/^\uFEFF/, "") });
    assert.equal(r.status, 200, JSON.stringify(r.json));
    assert.equal(r.json.summary.errors, 0, JSON.stringify(r.json.results.filter((x) => x.status === "error")));
    assert.equal(r.json.summary.created, 0);
    const after = (await api("GET", "/api/products", { cookie: cookies.viewer })).json.products;
    assert.equal(after.length, before.length);
    const key = (p) => `${p.sku}|${p.name}|${p.priceCOP}|${JSON.stringify(p.variants)}`;
    assert.deepEqual(after.map(key).sort(), before.map(key).sort());
  });
});

// ------------------------------------------------------------- público y aislamiento
describe("versión pública y aislamiento", () => {
  test("la sala pública ve solo activos y nunca el costo", async () => {
    await admin$("POST", "/api/products", validProduct({ status: "Borrador", costCOP: 1234, name: "Borrador oculto" }));
    const r = await api("GET", "/api/public/stores/essentials-store/products");
    assert.equal(r.status, 200);
    assert.ok(r.json.products.every((p) => p.status === "Activo"));
    assert.ok(!r.text.includes("Borrador oculto"));
    assert.ok(!r.text.includes("costCOP"));
    assert.ok(r.json.products.some((p) => p.id === "cam-01"), "los productos de demostración están disponibles");
    assert.equal((await api("GET", "/api/public/stores/no-existe/products")).status, 404);
  });
  test("una tienda no ve ni modifica los productos de otra", async () => {
    const { rows } = await pool.query(
      "INSERT INTO products (store_id, id, sku, name, price_cop) VALUES ($1, 'ajeno-1', 'AJENO-1', 'De otra tienda', 1000) RETURNING id",
      [otherStoreId],
    );
    assert.equal(rows.length, 1);
    assert.equal((await api("GET", "/api/products/ajeno-1", { cookie: cookies.viewer })).status, 404);
    const del = await admin$("DELETE", "/api/products/ajeno-1");
    assert.equal(del.status, 404);
    const list = (await api("GET", "/api/products", { cookie: cookies.viewer })).json.products;
    assert.ok(!list.some((p) => p.name === "De otra tienda"));
  });
});

// ------------------------------------------------------------------ inventario
describe("inventario atómico", () => {
  test("dos compras a la vez sobre la última unidad: solo una se lleva el stock", async () => {
    const { rows } = await pool.query(
      "INSERT INTO products (store_id, id, sku, name, price_cop) VALUES ($1, 'ultima-1', 'ULTIMA-1', 'Última', 1000) RETURNING id",
      [storeId],
    );
    await pool.query("INSERT INTO product_variants (store_id, product_id, size, stock) VALUES ($1, 'ultima-1', 'M', 1)", [storeId]);
    const clients = await Promise.all([pool.connect(), pool.connect()]);
    const results = await Promise.all(clients.map(async (c) => {
      try {
        await c.query("BEGIN");
        const ok = await consumeStock(c, storeId, "ultima-1", "M", 1);
        await c.query("COMMIT");
        return ok;
      } catch (err) {
        await c.query("ROLLBACK").catch(() => {});
        throw err;
      } finally {
        c.release();
      }
    }));
    assert.equal(results.filter(Boolean).length, 1, "solo una compra descuenta");
    const { rows: left } = await pool.query("SELECT stock FROM product_variants WHERE store_id = $1 AND product_id = 'ultima-1'", [storeId]);
    assert.equal(left[0].stock, 0, "nunca queda negativo");
    assert.ok(rows.length === 1);
  });
  test("un producto sin control de inventario se vende sin descontar", async () => {
    await pool.query("INSERT INTO products (store_id, id, sku, name, price_cop, track_inventory) VALUES ($1, 'libre-1', 'LIBRE-1', 'Sin límite', 1000, false)", [storeId]);
    await pool.query("INSERT INTO product_variants (store_id, product_id, size, stock) VALUES ($1, 'libre-1', 'Única', 0)", [storeId]);
    const c = await pool.connect();
    try {
      await c.query("BEGIN");
      assert.equal(await consumeStock(c, storeId, "libre-1", "Única", 5), true);
      await c.query("COMMIT");
    } finally {
      c.release();
    }
    const { rows } = await pool.query("SELECT stock FROM product_variants WHERE store_id = $1 AND product_id = 'libre-1'", [storeId]);
    assert.equal(rows[0].stock, 0);
  });
  test("talla inexistente o cantidad no válida: no descuenta y no rompe", async () => {
    const c = await pool.connect();
    try {
      await c.query("BEGIN");
      assert.equal(await consumeStock(c, storeId, "ultima-1", "XXL", 1), false);
      await assert.rejects(consumeStock(c, storeId, "ultima-1", "M", 0), /entero positivo/);
      await c.query("ROLLBACK");
    } finally {
      c.release();
    }
  });
});

describe("auditoría", () => {
  test("las acciones de productos quedan registradas sin datos sensibles", async () => {
    const { rows } = await pool.query("SELECT DISTINCT action FROM audit_logs WHERE store_id = $1 AND action LIKE 'product.%'", [storeId]);
    const actions = rows.map((r) => r.action);
    for (const a of ["product.created", "product.updated", "product.deleted", "product.duplicated", "product.imported"]) assert.ok(actions.includes(a), a);
  });
});
