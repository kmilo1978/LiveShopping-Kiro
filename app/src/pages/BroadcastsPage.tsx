import { useState } from "react";
import { Link } from "react-router-dom";
import {
  Plus,
  Clock,
  Radio,
  CheckCircle2,
  FileText,
  Copy,
  MoreVertical,
  Play,
  Pause,
  XCircle,
  QrCode,
  Share2,
  ExternalLink,
  Archive,
  X,
} from "lucide-react";
import { formatCOP, type Broadcast } from "../data/store";
import { useStore } from "../data/StoreContext";

const TABS: Array<{ id: "Todas" | Broadcast["status"]; label: string }> = [
  { id: "Todas", label: "Todas" },
  { id: "Borrador", label: "Borradores" },
  { id: "Programada", label: "Programadas" },
  { id: "En vivo", label: "En directo" },
  { id: "Pregrabada activa", label: "Pregrabada activa" },
  { id: "Pausada", label: "Pausadas" },
  { id: "Finalizada", label: "Finalizadas" },
  { id: "Cancelada", label: "Canceladas" },
];

function StatusBadge({ status }: { status: Broadcast["status"] }) {
  if (status === "En vivo") {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#DC2626] text-white text-[12px] font-medium whitespace-nowrap">
        <Radio className="w-3.5 h-3.5" /> En directo
      </span>
    );
  }
  if (status === "Pregrabada activa") {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#141414] text-white text-[12px] font-medium whitespace-nowrap">
        <Play className="w-3.5 h-3.5" /> Pregrabada activa
      </span>
    );
  }
  if (status === "Pausada") {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#EBEBEB] text-[#141414] text-[12px] font-medium whitespace-nowrap">
        <Pause className="w-3.5 h-3.5" /> Pausada
      </span>
    );
  }
  if (status === "Programada") {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#EBEBEB] text-[#141414] text-[12px] font-medium whitespace-nowrap">
        <Clock className="w-3.5 h-3.5" /> Programada
      </span>
    );
  }
  if (status === "Finalizada") {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-[#E3E3E3] bg-white text-[#141414] text-[12px] font-medium whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5" /> Finalizada
      </span>
    );
  }
  if (status === "Cancelada") {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-[#E3E3E3] bg-[#F6F6F6] text-[#565656] line-through text-[12px] font-medium whitespace-nowrap">
        <XCircle className="w-3.5 h-3.5" /> Cancelada
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-[#E3E3E3] bg-[#F6F6F6] text-[#565656] text-[12px] font-medium whitespace-nowrap">
      <FileText className="w-3.5 h-3.5" /> Borrador
    </span>
  );
}

export function BroadcastsPage() {
  const { broadcasts, addBroadcast, updateBroadcast, removeBroadcast } = useStore();
  const [tab, setTab] = useState<"Todas" | Broadcast["status"]>("Todas");
  const [modeFilter, setModeFilter] = useState<"Todos" | "Directo" | "Pregrabada">("Todos");
  const [search, setSearch] = useState("");
  const [toastMsg, setToastMsg] = useState("");
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [qrTarget, setQrTarget] = useState<Broadcast | null>(null);

  function notify(msg: string) {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(""), 3000);
  }

  const list = broadcasts.filter((b) => {
    const matchTab = tab === "Todas" || b.status === tab;
    const matchMode = modeFilter === "Todos" || b.mode === modeFilter;
    const q = search.trim().toLowerCase();
    const matchSearch =
      !q ||
      b.title.toLowerCase().includes(q) ||
      (b.internalName ?? "").toLowerCase().includes(q);
    return matchTab && matchMode && matchSearch;
  });

  function handleDuplicate(b: Broadcast) {
    const suffix = Math.floor(Math.random() * 90 + 10);
    addBroadcast({
      slug: `${b.slug}-copia-${suffix}`,
      title: `${b.title} (Copia)`,
      internalName: `${b.internalName || b.title} · Copia`,
      mode: b.mode,
      dateLabel: "Sin fecha",
      status: "Borrador",
      durationSec: b.durationSec,
      thumbnail: b.thumbnail,
      actionLabel: "Continuar",
      demoOrders: 0,
      demoRevenueCOP: 0,
    });
    setOpenMenuId(null);
    notify(`«${b.title}» se duplicó como borrador independiente.`);
  }

  function getRoomUrl(slug: string) {
    return `${window.location.origin}/v/${slug}`;
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[26px] leading-[32px] font-semibold tracking-[-0.02em]">Transmisiones</h1>
          <p className="text-[13px] text-[#565656]">Gestiona borradores, emisiones en directo, pregrabadas y repeticiones.</p>
        </div>
        <Link
          to="/transmisiones/nueva"
          className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-[8px] bg-[#141414] text-white text-[14px] font-medium hover:opacity-90"
        >
          <Plus className="w-4 h-4" />
          Nueva transmisión
        </Link>
      </div>

      {toastMsg && (
        <div className="px-4 py-2.5 rounded-[10px] bg-[#EBEBEB] text-[13px] font-medium text-[#141414]">
          {toastMsg}
        </div>
      )}

      {/* Pestañas + Filtro por tipo + Buscador */}
      <div className="flex flex-col gap-3 border-b border-[#E3E3E3] pb-3">
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`min-h-[38px] px-3 text-[13px] whitespace-nowrap rounded-full border transition-colors shrink-0 ${
                tab === t.id
                  ? "border-[#141414] bg-[#141414] text-white font-medium"
                  : "border-[#E3E3E3] bg-white text-[#565656] hover:text-[#141414]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={modeFilter}
            onChange={(e) => setModeFilter(e.target.value as "Todos" | "Directo" | "Pregrabada")}
            aria-label="Filtrar por tipo de emisión"
            className="min-h-[38px] px-3 rounded-[8px] border border-[#E3E3E3] bg-white text-[13px]"
          >
            <option value="Todos">Todos los tipos</option>
            <option value="Directo">En directo</option>
            <option value="Pregrabada">Pregrabada</option>
          </select>
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por título o nombre interno..."
            className="min-h-[38px] px-3 rounded-[8px] border border-[#E3E3E3] bg-white text-[13px] flex-1 min-w-[200px] sm:max-w-[280px]"
          />
          <span className="ml-auto text-[12px] text-[#565656] tabular-nums">
            {list.length} emisión(es)
          </span>
        </div>
      </div>

      {/* Tabla escritorio / Lista compacta móvil */}
      <div className="bg-white border border-[#E3E3E3] rounded-[12px] overflow-visible">
        <div className="hidden md:grid grid-cols-[1.6fr_0.8fr_0.8fr_0.9fr_0.9fr_0.9fr] gap-3 px-4 py-3 border-b border-[#E3E3E3] text-[12px] font-medium text-[#565656]">
          <span>Transmisión</span>
          <span>Modalidad</span>
          <span>Fecha</span>
          <span>Ventas demo</span>
          <span>Estado</span>
          <span className="text-right">Acciones</span>
        </div>
        <div className="divide-y divide-[#E3E3E3]">
          {list.length === 0 ? (
            <div className="p-8 text-center text-[14px] text-[#565656]">
              No hay transmisiones con estos filtros.
            </div>
          ) : (
            list.map((b) => {
              const ordersCount = b.demoOrders ?? (b.status === "Finalizada" ? 12 : b.status === "En vivo" ? 4 : 0);
              const revenueCOP = b.demoRevenueCOP ?? (ordersCount * 89900);
              const menuOpen = openMenuId === b.id;
              return (
                <div
                  key={b.id}
                  className="relative flex flex-col md:grid md:grid-cols-[1.6fr_0.8fr_0.8fr_0.9fr_0.9fr_0.9fr] gap-3 px-4 py-3 md:items-center min-h-[76px]"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={b.thumbnail}
                      alt={b.title}
                      className="w-11 h-11 rounded-[8px] object-cover border border-[#E3E3E3] bg-[#F6F6F6] shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-[14px] font-semibold truncate">{b.title}</p>
                      <p className="text-[11.5px] text-[#565656] truncate">
                        {b.internalName || `Slug: ${b.slug}`}
                      </p>
                    </div>
                  </div>
                  <span className="text-[13px] text-[#565656]">
                    {b.mode === "Directo" ? "Directo real" : "Pregrabada"}
                  </span>
                  <span className="text-[13px] text-[#565656] tabular-nums">{b.dateLabel}</span>
                  <div className="text-[12.5px] tabular-nums">
                    <p className="font-semibold text-[#141414]">{formatCOP(revenueCOP)}</p>
                    <p className="text-[#565656]">{ordersCount} pedido(s)</p>
                  </div>
                  <div>
                    <StatusBadge status={b.status} />
                  </div>
                  <div className="flex items-center md:justify-end gap-1.5 relative">
                    <Link
                      to={b.status === "Borrador" ? "/transmisiones/nueva" : `/transmisiones/${b.id}`}
                      className="inline-flex items-center justify-center min-h-[36px] px-3 rounded-[8px] border border-[#E3E3E3] bg-white text-[12.5px] font-medium text-[#141414] hover:bg-[#EBEBEB] whitespace-nowrap"
                    >
                      {b.status === "Borrador" ? "Editar" : b.actionLabel}
                    </Link>
                    <button
                      type="button"
                      onClick={() => setOpenMenuId(menuOpen ? null : b.id)}
                      aria-label={`Más acciones para ${b.title}`}
                      className="w-[36px] h-[36px] rounded-[8px] border border-[#E3E3E3] bg-white inline-flex items-center justify-center hover:bg-[#EBEBEB]"
                    >
                      <MoreVertical className="w-4 h-4" />
                    </button>

                    {menuOpen && (
                      <>
                        <div className="fixed inset-0 z-20" onClick={() => setOpenMenuId(null)} aria-hidden="true" />
                        <div className="absolute right-0 top-[42px] z-30 w-[200px] bg-white border border-[#E3E3E3] rounded-[10px] shadow-xl py-1.5 text-[13px]">
                          <Link
                            to={`/v/${b.slug}`}
                            onClick={() => setOpenMenuId(null)}
                            className="flex items-center gap-2 px-3 py-2 hover:bg-[#F6F6F6]"
                          >
                            <ExternalLink className="w-4 h-4 text-[#565656]" /> Vista previa
                          </Link>
                          <button
                            type="button"
                            onClick={() => handleDuplicate(b)}
                            className="w-full text-left flex items-center gap-2 px-3 py-2 hover:bg-[#F6F6F6]"
                          >
                            <Copy className="w-4 h-4 text-[#565656]" /> Duplicar borrador
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard?.writeText(getRoomUrl(b.slug));
                              setOpenMenuId(null);
                              notify("Enlace de la emisión copiado.");
                            }}
                            className="w-full text-left flex items-center gap-2 px-3 py-2 hover:bg-[#F6F6F6]"
                          >
                            <Share2 className="w-4 h-4 text-[#565656]" /> Copiar enlace
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setQrTarget(b);
                              setOpenMenuId(null);
                            }}
                            className="w-full text-left flex items-center gap-2 px-3 py-2 hover:bg-[#F6F6F6]"
                          >
                            <QrCode className="w-4 h-4 text-[#565656]" /> Código QR
                          </button>
                          {b.status === "Pregrabada activa" || b.status === "En vivo" ? (
                            <button
                              type="button"
                              onClick={() => {
                                updateBroadcast(b.id, { status: "Pausada" });
                                setOpenMenuId(null);
                                notify(`«${b.title}» pausada.`);
                              }}
                              className="w-full text-left flex items-center gap-2 px-3 py-2 hover:bg-[#F6F6F6]"
                            >
                              <Pause className="w-4 h-4 text-[#565656]" /> Pausar
                            </button>
                          ) : b.status === "Pausada" ? (
                            <button
                              type="button"
                              onClick={() => {
                                updateBroadcast(b.id, { status: b.mode === "Directo" ? "En vivo" : "Pregrabada activa" });
                                setOpenMenuId(null);
                                notify(`«${b.title}» reactivada.`);
                              }}
                              className="w-full text-left flex items-center gap-2 px-3 py-2 hover:bg-[#F6F6F6]"
                            >
                              <Play className="w-4 h-4 text-[#565656]" /> Reanudar
                            </button>
                          ) : null}
                          {b.status !== "Cancelada" && b.status !== "Finalizada" && (
                            <button
                              type="button"
                              onClick={() => {
                                if (!window.confirm(`¿Cancelar la emisión «${b.title}»?`)) return;
                                updateBroadcast(b.id, { status: "Cancelada" });
                                setOpenMenuId(null);
                                notify(`«${b.title}» cancelada.`);
                              }}
                              className="w-full text-left flex items-center gap-2 px-3 py-2 hover:bg-[#F6F6F6]"
                            >
                              <XCircle className="w-4 h-4 text-[#565656]" /> Cancelar emisión
                            </button>
                          )}
                          <div className="my-1 border-t border-[#E3E3E3]" />
                          <button
                            type="button"
                            onClick={() => {
                              if (!window.confirm(`¿Archivar y quitar «${b.title}» del listado?`)) return;
                              removeBroadcast(b.id);
                              setOpenMenuId(null);
                              notify(`«${b.title}» archivada.`);
                            }}
                            className="w-full text-left flex items-center gap-2 px-3 py-2 hover:bg-[#F6F6F6] text-[#565656]"
                          >
                            <Archive className="w-4 h-4" /> Archivar
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Modal QR de la transmisión */}
      {qrTarget && (
        <div
          className="fixed inset-0 z-50 bg-[#141414]/45 flex items-center justify-center p-4"
          onClick={() => setQrTarget(null)}
        >
          <div
            className="bg-white border border-[#E3E3E3] rounded-[16px] p-5 w-full max-w-[340px] flex flex-col items-center gap-3 text-center shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-full flex items-center justify-between">
              <h2 className="text-[16px] font-semibold truncate">{qrTarget.title}</h2>
              <button
                type="button"
                onClick={() => setQrTarget(null)}
                aria-label="Cerrar QR"
                className="w-8 h-8 rounded-[8px] border border-[#E3E3E3] inline-flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <img
              src={`https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(getRoomUrl(qrTarget.slug))}`}
              alt={`Código QR de ${qrTarget.title}`}
              className="w-[180px] h-[180px] rounded-[10px] border border-[#E3E3E3] p-2 bg-white"
            />
            <p className="text-[12px] text-[#565656] break-all">{getRoomUrl(qrTarget.slug)}</p>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(getRoomUrl(qrTarget.slug));
                notify("Enlace copiado.");
              }}
              className="w-full min-h-[40px] rounded-[8px] bg-[#141414] text-white text-[13px] font-medium"
            >
              Copiar enlace
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
