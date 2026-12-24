// Pruebas del panel estático: rutas del panel, archivos, 404 de activos y la protección contra salir de la carpeta.
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createStaticHandler } from "./static.mjs";

let dir;
let server;
let base;

before(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), "dist-test-"));
  await mkdir(path.join(dir, "assets"));
  await writeFile(path.join(dir, "index.html"), "<!doctype html><title>panel</title>");
  await writeFile(path.join(dir, "assets", "app.js"), "console.log(1)");
  await writeFile(path.join(dir, "logo.svg"), "<svg/>");
  // Un archivo fuera de dist que una ruta maliciosa intentaría leer
  await writeFile(path.join(path.dirname(dir), `secreto-${path.basename(dir)}.txt`), "NO DEBE LEERSE");
  const handle = createStaticHandler(dir);
  server = http.createServer(async (req, res) => {
    const url = new URL(req.url, "http://localhost");
    if (url.pathname.startsWith("/api/")) return res.writeHead(404).end("api");
    if (await handle(req, res, url)) return;
    res.writeHead(404).end();
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  await new Promise((r) => server.close(r));
  await rm(dir, { recursive: true, force: true });
  await rm(path.join(path.dirname(dir), `secreto-${path.basename(dir)}.txt`), { force: true });
});

const get = (p, method = "GET") => fetch(`${base}${p}`, { method, redirect: "manual" });

describe("panel estático", () => {
  test("una ruta del panel (/inicio, /v/abc) devuelve index.html para que el router la resuelva", async () => {
    for (const p of ["/", "/inicio", "/v/essentials-store", "/configuracion?tab=pagos"]) {
      const r = await get(p);
      assert.equal(r.status, 200, p);
      assert.match(r.headers.get("content-type"), /text\/html/);
      assert.match(await r.text(), /panel/);
    }
  });
  test("sirve archivos reales con su tipo y caché de activos", async () => {
    const js = await get("/assets/app.js");
    assert.equal(js.status, 200);
    assert.match(js.headers.get("content-type"), /javascript/);
    assert.match(js.headers.get("cache-control"), /immutable/);
    const svg = await get("/logo.svg");
    assert.equal(svg.headers.get("content-type"), "image/svg+xml");
  });
  test("HEAD responde sin cuerpo", async () => {
    const r = await get("/inicio", "HEAD");
    assert.equal(r.status, 200);
    assert.equal(await r.text(), "");
  });
  test("un activo inexistente es 404 de verdad, no index.html", async () => {
    const r = await get("/no-existe.png");
    assert.equal(r.status, 404);
  });
  test("/api nunca lo atiende el panel", async () => {
    const r = await get("/api/health");
    assert.equal(await r.text(), "api");
  });
  test("métodos que modifican datos no se atienden aquí", async () => {
    const r = await fetch(`${base}/inicio`, { method: "POST" });
    assert.equal(r.status, 404);
  });
});

describe("protección contra rutas que salen de dist", () => {
  test("no se puede leer un archivo de la carpeta padre con ../", async () => {
    const name = `secreto-${path.basename(dir)}.txt`;
    for (const p of [`/../${name}`, `/%2e%2e/${name}`, `/..%2f${name}`, `/assets/../../${name}`]) {
      const r = await get(p);
      const text = await r.text();
      assert.ok(!text.includes("NO DEBE LEERSE"), p);
    }
  });
  test("secuencias de codificación inválidas responden 400, no se cuelgan", async () => {
    const r = await get("/%E0%A4%A");
    assert.equal(r.status, 400);
  });
  test("bytes nulos se rechazan", async () => {
    const r = await get("/logo.svg%00.txt");
    assert.ok(r.status === 400 || r.status === 404);
  });
});
