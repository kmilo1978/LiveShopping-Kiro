import http from "node:http";
import { randomUUID } from "node:crypto";

import { config } from "./config.mjs";
import { checkDatabase, getPool } from "./db/pool.mjs";
import dns from "node:dns/promises";
import { createAuth } from "./auth/index.mjs";
import { createStoreApi } from "./store/index.mjs";
import { createAiApi } from "./ai/index.mjs";
import { createStaticHandler } from "./static.mjs";
import { createProductsApi } from "./products/index.mjs";
import { createMediaApi, createSupabaseStorage } from "./media/index.mjs";
import { createAnalyticsApi } from "./analytics/index.mjs";
import { createOrdersApi } from "./orders/index.mjs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const PORT = config.apiPort;
// Panel compilado (solo si SERVE_STATIC=true). La carpeta dist está junto a server/.
const staticHandler = config.serveStatic ? createStaticHandler(path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "dist")) : null;
// Autenticación: sesiones con cookie HttpOnly y roles por tienda (Módulo 2).
const auth = createAuth({
  pool: getPool,
  authSecret: config.authSecret,
  sessionTtlHours: config.sessionTtlHours,
  secureCookies: config.secureCookies,
  appOrigin: new URL(config.appUrl).origin,
});

// Productos en base de datos (Módulo 4).
const productsApi = createProductsApi({ auth, pool: getPool });
// Logo, favicon y portada en Supabase (Módulo 3). Sin configuración de Supabase responde 503.
const mediaApi = createMediaApi({
  auth,
  pool: getPool,
  storage: config.supabase.url && config.supabase.serviceKey && config.supabase.publicUrl
    ? createSupabaseStorage({ url: config.supabase.url, serviceKey: config.supabase.serviceKey, bucket: config.supabase.bucket, publicUrl: config.supabase.publicUrl })
    : null,
});

// Eventos de la sala pública guardados en el servidor (Módulo 17, primera parte).
const analyticsApi = createAnalyticsApi({ pool: getPool });
// Pedidos reales en base de datos (Módulo 14, primera parte).
const ordersApi = createOrdersApi({ auth, pool: getPool });
// Agentes IA: políticas, guion de ventas, análisis de informes y teleprompter.
const aiApi = createAiApi({ auth, pool: getPool, vaultSecret: config.aiKeysSecret });

// Configuración de la tienda en base de datos (Módulo 3).
const storeApi = createStoreApi({
  pool: getPool,
  auth,
  cnameTarget: config.cnameTarget,
  resolveCname: (host) => dns.resolveCname(host),
});
// Catálogo de muestra del prototipo de la sala (snapshot y SSE). El catálogo real está en la base
// de datos (`/api/public/stores/:slug/products`) y los precios de un pedido salen siempre de allí.
const PRODUCTS = [
  { id: "cam-01", sku: "CAM-01", name: "Camiseta Básica", priceCOP: 69900, image: "/images/product-basic.png" },
  { id: "cam-02", sku: "CAM-02", name: "Camiseta Premium", priceCOP: 99900, image: "/images/product-premium.png" },
  { id: "gor-01", sku: "GOR-01", name: "Gorra Negra", priceCOP: 39900, image: "/images/product-cap.png" },
];

const state = {
  revision: 1,
  broadcast: {
    id: "coleccion-esenciales",
    slug: "coleccion-esenciales",
    title: "Colección Esenciales",
    mode: "recorded",
    status: "programada",
    pinnedProductId: "cam-01",
    durationMs: 90000,
    startedAt: new Date().toISOString(),
  },
  comments: [
    { id: "c-1", initials: "MT", author: "Mi tienda", badge: "Tienda", text: "¡Bienvenidos! ¿Qué prenda quieren ver de cerca?", occurredAt: new Date().toISOString() },
    { id: "c-2", initials: "LM", author: "Laura M.", text: "¿Qué talla lleva la modelo?", occurredAt: new Date().toISOString() },
    { id: "c-3", initials: "IA", author: "Asistente de la tienda", badge: "IA", text: "El algodón de la Camiseta Básica es 100% prelavado, conserva su talla.", isAI: true, occurredAt: new Date().toISOString() },
  ],
};

/** @type {Set<http.ServerResponse>} */
const sseClients = new Set();

function emitEvent(type, payload) {
  state.revision += 1;
  const event = {
    id: randomUUID(),
    broadcastId: state.broadcast.id,
    revision: state.revision,
    type,
    occurredAt: new Date().toISOString(),
    payload,
  };
  const data = `event: ${type}\ndata: ${JSON.stringify(event)}\n\n`;
  for (const res of sseClients) {
    res.write(data);
  }
}

