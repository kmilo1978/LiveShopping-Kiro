// Validación de lo que el navegador envía al crear un pedido (Módulo 14, primera parte).
//
// Regla de oro: aquí NO se acepta ninguna cifra de dinero. El navegador dice qué productos,
// qué talla y cuántas unidades; los precios, el descuento, el envío y el total los calcula
// el servidor desde la base de datos (`service.mjs`). Así nadie puede pagar lo que él mismo
// se puso de precio editando la página.
import { z } from "zod";

/** Los 33 departamentos de Colombia (32 + Bogotá D.C.), igual que la lista de la sala. */
export const DEPARTMENTS = Object.freeze([
  "Amazonas", "Antioquia", "Arauca", "Atlántico", "Bogotá D.C.", "Bolívar", "Boyacá", "Caldas",
  "Caquetá", "Casanare", "Cauca", "Cesar", "Chocó", "Córdoba", "Cundinamarca", "Guainía",
  "Guaviare", "Huila", "La Guajira", "Magdalena", "Meta", "Nariño", "Norte de Santander",
  "Putumayo", "Quindío", "Risaralda", "San Andrés y Providencia", "Santander", "Sucre",
  "Tolima", "Valle del Cauca", "Vaupés", "Vichada",
]);

export const DELIVERY_METHODS = Object.freeze(["envio", "recogida"]);
export const PAYMENT_STATUSES = Object.freeze(["Pendiente", "Aprobado", "Rechazado"]);
export const PICKUP_STATUSES = Object.freeze(["Por entregar", "Entregado", "Cancelado"]);
/** Cuántas líneas distintas admite un pedido. */
export const MAX_ITEMS = 20;
/** Unidades por línea. */
export const MAX_QTY = 20;

const trimmed = (max) => z.string().max(max).transform((s) => s.trim());
const optionalText = (max) =>
  trimmed(max)
    .optional()
    .transform((v) => (v ? v : null));

export const orderItemSchema = z
  .object({
    productId: z.string().trim().min(1, "Cada línea necesita el producto").max(80).regex(/^[A-Za-z0-9_-]+$/, "Identificador de producto no válido"),
    size: z.string().trim().min(1, "Elige una talla").max(20),
    color: optionalText(30),
    /**
     * Si la línea es una mejora (upsell), la prenda base que el comprador cambia. El servidor
     * valida que exista una oferta de mejora activa de esa base a este producto y cobra la base
     * más el pago adicional que configuró la tienda.
     */
    upgradeFrom: z
      .string()
      .trim()
      .min(1)
      .max(80)
      .regex(/^[A-Za-z0-9_-]+$/, "Identificador de producto no válido")
      .optional(),
    qty: z
      .number({ message: "Las unidades deben ser un número" })
      .int("Las unidades deben ser un número entero")
      .min(1, "Cada línea necesita al menos 1 unidad")
      .max(MAX_QTY, `Máximo ${MAX_QTY} unidades por línea`)
      .default(1),
  })
  .strict();

export const newOrderSchema = z
  .object({
    /** Identificador del intento, generado por el navegador. Repetirlo no crea un segundo pedido. */
    clientRef: z.string().trim().uuid("clientRef debe ser un UUID"),
    items: z.array(orderItemSchema).min(1, "El carrito está vacío").max(MAX_ITEMS, `Máximo ${MAX_ITEMS} productos por pedido`),
    couponCode: optionalText(40),
    deliveryMethod: z.enum(DELIVERY_METHODS, { error: "La entrega debe ser envio o recogida" }).default("envio"),

    buyerName: z.string().trim().min(1, "Escribe el nombre de quien recibe").max(80),
    buyerPhone: z
      .string()
      .trim()
      .min(7, "Escribe un teléfono de contacto")
      .max(24)
      .regex(/^[0-9+()\-\s]+$/, "El teléfono solo admite números, +, espacios y guiones"),
    buyerEmail: trimmed(254)
      .optional()
      .transform((v) => (v ? v : null))
      .refine((v) => v === null || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v), "El correo no es válido"),

    dept: z
      .string()
      .trim()
      .max(40)
      .optional()
      .transform((v) => (v ? v : null))
      .refine((v) => v === null || DEPARTMENTS.includes(v), "Elige un departamento de la lista"),
    // El municipio se valida como texto: la lista completa (más de 1.100) vive hoy solo en la sala.
    city: optionalText(60),
    address: optionalText(160),
    addressExtra: optionalText(60),
    neighborhood: optionalText(60),
    notes: optionalText(300),

    broadcast: optionalText(80),
    utm: optionalText(60),
    sessionId: z
      .string()
      .trim()
      .max(80)
      .optional()
      .transform((v) => (v ? v : null))
      .refine((v) => v === null || /^[A-Za-z0-9._-]{8,80}$/.test(v), "sessionId no es válido"),

    /** Autorización de tratamiento de datos (Ley 1581 de 2012). Sin ella no hay pedido. */
    consent: z
      .object({
        accepted: z.literal(true, { error: "Hay que autorizar el tratamiento de datos para continuar" }),
        version: z.string().trim().min(1, "Falta la versión de la autorización").max(40),
        text: z.string().trim().min(20, "Falta el texto de la autorización").max(2000),
      })
      .strict(),
  })
  .strict()
  .superRefine((o, ctx) => {
    if (o.deliveryMethod === "envio") {
      if (!o.dept) ctx.addIssue({ code: "custom", path: ["dept"], message: "Elige el departamento para el envío" });
      if (!o.city) ctx.addIssue({ code: "custom", path: ["city"], message: "Elige la ciudad o municipio para el envío" });
      if (!o.address) ctx.addIssue({ code: "custom", path: ["address"], message: "Escribe la dirección de entrega" });
    }
    const seen = new Set();
    for (const [i, it] of o.items.entries()) {
      const key = `${it.productId}|${it.size.toLowerCase()}|${(it.color ?? "").toLowerCase()}|${it.upgradeFrom ?? ""}`;
      if (seen.has(key)) ctx.addIssue({ code: "custom", path: ["items", i], message: "El mismo producto, talla y color aparece dos veces" });
      seen.add(key);
    }
  });

/** Cambio de estado desde el panel. */
export const orderStatusSchema = z
  .object({
    paymentStatus: z.enum(PAYMENT_STATUSES).optional(),
    pickupStatus: z.enum(PICKUP_STATUSES).optional(),
  })
  .strict()
  .refine((o) => o.paymentStatus !== undefined || o.pickupStatus !== undefined, "Indica el estado de pago o el de entrega");

/** Mensaje claro del primer error, con el campo. */
export function firstIssue(zerr) {
  const i = zerr.issues[0];
  const where = i.path.join(".");
  return `${where ? where + ": " : ""}${i.message}`;
}
