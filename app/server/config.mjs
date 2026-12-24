import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { z } from "zod";

// El archivo .env vive en la raíz del repositorio (nunca se sube a GitHub).
const envPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", ".env");
if (existsSync(envPath)) {
  process.loadEnvFile(envPath);
}

const boolean = z.enum(["true", "false"]).transform((v) => v === "true");

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  APP_URL: z.string().url().default("http://localhost:5180"),
  API_PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  DEMO_MODE: boolean.default("true"),
  // Opcional a propósito: sin base de datos el prototipo sigue funcionando y /api/health avisa con 503.
  DATABASE_URL: z
    .string()
    .url()
    .refine((v) => /^postgres(ql)?:\/\//.test(v), "DATABASE_URL debe empezar con postgresql://")
    .optional(),
  DATABASE_SSL: boolean.default("false"),
  // Sin AUTH_SECRET el login queda desactivado y las rutas protegidas responden 503 (falla cerrado).
  AUTH_SECRET: z
    .string()
    .min(32, "AUTH_SECRET debe tener al menos 32 caracteres")
    .refine((v) => !v.startsWith("reemplazar"), "AUTH_SECRET sigue con el valor de ejemplo; genera uno aleatorio")
    .optional(),
  SESSION_TTL_HOURS: z.coerce.number().int().min(1).max(720).default(24),
  // Destino al que deben apuntar (CNAME) los dominios propios de las tiendas. Sin él, verificar dominios responde 503.
  // Agentes IA (opcionales). La clave solo vive en el servidor. Sin ellas, los agentes usan plantillas.
  AI_API_KEY: z.string().trim().min(20).optional().or(z.literal("").transform(() => undefined)),
  AI_MODEL: z.string().trim().min(3).max(100).optional().or(z.literal("").transform(() => undefined)),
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
  databaseUrl: parsed.data.DATABASE_URL,
  databaseSsl: parsed.data.DATABASE_SSL,
  authSecret: parsed.data.AUTH_SECRET,
  sessionTtlHours: parsed.data.SESSION_TTL_HOURS,
  cnameTarget: parsed.data.CNAME_TARGET,
  aiApiKey: parsed.data.AI_API_KEY,
  aiModel: parsed.data.AI_MODEL,
  // La cookie lleva Secure (y prefijo __Host-) cuando la app corre con HTTPS o en producción.
  secureCookies: parsed.data.NODE_ENV === "production" || parsed.data.APP_URL.startsWith("https://"),
});
