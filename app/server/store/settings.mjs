// Módulo 3 — Configuración de la tienda en base de datos.
// El panel envía un documento por secciones; aquí se valida y se reparte en las tablas del Módulo 1:
//   store_settings (tax_info / contact / socials / switches / commercial), store_policies y store_domains.
// Nunca se guardan claves ni credenciales: solo configuración visible para el comprador o para el equipo.
import { z } from "zod";
import { HttpError } from "../auth/http.mjs";
import { audit } from "../auth/audit.mjs";

export const DEMO_POLICY_TEXT = "Texto de demostración. No tiene validez comercial; edítalo en Configuración → Políticas.";
export const RESET_CONFIRMATION = "RESTABLECER";

/** Título que ve la persona en Configuración → tipo guardado en `store_policies.type`. */
export const POLICY_TYPE_BY_TITLE = Object.freeze({
  "Términos y condiciones": "terms",
  "Política de privacidad": "privacy",
  "Tratamiento de datos personales": "data_treatment",
  "Política de cambios y devoluciones": "returns",
  "Política de envíos": "shipping",
  "Política de garantías": "warranty",
  "Preguntas frecuentes (FAQ)": "faq",
});
const TITLE_BY_TYPE = Object.freeze(Object.fromEntries(Object.entries(POLICY_TYPE_BY_TITLE).map(([t, k]) => [k, t])));
const DEMO_POLICY_TYPES = ["terms", "privacy", "returns", "shipping", "warranty"];

// ------------------------------------------------------------- validación
const text = (max) => z.string().max(max).transform((s) => s.trim());
const handleOrUrl = text(200).refine(
  (v) => v === "" || /^@?[A-Za-z0-9._]{1,60}$/.test(v) || /^https:\/\/[^\s]+$/i.test(v),
  "Usa un usuario (@tienda) o un enlace que empiece con https://",
);
const generalSchema = z
  .object({
    legalName: text(120),
    taxId: text(40).refine((v) => /^[0-9A-Za-z.\-\s]*$/.test(v), "El NIT solo admite números, letras, puntos y guiones"),
    whatsapp: text(24).refine((v) => /^[0-9+()\-\s]*$/.test(v), "El WhatsApp solo admite números, +, espacios y guiones"),
    email: text(254).refine((v) => v === "" || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v), "Correo inválido"),
    customDomain: text(300),
    // Subdominio gratuito: solo se guarda el nombre; la dirección real se activa al desplegar (Módulo 20).
    subdomain: text(40).refine((v) => /^[a-z0-9-]*$/.test(v), "El subdominio solo admite minúsculas, números y guiones"),
    instagram: handleOrUrl,
    tiktok: handleOrUrl,
    facebook: handleOrUrl,
    youtube: handleOrUrl,
  })
  .partial()
  .strict();

const prefValue = z.union([z.string().max(1000), z.number().finite(), z.boolean(), z.array(z.string().max(100)).max(100)]);
const liveSchema = z.record(z.string().regex(/^[A-Za-z][A-Za-z0-9_]{0,59}$/), prefValue).refine((o) => Object.keys(o).length <= 80, "Demasiadas preferencias");

const paymentsSchema = z
  .object({
    enabled: z.record(z.string().regex(/^[a-z_]{1,30}$/), z.boolean()),
    instructions: z.record(z.string().regex(/^[a-z_]{1,30}$/), z.string().max(500)),
  })
  .strict();
const checkoutSchema = z.object({ flow: z.enum(["bold", "whatsapp", "lety"]), letyUrl: z.string().trim().max(500) }).partial().strict();

