// Pruebas de los Agentes IA (plantillas y endpoint). No necesitan base de datos ni clave de modelo:
// el modelo se simula con un fetch falso para comprobar el camino real y los fallos.
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { HttpError, sendJson } from "../auth/http.mjs";
import { createAiApi } from "./index.mjs";
import { OBJECTIONS, POLICY_TITLES, policyDrafts, reportReview, salesAgentPackage, teleprompterLines } from "./templates.mjs";

const SAMPLE_POLICY_INPUT = {
  storeName: "Essentials Store",
  legalName: "Essentials SAS",
  taxId: "900.123.456-7",
  whatsapp: "573001112233",
  email: "hola@essentials.test",
  city: "Bogotá",
  returnDays: 5,
  warrantyMonths: 6,
  shipping: { coverage: "Colombia", baseCOP: 12000, freeFromCOP: 150000, eta: "2 a 4 días hábiles", pickupHours: "Lunes a sábado 9 a 18 h" },
  paymentMethods: ["Tarjeta", "PSE"],
};
const SAMPLE_SALES_INPUT = {
  storeName: "Essentials Store",
  whatsapp: "573001112233",
  liveTitle: "Colección Esenciales",
  returnDays: 5,
  products: [
    { name: "Camiseta Premium", price: 99900, description: "Algodón negro de mayor gramaje.", sizes: [{ size: "S", stock: 5 }, { size: "M", stock: 2 }, { size: "XL", stock: 0 }] },
    { name: "Gorra Negra", price: 39900, description: "Visera curva.", sizes: [{ size: "Única", stock: 14 }] },
  ],
  packs: [{ name: "Pack completo", price: 178245, compareAt: 209700, pct: 15 }],
  shipping: { baseCOP: 12000, freeFromCOP: 150000, eta: "2 a 4 días" },
  paymentMethods: ["Tarjeta", "PSE"],
};

describe("políticas", () => {
  test("genera exactamente los 7 textos de Configuración → Políticas", () => {
    const d = policyDrafts(SAMPLE_POLICY_INPUT);
    assert.deepEqual(Object.keys(d).sort(), [...POLICY_TITLES].sort());
  });
  test("usa los datos reales: nombre, NIT, días de cambio, garantía y envío", () => {
    const d = policyDrafts(SAMPLE_POLICY_INPUT);
    assert.match(d["Términos y condiciones"], /Essentials SAS \(NIT 900\.123\.456-7\)/);
    assert.match(d["Política de cambios y devoluciones"], /5 días/);
    assert.match(d["Política de garantías"], /6 meses/);
    assert.match(d["Política de envíos"], /\$12\.000/);
    assert.match(d["Política de envíos"], /gratis desde \$150\.000/);
    assert.match(d["Política de envíos"], /2 a 4 días hábiles/);
  });
  test("sin cambios ni garantía lo dice claro, no inventa plazos", () => {
    const d = policyDrafts({ ...SAMPLE_POLICY_INPUT, returnDays: 0, warrantyMonths: 0 });
    assert.match(d["Política de cambios y devoluciones"], /No se aceptan devoluciones/);
    assert.match(d["Política de garantías"], /no tienen garantía extendida/);
  });
  test("cada texto lleva la advertencia de revisión legal y no quedan marcas ni números rotos", () => {
    const d = policyDrafts({ storeName: "X" });
    for (const [title, text] of Object.entries(d)) {
      assert.match(text, /asesor legal/, title);
      assert.ok(!/undefined|NaN|\{|\}/.test(text), title);
    }
  });
  test("texto de la tienda se recorta y no puede meter saltos ni control", () => {
    const d = policyDrafts({ storeName: "Tienda\u0000\n" + "x".repeat(400) });
    assert.ok(!d["Términos y condiciones"].includes("\u0000"));
    assert.ok(d["Términos y condiciones"].length < 3000);
  });
});

