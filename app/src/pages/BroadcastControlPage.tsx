import { useEffect, useState, type ChangeEvent } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ExternalLink, Upload, Play, Pause, ChevronRight, ChevronLeft } from "lucide-react";
import { PRODUCTS, formatCOP } from "../data/store";
import { Switch } from "../components/Switch";
import QRCode from "qrcode";
import { CtaUrlField } from "../components/CtaUrlField";
import { promoQrTarget } from "../components/PromoQrPopup";

const DEFAULT_SCRIPT = `00:00 · ¡Bienvenidos a Colección Esenciales! Hoy arrancamos con la Camiseta Básica blanca ($69.900).
00:30 · Pasamos a la Camiseta Premium negra ($99.900), recuerden que la talla XL está agotada.
01:00 · Cerramos con la Gorra Negra talla única ($39.900). Toca Comprar en tu pantalla.`;

const DEFAULT_EVENTS = [
  { id: "e1", sec: 0, type: "Mensaje", label: "Bienvenida" },
  { id: "e2", sec: 10, type: "Producto", label: "Camiseta Básica" },
  { id: "e3", sec: 30, type: "IA", label: "Preguntas sobre tallas" },
  { id: "e4", sec: 40, type: "Producto", label: "Camiseta Premium" },
  { id: "e5", sec: 60, type: "Producto", label: "Gorra Negra" },
  { id: "e6", sec: 75, type: "Cupón", label: "Cupón LIVE10" },
  { id: "e7", sec: 90, type: "Mensaje", label: "Cierre" },
];

function fmtSec(s: number) {
  const m = Math.floor(Math.max(0, s) / 60);
  const r = Math.floor(Math.max(0, s) % 60);
  return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
}