// Ofertas y cupones. Son configuración de dinero: el servidor los necesita para cobrar un pedido
// exactamente lo que la sala le mostró al comprador (Módulo 14). Antes vivían solo en el navegador.
const money = z.number({ message: "Debe ser un número" }).int("Debe ser un número entero de pesos").min(0, "No puede ser negativo").max(100_000_000, "Es demasiado alto");
const offerSchema = z
  .object({
    id: z.string().trim().min(1).max(40).regex(/^[A-Za-z0-9_-]+$/, "El identificador de la oferta solo admite letras, números, guion y guion bajo"),
    type: z.enum(["Upsell", "Order bump", "Bundle", "Poscompra"]).optional(),
    name: text(120),
    priceCOP: money,
    productId: z.string().trim().max(80).optional(),
    // Solo en mejoras (Upsell): la prenda base que el comprador cambia por `productId`.
    fromProductId: z.string().trim().max(80).optional(),
    bundleProductIds: z.array(z.string().trim().min(1).max(80)).max(12).optional(),
    discountPct: z.number().int().min(0).max(90).optional(),
    compareAtCOP: money.optional(),
    active: z.boolean(),
  })
  .strict();
const offersSchema = z.array(offerSchema).max(40, "Demasiadas ofertas").superRefine((list, ctx) => {
  const ids = list.map((o) => o.id);
  if (new Set(ids).size !== ids.length) ctx.addIssue({ code: "custom", message: "Hay ofertas con el mismo identificador" });
});
/** Cupones de la tienda: código → porcentaje, o importe fijo en pesos. */
const couponSchema = z
  .object({
    code: z.string().trim().min(2).max(40).regex(/^[A-Z0-9_-]+$/, "El código solo admite mayúsculas, números, guion y guion bajo"),
    kind: z.enum(["percent", "fixed"]),
    value: z.number().int().min(1, "El valor del cupón debe ser mayor que cero").max(100_000_000),
    active: z.boolean().default(true),
  })
  .strict()
  .superRefine((c, ctx) => {
    if (c.kind === "percent" && c.value > 90) ctx.addIssue({ code: "custom", path: ["value"], message: "Un cupón por porcentaje no puede pasar del 90%" });
  });
const couponsSchema = z.array(couponSchema).max(50, "Demasiados cupones").superRefine((list, ctx) => {
  const codes = list.map((c) => c.code);
  if (new Set(codes).size !== codes.length) ctx.addIssue({ code: "custom", message: "Hay cupones con el mismo código" });
});
const idOrEmpty = (re) => z.string().trim().max(40).refine((v) => v === "" || re.test(v), "ID con formato inválido");
const trackingSchema = z
  .object({
    ga4Id: idOrEmpty(/^G-[A-Z0-9]{4,14}$/),
    metaPixelId: idOrEmpty(/^\d{8,20}$/),
    tiktokPixelId: idOrEmpty(/^[A-Z0-9]{8,32}$/i),
    clarityId: idOrEmpty(/^[a-z0-9]{8,12}$/i),
  })
  .partial()
  .strict();
const policiesSchema = z.record(z.string(), z.string().max(20_000)).superRefine((o, ctx) => {
  for (const title of Object.keys(o)) {
    if (!(title in POLICY_TYPE_BY_TITLE)) ctx.addIssue({ code: "custom", message: `Política desconocida: ${title.slice(0, 60)}` });
  }
});

export const settingsPatchSchema = z
  .object({
    general: generalSchema,
    live: liveSchema,
    payments: paymentsSchema,
    checkout: checkoutSchema,
    offers: offersSchema,
    coupons: couponsSchema,
    tracking: trackingSchema,
    policies: policiesSchema,
  })
  .partial()
  .strict();

