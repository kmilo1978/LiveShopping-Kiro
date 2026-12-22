import { useState } from "react";
import { Link } from "react-router-dom";
import { Plus, Clock, Radio, CheckCircle2, FileText } from "lucide-react";
import { BROADCASTS, type Broadcast } from "../data/store";

const TABS: Array<"Todas" | Broadcast["status"]> = ["Todas", "Programada", "En vivo", "Finalizada"];

function StatusBadge({ status }: { status: Broadcast["status"] }) {
  if (status === "En vivo") {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#141414] text-white text-[12px] font-medium">
        <Radio className="w-3.5 h-3.5" /> En vivo
      </span>
    );
  }
  if (status === "Programada") {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#EBEBEB] text-[#141414] text-[12px] font-medium">
        <Clock className="w-3.5 h-3.5" /> Programada
      </span>
    );
  }
  if (status === "Finalizada") {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-[#E3E3E3] bg-white text-[#141414] text-[12px] font-medium">
        <CheckCircle2 className="w-3.5 h-3.5" /> Finalizada
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-[#E3E3E3] bg-[#F6F6F6] text-[#565656] text-[12px] font-medium">
      <FileText className="w-3.5 h-3.5" /> Borrador
    </span>
  );
}

export function BroadcastsPage() {
  const [tab, setTab] = useState<"Todas" | Broadcast["status"]>("Todas");
  const list = tab === "Todas" ? BROADCASTS : BROADCASTS.filter((b) => b.status === tab);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[26px] leading-[32px] font-semibold tracking-[-0.02em]">Transmisiones</h1>
        <Link
          to="/transmisiones/nueva"
          className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-[8px] bg-[#141414] text-white text-[14px] font-medium hover:opacity-90"
        >
          <Plus className="w-4 h-4" />
          Nueva transmisión
        </Link>
      </div>

      {/* Pestañas */}
      <div className="flex items-center gap-1 border-b border-[#E3E3E3] overflow-x-auto no-scrollbar">
        {TABS.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`min-h-[44px] px-3 text-[14px] whitespace-nowrap border-b-2 transition-colors ${
              tab === t
                ? "border-[#141414] text-[#141414] font-semibold"
                : "border-transparent text-[#565656] hover:text-[#141414]"
            }`}
          >
            {t === "Programada" ? "Programadas" : t === "Finalizada" ? "Finalizadas" : t}
          </button>
        ))}
      </div>

      {/* Tabla escritorio / Lista compacta móvil */}
      <div className="bg-white border border-[#E3E3E3] rounded-[12px] overflow-hidden">
        <div className="hidden md:grid grid-cols-[1.6fr_0.8fr_0.9fr_0.9fr_0.8fr] gap-4 px-4 py-3 border-b border-[#E3E3E3] text-[13px] font-medium text-[#565656]">
          <span>Transmisión</span>
          <span>Modalidad</span>
          <span>Fecha</span>
          <span>Estado</span>
          <span className="text-right">Acción</span>
        </div>
        <div className="divide-y divide-[#E3E3E3]">
          {list.length === 0 ? (
            <div className="p-8 text-center text-[14px] text-[#565656]">
              No hay transmisiones en este estado.
            </div>
          ) : (
            list.map((b) => (
              <div
                key={b.id}
                className="flex flex-col md:grid md:grid-cols-[1.6fr_0.8fr_0.9fr_0.9fr_0.8fr] gap-3 md:gap-4 px-4 py-3 md:items-center min-h-[72px]"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <img
                    src={b.thumbnail}
                    alt={b.title}
                    className="w-11 h-11 rounded-[8px] object-cover border border-[#E3E3E3] bg-[#F6F6F6] shrink-0"
                  />
                  <span className="text-[14px] font-semibold truncate">{b.title}</span>
                </div>
                <span className="text-[14px] text-[#565656]">{b.mode}</span>
                <span className="text-[14px] text-[#565656] tabular-nums">{b.dateLabel}</span>
                <div>
                  <StatusBadge status={b.status} />
                </div>
                <div className="md:text-right">
                  <Link
                    to={b.status === "Borrador" ? "/transmisiones/nueva" : `/transmisiones/${b.id}`}
                    className="inline-flex items-center justify-center min-h-[40px] px-3.5 rounded-[8px] border border-[#E3E3E3] bg-white text-[13px] font-medium text-[#141414] hover:bg-[#EBEBEB]"
                  >
                    {b.actionLabel}
                  </Link>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
