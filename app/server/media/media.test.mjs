import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { HttpError } from "../auth/http.mjs";
import { MEDIA_RULES, sniffImage } from "./rules.mjs";
import { createMediaApi } from "./index.mjs";

const PNG_HEAD = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const JPG_HEAD = Buffer.from([0xff, 0xd8, 0xff, 0xe0]);
const WEBP_HEAD = Buffer.concat([Buffer.from("RIFF"), Buffer.from([0x10, 0, 0, 0]), Buffer.from("WEBP")]);
const png = (size) => Buffer.concat([PNG_HEAD, Buffer.alloc(size - PNG_HEAD.length)]);

describe("detección del formato real", () => {
  test("reconoce PNG, JPEG y WebP por su firma", () => {
    assert.equal(sniffImage(png(64)), "image/png");
    assert.equal(sniffImage(Buffer.concat([JPG_HEAD, Buffer.alloc(40)])), "image/jpeg");
    assert.equal(sniffImage(Buffer.concat([WEBP_HEAD, Buffer.alloc(40)])), "image/webp");
  });

  test("rechaza SVG, texto y archivos cortos aunque digan ser imagen", () => {
    assert.equal(sniffImage(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>x</script></svg>')), null);
    assert.equal(sniffImage(Buffer.from("hola esto no es una imagen")), null);
    assert.equal(sniffImage(PNG_HEAD), null);
    assert.equal(sniffImage(null), null);
  });
});

describe("reglas por tipo", () => {
  test("logo acepta PNG, WebP y JPG; favicon solo PNG; portada JPG o WebP", () => {
    assert.deepEqual([...MEDIA_RULES.logo.mimes].sort(), ["image/jpeg", "image/png", "image/webp"]);
    assert.deepEqual([...MEDIA_RULES.favicon.mimes], ["image/png"]);
    assert.deepEqual([...MEDIA_RULES.cover.mimes].sort(), ["image/jpeg", "image/webp"]);
  });

  test("pesos según la especificación", () => {
    assert.equal(MEDIA_RULES.logo.maxSavedBytes, 150 * 1024);
    assert.equal(MEDIA_RULES.favicon.maxSavedBytes, 50 * 1024);
    assert.equal(MEDIA_RULES.cover.maxSavedBytes, 300 * 1024);
    assert.equal(MEDIA_RULES.cover.maxUploadBytes, 4 * 1024 * 1024);
  });
});

describe("POST /api/store/media/:kind", () => {
  let server;
  let base;
  let uploads;
  let queries;
  let storage;
  let withStorage;

  const fakeAuth = {
    requireRole: async () => ({ storeId: "11111111-2222-3333-4444-555555555555", role: "owner", user: { id: "u1" }, ip: "127.0.0.1" }),
    fail: (res, err) => {
      const status = err instanceof HttpError ? err.status : 500;
      res.writeHead(status, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: { code: err.code ?? "INTERNAL", message: err.message } }));
    },
  };
  const fakePool = { query: async (sql, params) => { queries.push({ sql, params }); return { rows: [] }; } };

  before(async () => {
    uploads = [];
    queries = [];
    storage = {
      upload: async (objectPath, buffer, mime) => {
        uploads.push({ objectPath, size: buffer.length, mime });
        return `http://localhost:8700/storage/v1/object/public/liveshopping/${objectPath}`;
      },
    };
    withStorage = createMediaApi({ auth: fakeAuth, pool: fakePool, storage });
    const noStorage = createMediaApi({ auth: fakeAuth, pool: fakePool, storage: null });
    server = http.createServer((req, res) => {
      const url = new URL(req.url, "http://x");
      const api = url.searchParams.has("nostorage") ? noStorage : withStorage;
      api.handle(req, res, url).then((handled) => {
        if (!handled) {
          res.writeHead(404);
          res.end();
        }
      });
    });
    await new Promise((r) => server.listen(0, "127.0.0.1", r));
    base = `http://127.0.0.1:${server.address().port}`;
  });

  after(() => new Promise((r) => server.close(r)));

  const post = (kind, body, type = "image/png", suffix = "") =>
    fetch(`${base}/api/store/media/${kind}${suffix}`, { method: "POST", headers: { "Content-Type": type }, body });

  test("sube un favicon válido, devuelve la URL y la guarda en la tienda", async () => {
    uploads = [];
    queries = [];
    const res = await post("favicon", png(2048));
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.kind, "favicon");
    assert.match(data.url, /\/storage\/v1\/object\/public\/liveshopping\/11111111-2222-3333-4444-555555555555\/branding\/favicon-.+\.png$/);
    assert.equal(uploads.length, 1);
    assert.equal(uploads[0].mime, "image/png");
    const saved = queries.find((q) => /store_settings/.test(q.sql));
    assert.ok(saved, "debe guardar la URL en store_settings");
    assert.equal(saved.params[1], "faviconUrl");
    assert.equal(saved.params[2], data.url);
  });

  test("rechaza un SVG disfrazado de PNG (formato real, no la etiqueta)", async () => {
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
    const res = await post("logo", svg, "image/png");
    assert.equal(res.status, 415);
    assert.equal((await res.json()).error.code, "UNSUPPORTED_MEDIA");
  });

  test("rechaza JPEG como favicon (solo PNG)", async () => {
    const res = await post("favicon", Buffer.concat([JPG_HEAD, Buffer.alloc(200)]), "image/jpeg");
    assert.equal(res.status, 415);
  });

  test("rechaza la foto si pesa más que el máximo guardado (favicon 50 KB)", async () => {
    const res = await post("favicon", png(60 * 1024));
    assert.equal(res.status, 413);
    const data = await res.json();
    assert.equal(data.error.code, "FILE_TOO_HEAVY");
    assert.match(data.error.message, /50 KB/);
  });

  test("rechaza un archivo que supera el peso de subida (favicon 1 MB)", async () => {
    const res = await post("favicon", png(1024 * 1024 + 10));
    assert.equal(res.status, 413);
    assert.equal((await res.json()).error.code, "FILE_TOO_LARGE");
  });

  test("sin almacenamiento configurado responde 503 claro", async () => {
    const res = await post("logo", png(512), "image/png", "?nostorage=1");
    assert.equal(res.status, 503);
    assert.equal((await res.json()).error.code, "STORAGE_NOT_CONFIGURED");
  });

  test("tipo de imagen desconocido responde 404", async () => {
    const res = await post("banner", png(128));
    assert.equal(res.status, 404);
  });

  test("solo acepta POST", async () => {
    const res = await fetch(`${base}/api/store/media/logo`, { method: "GET" });
    assert.equal(res.status, 405);
  });

  test("un error de Supabase no deja la tienda a medias", async () => {
    const failing = createMediaApi({
      auth: fakeAuth,
      pool: fakePool,
      storage: { upload: async () => { throw new Error("caída"); } },
    });
    const srv = http.createServer((req, res) => failing.handle(req, res, new URL(req.url, "http://x")));
    await new Promise((r) => srv.listen(0, "127.0.0.1", r));
    const port = srv.address().port;
    queries = [];
    const res = await fetch(`http://127.0.0.1:${port}/api/store/media/logo`, { method: "POST", headers: { "Content-Type": "image/png" }, body: png(512) });
    assert.equal(res.status, 502);
    assert.equal(queries.length, 0, "no debe guardar la URL si la subida falló");
    await new Promise((r) => srv.close(r));
  });
});