/** Normaliza lo que la persona escribió como dominio: sin esquema, sin ruta, en minúsculas. */
export function normalizeDomain(raw) {
  return String(raw ?? "")
    .trim()
    .toLowerCase()
    .replace(/^[a-z]+:\/\//, "")
    .replace(/[/?#].*$/, "")
    .replace(/\.$/, "");
}
const DOMAIN_RE = /^(?=.{3,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
export const isValidDomain = (d) => DOMAIN_RE.test(d) && !d.endsWith(".localhost") && !d.endsWith(".local");

function validationError(zerr) {
  const first = zerr.issues[0];
  const where = first.path.join(".");
  return new HttpError(400, "VALIDATION_ERROR", `${where ? where + ": " : ""}${first.message}`);
}

// ---------------------------------------------------------------- lectura
async function readDocument(db, storeId) {
  const [{ rows: settingsRows }, { rows: policyRows }, { rows: domainRows }] = await Promise.all([
    db.query("SELECT tax_info_json, contact_json, socials_json, switches_json, commercial_json, branding_json, updated_at FROM store_settings WHERE store_id = $1", [storeId]),
    db.query("SELECT type, content_md FROM store_policies WHERE store_id = $1", [storeId]),
    db.query("SELECT domain, verified, ssl_status FROM store_domains WHERE store_id = $1 AND type = 'custom'", [storeId]),
  ]);
  const s = settingsRows[0];
  const commercial = s?.commercial_json ?? {};
  const domain = domainRows[0] ?? null;
  const policies = {};
  for (const p of policyRows) if (TITLE_BY_TYPE[p.type]) policies[TITLE_BY_TYPE[p.type]] = p.content_md;
  return {
    hasData: commercial._v === 1,
    updatedAt: s?.updated_at ?? null,
    settings: {
      general: {
        legalName: s?.tax_info_json?.legalName ?? "",
        taxId: s?.tax_info_json?.taxId ?? "",
        whatsapp: s?.contact_json?.whatsapp ?? "",
        email: s?.contact_json?.email ?? "",
        customDomain: domain?.domain ?? "",
        subdomain: s?.branding_json?.subdomain ?? "",
        instagram: s?.socials_json?.instagram ?? "",
        tiktok: s?.socials_json?.tiktok ?? "",
        facebook: s?.socials_json?.facebook ?? "",
        youtube: s?.socials_json?.youtube ?? "",
      },
      live: s?.switches_json ?? {},
      payments: commercial.payments ?? { enabled: {}, instructions: {} },
      checkout: { flow: commercial.checkout?.flow ?? "bold", letyUrl: commercial.checkout?.letyUrl ?? "" },
      offers: Array.isArray(commercial.offers) ? commercial.offers : [],
      coupons: Array.isArray(commercial.coupons) ? commercial.coupons : [],
      tracking: { ga4Id: "", metaPixelId: "", tiktokPixelId: "", clarityId: "", ...(commercial.tracking ?? {}) },
      policies,
    },
    domain: domain ? { domain: domain.domain, verified: domain.verified, sslStatus: domain.ssl_status } : null,
  };
}

export async function getSettings(db, ctx, { cnameTarget }) {
  const doc = await readDocument(db, ctx.storeId);
  return { ...doc, cnameTarget: cnameTarget ?? null };
}

/** Subconjunto seguro para la sala pública: sin NIT, razón social ni correo. */
export async function getPublicSettings(db, slug, { cacheSeconds = 30 } = {}) {
  if (!/^[a-z0-9][a-z0-9-]{1,62}$/.test(slug)) throw new HttpError(404, "STORE_NOT_FOUND", "Tienda no encontrada.");
  const { rows } = await db.query("SELECT id, slug, name, currency, default_lang FROM stores WHERE slug = $1", [slug]);
  const store = rows[0];
  if (!store) throw new HttpError(404, "STORE_NOT_FOUND", "Tienda no encontrada.");
  const { settings, hasData } = await readDocument(db, store.id);
  const { rows: brandRows } = await db.query("SELECT branding_json FROM store_settings WHERE store_id = $1", [store.id]);
  const brand = brandRows[0]?.branding_json ?? {};
  const imageUrl = (v) => (typeof v === "string" && /^https?:\/\//.test(v) ? v : null);
  return {
    cacheSeconds,
    body: {
      store: { slug: store.slug, name: store.name, currency: store.currency, lang: store.default_lang },
      hasData,
      contact: { whatsapp: settings.general.whatsapp },
      live: settings.live,
      payments: settings.payments,
      checkout: settings.checkout,
      offers: settings.offers,
      // La sala no necesita la lista de cupones: se validan en el servidor al crear el pedido.
      tracking: settings.tracking,
      policies: settings.policies,
      branding: { logoUrl: imageUrl(brand.logoUrl), faviconUrl: imageUrl(brand.faviconUrl), coverUrl: imageUrl(brand.coverUrl) },
    },
  };
}

// --------------------------------------------------------------- escritura
export async function putSettings(pool, ctx, body) {
  const parsed = settingsPatchSchema.safeParse(body?.settings);
  if (!parsed.success) throw validationError(parsed.error);
  const patch = parsed.data;
  if (Object.keys(patch).length === 0) throw new HttpError(400, "VALIDATION_ERROR", "No hay secciones para guardar.");

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("INSERT INTO store_settings (store_id) VALUES ($1) ON CONFLICT (store_id) DO NOTHING", [ctx.storeId]);
    // Bloquea la fila: dos personas guardando a la vez se aplican una después de otra, sin mezclar a medias.
    const { rows } = await client.query("SELECT commercial_json FROM store_settings WHERE store_id = $1 FOR UPDATE", [ctx.storeId]);
    const commercial = { ...(rows[0].commercial_json ?? {}), _v: 1 };

    const sets = [];
    const params = [ctx.storeId];
    const add = (column, value) => {
      params.push(JSON.stringify(value));
      sets.push(`${column} = $${params.length}::jsonb`);
    };

    if (patch.general) {
      const g = patch.general;
      const pick = (keys) => Object.fromEntries(keys.filter((k) => k in g).map((k) => [k, g[k]]));
      const tax = pick(["legalName", "taxId"]);
      const contact = pick(["whatsapp", "email"]);
      const socials = pick(["instagram", "tiktok", "facebook", "youtube"]);
      const branding = pick(["subdomain"]);
      if (Object.keys(tax).length) sets.push(`tax_info_json = COALESCE(tax_info_json, '{}'::jsonb) || $${params.push(JSON.stringify(tax))}::jsonb`);
      if (Object.keys(contact).length) sets.push(`contact_json = COALESCE(contact_json, '{}'::jsonb) || $${params.push(JSON.stringify(contact))}::jsonb`);
      if (Object.keys(branding).length) sets.push(`branding_json = COALESCE(branding_json, '{}'::jsonb) || $${params.push(JSON.stringify(branding))}::jsonb`);
      if (Object.keys(socials).length) sets.push(`socials_json = COALESCE(socials_json, '{}'::jsonb) || $${params.push(JSON.stringify(socials))}::jsonb`);
      if ("customDomain" in g) await saveCustomDomain(client, ctx.storeId, g.customDomain);
    }
    if (patch.live) add("switches_json", patch.live); // las preferencias del en vivo se reemplazan completas
    if (patch.payments) commercial.payments = patch.payments;
    if (patch.checkout) commercial.checkout = { ...(commercial.checkout ?? {}), ...patch.checkout };
    // Ofertas y cupones se reemplazan completos: son listas, no campos sueltos.
    if (patch.offers) commercial.offers = patch.offers;
    if (patch.coupons) commercial.coupons = patch.coupons;
    if (patch.tracking) commercial.tracking = { ...(commercial.tracking ?? {}), ...patch.tracking };
    add("commercial_json", commercial);
    await client.query(`UPDATE store_settings SET ${sets.join(", ")} WHERE store_id = $1`, params);

    if (patch.policies) {
      for (const [title, content] of Object.entries(patch.policies)) {
        await client.query(
          `INSERT INTO store_policies (store_id, type, content_md) VALUES ($1, $2, $3)
           ON CONFLICT (store_id, type) DO UPDATE SET content_md = EXCLUDED.content_md`,
          [ctx.storeId, POLICY_TYPE_BY_TITLE[title], content],
        );
      }
    }
    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
  await audit(pool, { storeId: ctx.storeId, userId: ctx.user.id, action: "store.settings_updated", entityType: "store_settings", entityId: ctx.storeId, payload: { sections: Object.keys(patch) }, ip: ctx.ip });
}

async function saveCustomDomain(client, storeId, raw) {
  const domain = normalizeDomain(raw);
  if (domain === "") {
    await client.query("DELETE FROM store_domains WHERE store_id = $1 AND type = 'custom'", [storeId]);
    return;
  }
  if (!isValidDomain(domain)) throw new HttpError(400, "VALIDATION_ERROR", "general.customDomain: escribe un dominio válido, por ejemplo tienda.tudominio.com");
  const current = await client.query("SELECT domain FROM store_domains WHERE store_id = $1 AND type = 'custom'", [storeId]);
  if (current.rows[0]?.domain === domain) return; // sin cambios: conserva la verificación
  // Savepoint: un dominio repetido (23505) no debe abortar toda la transacción sin poder responder con claridad.
  await client.query("SAVEPOINT domain_change");
  try {
    await client.query("DELETE FROM store_domains WHERE store_id = $1 AND type = 'custom'", [storeId]);
    await client.query("INSERT INTO store_domains (store_id, domain, type, verified, ssl_status) VALUES ($1, $2, 'custom', false, 'none')", [storeId, domain]);
  } catch (err) {
    if (err.code === "23505") {
      await client.query("ROLLBACK TO SAVEPOINT domain_change");
      throw new HttpError(409, "DOMAIN_TAKEN", "Ese dominio ya está en uso por otra tienda.");
    }
    throw err;
  }
}

// ------------------------------------------------------- verificación DNS
/**
 * Comprueba que el dominio propio apunte (CNAME) al destino de la plataforma.
 * `resolveCname` se inyecta para poder probarlo sin red.
 */
export async function verifyDomain(pool, ctx, { cnameTarget, resolveCname }) {
  if (!cnameTarget) {
    throw new HttpError(503, "CNAME_NOT_CONFIGURED", "El servidor aún no tiene definido el destino CNAME (variable CNAME_TARGET).");
  }
  const { rows } = await pool.query("SELECT domain FROM store_domains WHERE store_id = $1 AND type = 'custom'", [ctx.storeId]);
  if (!rows[0]) throw new HttpError(400, "NO_DOMAIN", "Primero guarda un dominio propio en Configuración → Dominio.");
  const domain = rows[0].domain;
  let found = [];
  try {
    found = (await resolveCname(domain)).map((h) => String(h).toLowerCase().replace(/\.$/, ""));
  } catch (err) {
    if (!["ENODATA", "ENOTFOUND", "ENOENT", "ESERVFAIL", "ETIMEOUT", "ETIMEDOUT", "EAI_AGAIN"].includes(err.code)) throw err;
  }
  const verified = found.includes(cnameTarget.toLowerCase().replace(/\.$/, ""));
  await pool.query("UPDATE store_domains SET verified = $2 WHERE store_id = $1 AND type = 'custom'", [ctx.storeId, verified]);
  await audit(pool, { storeId: ctx.storeId, userId: ctx.user.id, action: "store.domain_verified", entityType: "store_domains", entityId: domain, payload: { verified }, ip: ctx.ip });
  return { domain, verified, expected: cnameTarget, found };
}

// ------------------------------------------------------- restablecer demo
export async function resetDemo(pool, ctx, body) {
  if (body?.confirm !== RESET_CONFIRMATION) {
    throw new HttpError(400, "CONFIRMATION_REQUIRED", `Para restablecer escribe confirm: "${RESET_CONFIRMATION}".`);
  }
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    // Solo una tienda marcada como demo; nunca una tienda real aunque comparta el nombre.
    const { rows } = await client.query("SELECT is_demo FROM stores WHERE id = $1 FOR UPDATE", [ctx.storeId]);
    if (!rows[0]?.is_demo) throw new HttpError(403, "DEMO_ONLY", "Solo se puede restablecer una tienda de demostración.");
    await client.query(
      `UPDATE store_settings SET tax_info_json = '{}'::jsonb, contact_json = '{}'::jsonb, socials_json = '{}'::jsonb,
              switches_json = '{}'::jsonb, commercial_json = '{}'::jsonb,
              branding_json = COALESCE(branding_json, '{}'::jsonb) - 'subdomain' WHERE store_id = $1`,
      [ctx.storeId],
    );
    await client.query("DELETE FROM store_domains WHERE store_id = $1 AND type = 'custom'", [ctx.storeId]);
    await client.query("DELETE FROM store_policies WHERE store_id = $1", [ctx.storeId]);
    for (const type of DEMO_POLICY_TYPES) {
      await client.query("INSERT INTO store_policies (store_id, type, content_md) VALUES ($1, $2, $3)", [ctx.storeId, type, DEMO_POLICY_TEXT]);
    }
    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
  await audit(pool, { storeId: ctx.storeId, userId: ctx.user.id, action: "store.demo_reset", entityType: "stores", entityId: ctx.storeId, ip: ctx.ip });
}
