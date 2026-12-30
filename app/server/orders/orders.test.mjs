// Pruebas del Módulo 14, primera parte: pedidos en base de datos.
// Base temporal y servidor propio. No tocan tus datos.
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { randomBytes, randomUUID } from "node:crypto";
import pg from "pg";
import { config } from "../config.mjs";
import { migrateUp } from "../db/migrate.mjs";
import { seedDemo } from "../db/seed.mjs";
import { createAuth } from "../auth/index.mjs";
import { createOwner } from "../auth/create-owner.mjs";
import { hashPassword } from "../auth/passwords.mjs";
import { createOrdersApi } from "./index.mjs";
import { newOrderSchema, orderStatusSchema } from "./schema.mjs";
import { couponDiscountFor, packDiscountFor, packPrice, shippingFor } from "./service.mjs";

assert.ok(config.databaseUrl, "Falta DATABASE_URL en .env (copia .env.example a .env y ejecuta pnpm db:up).");
const SECRET = randomBytes(24).toString("hex");
const APP_ORIGIN = "http://localhost:5180";
const PW = `Pw-${randomBytes(9).toString("hex")}`;
const dbName = `liveshopping_orders_${randomBytes(4).toString("hex")}`;
const dbUrl = (() => {
  const u = new URL(config.databaseUrl);
  u.pathname = `/${dbName}`;
  return u.toString();
})();

const CONSENT = {
  accepted: true,
  version: "2026-12-24",
  text: "Autorizo a tratar mis datos para gestionar y entregar mi pedido, según su política de tratamiento de datos (Ley 1581 de 2012).",
};

let admin;
let pool;
let server;
let base;
let storeId;
let otherStoreId;
const cookies = {};

/** Pedido mínimo válido; se le pueden cambiar campos por prueba. */
const newOrder = (over = {}) => ({
  clientRef: randomUUID(),
  items: [{ productId: "cam-01", size: "M", qty: 1 }],
  deliveryMethod: "envio",
  buyerName: "Laura Gómez",
  buyerPhone: "+57 300 555 0142",
  dept: "Bogotá D.C.",
  city: "Bogotá D.C.",
  address: "Calle 72 #10-34",
  consent: CONSENT,
  ...over,
});

async function api(path, { method = "GET", body, as, origin = APP_ORIGIN } = {}) {
  const headers = { Origin: origin };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (as && cookies[as]) headers.Cookie = cookies[as];
  const res = await fetch(`${base}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await res.text();
  return { status: res.status, json: text ? JSON.parse(text) : null };
}

async function login(email) {
  const res = await fetch(`${base}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: APP_ORIGIN },
    body: JSON.stringify({ email, password: PW }),
  });
  assert.equal(res.status, 200, `No se pudo iniciar sesión con ${email}`);
  cookies[email] = res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
}

/** Crea un pedido en la tienda demo y devuelve su respuesta. */
const createPublic = (over) => api("/api/public/stores/essentials-store/orders", { method: "POST", body: newOrder(over) });

/** Busca en el panel el pedido con esa referencia. */
async function findByReference(reference) {
  const { json } = await api("/api/orders", { as: "admin@ped.test" });
  return json.orders.find((o) => o.reference === reference) ?? null;
}

const stockOf = async (productId, size) =>
  (await pool.query("SELECT stock FROM product_variants WHERE store_id = $1 AND product_id = $2 AND size = $3", [storeId, productId, size])).rows[0].stock;