export function BroadcastControlPage() {
  const [pinnedId, setPinnedId] = useState("cam-01");
  const [playing, setPlaying] = useState(false);
  const [currentSec, setCurrentSec] = useState(12);
  const [events, setEvents] = useState(DEFAULT_EVENTS);
  const [newEvSec, setNewEvSec] = useState("50");
  const [newEvLabel, setNewEvLabel] = useState("");
  const [panelOpen, setPanelOpen] = useState(true);
  const [sideTab, setSideTab] = useState<"chat" | "ia" | "teleprompter" | "promos">("chat");
  const [showTp, setShowTp] = useState(true);
  const [script, setScript] = useState(DEFAULT_SCRIPT);
  const [tpSize, setTpSize] = useState(14);
  const [tpBold, setTpBold] = useState(true);
  const [tpItalic, setTpItalic] = useState(false);
  const [tpUnderline, setTpUnderline] = useState(false);
  const [tpStrike, setTpStrike] = useState(false);
  const [tpSpeed, setTpSpeed] = useState(1);
  const [tpScrollOffset, setTpScrollOffset] = useState(0);
  const [tpPlaying, setTpPlaying] = useState(false);
  const [tpExpanded, setTpExpanded] = useState(false);
  const [promoQr, setPromoQr] = useState(() => {
    try {
      const saved = localStorage.getItem("mi_tienda_promo_qr_v1");
      if (saved) return JSON.parse(saved);
    } catch { /* ignore */ }
    return {
      enabled: false,
      badge: "OFERTA ESPECIAL",
      title: "20% OFF",
      subtitle: "Tiempo limitado",
      productId: "cam-01",
      customImage: "",
      bgColor: "#141414",
      textColor: "#FFFFFF",
      qrColor: "#141414",
      qrLabel: "ESCANEA",
      url: "https://mitienda.live/v/coleccion-esenciales",
    };
  });

  function updatePromoQr(patch: Partial<typeof promoQr>) {
    setPromoQr((prev: typeof promoQr) => {
      const next = { ...prev, ...patch };
      try { localStorage.setItem("mi_tienda_promo_qr_v1", JSON.stringify(next)); } catch { /* ignore */ }
      return next;
    });
  }

  const promoProduct = PRODUCTS.find((p) => p.id === promoQr.productId) ?? PRODUCTS[0];
  // Último pedido guardado por la sala pública (compras de prueba)
  const latestOrder = (() => {
    try {
      const list = JSON.parse(localStorage.getItem("mi_tienda_orders_v1") || "[]");
      return Array.isArray(list) && list[0] ? (list[0] as { reference?: string; totalCOP?: number; paymentStatus?: string }) : null;
    } catch {
      return null;
    }
  })();
  const [promoQrImg, setPromoQrImg] = useState("");

  useEffect(() => {
    const target = promoQrTarget(promoQr.url, "https://mitienda.live");
    const dark = promoQr.qrColor || "#141414";
    let active = true;
    QRCode.toDataURL(target, { width: 240, margin: 1, color: { dark, light: "#FFFFFF" } })
      .then((url) => { if (active) setPromoQrImg(url); })
      .catch(() => { if (active) setPromoQrImg(""); });
    return () => { active = false; };
  }, [promoQr.url, promoQr.qrColor]);
  const [agentCfg, setAgentCfg] = useState(() => {
    try {
      const saved = localStorage.getItem("mi_tienda_live_agent_v1");
      return saved
        ? JSON.parse(saved)
        : {
            name: "Asistente de la tienda",
            tone: "Cercano y claro",
            prompt: "Responde dudas sobre tallas, precios y envíos usando solo datos reales del catálogo.",
            knowledgeFile: "",
            enabled: true,
          };
    } catch {
      return {
        name: "Asistente de la tienda",
        tone: "Cercano y claro",
        prompt: "Responde dudas sobre tallas, precios y envíos usando solo datos reales del catálogo.",
        knowledgeFile: "",
        enabled: true,
      };
    }
  });

  useEffect(() => {
    if (!playing) return;
    const t = setInterval(() => {
      setCurrentSec((s) => (s >= 90 ? 0 : s + 1));
    }, 1000);
    return () => clearInterval(t);
  }, [playing]);

  useEffect(() => {
    if (!playing && !tpPlaying) return;
    const t = setInterval(() => {
      setTpScrollOffset((o) => (o >= 260 ? 0 : o + tpSpeed * 10));
    }, 600);
    return () => clearInterval(t);
  }, [playing, tpPlaying, tpSpeed]);

  function updateAgentCfg(patch: Partial<typeof agentCfg>) {
    setAgentCfg((prev: typeof agentCfg) => {
      const next = { ...prev, ...patch };
      try { localStorage.setItem("mi_tienda_live_agent_v1", JSON.stringify(next)); } catch { /* ignore */ }
      return next;
    });
  }

  function handleFile(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => setScript(String(reader.result || ""));
    reader.readAsText(f);
  }

  const currentEv = [...events].reverse().find((e) => e.sec <= currentSec) ?? events[0];
  const nextEv = events.find((e) => e.sec > currentSec) ?? null;

  return (
    <div className="flex flex-col gap-4">
      {/* Cabecera compacta */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            to="/transmisiones"
            className="inline-flex items-center justify-center w-[38px] h-[38px] rounded-[8px] border border-[#E3E3E3] bg-white hover:bg-[#EBEBEB]"
            aria-label="Volver"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <h1 className="text-[20px] leading-[26px] font-semibold">Colección Esenciales</h1>
            <p className="text-[12.5px] text-[#565656]">Emisión programada · Pregrabada · 01:30</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPanelOpen((v) => !v)}
            className="inline-flex items-center gap-1 min-h-[38px] px-3 rounded-[8px] border border-[#E3E3E3] bg-white text-[12.5px] font-medium hover:bg-[#EBEBEB]"
          >
            {panelOpen ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
            {panelOpen ? "Ocultar panel" : "Interacciones"}
          </button>
          <Link
            to="/v/coleccion-esenciales"
            className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-[8px] bg-[#141414] text-white text-[12.5px] font-medium"
          >
            <ExternalLink className="w-4 h-4" /> Abrir sala pública
          </Link>
        </div>
      </div>

      {/* Escenario principal amplio (Video + Teleprompter protagonista) y panel lateral */}
      <div className={`grid gap-4 items-start ${panelOpen ? "lg:grid-cols-[1fr_350px]" : "lg:grid-cols-1"}`}>
        {/* Columna izquierda: Monitor grande + controles + línea de tiempo */}
        <div className="flex flex-col gap-4 min-w-0">
          <div className="bg-white border border-[#E3E3E3] rounded-[12px] p-4 flex flex-col gap-3">
            <div className="bg-[#141414] rounded-[10px] overflow-hidden relative aspect-[16/9] max-h-[460px] w-full">
              <img src="/images/live-stage.png" alt="Monitor de emisión" className="w-full h-full object-cover object-top" />
              <div className="absolute top-3 left-3 px-2.5 py-1 rounded-[6px] bg-[#DC2626] text-white text-[11px] font-bold tracking-wide">
                LIVE
              </div>
              <div className="absolute top-3 right-3 px-2.5 py-1 rounded-[6px] bg-[#141414]/80 text-white text-[12px] font-medium tabular-nums">
                {fmtSec(currentSec)} / 01:30
              </div>
              {showTp && (
                <div
                  aria-label="Vista previa del teleprompter (solo visible para el presentador)"
                  className="absolute inset-x-0 top-1/2 -translate-y-1/2 bg-black/70 px-6 py-4 flex items-center select-none pointer-events-none z-10"
                  style={{
                    WebkitMaskImage: "linear-gradient(to bottom, transparent 0%, black 22%, black 78%, transparent 100%)",
                    maskImage: "linear-gradient(to bottom, transparent 0%, black 22%, black 78%, transparent 100%)",
                  }}
                >
                  <span className="text-white text-[18px] leading-none shrink-0 mr-3">▸</span>
                  <div className="overflow-hidden max-h-[190px] flex-1">
                    <p
                      className={`text-white text-center leading-snug whitespace-pre-line transition-transform duration-500 ease-linear ${tpBold ? "font-semibold" : "font-normal"} ${tpItalic ? "italic" : ""} ${tpUnderline ? "underline" : ""} ${tpStrike ? "line-through" : ""}`}
                      style={{
                        fontSize: `${Math.max(tpSize, 20)}px`,
                        transform: `translateY(-${tpScrollOffset}px)`,
                      }}
                    >
                      {script}
                    </p>
                  </div>
                  <span className="text-white text-[18px] leading-none shrink-0 ml-3">◂</span>
                </div>
              )}
              {promoQr.enabled && (
                <div
                  className="absolute right-3 bottom-3 w-[172px] rounded-[12px] border border-white/25 p-2.5 shadow-xl z-20"
                  style={{ backgroundColor: promoQr.bgColor || "#141414", color: promoQr.textColor || "#FFFFFF" }}
                >
                  <button
                    type="button"
                    onClick={() => updatePromoQr({ enabled: false })}
                    aria-label="Cerrar pop-up promo"
                    className="absolute -top-2 -right-2 w-5 h-5 rounded-full bg-white text-[#141414] text-[11px] font-bold flex items-center justify-center shadow"
                  >
                    ×
                  </button>
                  <p
                    className="text-[9px] font-semibold tracking-wider uppercase text-center rounded-full px-2 py-0.5 truncate"
                    style={{ backgroundColor: promoQr.textColor || "#FFFFFF", color: promoQr.bgColor || "#141414" }}
                  >
                    {promoQr.badge || "OFERTA"}
                  </p>
                  <p className="text-[19px] font-extrabold leading-tight text-center mt-1 tabular-nums truncate">
                    {promoQr.title}
                  </p>
                  <p className="text-[10px] opacity-85 text-center truncate">{promoQr.subtitle}</p>
                  <div className="mt-2 grid grid-cols-2 gap-1.5 items-center">
                    <img
                      src={promoQr.customImage || promoProduct.image}
                      alt={promoProduct.name}
                      className="w-full aspect-square rounded-[7px] object-cover bg-white"
                    />
                    <div className="bg-white rounded-[7px] p-1 flex flex-col items-center justify-center">
                      {promoQrImg ? (
                        <img src={promoQrImg} alt="Código QR real de la promo" className="w-full aspect-square object-contain" />
                      ) : (
                        <div className="w-full aspect-square bg-[#EBEBEB] rounded" />
                      )}
                      <span
                        className="text-[6.5px] font-bold leading-none mt-0.5 px-1.5 py-[2px] rounded text-white truncate max-w-full"
                        style={{ backgroundColor: promoQr.bgColor || "#141414" }}
                      >
                        {promoQr.qrLabel || "ESCANEA"}
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Barra limpia de controles debajo del video */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setPlaying((p) => !p)}
                  className="inline-flex items-center gap-1.5 min-h-[34px] px-3 rounded-[8px] bg-[#141414] text-white text-[12px] font-medium"
                >
                  {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  {playing ? "Pausar video" : "Reproducir"}
                </button>
                <button
                  type="button"
                  onClick={() => setTpPlaying((v) => !v)}
                  className="min-h-[34px] px-3 rounded-[8px] border border-[#E3E3E3] bg-white text-[12px] font-medium hover:bg-[#EBEBEB]"
                >
                  {tpPlaying ? "Parar guion" : "Leer guion"}
                </button>
                <div className="inline-flex items-center rounded-[8px] border border-[#E3E3E3] overflow-hidden bg-white">
                  <button type="button" onClick={() => setTpSize((s) => Math.max(14, s - 2))} className="min-h-[34px] px-2.5 text-[12px] hover:bg-[#EBEBEB]" title="Letra más pequeña">A−</button>
                  <button type="button" onClick={() => setTpSize((s) => Math.min(40, s + 2))} className="min-h-[34px] px-2.5 text-[12px] border-l border-[#E3E3E3] hover:bg-[#EBEBEB]" title="Letra más grande">A+</button>
                </div>
                <div className="inline-flex items-center rounded-[8px] border border-[#E3E3E3] overflow-hidden bg-white">
                  <button type="button" onClick={() => setTpSpeed((s) => Math.max(0.5, Number((s - 0.5).toFixed(1))))} className="min-h-[34px] px-2.5 text-[12px] hover:bg-[#EBEBEB]" title="Más lento">−Vel</button>
                  <span className="px-2 text-[11.5px] font-medium tabular-nums border-x border-[#E3E3E3]">{tpSpeed}x</span>
                  <button type="button" onClick={() => setTpSpeed((s) => Math.min(4, Number((s + 0.5).toFixed(1))))} className="min-h-[34px] px-2.5 text-[12px] hover:bg-[#EBEBEB]" title="Más rápido">+Vel</button>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setTpScrollOffset(0)}
                  className="min-h-[34px] px-2.5 rounded-[8px] border border-[#E3E3E3] bg-white text-[12px] hover:bg-[#EBEBEB]"
                >
                  Inicio
                </button>
                <button
                  type="button"
                  onClick={() => setTpExpanded(true)}
                  className="min-h-[34px] px-3 rounded-[8px] border border-[#141414] bg-white text-[12px] font-medium hover:bg-[#EBEBEB]"
                >
                  Pantalla grande ⤢
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <input
                type="range"
                min="0"
                max="90"
                value={currentSec}
                onChange={(e) => setCurrentSec(Number(e.target.value))}
                className="flex-1 min-w-[160px] accent-[#141414]"
                aria-label="Posición en la línea de tiempo"
              />
              <span className="text-[12px] text-[#565656] tabular-nums">
                Actual: <strong className="text-[#141414]">{fmtSec(currentEv.sec)} · {currentEv.label}</strong>
                {nextEv ? ` · Siguiente: ${fmtSec(nextEv.sec)}` : ""}
              </span>
            </div>
          </div>

          {/* Fila inferior: Productos y línea de tiempo */}
          <div className="grid gap-4 md:grid-cols-2">
          <div className="bg-white border border-[#E3E3E3] rounded-[12px] p-4 flex flex-col gap-2">
            <h2 className="text-[15px] font-semibold">Productos en emisión</h2>
            <div className="divide-y divide-[#E3E3E3]">
              {PRODUCTS.map((p) => {
                const isPinned = pinnedId === p.id;
                return (
                  <div key={p.id} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="flex items-center gap-3 min-w-0">
                      <img src={p.image} alt={p.name} className="w-11 h-11 rounded-[8px] object-cover border border-[#E3E3E3]" />
                      <div className="min-w-0">
                        <p className="text-[13.5px] font-semibold truncate">{p.name}</p>
                        <p className="text-[12px] text-[#565656] tabular-nums">{formatCOP(p.priceCOP)}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPinnedId(isPinned ? "" : p.id)}
                      className={`min-h-[34px] px-3 rounded-[8px] text-[12px] font-medium shrink-0 ${
                        isPinned
                          ? "bg-[#141414] text-white"
                          : "border border-[#E3E3E3] bg-white text-[#141414] hover:bg-[#EBEBEB]"
                      }`}
                    >
                      {isPinned ? "Retirar" : "Destacar"}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="bg-white border border-[#E3E3E3] rounded-[12px] p-4 flex flex-col gap-3 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[15px] font-semibold">Línea de tiempo comercial</h2>
              <span className="text-[11.5px] text-[#565656] tabular-nums">{events.length} evento(s)</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {events.map((ev) => (
                <div
                  key={ev.id}
                  className={`inline-flex items-center rounded-[7px] border text-[11.5px] max-w-full overflow-hidden ${
                    Math.abs(currentSec - ev.sec) <= 2
                      ? "bg-[#141414] text-white border-[#141414]"
                      : "bg-[#F6F6F6] text-[#141414] border-[#E3E3E3]"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setCurrentSec(ev.sec)}
                    className="px-2 py-1 inline-flex items-center gap-1 min-w-0 hover:opacity-80"
                  >
                    <span className="font-semibold tabular-nums shrink-0">{fmtSec(ev.sec)}</span>
                    <span className="truncate">{ev.label}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setEvents((prev) => prev.filter((item) => item.id !== ev.id))}
                    aria-label={`Eliminar evento ${ev.label}`}
                    title="Eliminar evento"
                    className={`px-1.5 py-1 text-[12px] leading-none border-l hover:opacity-75 ${
                      Math.abs(currentSec - ev.sec) <= 2
                        ? "border-white/20 text-white"
                        : "border-[#E3E3E3] text-[#565656] hover:text-[#141414]"
                    }`}
                  >
                    ×
                  </button>
                </div>
              ))}
              {events.length === 0 && (
                <p className="text-[12px] text-[#565656]">No hay eventos. Agrega uno abajo.</p>
              )}
            </div>
            <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-[#E3E3E3]">
              <div className="flex gap-2 flex-1 min-w-0">
                <input
                  type="number"
                  min="0"
                  max="90"
                  value={newEvSec}
                  onChange={(e) => setNewEvSec(e.target.value)}
                  className="w-16 shrink-0 min-h-[36px] px-2 rounded-[8px] border border-[#E3E3E3] text-[12.5px] tabular-nums"
                  placeholder="Seg"
                  aria-label="Segundo del evento"
                />
                <input
                  value={newEvLabel}
                  onChange={(e) => setNewEvLabel(e.target.value)}
                  placeholder="Nuevo evento..."
                  className="flex-1 min-w-0 min-h-[36px] px-2.5 rounded-[8px] border border-[#E3E3E3] text-[12.5px]"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  const label = newEvLabel.trim();
                  if (!label) return;
                  const sec = Math.max(0, Math.min(90, Number(newEvSec) || 0));
                  setEvents((prev) => [...prev, { id: "e-" + Date.now(), sec, type: "Evento", label }].sort((a, b) => a.sec - b.sec));
                  setNewEvLabel("");
                }}
                className="min-h-[36px] px-3.5 rounded-[8px] bg-[#141414] text-white text-[12px] font-medium sm:shrink-0"
              >
                Agregar
              </button>
            </div>
          </div>
          </div>

          <div className="bg-white border border-[#E3E3E3] rounded-[12px] px-4 py-3 flex items-center justify-between gap-2 text-[12.5px]">
            <span className="text-[#565656]">Último pedido de prueba:</span>
            <span className="font-semibold text-[#141414] tabular-nums">
              {latestOrder ? `${latestOrder.reference ?? "Pedido"} · ${formatCOP(Number(latestOrder.totalCOP) || 0)} (${latestOrder.paymentStatus ?? "Pendiente"})` : "Aún no hay pedidos"}
            </span>
          </div>
        </div>

        {/* Área 3: Panel plegable con 4 pestañas (Chat / IA / Teleprompter / Promos) */}
        {panelOpen && (
          <aside className="bg-white border border-[#E3E3E3] rounded-[12px] p-3.5 flex flex-col gap-3">
            <div className="grid grid-cols-4 gap-1 bg-[#EBEBEB] p-1 rounded-[8px] text-[11px] font-medium">
              {([
                { id: "chat", label: "Chat" },
                { id: "ia", label: "IA" },
                { id: "teleprompter", label: "Guion" },
                { id: "promos", label: "Promos" },
              ] as const).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSideTab(t.id)}
                  className={`py-1.5 rounded-[6px] transition-colors ${
                    sideTab === t.id ? "bg-white text-[#141414] font-semibold" : "text-[#565656]"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {sideTab === "chat" && (
              <div className="flex flex-col gap-2.5 text-[12.5px]">
                <p className="text-[11.5px] text-[#565656]">Mensajes simulados del modo demo.</p>
                <div className="flex flex-col gap-2 max-h-[300px] overflow-y-auto no-scrollbar">
                  {[
                    { author: "Laura M.", text: "¿Qué talla lleva la modelo?" },
                    { author: "Asistente IA", text: "Es algodón prelavado 100%, conserva su talla.", badge: "IA" },
                    { author: "Santiago R.", text: "¿Hacen envíos a Medellín?" },
                  ].map((m, i) => (
                    <div key={i} className="p-2.5 rounded-[8px] bg-[#F6F6F6] border border-[#E3E3E3]">
                      <div className="flex items-center gap-1.5 font-semibold text-[#141414]">
                        <span>{m.author}</span>
                        {m.badge && <span className="px-1.5 py-[1px] rounded bg-[#141414] text-white text-[9.5px]">{m.badge}</span>}
                      </div>
                      <p className="text-[#565656] mt-0.5">{m.text}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {sideTab === "ia" && (
              <div className="flex flex-col gap-2.5 text-[12.5px]">
                <label className="inline-flex items-center justify-between gap-2 cursor-pointer">
                  <span className="font-semibold">Agente 1 (Sala) activo</span>
                  <input
                    type="checkbox"
                    checked={Boolean(agentCfg.enabled)}
                    onChange={(e) => updateAgentCfg({ enabled: e.target.checked })}
                    className="w-4 h-4 accent-[#141414]"
                  />
                </label>
                <input
                  value={agentCfg.name}
                  onChange={(e) => updateAgentCfg({ name: e.target.value })}
                  placeholder="Nombre del agente"
                  className="min-h-[36px] px-2.5 rounded-[8px] border border-[#E3E3E3]"
                />
                <select
                  value={agentCfg.tone}
                  onChange={(e) => updateAgentCfg({ tone: e.target.value })}
                  className="min-h-[36px] px-2.5 rounded-[8px] border border-[#E3E3E3] bg-white"
                >
                  <option>Cercano y claro</option>
                  <option>Profesional</option>
                  <option>Directo y comercial</option>
                </select>
                <textarea
                  rows={3}
                  value={agentCfg.prompt}
                  onChange={(e) => updateAgentCfg({ prompt: e.target.value })}
                  className="w-full p-2.5 rounded-[8px] border border-[#E3E3E3] bg-[#F6F6F6]"
                />
                <label className="inline-flex items-center justify-center gap-1.5 min-h-[34px] px-2.5 rounded-[8px] border border-[#141414] bg-white text-[11.5px] font-medium cursor-pointer hover:bg-[#EBEBEB]">
                  <Upload className="w-3.5 h-3.5" /> Subir FAQ (.txt / .md / .csv)
                  <input
                    type="file"
                    accept=".txt,.md,.csv"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) updateAgentCfg({ knowledgeFile: f.name });
                    }}
                  />
                </label>
                {agentCfg.knowledgeFile && (
                  <p className="text-[11px] text-[#565656] truncate">FAQ: <strong>{agentCfg.knowledgeFile}</strong></p>
                )}
              </div>
            )}

            {sideTab === "teleprompter" && (
              <div className="flex flex-col gap-2.5 text-[12.5px]">
                <div className="flex items-start justify-between gap-2 pb-2 border-b border-[#E3E3E3]">
                  <div>
                    <p className="font-semibold text-[#141414]">Teleprompter</p>
                    <p className="text-[11px] text-[#565656]">Guion sobre el video solo visible para ti.</p>
                  </div>
                  <Switch checked={showTp} onChange={setShowTp} label="Mostrar teleprompter" />
                </div>
                <div className="flex items-center justify-between gap-1.5">
                  <div className="inline-flex items-center rounded-[7px] border border-[#E3E3E3] overflow-hidden bg-[#F6F6F6]">
                    <button type="button" onClick={() => setTpBold((v) => !v)} className={`px-2 py-1 text-[11.5px] font-bold ${tpBold ? "bg-[#141414] text-white" : "text-[#565656]"}`} title="Negrita">B</button>
                    <button type="button" onClick={() => setTpItalic((v) => !v)} className={`px-2 py-1 text-[11.5px] italic border-l border-[#E3E3E3] ${tpItalic ? "bg-[#141414] text-white" : "text-[#565656]"}`} title="Cursiva">I</button>
                    <button type="button" onClick={() => setTpUnderline((v) => !v)} className={`px-2 py-1 text-[11.5px] underline border-l border-[#E3E3E3] ${tpUnderline ? "bg-[#141414] text-white" : "text-[#565656]"}`} title="Subrayado">U</button>
                    <button type="button" onClick={() => setTpStrike((v) => !v)} className={`px-2 py-1 text-[11.5px] line-through border-l border-[#E3E3E3] ${tpStrike ? "bg-[#141414] text-white" : "text-[#565656]"}`} title="Tachado">S</button>
                  </div>
                  <div className="flex items-center gap-1">
                    <button type="button" onClick={() => setTpSize((s) => Math.max(11, s - 1))} className="px-2 py-1 rounded border border-[#E3E3E3] text-[11px]">A−</button>
                    <button type="button" onClick={() => setTpSize((s) => Math.min(22, s + 1))} className="px-2 py-1 rounded border border-[#E3E3E3] text-[11px]">A+</button>
                  </div>
                </div>
                <textarea
                  rows={6}
                  value={script}
                  onChange={(e) => setScript(e.target.value)}
                  className="w-full p-2.5 rounded-[8px] border border-[#E3E3E3] bg-[#F6F6F6] text-[12.5px] leading-snug"
                  placeholder="Escribe tu guion aquí..."
                />
                <div className="flex items-center gap-2 text-[11.5px] text-[#565656]">
                  <span>Velocidad</span>
                  <input
                    type="range"
                    min="0.5"
                    max="3"
                    step="0.5"
                    value={tpSpeed}
                    onChange={(e) => setTpSpeed(Number(e.target.value))}
                    className="flex-1 accent-[#141414]"
                    aria-label="Velocidad del teleprompter"
                  />
                  <button
                    type="button"
                    onClick={() => setTpScrollOffset(0)}
                    className="px-2 py-0.5 rounded border border-[#E3E3E3] bg-white text-[#141414] hover:bg-[#EBEBEB]"
                  >
                    Inicio
                  </button>
                </div>
                <label className="inline-flex items-center justify-center gap-1.5 min-h-[34px] px-2.5 rounded-[8px] border border-[#E3E3E3] bg-white text-[11.5px] font-medium cursor-pointer hover:bg-[#EBEBEB]">
                  <Upload className="w-3.5 h-3.5" /> Cargar guion (.txt / .md)
                  <input type="file" accept=".txt,.md" className="hidden" onChange={handleFile} />
                </label>
              </div>
            )}

            {sideTab === "promos" && (
              <div className="flex flex-col gap-2.5 text-[12.5px]">
                <div className="flex items-start justify-between gap-2 pb-2 border-b border-[#E3E3E3]">
                  <div>
                    <p className="font-semibold text-[#141414]">Pop-up Promo QR</p>
                    <p className="text-[11px] text-[#565656]">Tarjeta flotante con oferta y QR sobre el video.</p>
                  </div>
                  <Switch
                    checked={Boolean(promoQr.enabled)}
                    onChange={(v) => updatePromoQr({ enabled: v })}
                    label="Activar pop-up Promo QR"
                  />
                </div>
                <div className="flex flex-col gap-2">
                  <input
                    value={promoQr.badge}
                    onChange={(e) => updatePromoQr({ badge: e.target.value })}
                    placeholder="Etiqueta (ej. OFERTA ESPECIAL)"
                    className="min-h-[34px] px-2.5 rounded-[8px] border border-[#E3E3E3] text-[12px]"
                  />
                  <div className="grid grid-cols-2 gap-1.5">
                    <input
                      value={promoQr.title}
                      onChange={(e) => updatePromoQr({ title: e.target.value })}
                      placeholder="Ej. 20% OFF"
                      className="min-h-[34px] px-2.5 rounded-[8px] border border-[#E3E3E3] text-[12px] font-semibold"
                    />
                    <input
                      value={promoQr.subtitle}
                      onChange={(e) => updatePromoQr({ subtitle: e.target.value })}
                      placeholder="Subtítulo"
                      className="min-h-[34px] px-2.5 rounded-[8px] border border-[#E3E3E3] text-[12px]"
                    />
                  </div>
                  <select
                    value={promoQr.productId}
                    onChange={(e) => updatePromoQr({ productId: e.target.value })}
                    className="min-h-[34px] px-2.5 rounded-[8px] border border-[#E3E3E3] bg-white text-[12px]"
                  >
                    {PRODUCTS.map((p) => (
                      <option key={p.id} value={p.id}>{p.name} ({formatCOP(p.priceCOP)})</option>
                    ))}
                  </select>
                  <CtaUrlField
                    size="sm"
                    id="control-promo-qr-url"
                    label="Enlace del QR (https://...)"
                    value={promoQr.url ?? ""}
                    onChange={(raw) => updatePromoQr({ url: raw })}
                    placeholder="https://..."
                    helper="Vacío: lleva a la sala."
                  />
                  <div className="grid grid-cols-3 gap-1.5 text-[11px]">
                    <label className="flex flex-col gap-1">
                      <span className="text-[#565656]">Fondo</span>
                      <input
                        type="color"
                        value={promoQr.bgColor || "#141414"}
                        onChange={(e) => updatePromoQr({ bgColor: e.target.value })}
                        className="w-full h-8 rounded border border-[#E3E3E3] cursor-pointer bg-white p-0.5"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="text-[#565656]">Texto</span>
                      <input
                        type="color"
                        value={promoQr.textColor || "#FFFFFF"}
                        onChange={(e) => updatePromoQr({ textColor: e.target.value })}
                        className="w-full h-8 rounded border border-[#E3E3E3] cursor-pointer bg-white p-0.5"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="text-[#565656]">QR</span>
                      <input
                        type="color"
                        value={promoQr.qrColor || "#141414"}
                        onChange={(e) => updatePromoQr({ qrColor: e.target.value })}
                        className="w-full h-8 rounded border border-[#E3E3E3] cursor-pointer bg-white p-0.5"
                      />
                    </label>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <input
                      value={promoQr.qrLabel || ""}
                      onChange={(e) => updatePromoQr({ qrLabel: e.target.value })}
                      placeholder="Texto QR (ESCANEA)"
                      className="min-h-[34px] px-2.5 rounded-[8px] border border-[#E3E3E3] text-[12px]"
                    />
                    <label className="inline-flex items-center justify-center gap-1 min-h-[34px] px-2 rounded-[8px] border border-[#E3E3E3] bg-white text-[11.5px] font-medium cursor-pointer hover:bg-[#EBEBEB]">
                      <Upload className="w-3.5 h-3.5" /> Imagen
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          const reader = new FileReader();
                          reader.onload = () => updatePromoQr({ customImage: String(reader.result || "") });
                          reader.readAsDataURL(file);
                        }}
                      />
                    </label>
                  </div>
                  {promoQr.customImage && (
                    <button
                      type="button"
                      onClick={() => updatePromoQr({ customImage: "" })}
                      className="text-[11px] text-[#565656] underline text-left"
                    >
                      Usar foto del producto seleccionado
                    </button>
                  )}
                  {promoQrImg && (
                    <a
                      href={promoQrImg}
                      download="promo-qr.png"
                      className="inline-flex items-center justify-center min-h-[34px] px-3 rounded-[8px] border border-[#141414] bg-white text-[12px] font-medium text-[#141414] hover:bg-[#EBEBEB]"
                    >
                      Descargar QR real (PNG)
                    </a>
                  )}
                </div>
                <div className="p-2.5 rounded-[8px] bg-[#F6F6F6] border border-[#E3E3E3] mt-1">
                  <p className="font-semibold">Cupón LIVE10 (-10%)</p>
                  <p className="text-[#565656] text-[11.5px]">Se activa en el segundo 01:15.</p>
                </div>
                <Link to="/ofertas" className="text-[12px] font-medium underline text-[#141414]">
                  Administrar en Ofertas y cupones
                </Link>
              </div>
            )}
          </aside>
        )}
      </div>

      {/* Teleprompter en pantalla completa para leer cómodo */}
      {tpExpanded && (
        <div className="fixed inset-0 z-50 bg-black/95 flex flex-col justify-between p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 text-white border-b border-white/15 pb-3">
            <div>
              <p className="text-[16px] font-semibold">Teleprompter · Pantalla grande</p>
              <p className="text-[12px] text-white/70">Solo visible para ti durante la transmisión.</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setTpPlaying((v) => !v)}
                className="min-h-[36px] px-4 rounded-[8px] bg-white text-[#141414] text-[13px] font-semibold"
              >
                {tpPlaying ? "Parar" : "Iniciar lectura"}
              </button>
              <button type="button" onClick={() => setTpSize((s) => Math.max(18, s - 4))} className="min-h-[36px] px-3 rounded-[8px] bg-white/15 text-white text-[13px] font-medium hover:bg-white/25">A−</button>
              <span className="text-[12px] text-white/80 tabular-nums">{Math.max(tpSize, 28)}px</span>
              <button type="button" onClick={() => setTpSize((s) => Math.min(64, Math.max(s, 28) + 4))} className="min-h-[36px] px-3 rounded-[8px] bg-white/15 text-white text-[13px] font-medium hover:bg-white/25">A+</button>
              <button type="button" onClick={() => setTpSpeed((s) => Math.max(0.5, Number((s - 0.5).toFixed(1))))} className="min-h-[36px] px-3 rounded-[8px] bg-white/15 text-white text-[13px] font-medium hover:bg-white/25">Más lento</button>
              <span className="text-[12px] text-white/80 tabular-nums">{tpSpeed}x</span>
              <button type="button" onClick={() => setTpSpeed((s) => Math.min(4, Number((s + 0.5).toFixed(1))))} className="min-h-[36px] px-3 rounded-[8px] bg-white/15 text-white text-[13px] font-medium hover:bg-white/25">Más rápido</button>
              <button type="button" onClick={() => setTpScrollOffset(0)} className="min-h-[36px] px-3 rounded-[8px] bg-white/15 text-white text-[13px] font-medium hover:bg-white/25">Inicio</button>
              <button type="button" onClick={() => setTpExpanded(false)} className="min-h-[36px] px-3.5 rounded-[8px] border border-white/40 text-white text-[13px] font-medium hover:bg-white/15">Cerrar</button>
            </div>
          </div>
          <div
            className="flex-1 flex items-center justify-center overflow-hidden my-6 px-4"
            style={{
              WebkitMaskImage: "linear-gradient(to bottom, transparent 0%, black 20%, black 80%, transparent 100%)",
              maskImage: "linear-gradient(to bottom, transparent 0%, black 20%, black 80%, transparent 100%)",
            }}
          >
            <span className="text-white text-[28px] shrink-0 mr-4">▸</span>
            <p
              className={`max-w-[920px] text-white text-center leading-relaxed whitespace-pre-line transition-transform duration-500 ease-linear ${tpBold ? "font-semibold" : "font-normal"} ${tpItalic ? "italic" : ""} ${tpUnderline ? "underline" : ""} ${tpStrike ? "line-through" : ""}`}
              style={{
                fontSize: `${Math.max(tpSize, 28)}px`,
                transform: `translateY(-${tpScrollOffset}px)`,
              }}
            >
              {script}
            </p>
            <span className="text-white text-[28px] shrink-0 ml-4">◂</span>
          </div>
          <div className="text-center text-[12px] text-white/60">
            Consejo: puedes editar el texto desde la pestaña «Guion» en la Sala de control.
          </div>
        </div>
      )}
    </div>
  );
}
