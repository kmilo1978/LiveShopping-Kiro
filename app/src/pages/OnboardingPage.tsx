import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import QRCode from "qrcode";
import { Check, ChevronLeft, ChevronRight, ExternalLink, RotateCcw, Share2, Upload } from "lucide-react";
import { useStore } from "../data/StoreContext";
import { formatCOP } from "../data/store";
import { Switch } from "../components/Switch";

const STORAGE_KEY = "mi_tienda_onboarding_v1";

const STEPS = [
  { id: 1, label: "Registro" },
  { id: 2, label: "Tu tienda" },
  { id: 3, label: "Evento" },
  { id: 4, label: "Productos" },
  { id: 5, label: "Transmisión" },
  { id: 6, label: "Monitoreo" },
  { id: 7, label: "Finalizado" },
] as const;

interface OnboardingState {
  mode: "demo" | "real";
  currentStep: number;
  completedSteps: number[];
  finished: boolean;
  // Paso 1
  fullName: string;
  email: string;
  whatsapp: string;
  businessName: string;
  category: string;
  country: string;
  currency: string;
  // Paso 2
  logo: string;
  primaryColor: string;
  cardBgColor?: string;
  ctaLabel?: string;
  shortDesc: string;
  instagram: string;
  payCard: boolean;
  payPse: boolean;
  payCod: boolean;
  shippingHome: boolean;
  shippingPickup: boolean;
  // Paso 3
  eventName: string;
  eventDesc: string;
  eventSlug: string;
  eventDate: string;
  eventType: "directa" | "programada" | "pregrabada";
  eventPublic: boolean;
  // Paso 4
  selectedProductIds: string[];
  customProductName?: string;
  customProductPrice?: string;
  customProductImage?: string;
  couponEnabled: boolean;
  upsellEnabled: boolean;
  // Paso 5
  videoSource: "camara" | "pregrabado";
  autoMessages: boolean;
  bannersEnabled: boolean;
  chatEnabled: boolean;
  // Paso 6
  testOrderDone: boolean;
}

const DEFAULT_STATE: OnboardingState = {
  mode: "demo",
  currentStep: 1,
  completedSteps: [],
  finished: false,
  fullName: "",
  email: "",
  whatsapp: "",
  businessName: "Essentials Store",
  category: "Moda y accesorios",
  country: "Colombia",
  currency: "COP",
  logo: "/images/demo-logo.svg",
  primaryColor: "#141414",
  cardBgColor: "#FFFFFF",
  ctaLabel: "Comprar",
  shortDesc: "Descubre nuestras colecciones en transmisiones interactivas.",
  instagram: "@mitienda",
  payCard: true,
  payPse: true,
  payCod: false,
  shippingHome: true,
  shippingPickup: true,
  eventName: "Colección Esenciales",
  eventDesc: "Lanzamiento exclusivo con descuentos en vivo.",
  eventSlug: "coleccion-esenciales",
  eventDate: "",
  eventType: "pregrabada",
  eventPublic: true,
  selectedProductIds: ["cam-01", "cam-02", "gor-01"],
  couponEnabled: true,
  upsellEnabled: true,
  videoSource: "pregrabado",
  autoMessages: true,
  bannersEnabled: true,
  chatEnabled: true,
  testOrderDone: false,
};