before(async () => {
  admin = new pg.Pool({ connectionString: config.databaseUrl, max: 1 });
  admin.on("error", () => {});
  await admin.query(`CREATE DATABASE ${dbName}`);
  pool = new pg.Pool({ connectionString: dbUrl, max: 8 });
  pool.on("error", () => {});
  await migrateUp(pool);
  storeId = (await seedDemo(pool, { force: true })).storeId;
  otherStoreId = (await pool.query("INSERT INTO stores (slug, name, is_demo) VALUES ('tienda-vecina', 'Vecina', false) RETURNING id")).rows[0].id;
  await createOwner(pool, { email: "dueno@ped.test", fullName: "Dueño", password: PW });
  const add = async (email, role, store = storeId) => {
    const { rows } = await pool.query("INSERT INTO users (email, password_hash, full_name) VALUES ($1, $2, $3) RETURNING id", [email, await hashPassword(PW), email]);
    await pool.query("INSERT INTO store_members (store_id, user_id, role) VALUES ($1, $2, $3)", [store, rows[0].id, role]);
  };
  await add("admin@ped.test", "admin");
  await add("operador@ped.test", "operator");
  await add("lector@ped.test", "viewer");
  await add("vecina@ped.test", "admin", otherStoreId);

  const auth = createAuth({ pool, authSecret: SECRET, sessionTtlHours: 1, secureCookies: false, appOrigin: APP_ORIGIN, loginLimits: { perAccount: 50, perIp: 10_000 } });
  const orders = createOrdersApi({ auth, pool, rateLimit: { max: 500, windowMs: 60_000 } });
  server = http.createServer(async (req, res) => {
    const url = new URL(req.url, "http://localhost");
    if (await auth.handle(req, res, url)) return;
    if (await orders.handle(req, res, url)) return;
    res.writeHead(404, { "Content-Type": "application/json" });
    res.end('{"code":"NOT_FOUND"}');
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${server.address().port}`;
  for (const email of ["dueno@ped.test", "admin@ped.test", "operador@ped.test", "lector@ped.test", "vecina@ped.test"]) await login(email);
});

after(async () => {
  await new Promise((r) => server.close(r));
  await pool.end();
  await admin.query(`DROP DATABASE IF EXISTS ${dbName} WITH (FORCE)`);
  await admin.end();
});

describe("Validación del pedido", () => {
  test("acepta un pedido completo y rellena lo opcional", () => {
    const parsed = newOrderSchema.safeParse(newOrder());
    assert.ok(parsed.success, parsed.error?.issues?.[0]?.message);
    assert.equal(parsed.data.items[0].qty, 1);
    assert.equal(parsed.data.buyerEmail, null);
    assert.equal(parsed.data.notes, null);
  });

  test("sin autorización de datos no hay pedido (Ley 1581)", () => {
    const sinAceptar = newOrderSchema.safeParse(newOrder({ consent: { ...CONSENT, accepted: false } }));
    assert.equal(sinAceptar.success, false);
    const sinConsent = newOrderSchema.safeParse(newOrder({ consent: undefined }));
    assert.equal(sinConsent.success, false);
  });

  test("un envío exige departamento, ciudad y dirección", () => {
    for (const falta of ["dept", "city", "address"]) {
      const parsed = newOrderSchema.safeParse(newOrder({ [falta]: undefined }));
      assert.equal(parsed.success, false, `Debería faltar ${falta}`);
    }
    // Recoger en tienda no necesita dirección.
    const recogida = newOrderSchema.safeParse(newOrder({ deliveryMethod: "recogida", dept: undefined, city: undefined, address: undefined }));
    assert.ok(recogida.success, recogida.error?.issues?.[0]?.message);
  });

  test("solo acepta departamentos de la lista de Colombia", () => {
    assert.equal(newOrderSchema.safeParse(newOrder({ dept: "Antioquia" })).success, true);
    assert.equal(newOrderSchema.safeParse(newOrder({ dept: "Florida" })).success, false);
  });

  test("rechaza cifras de dinero enviadas por el navegador", () => {
    for (const campo of ["totalCOP", "subtotalCOP", "discountCOP", "shippingCOP", "priceCOP", "paymentStatus"]) {
      const parsed = newOrderSchema.safeParse(newOrder({ [campo]: 1 }));
      assert.equal(parsed.success, false, `No debería aceptar ${campo}`);
    }
  });

  test("rechaza carrito vacío, teléfono inválido y la misma línea repetida", () => {
    assert.equal(newOrderSchema.safeParse(newOrder({ items: [] })).success, false);
    assert.equal(newOrderSchema.safeParse(newOrder({ buyerPhone: "no-es-un-telefono" })).success, false);
    const repetida = newOrderSchema.safeParse(newOrder({ items: [{ productId: "cam-01", size: "M", qty: 1 }, { productId: "cam-01", size: "M", qty: 2 }] }));
    assert.equal(repetida.success, false);
  });

  test("el cambio de estado solo admite los estados conocidos", () => {
    assert.equal(orderStatusSchema.safeParse({ paymentStatus: "Aprobado" }).success, true);
    assert.equal(orderStatusSchema.safeParse({ paymentStatus: "Casi" }).success, false);
    assert.equal(orderStatusSchema.safeParse({}).success, false);
  });
});

describe("Packs y cupones (cálculo puro)", () => {
  const lineas = [
    { productId: "cam-01", unitPriceCOP: 69_900, qty: 1 },
    { productId: "cam-02", unitPriceCOP: 99_900, qty: 1 },
    { productId: "gor-01", unitPriceCOP: 39_900, qty: 1 },
  ];

  test("el precio del pack respeta lo que configuró la tienda", () => {
    assert.equal(packPrice({ priceCOP: 178_245 }, 209_700), 178_245);
    assert.equal(packPrice({ compareAtCOP: 209_700, discountPct: 15 }, 0), 178_245);
    // Sin número tachado usa la suma de los productos.
    assert.equal(packPrice({ discountPct: 10 }, 100_000), 90_000);
    // Un porcentaje disparatado se recorta al 90%.
    assert.equal(packPrice({ discountPct: 500 }, 100_000), 10_000);
  });

  test("el pack solo descuenta si están todos sus productos", () => {
    const pack = { id: "bundle", name: "Pack", bundleProductIds: ["cam-01", "cam-02", "gor-01"], priceCOP: 178_245, active: true };
    assert.equal(packDiscountFor([pack], lineas).packDiscountCOP, 209_700 - 178_245);
    assert.equal(packDiscountFor([pack], lineas.slice(0, 2)).packDiscountCOP, 0);
    assert.equal(packDiscountFor([{ ...pack, active: false }], lineas).packDiscountCOP, 0);
    // Una oferta que no es pack (un solo producto) no descuenta nada.
    assert.equal(packDiscountFor([{ id: "bump", bundleProductIds: ["gor-01"], priceCOP: 1, active: true }], lineas).packDiscountCOP, 0);
  });

  test("dos conjuntos completos cobran el pack dos veces", () => {
    const pack = { id: "bundle", name: "Pack", bundleProductIds: ["cam-01", "cam-02", "gor-01"], priceCOP: 178_245, active: true };
    const dos = [
      { productId: "cam-01", unitPriceCOP: 69_900, qty: 2 },
      { productId: "cam-02", unitPriceCOP: 99_900, qty: 2 },
      { productId: "gor-01", unitPriceCOP: 39_900, qty: 2 },
    ];
    const r = packDiscountFor([pack], dos);
    assert.equal(r.packs[0].sets, 2);
    assert.equal(r.packDiscountCOP, 2 * (209_700 - 178_245));
  });

  test("el número de conjuntos lo marca el producto con menos unidades", () => {
    const pack = { id: "bundle", name: "Pack", bundleProductIds: ["cam-01", "cam-02", "gor-01"], priceCOP: 178_245, active: true };
    // Dos camisetas básicas en dos tallas distintas, una premium y una gorra: solo hay 1 conjunto completo.
    const lineas = [
      { productId: "cam-01", unitPriceCOP: 69_900, qty: 1 },
      { productId: "cam-01", unitPriceCOP: 69_900, qty: 1 },
      { productId: "cam-02", unitPriceCOP: 99_900, qty: 1 },
      { productId: "gor-01", unitPriceCOP: 39_900, qty: 1 },
    ];
    const r = packDiscountFor([pack], lineas);
    assert.equal(r.packs[0].sets, 1);
    assert.equal(r.packDiscountCOP, 209_700 - 178_245);
  });

  test("dentro de un pack, el pago de la mejora se cobra aparte", () => {
    const pack = { id: "bundle", name: "Pack", bundleProductIds: ["cam-01", "cam-02", "gor-01"], priceCOP: 178_245, active: true };
    // Camiseta básica normal, premium mejorada desde la básica (+30.000) y la gorra.
    const lineas = [
      { productId: "cam-01", unitPriceCOP: 69_900, qty: 1, surchargeCOP: 0 },
      { productId: "cam-02", unitPriceCOP: 99_900, qty: 1, surchargeCOP: 30_000 },
      { productId: "gor-01", unitPriceCOP: 39_900, qty: 1, surchargeCOP: 0 },
    ];
    const r = packDiscountFor([pack], lineas);
    // La lista del pedido es 209.700. Con el pack el conjunto cuesta 178.245 y la mejora suma 30.000 aparte.
    assert.equal(209_700 - r.packDiscountCOP, 178_245 + 30_000);
  });

  test("un pack más caro que sus productos no sube el precio", () => {
    const caro = { id: "bundle", bundleProductIds: ["cam-01", "gor-01"], priceCOP: 999_999, active: true };
    assert.equal(packDiscountFor([caro], lineas).packDiscountCOP, 0);
  });

  test("el cupón reconoce porcentaje e importe fijo, y nada más", () => {
    const lista = [
      { code: "DIEZ", kind: "percent", value: 10, active: true },
      { code: "CINCOMIL", kind: "fixed", value: 5000, active: true },
      { code: "APAGADO", kind: "percent", value: 50, active: false },
    ];
    assert.equal(couponDiscountFor(lista, "diez", 100_000).amountCOP, 10_000);
    assert.equal(couponDiscountFor(lista, "CINCOMIL", 100_000).amountCOP, 5_000);
    // Un importe fijo nunca supera lo que se está pagando.
    assert.equal(couponDiscountFor(lista, "CINCOMIL", 3_000).amountCOP, 3_000);
    assert.equal(couponDiscountFor(lista, "APAGADO", 100_000), null);
    assert.equal(couponDiscountFor(lista, "NOEXISTE", 100_000), null);
    assert.equal(couponDiscountFor(lista, null, 100_000), null);
  });
});

describe("Costo de envío", () => {
  test("recoger en tienda nunca cuesta", () => {
    assert.equal(shippingFor({ baseCOP: 12000 }, { deliveryMethod: "recogida", payableBeforeShipping: 50000 }), 0);
  });
  test("cobra la tarifa base y la perdona al llegar al mínimo", () => {
    const cfg = { baseCOP: 12000, freeFromCOP: 150000 };
    assert.equal(shippingFor(cfg, { deliveryMethod: "envio", payableBeforeShipping: 149999 }), 12000);
    assert.equal(shippingFor(cfg, { deliveryMethod: "envio", payableBeforeShipping: 150000 }), 0);
  });
  test("sin configuración de envíos no cobra nada", () => {
    assert.equal(shippingFor(undefined, { deliveryMethod: "envio", payableBeforeShipping: 99900 }), 0);
  });
});

describe("Crear pedido desde la sala", () => {
  test("crea el pedido y calcula el dinero con los precios del catálogo", async () => {
    const { status, json } = await createPublic({ items: [{ productId: "cam-01", size: "M", qty: 2 }, { productId: "gor-01", size: "Única", qty: 1 }] });
    assert.equal(status, 201);
    // 69.900 x 2 + 39.900 = 179.700, calculado por el servidor
    assert.equal(json.order.subtotalCOP, 179_700);
    assert.equal(json.order.totalCOP, 179_700);
    assert.equal(json.order.paymentStatus, "Pendiente");
    assert.equal(json.order.items.length, 2);
    assert.equal(json.order.items[0].unitPriceCOP, 69_900);
    assert.equal(json.order.items[0].lineTotalCOP, 139_800);
  });

  test("el comprobante no le devuelve al navegador los datos personales", async () => {
    const { json } = await createPublic();
    for (const campo of ["buyerName", "buyerPhone", "buyerEmail", "sessionId"]) {
      assert.equal(campo in json.order, false, `El comprobante no debería traer ${campo}`);
    }
    assert.equal(json.order.delivery.address, undefined);
  });

  test("aplica solo los cupones que conoce el servidor", async () => {
    const valido = await createPublic({ couponCode: "bienvenido10", items: [{ productId: "cam-02", size: "M", qty: 1 }] });
    assert.equal(valido.json.order.discountCOP, Math.round(99_900 * 0.1));
    assert.equal(valido.json.order.coupon.code, "BIENVENIDO10");
    assert.equal(valido.json.order.totalCOP, 99_900 - valido.json.order.discountCOP);

    const inventado = await createPublic({ couponCode: "REGALAME100" });
    assert.equal(inventado.json.order.discountCOP, 0);
    assert.equal(inventado.json.order.coupon, null);
  });

  test("aplica los cupones de importe fijo que ofrece la sala", async () => {
    const { json } = await createPublic({ couponCode: "FIJO5000", items: [{ productId: "cam-01", size: "M", qty: 1 }] });
    assert.equal(json.order.discountCOP, 5_000);
    assert.equal(json.order.totalCOP, 69_900 - 5_000);
  });

  test("usa los cupones que guardó la tienda en vez de los de fábrica", async () => {
    await pool.query(
      `UPDATE store_settings SET commercial_json = COALESCE(commercial_json, '{}'::jsonb) || $2::jsonb WHERE store_id = $1`,
      [storeId, JSON.stringify({ coupons: [{ code: "MITIENDA20", kind: "percent", value: 20, active: true }] })],
    );
    const propio = await createPublic({ couponCode: "MITIENDA20", items: [{ productId: "cam-01", size: "M", qty: 1 }] });
    assert.equal(propio.json.order.discountCOP, Math.round(69_900 * 0.2));
    // Al tener lista propia, los de fábrica dejan de aplicar.
    const fabrica = await createPublic({ couponCode: "BIENVENIDO10", items: [{ productId: "cam-01", size: "M", qty: 1 }] });
    assert.equal(fabrica.json.order.discountCOP, 0);
    await pool.query(`UPDATE store_settings SET commercial_json = commercial_json - 'coupons' WHERE store_id = $1`, [storeId]);
  });

  test("aplica el pack de fábrica aunque la tienda no haya guardado sus ofertas", async () => {
    // El dueño puede no haber abierto nunca el panel; el servidor usa el mismo pack que muestra la sala.
    const { json } = await createPublic({
      items: [
        { productId: "cam-01", size: "M", qty: 1 },
        { productId: "cam-02", size: "M", qty: 1 },
        { productId: "gor-01", size: "Única", qty: 1 },
      ],
    });
    assert.equal(json.order.subtotalCOP, 178_245, "Debe cobrar el precio del pack, no 209.700 de lista");
  });

  test("cobra el pack cuando el carrito trae todos sus productos", async () => {
    await pool.query(
      `UPDATE store_settings SET commercial_json = COALESCE(commercial_json, '{}'::jsonb) || $2::jsonb WHERE store_id = $1`,
      [storeId, JSON.stringify({ offers: [{ id: "bundle", type: "Bundle", name: "Pack completo", priceCOP: 178_245, bundleProductIds: ["cam-01", "cam-02", "gor-01"], active: true }] })],
    );
    const conPack = await createPublic({
      items: [
        { productId: "cam-01", size: "M", qty: 1 },
        { productId: "cam-02", size: "M", qty: 1 },
        { productId: "gor-01", size: "Única", qty: 1 },
      ],
    });
    // Lista: 69.900 + 99.900 + 39.900 = 209.700. Pack: 178.245.
    assert.equal(conPack.json.order.subtotalCOP, 178_245);
    assert.equal(conPack.json.order.totalCOP, 178_245);

    // Falta un producto del pack: se cobra a precio de lista.
    const incompleto = await createPublic({ items: [{ productId: "cam-01", size: "M", qty: 1 }, { productId: "cam-02", size: "M", qty: 1 }] });
    assert.equal(incompleto.json.order.subtotalCOP, 169_800);
    await pool.query(`UPDATE store_settings SET commercial_json = commercial_json - 'offers' WHERE store_id = $1`, [storeId]);
  });

  test("un pack apagado no descuenta", async () => {
    await pool.query(
      `UPDATE store_settings SET commercial_json = COALESCE(commercial_json, '{}'::jsonb) || $2::jsonb WHERE store_id = $1`,
      [storeId, JSON.stringify({ offers: [{ id: "bundle", name: "Pack apagado", priceCOP: 1000, bundleProductIds: ["cam-01", "gor-01"], active: false }] })],
    );
    const { json } = await createPublic({ items: [{ productId: "cam-01", size: "M", qty: 1 }, { productId: "gor-01", size: "Única", qty: 1 }] });
    assert.equal(json.order.subtotalCOP, 109_800);
    await pool.query(`UPDATE store_settings SET commercial_json = commercial_json - 'offers' WHERE store_id = $1`, [storeId]);
  });

  test("cobra el envío que la tienda configuró en Configuración → Envíos", async () => {
    // El panel guarda el envío dentro de switches_json, que es de donde lee también la sala.
    await pool.query(
      `UPDATE store_settings SET switches_json = COALESCE(switches_json, '{}'::jsonb) || $2::jsonb WHERE store_id = $1`,
      [storeId, JSON.stringify({ shippingBaseCOP: 12_000, freeShippingFromCOP: 150_000 })],
    );
    const conEnvio = await createPublic({ items: [{ productId: "cam-01", size: "S", qty: 1 }] });
    assert.equal(conEnvio.json.order.shippingCOP, 12_000);
    assert.equal(conEnvio.json.order.totalCOP, 69_900 + 12_000);

    const gratisPorMonto = await createPublic({ items: [{ productId: "cam-02", size: "M", qty: 2 }] });
    assert.equal(gratisPorMonto.json.order.shippingCOP, 0);

    const recogida = await createPublic({ deliveryMethod: "recogida", dept: undefined, city: undefined, address: undefined });
    assert.equal(recogida.json.order.shippingCOP, 0);

    await pool.query(`UPDATE store_settings SET switches_json = switches_json - 'shippingBaseCOP' - 'freeShippingFromCOP' WHERE store_id = $1`, [storeId]);
  });

  test("numera los pedidos de forma consecutiva y sin repetir", async () => {
    const antes = (await pool.query("SELECT COALESCE(MAX(reference_number), 1042) AS n FROM orders WHERE store_id = $1", [storeId])).rows[0].n;
    const diez = await Promise.all(Array.from({ length: 10 }, () => createPublic()));
    const refs = diez.map((r) => r.json.order.reference);
    assert.equal(new Set(refs).size, 10, "Dos pedidos tomaron el mismo número");
    const numeros = refs.map((r) => Number(r.slice(1))).sort((a, b) => a - b);
    assert.deepEqual(numeros, Array.from({ length: 10 }, (_, i) => Number(antes) + 1 + i));
  });

  test("repetir el mismo intento no crea un segundo pedido", async () => {
    const payload = newOrder();
    const primero = await api("/api/public/stores/essentials-store/orders", { method: "POST", body: payload });
    const segundo = await api("/api/public/stores/essentials-store/orders", { method: "POST", body: payload });
    assert.equal(primero.status, 201);
    assert.equal(segundo.status, 200);
    assert.equal(segundo.json.duplicated, true);
    assert.equal(segundo.json.order.reference, primero.json.order.reference);
    const { rows } = await pool.query("SELECT COUNT(*)::int AS n FROM orders WHERE store_id = $1 AND client_ref = $2", [storeId, payload.clientRef]);
    assert.equal(rows[0].n, 1);
  });

  test("rechaza producto inexistente, talla inexistente y producto en borrador", async () => {
    const noExiste = await createPublic({ items: [{ productId: "no-existe", size: "M", qty: 1 }] });
    assert.equal(noExiste.status, 409);
    assert.equal(noExiste.json.code, "PRODUCT_NOT_AVAILABLE");

    const tallaMala = await createPublic({ items: [{ productId: "cam-01", size: "XXXL", qty: 1 }] });
    assert.equal(tallaMala.status, 409);
    assert.equal(tallaMala.json.code, "SIZE_NOT_AVAILABLE");

    await pool.query("UPDATE products SET status = 'Borrador' WHERE store_id = $1 AND id = 'gor-01'", [storeId]);
    const borrador = await createPublic({ items: [{ productId: "gor-01", size: "Única", qty: 1 }] });
    assert.equal(borrador.status, 409);
    await pool.query("UPDATE products SET status = 'Activo' WHERE store_id = $1 AND id = 'gor-01'", [storeId]);
  });

  test("no deja comprar más unidades de las que hay", async () => {
    // La talla XL de la Premium tiene 0 unidades en la tienda demo.
    const sinStock = await createPublic({ items: [{ productId: "cam-02", size: "XL", qty: 1 }] });
    assert.equal(sinStock.status, 409);
    assert.equal(sinStock.json.code, "OUT_OF_STOCK");
  });

  test("guarda la prueba de la autorización de datos", async () => {
    const { json } = await createPublic();
    const { rows } = await pool.query(
      "SELECT consent_accepted, consent_version, consent_text, consent_at, consent_ip FROM orders WHERE store_id = $1 AND reference_number = $2",
      [storeId, Number(json.order.reference.slice(1))],
    );
    assert.equal(rows[0].consent_accepted, true);
    assert.equal(rows[0].consent_version, CONSENT.version);
    assert.equal(rows[0].consent_text, CONSENT.text);
    assert.ok(rows[0].consent_at instanceof Date);
    assert.ok(rows[0].consent_ip, "Debe quedar la IP desde la que se autorizó");
  });

  test("marca como demo los pedidos de la tienda demo", async () => {
    const { json } = await createPublic();
    const order = await findByReference(json.order.reference);
    assert.equal(order.isDemo, true);
  });

  test("una tienda que no existe responde 404", async () => {
    const { status, json } = await api("/api/public/stores/tienda-fantasma/orders", { method: "POST", body: newOrder() });
    assert.equal(status, 404);
    assert.equal(json.code, "STORE_NOT_FOUND");
  });

  test("solo acepta POST", async () => {
    const { status } = await api("/api/public/stores/essentials-store/orders");
    assert.equal(status, 405);
  });
});

describe("Mejora (upsell) configurable", () => {
  const setOffers = (offers) =>
    pool.query(`UPDATE store_settings SET commercial_json = COALESCE(commercial_json, '{}'::jsonb) || $2::jsonb WHERE store_id = $1`, [storeId, JSON.stringify({ offers })]);
  const limpiar = () => pool.query(`UPDATE store_settings SET commercial_json = commercial_json - 'offers' WHERE store_id = $1`, [storeId]);
  const mejora = (over = {}) => ({ id: "upsell", type: "Upsell", name: "Mejora", priceCOP: 15_000, productId: "cam-02", fromProductId: "cam-01", active: true, ...over });

  test("sin configuración, la mejora de fábrica cobra la básica más 30.000", async () => {
    await limpiar();
    const { json } = await createPublic({ items: [{ productId: "cam-02", size: "M", qty: 1, upgradeFrom: "cam-01" }] });
    assert.equal(json.order.subtotalCOP, 69_900 + 30_000);
  });

  test("la tienda elige cuánto paga de más por la mejora", async () => {
    await setOffers([mejora()]);
    const { json } = await createPublic({ items: [{ productId: "cam-02", size: "M", qty: 2, upgradeFrom: "cam-01" }] });
    assert.equal(json.order.items[0].unitPriceCOP, 69_900 + 15_000);
    assert.equal(json.order.subtotalCOP, 2 * (69_900 + 15_000));
    await limpiar();
  });

  test("la línea mejorada no existe sin la mejora: pedir cam-02 directo cobra su precio de lista", async () => {
    await setOffers([mejora()]);
    const { json } = await createPublic({ items: [{ productId: "cam-02", size: "M", qty: 1 }] });
    assert.equal(json.order.subtotalCOP, 99_900);
    await limpiar();
  });

  test("una mejora que la tienda no ofrece se rechaza", async () => {
    // Desde la gorra no hay mejora configurada.
    const { status, json } = await createPublic({ items: [{ productId: "cam-02", size: "M", qty: 1, upgradeFrom: "gor-01" }] });
    assert.equal(status, 409);
    assert.equal(json.code, "UPSELL_NOT_AVAILABLE");
  });

  test("una mejora sin prenda base aplica desde cualquier prenda", async () => {
    await setOffers([mejora({ fromProductId: undefined, priceCOP: 20_000 })]);
    const { json } = await createPublic({ items: [{ productId: "cam-02", size: "M", qty: 1, upgradeFrom: "gor-01" }] });
    assert.equal(json.order.subtotalCOP, 39_900 + 20_000);
    await limpiar();
  });

  test("una mejora apagada no se cobra", async () => {
    await setOffers([mejora({ active: false })]);
    const { status, json } = await createPublic({ items: [{ productId: "cam-02", size: "M", qty: 1, upgradeFrom: "cam-01" }] });
    assert.equal(status, 409);
    assert.equal(json.code, "UPSELL_NOT_AVAILABLE");
    await limpiar();
  });

});

describe("Pedidos en el panel", () => {
  test("el panel ve los pedidos que creó la sala", async () => {
    const { json: creado } = await createPublic({ buyerName: "Camila Torres", items: [{ productId: "cam-01", size: "L", qty: 1 }] });
    const { status, json } = await api("/api/orders", { as: "admin@ped.test" });
    assert.equal(status, 200);
    const order = json.orders.find((o) => o.reference === creado.order.reference);
    assert.ok(order, "El pedido de la sala tiene que aparecer en el panel");
    assert.equal(order.buyerName, "Camila Torres");
    assert.equal(order.items[0].size, "L");
    assert.equal(order.delivery.city, "Bogotá D.C.");
  });

  test("el resumen solo cuenta como venta lo aprobado", async () => {
    const { json } = await api("/api/orders", { as: "admin@ped.test" });
    const aprobados = json.orders.filter((o) => o.paymentStatus === "Aprobado");
    assert.equal(json.summary.approved, aprobados.length);
    assert.equal(json.summary.approvedTotalCOP, aprobados.reduce((s, o) => s + o.totalCOP, 0));
    assert.equal(json.summary.total, json.orders.length);
  });

  test("filtra por estado y busca por nombre o referencia", async () => {
    const { json: creado } = await createPublic({ buyerName: "Santiago Mejía" });
    const porNombre = await api("/api/orders?q=santiago", { as: "admin@ped.test" });
    assert.ok(porNombre.json.orders.some((o) => o.reference === creado.order.reference));
    const porReferencia = await api(`/api/orders?q=${encodeURIComponent(creado.order.reference)}`, { as: "admin@ped.test" });
    assert.equal(porReferencia.json.orders.length, 1);
    const pendientes = await api("/api/orders?paymentStatus=Pendiente", { as: "admin@ped.test" });
    assert.ok(pendientes.json.orders.every((o) => o.paymentStatus === "Pendiente"));
  });

  test("una tienda no ve los pedidos de otra", async () => {
    const { json: creado } = await createPublic();
    const vecina = await api("/api/orders", { as: "vecina@ped.test" });
    assert.equal(vecina.json.orders.length, 0);
    assert.equal(vecina.json.summary.total, 0);
    const porId = await api(`/api/orders/${(await findByReference(creado.order.reference)).id}`, { as: "vecina@ped.test" });
    assert.equal(porId.status, 404);
  });

  test("un pedido suelto trae sus líneas", async () => {
    const { json: creado } = await createPublic({ items: [{ productId: "cam-01", size: "S", qty: 1 }, { productId: "gor-01", size: "Única", qty: 2 }] });
    const { id } = await findByReference(creado.order.reference);
    const { status, json } = await api(`/api/orders/${id}`, { as: "lector@ped.test" });
    assert.equal(status, 200);
    assert.equal(json.order.items.length, 2);
    assert.equal(json.order.items[1].qty, 2);
    assert.equal(json.order.items[1].lineTotalCOP, 79_800);
  });

  test("un identificador que no es UUID responde 404", async () => {
    const { status } = await api("/api/orders/no-es-un-uuid", { as: "admin@ped.test" });
    assert.equal(status, 404);
  });
});

describe("Permisos", () => {
  test("sin sesión no se pueden ver los pedidos", async () => {
    const { status, json } = await api("/api/orders");
    assert.equal(status, 401);
    assert.equal(json.code, "NOT_AUTHENTICATED");
  });

  test("un lector ve pero no cambia estados", async () => {
    const { json: creado } = await createPublic();
    const { id } = await findByReference(creado.order.reference);
    const ver = await api(`/api/orders/${id}`, { as: "lector@ped.test" });
    assert.equal(ver.status, 200);
    const cambiar = await api(`/api/orders/${id}`, { method: "PATCH", body: { pickupStatus: "Entregado" }, as: "lector@ped.test" });
    assert.equal(cambiar.status, 403);
    assert.equal(cambiar.json.code, "FORBIDDEN");
  });

  test("un operador sí cambia estados", async () => {
    const { json: creado } = await createPublic();
    const { id } = await findByReference(creado.order.reference);
    const { status, json } = await api(`/api/orders/${id}`, { method: "PATCH", body: { pickupStatus: "Entregado" }, as: "operador@ped.test" });
    assert.equal(status, 200);
    assert.equal(json.order.pickupStatus, "Entregado");
  });

  test("un origen distinto no puede cambiar estados (CSRF)", async () => {
    const { json: creado } = await createPublic();
    const { id } = await findByReference(creado.order.reference);
    const { status, json } = await api(`/api/orders/${id}`, { method: "PATCH", body: { pickupStatus: "Entregado" }, as: "admin@ped.test", origin: "https://sitio-ajeno.example" });
    assert.equal(status, 403);
    assert.equal(json.code, "ORIGIN_NOT_ALLOWED");
  });
});

describe("Estados e inventario", () => {
  test("aprobar un pedido descuenta las unidades una sola vez", async () => {
    const antes = await stockOf("cam-01", "M");
    const { json: creado } = await createPublic({ items: [{ productId: "cam-01", size: "M", qty: 2 }] });
    assert.equal(await stockOf("cam-01", "M"), antes, "Un pedido pendiente todavía no descuenta");

    const { id } = await findByReference(creado.order.reference);
    const aprobado = await api(`/api/orders/${id}`, { method: "PATCH", body: { paymentStatus: "Aprobado" }, as: "operador@ped.test" });
    assert.equal(aprobado.status, 200);
    assert.equal(aprobado.json.order.paymentStatus, "Aprobado");
    assert.ok(aprobado.json.order.paidAt, "Un pedido aprobado tiene fecha de pago");
    assert.equal(await stockOf("cam-01", "M"), antes - 2);

    // Volver a guardar el mismo estado no vuelve a descontar.
    await api(`/api/orders/${id}`, { method: "PATCH", body: { paymentStatus: "Aprobado" }, as: "operador@ped.test" });
    assert.equal(await stockOf("cam-01", "M"), antes - 2);
  });

  test("al pasar de aprobado a rechazado se borra la fecha de pago", async () => {
    const { json: creado } = await createPublic({ items: [{ productId: "cam-01", size: "S", qty: 1 }] });
    const { id } = await findByReference(creado.order.reference);
    await api(`/api/orders/${id}`, { method: "PATCH", body: { paymentStatus: "Aprobado" }, as: "operador@ped.test" });
    const rechazado = await api(`/api/orders/${id}`, { method: "PATCH", body: { paymentStatus: "Rechazado" }, as: "operador@ped.test" });
    assert.equal(rechazado.json.order.paymentStatus, "Rechazado");
    assert.equal(rechazado.json.order.paidAt, null);
  });

  test("no aprueba si ya no quedan unidades", async () => {
    // Deja una sola unidad y crea dos pedidos de esa unidad.
    await pool.query("UPDATE product_variants SET stock = 1 WHERE store_id = $1 AND product_id = 'gor-01' AND size = 'Única'", [storeId]);
    const uno = await createPublic({ items: [{ productId: "gor-01", size: "Única", qty: 1 }] });
    await pool.query("UPDATE product_variants SET stock = 1 WHERE store_id = $1 AND product_id = 'gor-01' AND size = 'Única'", [storeId]);
    const dos = await createPublic({ items: [{ productId: "gor-01", size: "Única", qty: 1 }] });

    const primero = await findByReference(uno.json.order.reference);
    const segundo = await findByReference(dos.json.order.reference);
    const ok = await api(`/api/orders/${primero.id}`, { method: "PATCH", body: { paymentStatus: "Aprobado" }, as: "operador@ped.test" });
    assert.equal(ok.status, 200);
    const falla = await api(`/api/orders/${segundo.id}`, { method: "PATCH", body: { paymentStatus: "Aprobado" }, as: "operador@ped.test" });
    assert.equal(falla.status, 409);
    assert.equal(falla.json.code, "OUT_OF_STOCK");

    // El pedido que no se pudo aprobar sigue pendiente y el inventario no queda negativo.
    const sigue = await api(`/api/orders/${segundo.id}`, { as: "admin@ped.test" });
    assert.equal(sigue.json.order.paymentStatus, "Pendiente");
    assert.equal(await stockOf("gor-01", "Única"), 0);
    await pool.query("UPDATE product_variants SET stock = 14 WHERE store_id = $1 AND product_id = 'gor-01' AND size = 'Única'", [storeId]);
  });

  test("borrar un producto no borra el pedido ni cambia lo que la persona pagó", async () => {
    await pool.query(
      `INSERT INTO products (store_id, id, sku, name, status, price_cop) VALUES ($1, 'temporal', 'TMP-01', 'Producto temporal', 'Activo', 50000)`,
      [storeId],
    );
    await pool.query("INSERT INTO product_variants (store_id, product_id, size, stock) VALUES ($1, 'temporal', 'Única', 5)", [storeId]);
    const { json: creado } = await createPublic({ items: [{ productId: "temporal", size: "Única", qty: 1 }] });
    assert.equal(creado.order.totalCOP, 50_000);

    await pool.query("DELETE FROM products WHERE store_id = $1 AND id = 'temporal'", [storeId]);
    const order = await findByReference(creado.order.reference);
    assert.ok(order, "El pedido tiene que seguir existiendo");
    assert.equal(order.items[0].name, "Producto temporal");
    assert.equal(order.items[0].unitPriceCOP, 50_000);
    assert.equal(order.totalCOP, 50_000);
  });

  test("borrar la tienda borra sus pedidos y sus líneas", async () => {
    const { rows } = await pool.query("INSERT INTO stores (slug, name, is_demo) VALUES ('tienda-efimera', 'Efímera', false) RETURNING id");
    const efimera = rows[0].id;
    await pool.query(`INSERT INTO products (store_id, id, sku, name, status, price_cop) VALUES ($1, 'p1', 'P-1', 'Uno', 'Activo', 1000)`, [efimera]);
    await pool.query("INSERT INTO product_variants (store_id, product_id, size, stock) VALUES ($1, 'p1', 'Única', 3)", [efimera]);
    const { status } = await api("/api/public/stores/tienda-efimera/orders", { method: "POST", body: newOrder({ items: [{ productId: "p1", size: "Única", qty: 1 }] }) });
    assert.equal(status, 201);

    await pool.query("DELETE FROM stores WHERE id = $1", [efimera]);
    assert.equal((await pool.query("SELECT COUNT(*)::int AS n FROM orders WHERE store_id = $1", [efimera])).rows[0].n, 0);
    assert.equal((await pool.query("SELECT COUNT(*)::int AS n FROM order_items WHERE store_id = $1", [efimera])).rows[0].n, 0);
  });
});

describe("Lo que la base de datos no permite", () => {
  test("un total que no cuadra no se puede guardar", async () => {
    await assert.rejects(
      () =>
        pool.query(
          `INSERT INTO orders (store_id, reference_number, client_ref, buyer_name, buyer_phone, delivery_method, dept, city, address,
                               subtotal_cop, discount_cop, shipping_cop, total_cop, consent_accepted, consent_version, consent_text, consent_at, is_demo)
           VALUES ($1, 90001, gen_random_uuid(), 'X', '300', 'envio', 'Antioquia', 'Medellín', 'Calle 1',
                   10000, 0, 0, 1, true, 'v', $2, now(), false)`,
          [storeId, CONSENT.text],
        ),
      /orders_total_matches/,
    );
  });

  test("un pedido sin autorización no se puede guardar", async () => {
    await assert.rejects(
      () =>
        pool.query(
          `INSERT INTO orders (store_id, reference_number, client_ref, buyer_name, buyer_phone, delivery_method, dept, city, address,
                               subtotal_cop, discount_cop, shipping_cop, total_cop, consent_accepted, consent_version, consent_text, consent_at, is_demo)
           VALUES ($1, 90002, gen_random_uuid(), 'X', '300', 'envio', 'Antioquia', 'Medellín', 'Calle 1',
                   10000, 0, 0, 10000, false, 'v', $2, now(), false)`,
          [storeId, CONSENT.text],
        ),
      /orders_consent_required/,
    );
  });

  test("un envío sin dirección no se puede guardar", async () => {
    await assert.rejects(
      () =>
        pool.query(
          `INSERT INTO orders (store_id, reference_number, client_ref, buyer_name, buyer_phone, delivery_method,
                               subtotal_cop, discount_cop, shipping_cop, total_cop, consent_accepted, consent_version, consent_text, consent_at, is_demo)
           VALUES ($1, 90003, gen_random_uuid(), 'X', '300', 'envio',
                   10000, 0, 0, 10000, true, 'v', $2, now(), false)`,
          [storeId, CONSENT.text],
        ),
      /orders_shipping_address_required/,
    );
  });

  test("un descuento mayor que el subtotal no se puede guardar", async () => {
    await assert.rejects(
      () =>
        pool.query(
          `INSERT INTO orders (store_id, reference_number, client_ref, buyer_name, buyer_phone, delivery_method, dept, city, address,
                               subtotal_cop, discount_cop, shipping_cop, total_cop, consent_accepted, consent_version, consent_text, consent_at, is_demo)
           VALUES ($1, 90004, gen_random_uuid(), 'X', '300', 'envio', 'Antioquia', 'Medellín', 'Calle 1',
                   10000, 20000, 0, -10000, true, 'v', $2, now(), false)`,
          [storeId, CONSENT.text],
        ),
      /orders_discount_range/,
    );
  });
});