function sendJson(res, status, body) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
  });
  res.end(JSON.stringify(body));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (chunk) => (raw += chunk));
    req.on("end", () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch (e) {
        reject(e);
      }
    });
    req.on("error", reject);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
  const path = url.pathname;

  if (req.method === "OPTIONS") {
    return sendJson(res, 204, {});
  }

  // Salud
  if (req.method === "GET" && path === "/api/health") {
    // 200 solo si la base de datos responde; si no, 503 sin exponer detalles internos.
    const db = config.databaseUrl ? await checkDatabase() : null;
    const database = !db ? "not_configured" : db.ok ? "ok" : "error";
    if (db && !db.ok) console.error(`[health] base de datos no disponible: ${db.reason}`);
    return sendJson(res, database === "ok" ? 200 : 503, {
      ok: database === "ok",
      database,
      demoMode: config.demoMode,
      serverNow: new Date().toISOString(),
    });
  }

  // Autenticación y equipo: /api/auth/* y /api/members*
  if (await auth.handle(req, res, url)) return;
  // Configuración de la tienda: /api/store/* y /api/public/stores/*
  if (await storeApi.handle(req, res, url)) return;
  if (await productsApi.handle(req, res, url)) return;
  if (await mediaApi.handle(req, res, url)) return;
  if (await aiApi.handle(req, res, url)) return;
  if (await analyticsApi.handle(req, res, url)) return;
  if (await ordersApi.handle(req, res, url)) return;
  // Snapshot público de la sala
  if (req.method === "GET" && path === "/api/watch/coleccion-esenciales") {
    return sendJson(res, 200, {
      serverNow: new Date().toISOString(),
      revision: state.revision,
      broadcast: state.broadcast,
      products: PRODUCTS,
      comments: state.comments.slice(-50),
    });
  }

  // Canal en tiempo real SSE
  if (req.method === "GET" && path === "/api/watch/coleccion-esenciales/events") {
    res.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
      "Access-Control-Allow-Origin": "*",
    });
    res.write(`event: connected\ndata: ${JSON.stringify({ revision: state.revision })}\n\n`);
    sseClients.add(res);
    req.on("close", () => sseClients.delete(res));
    return;
  }

  // Vendedor: destacar / retirar producto
  if (req.method === "POST" && path === "/api/broadcasts/coleccion-esenciales/pin") {
    if (!(await auth.requireRole(req, res, "operator"))) return;
    const body = await readBody(req);
    state.broadcast.pinnedProductId = body.productId || null;
    emitEvent("pin.changed", { pinnedProductId: state.broadcast.pinnedProductId });
    return sendJson(res, 200, { ok: true, pinnedProductId: state.broadcast.pinnedProductId, revision: state.revision });
  }

  // Público: enviar comentario en vivo
  if (req.method === "POST" && path === "/api/watch/coleccion-esenciales/chat") {
    const body = await readBody(req);
    const text = String(body.text || "").trim().slice(0, 240);
    if (!text) return sendJson(res, 400, { code: "EMPTY_COMMENT", message: "Escribe un comentario." });
    const comment = {
      id: randomUUID(),
      initials: "TÚ",
      author: String(body.author || "Visitante").slice(0, 40),
      text,
      occurredAt: new Date().toISOString(),
    };
    state.comments.push(comment);
    emitEvent("chat.message", comment);
    return sendJson(res, 201, comment);
  }

  // Los pedidos ya no viven aquí: están en base de datos (server/orders/), más arriba en este archivo.
  // El prototipo en memoria (`POST /api/checkout` y `GET /api/orders`) se retiró: inventaba precios
  // con un catálogo escrito a mano y perdía todo al reiniciar. Nada del panel lo usaba.

  // Simulación de pago con Bold Sandbox (https://developers.bold.co/api-integrations/integration-sandbox)
  if (req.method === "POST" && path === "/api/payments/bold/simulate") {
    const body = await readBody(req);
    const amountCOP = Math.max(0, Number(body.amountCOP) || 69900);
    const scenario = String(body.scenario || "approved").toLowerCase();
    const statusMap = {
      approved: "APPROVED",
      pending: "PENDING",
      rejected: "REJECTED",
      expired: "EXPIRED",
    };
    const boldStatus = statusMap[scenario] || "APPROVED";
    const reference = body.reference || `BOLD-SBX-${randomUUID().slice(0, 8).toUpperCase()}`;
    const payment = {
      provider: "bold",
      is_sandbox: true,
      integration_url: "https://integrations.api.bold.co",
      auth_header: "Authorization: x-api-key <BOLD_API_KEY_SANDBOX>",
      reference,
      amount: { currency: "COP", total_amount: amountCOP, tip_amount: 0, taxes: [] },
      payment_method: body.paymentMethod || "CARD",
      status: boldStatus,
      created_at: new Date().toISOString(),
    };
    emitEvent("payment.bold.simulated", { reference, status: boldStatus, amountCOP, is_sandbox: true });
    return sendJson(res, 200, {
      ok: true,
      mode: "sandbox_simulated",
      payload: payment,
      message:
        boldStatus === "APPROVED"
          ? "Pago aprobado en Bold Sandbox (simulado)."
          : boldStatus === "PENDING"
          ? "Pago pendiente de confirmación en Bold Sandbox."
          : boldStatus === "REJECTED"
          ? "Pago rechazado en Bold Sandbox."
          : "Pago vencido en Bold Sandbox.",
    });
  }

  if (staticHandler && (await staticHandler(req, res, url))) return;
  return sendJson(res, 404, { code: "NOT_FOUND", message: "Ruta no encontrada" });
});

server.listen(PORT, () => {
  console.log(`API Live Shopping lista en http://localhost:${PORT}`);
});
