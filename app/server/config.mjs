import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { z } from "zod";

// El archivo .env vive en la raíz del repositorio (nunca se sube a GitHub).
const envPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", ".env");
if (existsSync(envPath)) {
  process.loadEnvFile(envPath);
}

// El default también pasa por la conversión: "false" como texto sería verdadero en JavaScript.
const boolean = (def) => z.enum(["true", "false"]).default(def).transform((v) => v === "true");

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  APP_URL: z.string().url().default("http://localhost:5180"),
  API_PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  DEMO_MODE: boolean("true"),
  // Sirve el panel compilado (carpeta dist) desde la misma API. Lo activa la imagen de Docker.
  SERVE_STATIC: boolean("false"),
  // Opcional a propósito: sin base de datos el prototipo sigue funcionando y /api/health avisa con 503.
  DATABASE_URL: z
    .string()
    .url()
    .refine((v) => /^postgres(ql)?:\/\//.test(v), "DATABASE_URL debe empezar con postgresql://")
    .optional(),
  DATABASE_SSL: boolean("false"),
  // Sin AUTH_SECRET el login queda desactivado y las rutas protegidas responden 503 (falla cerrado).
  AUTH_SECRET: z
    .string()
    .min(32, "AUTH_SECRET debe tener al menos 32 caracteres")
    .refine((v) => !v.startsWith("reemplazar"), "AUTH_SECRET sigue con el valor de ejemplo; genera uno aleatorio")
    .optional(),
  SESSION_TTL_HOURS: z.coerce.number().int().min(1).max(720).default(24),
  // Destino al que deben apuntar (CNAME) los dominios propios de las tiendas. Sin él, verificar dominios responde 503.
  // Cifra las claves de IA que pegan las tiendas (AES-256-GCM). Obligatoria para conectar proveedores. Mínimo 32 caracteres.
  // Un valor vacío (Docker lo pasa así cuando no está definido) equivale a no configurado.
  AI_KEYS_SECRET: z.string().min(32, "AI_KEYS_SECRET debe tener al menos 32 caracteres").optional().or(z.literal("").transform(() => undefined)),
  // Almacenamiento de logo, favicon y portada en Supabase (Módulo 3). Sin estas variables la subida responde 503.
  SUPABASE_URL: z.string().url().optional().or(z.literal("").transform(() => undefined)),
  SUPABASE_SERVICE_KEY: z.string().min(20).optional().or(z.literal("").transform(() => undefined)),
  SUPABASE_BUCKET: z.string().regex(/^[a-z0-9-]{3,63}$/).default("liveshopping"),
  SUPABASE_PUBLIC_URL: z.string().url().optional().or(z.literal("").transform(() => undefined)),
  CNAME_TARGET: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^([a-z0-9-]+\.)+[a-z]{2,63}$/, "CNAME_TARGET debe ser un dominio, por ejemplo stores.midominio.com")
    .optional()
    .or(z.literal("").transform(() => undefined)),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  const detalle = parsed.error.issues.map((i) => `- ${i.path.join(".")}: ${i.message}`).join("\n");
  throw new Error(`Configuración inválida en .env:\n${detalle}`);
}

export const config = Object.freeze({
  nodeEnv: parsed.data.NODE_ENV,
  appUrl: parsed.data.APP_URL,
  apiPort: parsed.data.API_PORT,
  demoMode: parsed.data.DEMO_MODE,
  serveStatic: parsed.data.SERVE_STATIC,
  databaseUrl: parsed.data.DATABASE_URL,
  databaseSsl: parsed.data.DATABASE_SSL,
  authSecret: parsed.data.AUTH_SECRET,
  sessionTtlHours: parsed.data.SESSION_TTL_HOURS,
  cnameTarget: parsed.data.CNAME_TARGET,
  aiKeysSecret: parsed.data.AI_KEYS_SECRET,
  supabase: Object.freeze({ url: parsed.data.SUPABASE_URL, serviceKey: parsed.data.SUPABASE_SERVICE_KEY, bucket: parsed.data.SUPABASE_BUCKET, publicUrl: parsed.data.SUPABASE_PUBLIC_URL }),
  // La cookie lleva Secure (y prefijo __Host-) cuando la app corre con HTTPS o en producción.
  secureCookies: parsed.data.NODE_ENV === "production" || parsed.data.APP_URL.startsWith("https://"),
});
