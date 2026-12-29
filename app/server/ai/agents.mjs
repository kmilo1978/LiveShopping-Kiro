import { z } from "zod";
import { PROVIDER_IDS } from "./providers.mjs";

/** Tipos de tarea que ya generan texto con un modelo (el resto usa plantillas o reglas). */
export const MODEL_KINDS = Object.freeze(["policies", "sales"]);
// Nombres de modelo válidos. El primer carácter admite `~` porque OpenRouter lo usa en sus alias
// «latest» (por ejemplo `~openai/gpt-astra-latest`), que antes se rechazaban al guardar.
export const MODEL_RE = /^[A-Za-z0-9~][A-Za-z0-9._\/:\-]{0,99}$/;
export const MAX_TOKEN_LIMIT = 1_000_000_000;

/**
 * Catálogo de agentes. Cada tarea (`kind`) pertenece a un solo agente.
 * Un agente solo se puede configurar (modelo, interruptor y límites) cuando alguna de sus tareas usa un modelo;
 * los demás se muestran con el motivo, para no ofrecer controles que no hacen nada.
 */
export const AGENTS = Object.freeze({
  productor: {
    label: "Agente productor",
    description: "Guiones comerciales, teleprompter y planificación de transmisiones.",
    tools: ["Políticas de la tienda (redacción con modelo)", "Teleprompter (por reglas)"],
    kinds: ["policies", "teleprompter"],
    pendingReason: "",
  },
  vendedor: {
    label: "Agente vendedor",
    description: "Atención de compradores, objeciones y conversión comercial.",
    tools: ["Paquete del agente de ventas para Lety (redacción con modelo)"],
    kinds: ["sales"],
    pendingReason: "",
  },
  optimizacion: {
    label: "Agente de optimización comercial",
    description: "Recomendaciones de ofertas, upselling y optimización del embudo.",
    tools: [],
    kinds: [],
    pendingReason: "Necesita la analítica por producto guardada en el servidor (Módulo 17).",
  },
  editor: {
    label: "Agente editor",
    description: "Detección de segmentos, clips, subtítulos y vinculación de productos.",
    tools: [],
    kinds: [],
    pendingReason: "Necesita el generador de clips (Módulo C), que aún no existe.",
  },
  analista: {
    label: "Agente analista",
    description: "Análisis de resultados y recomendaciones sustentadas en datos.",
    tools: ["Revisar informes (por reglas, sin modelo todavía)"],
    kinds: ["report"],
    pendingReason: "Hoy revisa las cifras con reglas fijas. Usará un modelo cuando los datos vengan del servidor.",
  },
  seguimiento: {
    label: "Agente de seguimiento",
    description: "Recuperación de carritos y continuidad comercial por WhatsApp.",
    tools: [],
    kinds: [],
    pendingReason: "Necesita la integración con Lety.ai (Módulo 7), pendiente de decisión.",
  },
});
export const AGENT_IDS = Object.freeze(Object.keys(AGENTS));

/** Qué agente atiende cada tipo de tarea. */
export const AGENT_BY_KIND = Object.freeze(
  Object.fromEntries(Object.entries(AGENTS).flatMap(([id, a]) => a.kinds.map((k) => [k, id]))),
);

/** Un agente es configurable si alguna de sus tareas usa un modelo. */
export const isConfigurable = (agentId) => AGENTS[agentId]?.kinds.some((k) => MODEL_KINDS.includes(k)) ?? false;

const limit = z.number({ error: "El límite debe ser un número" }).int("El límite debe ser un número entero").min(1, "El límite debe ser mayor que 0").max(MAX_TOKEN_LIMIT, "El límite es demasiado grande").nullable();

export const agentSchema = z
  .object({
    enabled: z.boolean().optional(),
    provider: z.enum(PROVIDER_IDS, { error: "Proveedor desconocido" }).nullable().optional(),
    model: z
      .string()
      .trim()
      .max(100)
      .refine((v) => v === "" || MODEL_RE.test(v), "El nombre del modelo solo admite letras, números, punto, guion, barra y dos puntos")
      .nullable()
      .optional(),
    dailyTokenLimit: limit.optional(),
    monthlyTokenLimit: limit.optional(),
  })
  .strict();

/**
 * Combina la configuración guardada con los cambios recibidos (undefined = no cambia; null o "" = quitar)
 * y comprueba las reglas entre campos. Lanza Error con un mensaje claro para el usuario.
 */
export function mergeAgentConfig(current, changes) {
  const base = {
    enabled: current?.enabled ?? true,
    provider: current?.provider ?? null,
    model: current?.model ?? null,
    dailyTokenLimit: current?.daily_token_limit ?? null,
    monthlyTokenLimit: current?.monthly_token_limit ?? null,
  };
  const next = { ...base };
  if (changes.enabled !== undefined) next.enabled = changes.enabled;
  if (changes.provider !== undefined) next.provider = changes.provider;
  if (changes.model !== undefined) next.model = changes.model === "" ? null : changes.model;
  if (changes.dailyTokenLimit !== undefined) next.dailyTokenLimit = changes.dailyTokenLimit;
  if (changes.monthlyTokenLimit !== undefined) next.monthlyTokenLimit = changes.monthlyTokenLimit;
  // Un modelo solo tiene sentido con su proveedor. Si se quita el proveedor (sin dar un modelo nuevo), el modelo se quita también;
  // si llega un modelo sin proveedor, se rechaza en lugar de descartarlo en silencio.
  if (changes.provider !== undefined && changes.provider !== base.provider && changes.model === undefined) next.model = null;
  if (next.model !== null && next.provider === null) throw new Error("Elige primero el proveedor de ese modelo.");
  if (next.dailyTokenLimit !== null && next.monthlyTokenLimit !== null && next.dailyTokenLimit > next.monthlyTokenLimit) {
    throw new Error("El límite diario no puede ser mayor que el mensual.");
  }
  return next;
}
