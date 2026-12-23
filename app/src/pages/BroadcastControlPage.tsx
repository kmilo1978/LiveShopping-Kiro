import { useState, type ChangeEvent } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ExternalLink, Upload } from "lucide-react";
import { PRODUCTS, formatCOP } from "../data/store";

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
  const [showTp, setShowTp] = useState(true);
  const [script, setScript] = useState(DEFAULT_SCRIPT);
  const [tpSize, setTpSize] = useState(18);
  const [currentSec, setCurrentSec] = useState(12);
  const [events, setEvents] = useState(DEFAULT_EVENTS);
  const [newEvSec, setNewEvSec] = useState("50");
  const [newEvLabel, setNewEvLabel] = useState("");
  const [showAgentConfig, setShowAgentConfig] = useState(true);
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
          };
    } catch {
      return {
        name: "Asistente de la tienda",
        tone: "Cercano y claro",
        prompt: "Responde dudas sobre tallas, precios y envíos usando solo datos reales del catálogo.",
        knowledgeFile: "",
      };
    }
  });
  function updateAgentCfg(patch: Partial<typeof agentCfg>) {
    setAgentCfg((prev: typeof agentCfg) => {
      const next = { ...prev, ...patch };
      localStorage.setItem("mi_tienda_live_agent_v1", JSON.stringify(next));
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

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            to="/transmisiones"
            className="inline-flex items-center justify-center w-[40px] h-[40px] rounded-[8px] border border-[#E3E3E3] bg-white hover:bg-[#EBEBEB]"
            aria-label="Volver"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <h1 className="text-[22px] leading-[28px] font-semibold">Colección Esenciales</h1>
            <p className="text-[13px] text-[#565656]">Emisión programada · Pregrabada · 01:30</p>
          </div>
        </div>
        <Link
          to="/v/coleccion-esenciales"
          className="inline-flex items-center gap-2 min-h-[40px] px-3.5 rounded-[8px] bg-[#141414] text-white text-[13px] font-medium"
        >
          <ExternalLink className="w-4 h-4" /> Abrir sala pública
        </Link>
      </div>

      {/* Dos columnas compactas: Video | Productos */}
      <div className="grid lg:grid-cols-[260px_1fr] gap-4 items-start">
        <div className="bg-[#141414] rounded-[12px] overflow-hidden border border-[#E3E3E3] relative aspect-[9/14] max-h-[390px] mx-auto w-full">
          <img src="/images/live-stage.png" alt="Monitor de emisión" className="w-full h-full object-cover object-top" />
          <div className="absolute top-3 left-3 px-2.5 py-1 rounded-[8px] bg-[#141414]/75 text-white text-[12px] tabular-nums">
            {fmtSec(currentSec)} / 01:30
          </div>
        </div>

        <div className="bg-white border border-[#E3E3E3] rounded-[12px] p-4 flex flex-col gap-3">
          <h2 className="text-[16px] font-semibold">Productos en emisión</h2>
          <div className="divide-y divide-[#E3E3E3]">
            {PRODUCTS.map((p) => {
              const isPinned = pinnedId === p.id;
              return (
                <div key={p.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <img src={p.image} alt={p.name} className="w-12 h-12 rounded-[8px] object-cover border border-[#E3E3E3]" />
                    <div className="min-w-0">
                      <p className="text-[14px] font-semibold truncate">{p.name}</p>
                      <p className="text-[13px] text-[#565656] tabular-nums">{formatCOP(p.priceCOP)}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPinnedId(isPinned ? "" : p.id)}
                    className={`min-h-[40px] px-3.5 rounded-[8px] text-[13px] font-medium shrink-0 ${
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
      </div>

      {/* Línea de tiempo comercial (00:00 – 01:30) */}
      <section className="bg-white border border-[#E3E3E3] rounded-[12px] p-5 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-[18px] font-semibold">Línea de tiempo comercial</h2>
            <p className="text-[13px] text-[#565656]">Haz clic en cualquier evento para previsualizar ese segundo exacto (00:00 – 01:30).</p>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-[#EBEBEB] text-[12px] font-medium tabular-nums">
            Tiempo actual: {fmtSec(currentSec)}
          </span>
        </div>

        <input
          type="range"
          min="0"
          max="90"
          value={currentSec}
          onChange={(e) => setCurrentSec(Number(e.target.value))}
          className="w-full accent-[#141414]"
          aria-label="Posición en la línea de tiempo"
        />

        <div className="flex flex-wrap gap-2">
          {events.map((ev) => (
            <button
              key={ev.id}
              type="button"
              onClick={() => setCurrentSec(ev.sec)}
              className={`px-3 py-1.5 rounded-[8px] border text-[12px] inline-flex items-center gap-1.5 ${
                Math.abs(currentSec - ev.sec) <= 2
                  ? "bg-[#141414] text-white border-[#141414]"
                  : "bg-[#F6F6F6] text-[#141414] border-[#E3E3E3] hover:bg-[#EBEBEB]"
              }`}
            >
              <span className="font-semibold tabular-nums">{fmtSec(ev.sec)}</span>
              <span>{ev.type}: {ev.label}</span>
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-2 pt-2 border-t border-[#E3E3E3]">
          <input
            type="number"
            min="0"
            max="90"
            value={newEvSec}
            onChange={(e) => setNewEvSec(e.target.value)}
            className="w-20 min-h-[38px] px-2.5 rounded-[8px] border border-[#E3E3E3] text-[13px] tabular-nums"
            placeholder="Seg"
          />
          <input
            value={newEvLabel}
            onChange={(e) => setNewEvLabel(e.target.value)}
            placeholder="Nuevo evento (ej. Mostrar detalle cuello)"
            className="flex-1 min-w-[180px] min-h-[38px] px-3 rounded-[8px] border border-[#E3E3E3] text-[13px]"
          />
          <button
            type="button"
            onClick={() => {
              const label = newEvLabel.trim();
              if (!label) return;
              const sec = Math.max(0, Math.min(90, Number(newEvSec) || 0));
              setEvents((prev) => [...prev, { id: "e-" + Date.now(), sec, type: "Evento", label }].sort((a, b) => a.sec - b.sec));
              setNewEvLabel("");
            }}
            className="min-h-[38px] px-3.5 rounded-[8px] bg-[#141414] text-white text-[13px] font-medium"
          >
            Agregar evento
          </button>
        </div>
        {showAgentConfig && (
          <div className="border-t border-[#E3E3E3] pt-4 grid sm:grid-cols-2 gap-3 text-[13px]">
            <div className="flex flex-col gap-1">
              <label className="text-[12px] font-medium text-[#565656]">Nombre del agente</label>
              <input
                value={agentCfg.name}
                onChange={(e) => updateAgentCfg({ name: e.target.value })}
                className="min-h-[40px] px-3 rounded-[8px] border border-[#E3E3E3]"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-[12px] font-medium text-[#565656]">Tono</label>
              <select
                value={agentCfg.tone}
                onChange={(e) => updateAgentCfg({ tone: e.target.value })}
                className="min-h-[40px] px-3 rounded-[8px] border border-[#E3E3E3] bg-white"
              >
                <option>Cercano y claro</option>
                <option>Profesional</option>
                <option>Directo y comercial</option>
                <option>Juvenil</option>
              </select>
            </div>
            <div className="sm:col-span-2 flex flex-col gap-1">
              <label className="text-[12px] font-medium text-[#565656]">Prompt / instrucciones de marca</label>
              <textarea
                rows={3}
                value={agentCfg.prompt}
                onChange={(e) => updateAgentCfg({ prompt: e.target.value })}
                className="w-full p-3 rounded-[8px] border border-[#E3E3E3] bg-[#F6F6F6]"
              />
            </div>
            <div className="sm:col-span-2 flex flex-wrap items-center gap-3">
              <label className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-[8px] border border-[#141414] bg-white text-[12px] font-medium cursor-pointer hover:bg-[#EBEBEB]">
                <Upload className="w-3.5 h-3.5" />
                Subir archivo FAQ / conocimiento (.txt / .md / .csv)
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
                <span className="text-[12px] text-[#565656]">Archivo cargado: <strong>{agentCfg.knowledgeFile}</strong></span>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Agente de IA e interacciones (aprobación humana, persistente) */}
      <section className="bg-white border border-[#E3E3E3] rounded-[12px] p-5 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-[18px] font-semibold">Agente de IA e interacciones</h2>
            <p className="text-[13px] text-[#565656]">Responde solo con datos verificados del catálogo y FAQ. Nunca inventa stock ni descuentos.</p>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-[#EBEBEB] text-[12px] font-medium">
            Modo: Mixto · Aprobación humana
          </span>
        </div>
        <div className="grid sm:grid-cols-2 gap-3 text-[13px]">
          <div className="p-3.5 rounded-[10px] border border-[#E3E3E3] bg-[#F6F6F6] flex flex-col gap-1">
            <div className="flex items-center justify-between gap-2">
              <p className="font-semibold text-[#141414]">Agente 1 · {agentCfg.name}</p>
              <button
                type="button"
                onClick={() => setShowAgentConfig((v) => !v)}
                className="px-2 py-0.5 rounded-full bg-white border border-[#E3E3E3] text-[11px] font-medium hover:bg-[#EBEBEB]"
              >
                {showAgentConfig ? "Ocultar ajustes" : "Personalizar"}
              </button>
            </div>
            <p className="text-[#565656]">Responde tallas, precios y disponibilidad en la transmisión. Tono: {agentCfg.tone}.</p>
          </div>
          <div className="p-3.5 rounded-[10px] border border-[#E3E3E3] bg-[#F6F6F6] flex flex-col gap-1">
            <div className="flex items-center justify-between gap-2">
              <p className="font-semibold text-[#141414]">Agente 2 · Ventas WhatsApp (Lety.ai)</p>
              <span className="px-2 py-0.5 rounded-full bg-white border border-[#E3E3E3] text-[11px] font-medium">Pendiente API</span>
            </div>
            <p className="text-[#565656]">Cierra ventas y recupera carritos abandonados por WhatsApp conectado a Lety.ai.</p>
          </div>
        </div>
        {showAgentConfig && (
          <div className="border-t border-[#E3E3E3] pt-4 grid sm:grid-cols-2 gap-3 text-[13px]">
            <div className="flex flex-col gap-1">
              <label className="text-[12px] font-medium text-[#565656]">Nombre del agente</label>
              <input
                value={agentCfg.name}
                onChange={(e) => updateAgentCfg({ name: e.target.value })}
                className="min-h-[40px] px-3 rounded-[8px] border border-[#E3E3E3]"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-[12px] font-medium text-[#565656]">Tono</label>
              <select
                value={agentCfg.tone}
                onChange={(e) => updateAgentCfg({ tone: e.target.value })}
                className="min-h-[40px] px-3 rounded-[8px] border border-[#E3E3E3] bg-white"
              >
                <option>Cercano y claro</option>
                <option>Profesional</option>
                <option>Directo y comercial</option>
                <option>Juvenil</option>
              </select>
            </div>
            <div className="sm:col-span-2 flex flex-col gap-1">
              <label className="text-[12px] font-medium text-[#565656]">Prompt / instrucciones de marca</label>
              <textarea
                rows={3}
                value={agentCfg.prompt}
                onChange={(e) => updateAgentCfg({ prompt: e.target.value })}
                className="w-full p-3 rounded-[8px] border border-[#E3E3E3] bg-[#F6F6F6]"
              />
            </div>
            <div className="sm:col-span-2 flex flex-wrap items-center gap-3">
              <label className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-[8px] border border-[#141414] bg-white text-[12px] font-medium cursor-pointer hover:bg-[#EBEBEB]">
                <Upload className="w-3.5 h-3.5" />
                Subir archivo FAQ / conocimiento (.txt / .md / .csv)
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
                <span className="text-[12px] text-[#565656]">Archivo cargado: <strong>{agentCfg.knowledgeFile}</strong></span>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Teleprompter interno (solo uso interno del vendedor) */}
      <section className="bg-white border border-[#E3E3E3] rounded-[12px] p-5 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-[18px] font-semibold">Teleprompter interno</h2>
              <span className="px-2.5 py-0.5 rounded-full bg-[#EBEBEB] text-[11px] font-medium text-[#141414]">
                Solo uso interno
              </span>
            </div>
            <p className="text-[13px] text-[#565656]">Los compradores nunca ven este guion en la sala pública.</p>
          </div>
          <label className="inline-flex items-center gap-2 cursor-pointer select-none min-h-[44px]">
            <span className="text-[14px] font-medium">Mostrar teleprompter</span>
            <input
              type="checkbox"
              checked={showTp}
              onChange={(e) => setShowTp(e.target.checked)}
              className="w-5 h-5 accent-[#141414]"
            />
          </label>
        </div>

        {showTp && (
          <div className="flex flex-col gap-3 border-t border-[#E3E3E3] pt-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <label className="inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-[8px] border border-[#141414] bg-white text-[13px] font-medium cursor-pointer hover:bg-[#EBEBEB]">
                  <Upload className="w-4 h-4" />
                  Subir script (.txt / .md)
                  <input type="file" accept=".txt,.md" onChange={handleFile} className="hidden" />
                </label>
                <button
                  type="button"
                  onClick={() => setScript("")}
                  className="min-h-[40px] px-3 text-[13px] text-[#565656] hover:text-[#141414] underline"
                >
                  Limpiar
                </button>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-[13px] text-[#565656] mr-1">Tamaño</span>
                <button
                  type="button"
                  onClick={() => setTpSize((s) => Math.max(12, s - 2))}
                  className="w-[40px] h-[40px] rounded-[8px] border border-[#E3E3E3] bg-white font-semibold hover:bg-[#EBEBEB]"
                >
                  A−
                </button>
                <span className="w-11 text-center text-[13px] tabular-nums">{tpSize}px</span>
                <button
                  type="button"
                  onClick={() => setTpSize((s) => Math.min(36, s + 2))}
                  className="w-[40px] h-[40px] rounded-[8px] border border-[#E3E3E3] bg-white font-semibold hover:bg-[#EBEBEB]"
                >
                  A+
                </button>
              </div>
            </div>
            <textarea
              value={script}
              onChange={(e) => setScript(e.target.value)}
              rows={4}
              placeholder="Pega aquí tu guion..."
              className="w-full p-3 rounded-[8px] border border-[#E3E3E3] bg-[#F6F6F6] text-[14px] focus:outline-none focus:ring-2 focus:ring-[#141414]"
            />
            <div
              className="bg-[#141414] text-white rounded-[12px] p-5 leading-relaxed whitespace-pre-line max-h-[240px] overflow-y-auto no-scrollbar"
              style={{ fontSize: `${tpSize}px` }}
            >
              {script || "Pega un guion o sube un archivo .txt para verlo aquí."}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
