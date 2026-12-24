// Configuración de la tienda que la sala pública necesita leer (pagos, envíos, políticas, cierre de pedido).
// Hoy se guarda en este navegador; en el Módulo 3 pasa a la base de datos sin cambiar estas funciones.
// Las claves y credenciales NUNCA se guardan aquí: se guardarán cifradas en el servidor (Módulo 13).

// ---------------------------------------------------------------- Métodos de pago
export interface PaymentMethodDef {
  /** Identificador en Configuración → Pagos. */
  id: string;
  label: string;
  /** Identificador en el paso 3 de la sala. */
  roomId: "card" | "pse" | "bank_transfer" | "key" | "nequi" | "daviplata" | "addi_demo" | "cod";
  /** Descripción corta que ve el comprador. */
  desc: string;
}

export const PAYMENT_METHODS: PaymentMethodDef[] = [
  { id: "tarjeta", label: "Tarjetas débito y crédito", roomId: "card", desc: "Tarjeta ficticia •••• 4242" },
  { id: "pse", label: "PSE", roomId: "pse", desc: "Débito desde tu banco · Simulado" },
  { id: "transferencia", label: "Transferencia bancaria", roomId: "bank_transfer", desc: "Banco Demo A / B · Sin banca real" },
  { id: "llave", label: "Llaves de pago / Bre-B", roomId: "key", desc: "DEMO-TIENDA · Copia para prueba" },
  { id: "nequi", label: "Nequi", roomId: "nequi", desc: "Pago desde la app · Simulado" },
  { id: "daviplata", label: "Daviplata", roomId: "daviplata", desc: "Pago desde la app · Simulado" },
  { id: "addi", label: "Addi", roomId: "addi_demo", desc: "Compra ahora y paga en cuotas · Simulado" },
  { id: "contraentrega", label: "Contraentrega", roomId: "cod", desc: "Pagas al recibir tu pedido" },
];

export interface PaymentsConfig {
  /** Método de Configuración → activo. */
  enabled: Record<string, boolean>;
  /** Texto opcional que ve el comprador al elegir el método. */
  instructions: Record<string, string>;
}

export const PAYMENTS_KEY = "mi_tienda_payments_v1";

export const DEFAULT_PAYMENTS: PaymentsConfig = {
  enabled: { tarjeta: true, pse: true, transferencia: true, llave: true, nequi: true, daviplata: false, addi: true, contraentrega: false },
  instructions: {},
};

export function loadPayments(): PaymentsConfig {
  try {
    const raw = JSON.parse(localStorage.getItem(PAYMENTS_KEY) || "null");
    if (raw && typeof raw === "object") {
      return {
        enabled: { ...DEFAULT_PAYMENTS.enabled, ...(raw.enabled ?? {}) },
        instructions: { ...(raw.instructions ?? {}) },
      };
    }
  } catch {
    /* usa los valores por defecto */
  }
  return DEFAULT_PAYMENTS;
}

export function savePayments(value: PaymentsConfig): void {
  try {
    localStorage.setItem(PAYMENTS_KEY, JSON.stringify(value));
  } catch {
    /* sin espacio o modo privado */
  }
}

// ---------------------------------------------------------------- Envíos
export interface ShippingConfig {
  coverage: string;
  baseCOP: number;
  freeFromCOP: number;
  eta: string;
  pickupHours: string;
  carriers: string;
  digitalDelivery: boolean;
}

const money = (value: unknown): number => Math.max(0, Math.round(Number(value) || 0));

/** Lee los datos de envío de las preferencias del en vivo (mi_tienda_live_prefs_v1). */
export function shippingFromPrefs(prefs: Record<string, unknown> | null | undefined): ShippingConfig {
  const p = prefs ?? {};
  return {
    coverage: String(p.shippingCoverage ?? "").trim(),
    baseCOP: money(p.shippingBaseCOP),
    freeFromCOP: money(p.freeShippingFromCOP),
    eta: String(p.shippingEta ?? "").trim(),
    pickupHours: String(p.pickupHours ?? "").trim(),
    carriers: String(p.shippingCarriers ?? "").trim(),
    digitalDelivery: Boolean(p.digitalDelivery),
  };
}

/** Costo de envío del pedido. Cero si recoge en tienda, si el carrito está vacío o si supera el mínimo de envío gratis. */
export function shippingCost(config: ShippingConfig, opts: { pickup: boolean; payableBeforeShipping: number }): number {
  if (opts.pickup || opts.payableBeforeShipping <= 0) return 0;
  if (config.freeFromCOP > 0 && opts.payableBeforeShipping >= config.freeFromCOP) return 0;
  return config.baseCOP;
}

// ---------------------------------------------------------------- Políticas
export const POLICY_TITLES = [
  "Términos y condiciones",
  "Política de privacidad",
  "Tratamiento de datos personales",
  "Política de cambios y devoluciones",
  "Política de envíos",
  "Política de garantías",
  "Preguntas frecuentes (FAQ)",
] as const;

export const POLICIES_KEY = "mi_tienda_policies_v1";

export function loadPolicies(): Record<string, string> {
  try {
    const raw = JSON.parse(localStorage.getItem(POLICIES_KEY) || "null");
    if (raw && typeof raw === "object" && !Array.isArray(raw)) return raw as Record<string, string>;
  } catch {
    /* sin políticas */
  }
  return {};
}

export function savePolicies(value: Record<string, string>): void {
  try {
    localStorage.setItem(POLICIES_KEY, JSON.stringify(value));
  } catch {
    /* sin espacio o modo privado */
  }
}

// ---------------------------------------------------------------- Cierre del pedido
export type CheckoutFlow = "bold" | "whatsapp" | "lety";
export const CHECKOUT_FLOW_KEY = "mi_tienda_checkout_flow_v1";
export const LETY_URL_KEY = "mi_tienda_checkout_lety_url_v1";

export function loadCheckoutFlow(): CheckoutFlow {
  try {
    const saved = localStorage.getItem(CHECKOUT_FLOW_KEY);
    if (saved === "bold" || saved === "whatsapp" || saved === "lety") return saved;
  } catch {
    /* por defecto */
  }
  return "bold";
}

/** Enlace (texto tal cual lo escribió la persona) al asistente de Lety.ai. Se valida con parseCtaUrl al usarlo. */
export function loadLetyUrl(): string {
  try {
    return localStorage.getItem(LETY_URL_KEY) ?? "";
  } catch {
    return "";
  }
}

export function saveLetyUrl(value: string): void {
  try {
    localStorage.setItem(LETY_URL_KEY, value);
  } catch {
    /* sin espacio o modo privado */
  }
}