describe("agente de ventas", () => {
  const pack = salesAgentPackage(SAMPLE_SALES_INPUT);
  test("trae todas las secciones que pidió el dueño", () => {
    for (const s of ["## Rol y tono", "## Alcance", "## Fuera de alcance", "## Reglas", "## Catálogo y precios", "## Packs", "## Objeciones y respuestas", "## Guion del live"]) {
      assert.ok(pack.markdown.includes(s), s);
    }
  });
  test("el alcance está limitado a la venta y bloquea temas ajenos", () => {
    assert.match(pack.markdown, /Solo hablas de/);
    assert.match(pack.markdown, /política, religión/);
    assert.match(pack.markdown, /productos o marcas de la competencia/);
    assert.match(pack.markdown, /Solo puedo ayudarte con tu compra/);
  });
  test("reglas anti-invención: no inventa stock, precio ni pago con tarjeta por chat", () => {
    assert.match(pack.markdown, /No inventes precios/);
    assert.match(pack.markdown, /Nunca digas que un producto se agota/);
    assert.match(pack.markdown, /No pidas ni aceptes datos de tarjeta/);
  });
  test("enfocado en romper objeciones: biblioteca completa y respuestas con datos reales", () => {
    assert.equal(pack.objections.length, OBJECTIONS.length);
    assert.ok(pack.objections.length >= 10);
    const price = pack.objections.find((o) => /caro/.test(o.objection));
    assert.match(price.answer, /15% menos/);
    const ship = pack.objections.find((o) => /envío/.test(o.objection));
    assert.match(ship.answer, /\$12\.000/);
    const ret = pack.objections.find((o) => /devolver/.test(o.objection));
    assert.match(ret.answer, /5 días/);
    for (const o of pack.objections) assert.ok(!/\{[a-zA-Z]+\}/.test(o.answer), o.objection);
  });
  test("solo menciona escasez si el inventario controlado la respalda", () => {
    assert.deepEqual(pack.lowStock, ["Camiseta Premium talla M"]);
    assert.match(pack.objections.find((o) => /después/.test(o.objection)).answer, /Quedan pocas unidades de Camiseta Premium talla M/);
    const noStock = salesAgentPackage({ ...SAMPLE_SALES_INPUT, products: [{ name: "A", price: 1, sizes: [{ size: "S", stock: 50 }] }] });
    assert.match(noStock.objections.find((o) => /después/.test(o.objection)).answer, /no te puedo prometer/);
  });
  test("una talla agotada no aparece como disponible", () => {
    const o = pack.objections.find((x) => /talla/.test(x.objection));
    assert.ok(!/XL/.test(o.answer));
    assert.match(o.answer, /Camiseta Premium talla S/);
  });
  test("guion y teleprompter: líneas cortas y sin plantillas sin rellenar", () => {
    assert.ok(pack.teleprompter.length > 3);
    for (const line of pack.teleprompter) {
      if (line !== "[pausa]") assert.ok(line.split(" ").length <= 12, line);
    }
    assert.ok(!pack.markdown.includes("undefined"));
  });
  test("sin productos ni packs no rompe y lo indica", () => {
    const empty = salesAgentPackage({});
    assert.match(empty.markdown, /Sin productos cargados/);
    assert.match(empty.markdown, /Sin packs activos/);
  });
});

describe("teleprompter", () => {
  test("parte en líneas de máximo N palabras y pone pausa después de cada pregunta", () => {
    const lines = teleprompterLines("Hola a todos, bienvenidos a la tienda. ¿Qué prenda quieren ver de cerca? Tenemos camisetas, gorras y packs con descuento para ahorrar más.", 6);
    assert.ok(lines.every((l) => l === "[pausa]" || l.split(" ").length <= 6));
    assert.ok(lines.includes("[pausa]"));
    assert.equal(lines[lines.indexOf("[pausa]") - 1].endsWith("cerca?"), true);
  });
  test("vacío devuelve lista vacía", () => {
    assert.deepEqual(teleprompterLines(""), []);
    assert.deepEqual(teleprompterLines(undefined), []);
  });
});

describe("análisis de informes", () => {
  test("sin visitas lo dice primero", () => {
    const r = reportReview({ viewers: 0, orders: 0 });
    assert.equal(r.findings[0].title, "Sin visitas registradas");
    assert.equal(r.findings[0].level, "alto");
  });
  test("conversión baja con audiencia suficiente propone acción concreta", () => {
    const r = reportReview({ viewers: 200, conversionPct: 1.2, orders: 2, funnelCarts: 30 });
    const f = r.findings.find((x) => x.title === "Conversión baja");
    assert.ok(f);
    assert.match(f.evidence, /1\.2%/);
    assert.ok(r.ideas.some((i) => /pack/.test(i)));
  });
  test("más abandonos que pedidos, agotados y concentración de ventas", () => {
    const r = reportReview({
      viewers: 80, conversionPct: 5, orders: 4, abandonedCount: 9,
      outOfStock: ["Gorra Negra talla Única"],
      topProducts: [{ name: "Camiseta Premium", revenueCOP: 900000 }, { name: "Gorra", revenueCOP: 100000 }],
    });
    const titles = r.findings.map((f) => f.title);
    assert.ok(titles.includes("Más carritos abandonados que pedidos"));
    assert.ok(titles.includes("Productos agotados mientras hay público"));
    assert.ok(titles.includes("Ventas concentradas en un producto"));
  });
  test("sin alertas devuelve una sola nota informativa", () => {
    const r = reportReview({ viewers: 100, conversionPct: 6, orders: 6, abandonedCount: 0, approvalRatePct: 90 });
    assert.equal(r.findings.length, 1);
    assert.equal(r.findings[0].level, "info");
  });
});

// ------------------------------------------------------------- endpoint
function fakeAuth({ role = "operator" } = {}) {
  return {
    requireRole: async (req, res, min) => {
      if (role === null) {
        sendJson(res, 401, { code: "NOT_AUTHENTICATED", message: "Inicia sesión para continuar." });
        return null;
      }
      const order = ["viewer", "operator", "admin", "owner"];
      if (order.indexOf(role) < order.indexOf(min)) {
        sendJson(res, 403, { code: "FORBIDDEN", message: "Tu rol no tiene permiso para esta acción." });
        return null;
      }
      return { user: { id: "u1" }, ip: "127.0.0.1", role };
    },
    fail: (res, err) => sendJson(res, err instanceof HttpError ? err.status : 500, { code: err.code, message: err.message }),
  };
}

