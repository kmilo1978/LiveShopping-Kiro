import { useState, type ChangeEvent } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ExternalLink, Upload } from "lucide-react";
import { PRODUCTS, formatCOP } from "../data/store";

const DEFAULT_SCRIPT = `00:00 · ¡Bienvenidos a Colección Esenciales! Hoy arrancamos con la Camiseta Básica blanca ($69.900).
00:30 · Pasamos a la Camiseta Premium negra ($99.900), recuerden que la talla XL está agotada.
01:00 · Cerramos con la Gorra Negra talla única ($39.900). Toca Comprar en tu pantalla.`;

export function BroadcastControlPage() {
  const [pinnedId, setPinnedId] = useState("cam-01");
  const [showTp, setShowTp] = useState(true);
  const [script, setScript] = useState(DEFAULT_SCRIPT);
  const [tpSize, setTpSize] = useState(18);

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

      {/* Dos columnas: Video | Productos */}
      <div className="grid lg:grid-cols-[360px_1fr] gap-5 items-start">
        <div className="bg-[#141414] rounded-[12px] overflow-hidden border border-[#E3E3E3] relative aspect-[9/14] max-h-[540px] mx-auto w-full">
          <img src="/images/live-stage.png" alt="Monitor de emisión" className="w-full h-full object-cover object-top" />
          <div className="absolute top-3 left-3 px-2.5 py-1 rounded-[8px] bg-[#141414]/75 text-white text-[12px] tabular-nums">
            00:12 / 01:30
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