export function OnboardingPage() {
  const { products } = useStore();
  const navigate = useNavigate();
  const [data, setData] = useState<OnboardingState>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? { ...DEFAULT_STATE, ...JSON.parse(raw) } : DEFAULT_STATE;
    } catch {
      return DEFAULT_STATE;
    }
  });
  const [errorMsg, setErrorMsg] = useState("");
  const [notice, setNotice] = useState("");
  const [qrImg, setQrImg] = useState("");
  const [simLikes, setSimLikes] = useState(142);
  const [simLiked, setSimLiked] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch { /* ignore */ }
  }, [data]);

  const publicUrl = `${window.location.origin}/v/${data.eventSlug || "coleccion-esenciales"}`;

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(publicUrl, { width: 180, margin: 1, color: { dark: "#141414", light: "#FFFFFF" } })
      .then((u) => { if (active) setQrImg(u); })
      .catch(() => { if (active) setQrImg(""); });
    return () => { active = false; };
  }, [publicUrl]);

  function update(patch: Partial<OnboardingState>) {
    setErrorMsg("");
    setData((prev) => ({ ...prev, ...patch }));
  }

  function validateStep(step: number): string {
    if (step === 1 && data.mode === "real") {
      if (!data.fullName.trim()) return "Ingresa tu nombre y apellido.";
      if (!data.email.trim()) return "Ingresa tu correo electrónico.";
      if (!data.whatsapp.trim()) return "Ingresa tu WhatsApp comercial.";
      if (!data.businessName.trim()) return "Ingresa el nombre del negocio.";
    }
    if (step === 2) {
      if (!data.businessName.trim()) return "Ingresa el nombre comercial de tu tienda.";
      if (!data.shortDesc.trim()) return "Escribe una descripción corta para tu tienda.";
      if (!data.payCard && !data.payPse) return "Activa al menos un método de pago.";
      if (!data.shippingHome && !data.shippingPickup) return "Activa al menos una opción de envío o recogida.";
    }
    if (step === 3) {
      if (!data.eventName.trim()) return "Ingresa el nombre del evento.";
      if (!data.eventSlug.trim()) return "Define el enlace (slug) del evento.";
    }
    if (step === 4) {
      if (data.selectedProductIds.length === 0 && !data.customProductName?.trim()) {
        return "Selecciona al menos un producto o sube tu propia prenda para continuar.";
      }
    }
    if (step === 6 && !data.testOrderDone) {
      return "Pulsa «Simular compra de prueba» para verificar el flujo antes de finalizar.";
    }
    return "";
  }

  function goNext() {
    const err = validateStep(data.currentStep);
    if (err) {
      setErrorMsg(err);
      return;
    }
    const completed = Array.from(new Set([...data.completedSteps, data.currentStep]));
    const next = Math.min(7, data.currentStep + 1);
    update({ completedSteps: completed, currentStep: next, finished: next === 7 ? true : data.finished });
  }

  function goBack() {
    setErrorMsg("");
    update({ currentStep: Math.max(1, data.currentStep - 1) });
  }

  function resetWizard() {
    try { localStorage.removeItem(STORAGE_KEY); } catch { /* ignore */ }
    setData(DEFAULT_STATE);
    setNotice("Recorrido reiniciado.");
  }

  const pct = Math.round((data.completedSteps.length / 7) * 100);
  const featuredProduct =
    products.find((p) => data.selectedProductIds.includes(p.id)) ?? products[0];

  return (
    <div className="flex flex-col gap-5 max-w-[1160px] mx-auto">
      {/* Cabecera */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[12px] font-medium text-[#565656] uppercase tracking-wide">
            Paso {data.currentStep} de 7 · {pct}% completado
          </p>
          <h1 className="text-[26px] leading-[32px] font-semibold tracking-[-0.02em] mt-0.5">
            Comienza tu primera experiencia
          </h1>
          <p className="text-[13px] text-[#565656]">
            Configura tu tienda y prepara tu primera transmisión comercial paso a paso.
          </p>
        </div>
        <div className="inline-flex rounded-[8px] border border-[#E3E3E3] bg-[#EBEBEB] p-1 text-[12px] font-medium">
          <button
            type="button"
            onClick={() => update({ mode: "demo" })}
            className={`px-3 py-1.5 rounded-[6px] ${data.mode === "demo" ? "bg-white text-[#141414] font-semibold" : "text-[#565656]"}`}
          >
            Demo guiado
          </button>
          <button
            type="button"
            onClick={() => update({ mode: "real" })}
            className={`px-3 py-1.5 rounded-[6px] ${data.mode === "real" ? "bg-white text-[#141414] font-semibold" : "text-[#565656]"}`}
          >
            Configuración real
          </button>
        </div>
      </div>

      {/* Stepper visual adaptable */}
      <div className="bg-white border border-[#E3E3E3] rounded-[12px] p-3 sm:p-4">
        <div className="flex items-center justify-between gap-1 overflow-x-auto no-scrollbar">
          {STEPS.map((s) => {
            const done = data.completedSteps.includes(s.id);
            const active = data.currentStep === s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => update({ currentStep: s.id })}
                className="flex flex-col items-center gap-1.5 min-w-[68px] flex-1 group"
              >
                <span
                  className={`w-8 h-8 rounded-full inline-flex items-center justify-center text-[12.5px] font-semibold border transition-colors ${
                    active
                      ? "bg-[#141414] text-white border-[#141414]"
                      : done
                      ? "bg-[#EBEBEB] text-[#141414] border-[#141414]"
                      : "bg-white text-[#565656] border-[#E3E3E3]"
                  }`}
                >
                  {done && !active ? <Check className="w-4 h-4" /> : s.id}
                </span>
                <span className={`text-[11px] truncate ${active ? "font-semibold text-[#141414]" : "text-[#565656]"}`}>
                  {s.label}
                </span>
              </button>
            );
          })}
        </div>
        <div className="mt-3 h-1.5 w-full rounded-full bg-[#EBEBEB] overflow-hidden">
          <div className="h-full bg-[#141414] transition-all duration-300" style={{ width: `${Math.max(14, (data.currentStep / 7) * 100)}%` }} />
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-[8px] border border-[#141414] bg-[#EBEBEB] px-3.5 py-2.5 text-[13px] font-medium text-[#141414]">
          {errorMsg}
        </div>
      )}
      {notice && (
        <div className="rounded-[8px] border border-[#E3E3E3] bg-white px-3.5 py-2 text-[12.5px] text-[#141414]">
          {notice}
        </div>
      )}

      {/* Contenido del paso + Simulador en vivo */}
      <div className="grid gap-5 items-start lg:grid-cols-[1fr_320px]">
      <div className="bg-white border border-[#E3E3E3] rounded-[12px] p-5 flex flex-col gap-4 min-w-0">
        {data.currentStep === 1 && (
          <>
            <div>
              <h2 className="text-[18px] font-semibold">1. Registro</h2>
              <p className="text-[13px] text-[#565656]">
                {data.mode === "demo"
                  ? "En modo demo puedes continuar sin registro obligatorio."
                  : "En configuración real estos datos crearán tu cuenta cuando se conecte el backend."}
              </p>
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              <input value={data.fullName} onChange={(e) => update({ fullName: e.target.value })} placeholder="Nombre y apellido" className="min-h-[40px] px-3 rounded-[8px] border border-[#E3E3E3] text-[13.5px]" />
              <input type="email" value={data.email} onChange={(e) => update({ email: e.target.value })} placeholder="Correo electrónico" className="min-h-[40px] px-3 rounded-[8px] border border-[#E3E3E3] text-[13.5px]" />
              <input value={data.whatsapp} onChange={(e) => update({ whatsapp: e.target.value })} placeholder="WhatsApp comercial" className="min-h-[40px] px-3 rounded-[8px] border border-[#E3E3E3] text-[13.5px]" />
              <input value={data.businessName} onChange={(e) => update({ businessName: e.target.value })} placeholder="Nombre del negocio" className="min-h-[40px] px-3 rounded-[8px] border border-[#E3E3E3] text-[13.5px]" />
              <select value={data.category} onChange={(e) => update({ category: e.target.value })} className="min-h-[40px] px-3 rounded-[8px] border border-[#E3E3E3] bg-white text-[13.5px]">
                <option>Moda y accesorios</option>
                <option>Belleza y cuidado</option>
                <option>Tecnología</option>
                <option>Hogar y decoración</option>
                <option>Otros</option>
              </select>
              <div className="grid grid-cols-2 gap-2">
                <input value={data.country} onChange={(e) => update({ country: e.target.value })} placeholder="País" className="min-h-[40px] px-3 rounded-[8px] border border-[#E3E3E3] text-[13.5px]" />
                <select value={data.currency} onChange={(e) => update({ currency: e.target.value })} className="min-h-[40px] px-3 rounded-[8px] border border-[#E3E3E3] bg-white text-[13.5px]">
                  <option value="COP">COP</option>
                  <option value="USD">USD</option>
                  <option value="MXN">MXN</option>
                </select>
              </div>
            </div>
          </>
        )}

        {data.currentStep === 2 && (
          <>
            <div>
              <h2 className="text-[18px] font-semibold">2. Tu tienda</h2>
              <p className="text-[13px] text-[#565656]">Identidad visual básica, pagos y envíos. Luego puedes afinar todo en Configuración.</p>
            </div>
            <div className="grid md:grid-cols-[1fr_240px] gap-4 items-start">
              <div className="flex flex-col gap-3">
                <div className="grid sm:grid-cols-2 gap-3">
                  <input value={data.businessName} onChange={(e) => update({ businessName: e.target.value })} placeholder="Nombre comercial" className="min-h-[40px] px-3 rounded-[8px] border border-[#E3E3E3] text-[13.5px]" />
                  <input value={data.instagram} onChange={(e) => update({ instagram: e.target.value })} placeholder="Instagram (@tutienda)" className="min-h-[40px] px-3 rounded-[8px] border border-[#E3E3E3] text-[13.5px]" />
                </div>
                <textarea rows={2} value={data.shortDesc} onChange={(e) => update({ shortDesc: e.target.value })} placeholder="Descripción corta" className="p-3 rounded-[8px] border border-[#E3E3E3] text-[13.5px]" />
                <div className="flex flex-wrap items-center gap-3">
                  <label className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-[8px] border border-[#E3E3E3] bg-[#F6F6F6] text-[12.5px] font-medium cursor-pointer hover:bg-[#EBEBEB]">
                    <Upload className="w-3.5 h-3.5" /> Subir logotipo
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (!f) return;
                        const r = new FileReader();
                        r.onload = () => update({ logo: String(r.result || "") });
                        r.readAsDataURL(f);
                      }}
                    />
                  </label>
                  <label className="inline-flex items-center gap-2 text-[12.5px] text-[#565656]">
                    Color CTA
                    <input type="color" value={data.primaryColor} onChange={(e) => update({ primaryColor: e.target.value })} className="w-9 h-9 rounded border border-[#E3E3E3] cursor-pointer p-0.5 bg-white" />
                  </label>
                  <label className="inline-flex items-center gap-2 text-[12.5px] text-[#565656]">
                    Fondo tarjeta
                    <input type="color" value={data.cardBgColor || "#FFFFFF"} onChange={(e) => update({ cardBgColor: e.target.value })} className="w-9 h-9 rounded border border-[#E3E3E3] cursor-pointer p-0.5 bg-white" />
                  </label>
                  <input
                    value={data.ctaLabel || "Comprar"}
                    onChange={(e) => update({ ctaLabel: e.target.value })}
                    placeholder="Texto botón"
                    className="w-28 min-h-[38px] px-2.5 rounded-[8px] border border-[#E3E3E3] text-[12.5px]"
                  />
                </div>
                <div className="grid sm:grid-cols-2 gap-2 pt-2 border-t border-[#E3E3E3] text-[13px]">
                  <div className="flex items-center justify-between gap-2 p-2.5 rounded-[8px] bg-[#F6F6F6]"><span>Tarjetas</span><Switch checked={data.payCard} onChange={(v) => update({ payCard: v })} /></div>
                  <div className="flex items-center justify-between gap-2 p-2.5 rounded-[8px] bg-[#F6F6F6]"><span>PSE / Transferencia</span><Switch checked={data.payPse} onChange={(v) => update({ payPse: v })} /></div>
                  <div className="flex items-center justify-between gap-2 p-2.5 rounded-[8px] bg-[#F6F6F6]"><span>Envío a domicilio</span><Switch checked={data.shippingHome} onChange={(v) => update({ shippingHome: v })} /></div>
                  <div className="flex items-center justify-between gap-2 p-2.5 rounded-[8px] bg-[#F6F6F6]"><span>Recoger en tienda</span><Switch checked={data.shippingPickup} onChange={(v) => update({ shippingPickup: v })} /></div>
                </div>
              </div>
              <div className="rounded-[12px] border border-[#E3E3E3] bg-[#F6F6F6] p-4 flex flex-col items-center text-center gap-2">
                <img src={data.logo || "/images/demo-logo.svg"} alt="Vista previa" className="w-12 h-12 rounded-full object-cover border border-[#E3E3E3] bg-white" />
                <p className="text-[14px] font-semibold">{data.businessName || "Mi tienda"}</p>
                <p className="text-[12px] text-[#565656]">{data.shortDesc}</p>
                <span className="mt-1 px-3 py-1 rounded-[8px] text-white text-[12px] font-medium" style={{ backgroundColor: data.primaryColor }}>
                  Comprar ahora
                </span>
              </div>
            </div>
          </>
        )}

        {data.currentStep === 3 && (
          <>
            <div>
              <h2 className="text-[18px] font-semibold">3. Evento</h2>
              <p className="text-[13px] text-[#565656]">Define tu primera transmisión y obtén su enlace y código QR real.</p>
            </div>
            <div className="grid md:grid-cols-[1fr_180px] gap-4 items-start">
              <div className="grid sm:grid-cols-2 gap-3">
                <input value={data.eventName} onChange={(e) => update({ eventName: e.target.value })} placeholder="Nombre del evento" className="min-h-[40px] px-3 rounded-[8px] border border-[#E3E3E3] text-[13.5px]" />
                <input value={data.eventSlug} onChange={(e) => update({ eventSlug: e.target.value.toLowerCase().replace(/\s+/g, "-") })} placeholder="slug-del-evento" className="min-h-[40px] px-3 rounded-[8px] border border-[#E3E3E3] text-[13.5px]" />
                <select value={data.eventType} onChange={(e) => update({ eventType: e.target.value as OnboardingState["eventType"] })} className="min-h-[40px] px-3 rounded-[8px] border border-[#E3E3E3] bg-white text-[13.5px]">
                  <option value="directa">En directo</option>
                  <option value="programada">Programada</option>
                  <option value="pregrabada">Pregrabada</option>
                </select>
                <input type="datetime-local" value={data.eventDate} onChange={(e) => update({ eventDate: e.target.value })} className="min-h-[40px] px-3 rounded-[8px] border border-[#E3E3E3] text-[13.5px]" />
                <textarea rows={2} value={data.eventDesc} onChange={(e) => update({ eventDesc: e.target.value })} placeholder="Descripción del evento" className="sm:col-span-2 p-3 rounded-[8px] border border-[#E3E3E3] text-[13.5px]" />
                <div className="sm:col-span-2 flex items-center justify-between gap-2 p-2.5 rounded-[8px] bg-[#F6F6F6] text-[13px]">
                  <span>Acceso público con enlace</span>
                  <Switch checked={data.eventPublic} onChange={(v) => update({ eventPublic: v })} />
                </div>
              </div>
              <div className="rounded-[12px] border border-[#E3E3E3] bg-[#F6F6F6] p-3 flex flex-col items-center gap-2">
                {qrImg && <img src={qrImg} alt="QR del evento" className="w-28 h-28 rounded-[8px] bg-white p-1" />}
                <p className="text-[11px] text-[#565656] text-center break-all">{publicUrl}</p>
              </div>
            </div>
          </>
        )}

        {data.currentStep === 4 && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-[18px] font-semibold">4. Productos</h2>
                <p className="text-[13px] text-[#565656]">Elige los productos que aparecerán en tu evento y activa estrategias de venta.</p>
              </div>
              <div className="flex gap-2">
                <Link to="/productos" className="min-h-[36px] px-3 rounded-[8px] border border-[#E3E3E3] text-[12.5px] font-medium inline-flex items-center hover:bg-[#EBEBEB]">Administrar catálogo</Link>
                <Link to="/ofertas" className="min-h-[36px] px-3 rounded-[8px] border border-[#E3E3E3] text-[12.5px] font-medium inline-flex items-center hover:bg-[#EBEBEB]">Ofertas y cupones</Link>
              </div>
            </div>
            <div className="rounded-[10px] border border-[#E3E3E3] bg-[#F6F6F6] p-3 flex flex-col gap-2">
              <p className="text-[12.5px] font-semibold text-[#141414]">Simular con tu propia prenda (opcional)</p>
              <div className="grid sm:grid-cols-[1fr_110px_auto] gap-2 items-center">
                <input
                  value={data.customProductName || ""}
                  onChange={(e) => update({ customProductName: e.target.value })}
                  placeholder="Nombre de tu prenda (ej. Chaqueta beige)"
                  className="min-h-[38px] px-3 rounded-[8px] border border-[#E3E3E3] bg-white text-[13px]"
                />
                <input
                  type="number"
                  min="0"
                  value={data.customProductPrice || ""}
                  onChange={(e) => update({ customProductPrice: e.target.value })}
                  placeholder="Precio"
                  className="min-h-[38px] px-2.5 rounded-[8px] border border-[#E3E3E3] bg-white text-[13px] tabular-nums"
                />
                <label className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3 rounded-[8px] border border-[#141414] bg-white text-[12px] font-medium cursor-pointer hover:bg-[#EBEBEB]">
                  <Upload className="w-3.5 h-3.5" /> {data.customProductImage ? "Cambiar foto" : "Subir foto"}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      const r = new FileReader();
                      r.onload = () => update({ customProductImage: String(r.result || "") });
                      r.readAsDataURL(f);
                    }}
                  />
                </label>
              </div>
              {(data.customProductImage || data.customProductName) && (
                <button
                  type="button"
                  onClick={() => update({ customProductImage: "", customProductName: "", customProductPrice: "" })}
                  className="text-[11.5px] text-[#565656] underline self-start"
                >
                  Quitar prenda personalizada
                </button>
              )}
            </div>
            <div className="divide-y divide-[#E3E3E3] border border-[#E3E3E3] rounded-[10px]">
              {products.map((p) => {
                const checked = data.selectedProductIds.includes(p.id);
                return (
                  <label key={p.id} className="flex items-center justify-between gap-3 p-3 cursor-pointer hover:bg-[#F6F6F6]">
                    <div className="flex items-center gap-3 min-w-0">
                      <img src={p.image} alt={p.name} className="w-11 h-11 rounded-[8px] object-cover border border-[#E3E3E3]" />
                      <div className="min-w-0">
                        <p className="text-[13.5px] font-semibold truncate">{p.name}</p>
                        <p className="text-[12px] text-[#565656] tabular-nums">{formatCOP(p.priceCOP)}</p>
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) =>
                        update({
                          selectedProductIds: e.target.checked
                            ? [...data.selectedProductIds, p.id]
                            : data.selectedProductIds.filter((id) => id !== p.id),
                        })
                      }
                      className="w-4 h-4 accent-[#141414]"
                    />
                  </label>
                );
              })}
            </div>
            <div className="grid sm:grid-cols-2 gap-2 text-[13px]">
              <div className="flex items-center justify-between gap-2 p-2.5 rounded-[8px] bg-[#F6F6F6]"><span>Activar cupón LIVE10 (-10%)</span><Switch checked={data.couponEnabled} onChange={(v) => update({ couponEnabled: v })} /></div>
              <div className="flex items-center justify-between gap-2 p-2.5 rounded-[8px] bg-[#F6F6F6]"><span>Activar upsell y complementos</span><Switch checked={data.upsellEnabled} onChange={(v) => update({ upsellEnabled: v })} /></div>
            </div>
          </>
        )}

        {data.currentStep === 5 && (
          <>
            <div>
              <h2 className="text-[18px] font-semibold">5. Transmisión</h2>
              <p className="text-[13px] text-[#565656]">Elige la fuente de video y las automatizaciones para la sala de compra.</p>
            </div>
            <div className="grid sm:grid-cols-2 gap-3 text-[13px]">
              <button
                type="button"
                onClick={() => update({ videoSource: "camara" })}
                className={`p-3.5 rounded-[10px] border text-left ${data.videoSource === "camara" ? "border-[#141414] bg-[#F6F6F6]" : "border-[#E3E3E3] bg-white"}`}
              >
                <p className="font-semibold">Cámara y micrófono (Directo)</p>
                <p className="text-[12px] text-[#565656]">Transmite en tiempo real (simulado en demo).</p>
              </button>
              <button
                type="button"
                onClick={() => update({ videoSource: "pregrabado" })}
                className={`p-3.5 rounded-[10px] border text-left ${data.videoSource === "pregrabado" ? "border-[#141414] bg-[#F6F6F6]" : "border-[#E3E3E3] bg-white"}`}
              >
                <p className="font-semibold">Video pregrabado</p>
                <p className="text-[12px] text-[#565656]">Usa el video demo o carga uno propio.</p>
              </button>
              <div className="flex items-center justify-between gap-2 p-2.5 rounded-[8px] bg-[#F6F6F6]"><span>Mensajes automatizados</span><Switch checked={data.autoMessages} onChange={(v) => update({ autoMessages: v })} /></div>
              <div className="flex items-center justify-between gap-2 p-2.5 rounded-[8px] bg-[#F6F6F6]"><span>Banners y ofertas</span><Switch checked={data.bannersEnabled} onChange={(v) => update({ bannersEnabled: v })} /></div>
              <div className="flex items-center justify-between gap-2 p-2.5 rounded-[8px] bg-[#F6F6F6]"><span>Chat en vivo activo</span><Switch checked={data.chatEnabled} onChange={(v) => update({ chatEnabled: v })} /></div>
              <Link to={`/v/${data.eventSlug || "coleccion-esenciales"}`} className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-3 rounded-[8px] border border-[#141414] font-medium hover:bg-[#EBEBEB]">
                <ExternalLink className="w-4 h-4" /> Ver experiencia del comprador
              </Link>
            </div>
          </>
        )}

        {data.currentStep === 6 && (
          <>
            <div>
              <h2 className="text-[18px] font-semibold">6. Monitoreo</h2>
              <p className="text-[13px] text-[#565656]">Supervisa la transmisión, destaca productos y revisa métricas en demo.</p>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { k: "Espectadores demo", v: "148" },
                { k: "Pedidos aprobados", v: data.testOrderDone ? "1" : "0" },
                { k: "Ingresos demo", v: data.testOrderDone ? "$69.900" : "$0" },
                { k: "Ticket promedio", v: data.testOrderDone ? "$69.900" : "$0" },
              ].map((m) => (
                <div key={m.k} className="rounded-[10px] border border-[#E3E3E3] bg-[#F6F6F6] p-3">
                  <p className="text-[11.5px] text-[#565656]">{m.k}</p>
                  <p className="text-[18px] font-semibold tabular-nums mt-0.5">{m.v}</p>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  update({ testOrderDone: true });
                  setNotice("Compra de prueba registrada (simulada en demo).");
                }}
                className="min-h-[38px] px-4 rounded-[8px] bg-[#141414] text-white text-[13px] font-medium"
              >
                Simular compra de prueba
              </button>
              <Link to="/transmisiones/coleccion-esenciales/control" className="min-h-[38px] px-3.5 rounded-[8px] border border-[#E3E3E3] text-[13px] font-medium inline-flex items-center hover:bg-[#EBEBEB]">
                Abrir Sala de control
              </Link>
              <Link to="/pedidos" className="min-h-[38px] px-3.5 rounded-[8px] border border-[#E3E3E3] text-[13px] font-medium inline-flex items-center hover:bg-[#EBEBEB]">
                Ver Pedidos
              </Link>
            </div>
          </>
        )}

        {data.currentStep === 7 && (
          <>
            <div>
              <h2 className="text-[18px] font-semibold">7. Finalizado · Todo listo para vender</h2>
              <p className="text-[13px] text-[#565656]">Resumen de tu configuración ({data.mode === "demo" ? "Modo demo guiado" : "Configuración real"}).</p>
            </div>
            <div className="grid sm:grid-cols-2 gap-2 text-[13px]">
              {[
                `Tienda configurada: ${data.businessName}`,
                `Evento creado: ${data.eventName}`,
                `Productos asociados: ${data.selectedProductIds.length}`,
                `Transmisión preparada: ${data.videoSource === "camara" ? "Directo" : "Pregrabado"}`,
                `Pagos: ${data.payCard || data.payPse ? "Activos en demo" : "Pendiente activar"}`,
                `Estrategias: ${data.couponEnabled ? "LIVE10 " : ""}${data.upsellEnabled ? "+ Upsells" : ""}`.trim(),
              ].map((line) => (
                <div key={line} className="flex items-center gap-2 p-2.5 rounded-[8px] bg-[#F6F6F6] border border-[#E3E3E3]">
                  <Check className="w-4 h-4 shrink-0 text-[#141414]" />
                  <span>{line}</span>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap gap-2 pt-2">
              <Link to={`/v/${data.eventSlug || "coleccion-esenciales"}`} className="min-h-[40px] px-4 rounded-[8px] bg-[#141414] text-white text-[13px] font-medium inline-flex items-center gap-1.5">
                Publicar evento <ExternalLink className="w-4 h-4" />
              </Link>
              <button type="button" onClick={() => navigate("/inicio")} className="min-h-[40px] px-4 rounded-[8px] border border-[#141414] text-[13px] font-medium">
                Ir al dashboard
              </button>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(publicUrl);
                  setNotice("Enlace público copiado.");
                }}
                className="min-h-[40px] px-3.5 rounded-[8px] border border-[#E3E3E3] text-[13px] font-medium inline-flex items-center gap-1.5 hover:bg-[#EBEBEB]"
              >
                <Share2 className="w-4 h-4" /> Compartir evento
              </button>
              <button
                type="button"
                onClick={resetWizard}
                className="min-h-[40px] px-3.5 rounded-[8px] border border-[#E3E3E3] text-[13px] font-medium inline-flex items-center gap-1.5 hover:bg-[#EBEBEB]"
              >
                <RotateCcw className="w-4 h-4" /> Reiniciar recorrido
              </button>
            </div>
          </>
        )}
      </div>

      {/* Simulador en vivo (reacciona a cada cambio en tiempo real) */}
      <aside className="lg:sticky lg:top-4 flex flex-col items-center gap-2.5">
        <div className="w-full max-w-[300px] flex items-center justify-between text-[11.5px] text-[#565656]">
          <span className="font-semibold text-[#141414]">Simulador en vivo</span>
          <span className="tabular-nums">Paso {data.currentStep}/7</span>
        </div>
        <div className="relative w-full max-w-[300px] aspect-[9/16] rounded-[20px] overflow-hidden bg-[#141414] border border-[#E3E3E3] shadow-lg flex flex-col justify-between p-3 text-white">
          <img
            src="/images/live-stage.png"
            alt="Vista previa en vivo"
            className="absolute inset-0 w-full h-full object-cover object-top"
          />
          {/* Barra superior */}
          <div className="relative z-10 flex items-center justify-between gap-1.5">
            <div className="inline-flex items-center gap-1.5 bg-[#141414]/75 backdrop-blur-sm border border-white/15 rounded-full pl-1 pr-2 py-0.5 max-w-[66%] min-w-0">
              <img
                src={data.logo || "/images/demo-logo.svg"}
                alt={data.businessName}
                className="w-6 h-6 rounded-full object-cover bg-white shrink-0"
              />
              <div className="min-w-0 leading-tight">
                <p className="text-[10px] font-semibold truncate">{data.businessName || "Mi tienda"}</p>
                <p className="text-[8.5px] text-white/75 tabular-nums truncate">{simLikes} Me gusta</p>
              </div>
              <span className="inline-flex items-center gap-1 px-1.5 py-[2px] rounded-full bg-[#DC2626] text-[8px] font-bold tracking-wide shrink-0">
                <span className="w-1 h-1 rounded-full bg-white animate-pulse" /> LIVE
              </span>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <span className="w-6 h-6 rounded-full bg-[#141414]/70 inline-flex items-center justify-center text-[10px]" title="Chat">💬</span>
              <span className="w-6 h-6 rounded-full bg-[#141414]/70 inline-flex items-center justify-center text-[10px]" title="Sonido">🔇</span>
              <span className="relative w-6 h-6 rounded-full bg-[#141414]/70 inline-flex items-center justify-center text-[10px]" title="Carrito">
                🛍
                <span className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-white text-[#141414] text-[8px] font-bold inline-flex items-center justify-center">
                  {data.testOrderDone ? 1 : data.selectedProductIds.length || 1}
                </span>
              </span>
            </div>
          </div>

          {/* Zona inferior */}
          <div
            className="relative z-10 -mx-3 -mb-3 px-3 pt-10 pb-3 flex flex-col gap-1.5"
            style={{
              background:
                "linear-gradient(to top, rgba(20,20,20,0.92) 0%, rgba(20,20,20,0.5) 60%, rgba(20,20,20,0) 100%)",
            }}
          >
            {data.bannersEnabled && data.couponEnabled && (
              <div className="rounded-[8px] bg-white/95 text-[#141414] px-2.5 py-1 flex items-center justify-between text-[9.5px] font-semibold shadow">
                <span>Cupón LIVE10 (-10%)</span>
                <span className="px-1.5 py-0.5 rounded text-white text-[8.5px]" style={{ backgroundColor: data.primaryColor || "#141414" }}>
                  Ver oferta
                </span>
              </div>
            )}

            <div className="inline-flex items-center gap-1.5 self-start bg-[#141414]/85 border border-white/20 text-white rounded-full pl-2 pr-1 py-0.5 text-[9px]">
              <span className="font-bold tabular-nums">PROMO 2:50</span>
              <span className="px-1.5 py-[1px] rounded-full bg-white text-[#141414] font-semibold text-[8.5px]">Ver &gt;</span>
            </div>

            {data.chatEnabled && (
              <div className="relative flex flex-col gap-1 text-[9.5px] leading-tight pr-8">
                <p className="bg-black/35 backdrop-blur-sm rounded px-2 py-0.5 w-fit max-w-full">
                  <strong>Laura:</strong> ¿Qué talla usa la modelo?
                </p>
                <p className="bg-black/45 backdrop-blur-sm rounded px-2 py-0.5 w-fit max-w-full">
                  <strong>IA:</strong> Talla M, algodón 100%.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSimLiked((v) => !v);
                    setSimLikes((n) => (simLiked ? n - 1 : n + 1));
                  }}
                  aria-label="Me gusta"
                  className="absolute right-0 bottom-0 w-7 h-7 rounded-full bg-black/45 border border-white/25 inline-flex items-center justify-center text-[13px]"
                >
                  {simLiked ? "❤️" : "🤍"}
                </button>
              </div>
            )}

            <div className="flex items-center gap-1.5">
              <div className="flex-1 rounded-full bg-white/15 border border-white/20 px-2.5 py-1 text-[9px] text-white/75 truncate">
                Añade un comentario...
              </div>
              <span className="w-6 h-6 rounded-full bg-white text-[#141414] inline-flex items-center justify-center text-[10px] font-bold shrink-0">↑</span>
            </div>

            <div className="flex items-center justify-between text-[8.5px] text-white/90 px-0.5">
              <span className="px-2 py-0.5 rounded-full bg-black/50 border border-white/15 font-medium">
                ≡ Lista de productos ({data.selectedProductIds.length})
              </span>
              <span className="px-1.5 py-0.5 rounded-full bg-black/50 border border-white/15">Ocultar</span>
            </div>

            {data.testOrderDone && (
              <div className="rounded-[8px] bg-[#141414] border border-white/25 px-2.5 py-1 text-[9.5px] font-semibold text-center">
                ✓ Pedido demo registrado · $69.900
              </div>
            )}

            {featuredProduct && (
              <div
                className="rounded-[10px] text-[#141414] p-2 flex items-center justify-between gap-2 shadow"
                style={{ backgroundColor: data.cardBgColor || "#FFFFFF" }}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <img
                    src={data.customProductImage || featuredProduct.image}
                    alt={data.customProductName || featuredProduct.name}
                    className="w-9 h-9 rounded-[6px] object-cover border border-[#E3E3E3] shrink-0 bg-white"
                  />
                  <div className="min-w-0">
                    <p className="text-[10.5px] font-semibold truncate">
                      {data.customProductName || featuredProduct.name}
                    </p>
                    <p className="text-[10px] font-bold tabular-nums">
                      {formatCOP(Number(data.customProductPrice) || featuredProduct.priceCOP)}
                    </p>
                  </div>
                </div>
                <span
                  className="px-2 py-1 rounded-[6px] text-white text-[9.5px] font-medium shrink-0"
                  style={{ backgroundColor: data.primaryColor || "#141414" }}
                >
                  {data.ctaLabel || "Comprar"}
                </span>
              </div>
            )}
          </div>
        </div>
        <Link
          to={`/v/${data.eventSlug || "coleccion-esenciales"}`}
          className="inline-flex items-center gap-1 text-[12px] font-medium text-[#141414] underline"
        >
          <ExternalLink className="w-3.5 h-3.5" /> Abrir sala pública real
        </Link>
      </aside>
      </div>

      {/* Navegación inferior */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={goBack}
          disabled={data.currentStep === 1}
          className="inline-flex items-center gap-1 min-h-[40px] px-4 rounded-[8px] border border-[#E3E3E3] bg-white text-[13px] font-medium disabled:opacity-40"
        >
          <ChevronLeft className="w-4 h-4" /> Anterior
        </button>
        <div className="flex items-center gap-2">
          <Link to="/inicio" className="text-[12.5px] text-[#565656] underline px-2">
            Guardar y salir
          </Link>
          {data.currentStep < 7 && (
            <button
              type="button"
              onClick={goNext}
              className="inline-flex items-center gap-1 min-h-[40px] px-4 rounded-[8px] bg-[#141414] text-white text-[13px] font-medium"
            >
              Siguiente <ChevronRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