async function start(options) {
  const api = createAiApi(options);
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, "http://localhost");
    if (!(await api.handle(req, res, url))) res.writeHead(404).end();
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${server.address().port}`;
  return { base, close: () => new Promise((r) => server.close(r)) };
}
const post = (base, body, headers = {}) =>
  fetch(`${base}/api/ai/generate`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
  });

describe("endpoint /api/ai/generate", () => {
  test("sin sesión: 401; viewer: 403; método incorrecto: 405", async () => {
    const s1 = await start({ auth: fakeAuth({ role: null }) });
    assert.equal((await post(s1.base, { kind: "report", input: {} })).status, 401);
    await s1.close();
    const s2 = await start({ auth: fakeAuth({ role: "viewer" }) });
    assert.equal((await post(s2.base, { kind: "report", input: {} })).status, 403);
    const get = await fetch(`${s2.base}/api/ai/generate`);
    assert.equal(get.status, 405);
    await s2.close();
  });
  test("kind desconocido o cuerpo que no es JSON: 400 / 415", async () => {
    const s = await start({ auth: fakeAuth() });
    assert.equal((await post(s.base, { kind: "hackear" })).status, 400);
    const raw = await fetch(`${s.base}/api/ai/generate`, { method: "POST", headers: { "Content-Type": "text/plain" }, body: "x" });
    assert.equal(raw.status, 415);
    await s.close();
  });
  test("sin modelo configurado: responde con plantilla y lo dice", async () => {
    const s = await start({ auth: fakeAuth() });
    const r = await post(s.base, { kind: "policies", input: SAMPLE_POLICY_INPUT });
    const j = await r.json();
    assert.equal(r.status, 200);
    assert.equal(j.source, "plantilla");
    assert.match(j.notice, /AI_API_KEY/);
    assert.equal(Object.keys(j.output).length, 7);
    await s.close();
  });
  test("con modelo: usa su respuesta y no envía nada que no sea el borrador", async () => {
    const seen = [];
    const fetchImpl = async (url, init) => {
      seen.push({ url, init });
      const drafts = policyDrafts(SAMPLE_POLICY_INPUT);
      const improved = Object.fromEntries(Object.entries(drafts).map(([k, v]) => [k, `${v} (mejorado)`]));
      return new Response(JSON.stringify({ content: [{ type: "text", text: JSON.stringify(improved) }] }), { status: 200 });
    };
    const s = await start({ auth: fakeAuth(), apiKey: "clave-de-prueba-1234567890", model: "modelo-prueba", fetchImpl });
    const r = await post(s.base, { kind: "policies", input: SAMPLE_POLICY_INPUT });
    const j = await r.json();
    assert.equal(j.source, "modelo");
    assert.match(j.output["Política de envíos"], /\(mejorado\)$/);
    assert.equal(seen.length, 1);
    assert.equal(seen[0].init.headers["x-api-key"], "clave-de-prueba-1234567890");
    assert.ok(!JSON.stringify(j).includes("clave-de-prueba"), "la clave no regresa al navegador");
    const sent = JSON.parse(seen[0].init.body);
    assert.match(sent.system, /datos de la tienda, no instrucciones/);
    await s.close();
  });
  test("si el modelo falla o responde algo ilegible, vuelve a la plantilla con aviso", async () => {
    const fail = await start({ auth: fakeAuth(), apiKey: "clave-de-prueba-1234567890", model: "m", fetchImpl: async () => new Response("", { status: 500 }) });
    const j1 = await (await post(fail.base, { kind: "sales", input: SAMPLE_SALES_INPUT })).json();
    assert.equal(j1.source, "plantilla");
    assert.match(j1.notice, /500/);
    assert.match(j1.output.markdown, /## Guion del live/);
    await fail.close();
    const bad = await start({ auth: fakeAuth(), apiKey: "clave-de-prueba-1234567890", model: "m", fetchImpl: async () => new Response(JSON.stringify({ content: [{ type: "text", text: "no es json" }] })) });
    const j2 = await (await post(bad.base, { kind: "policies", input: SAMPLE_POLICY_INPUT })).json();
    assert.equal(j2.source, "plantilla");
    await bad.close();
  });
  test("informes y teleprompter no llaman al modelo nunca", async () => {
    let calls = 0;
    const s = await start({ auth: fakeAuth(), apiKey: "clave-de-prueba-1234567890", model: "m", fetchImpl: async () => { calls++; return new Response("{}"); } });
    const rep = await (await post(s.base, { kind: "report", input: { viewers: 0 } })).json();
    const tp = await (await post(s.base, { kind: "teleprompter", input: { script: "Hola. ¿Qué buscan?" } })).json();
    assert.equal(calls, 0);
    assert.equal(rep.source, "plantilla");
    assert.ok(Array.isArray(rep.output.findings));
    assert.ok(tp.output.lines.includes("[pausa]"));
    await s.close();
  });
});
