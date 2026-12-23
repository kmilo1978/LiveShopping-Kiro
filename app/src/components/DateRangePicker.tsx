import { useState } from "react";
import { Calendar, ChevronLeft, ChevronRight, X } from "lucide-react";

interface DateRangePickerProps {
  from: string;
  to: string;
  onChange: (from: string, to: string) => void;
}

const MONTHS = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];
const WEEKDAYS = ["Lu", "Ma", "Mi", "Ju", "Vi", "Sá", "Do"];

function toIso(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function formatShort(iso: string): string {
  if (!iso) return "";
  const [y, m, d] = iso.split("-").map(Number);
  return `${d} ${MONTHS[(m || 1) - 1].slice(0, 3).toLowerCase()} ${y}`;
}

function offsetIso(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return toIso(d);
}

export function DateRangePicker({ from, to, onChange }: DateRangePickerProps) {
  const [open, setOpen] = useState(false);
  const [cursor, setCursor] = useState(() => {
    const base = from ? new Date(from + "T12:00:00") : new Date();
    return { year: base.getFullYear(), month: base.getMonth() };
  });
  const [pickingEnd, setPickingEnd] = useState(false);

  const firstDay = new Date(cursor.year, cursor.month, 1);
  const daysInMonth = new Date(cursor.year, cursor.month + 1, 0).getDate();
  const startOffset = (firstDay.getDay() + 6) % 7; // Monday = 0
  const cells: Array<string | null> = [
    ...Array(startOffset).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => toIso(new Date(cursor.year, cursor.month, i + 1))),
  ];

  function handleDayClick(iso: string) {
    if (!from || (!pickingEnd && from && to) || (pickingEnd && !from)) {
      onChange(iso, iso);
      setPickingEnd(true);
      return;
    }
    if (iso < from) {
      onChange(iso, from);
    } else {
      onChange(from, iso);
    }
    setPickingEnd(false);
  }

  function applyPreset(f: string, t: string) {
    onChange(f, t);
    setPickingEnd(false);
    setOpen(false);
  }

  function shiftMonth(delta: number) {
    const d = new Date(cursor.year, cursor.month + delta, 1);
    setCursor({ year: d.getFullYear(), month: d.getMonth() });
  }

  const label = !from && !to
    ? "Todas las fechas"
    : from === to
    ? formatShort(from)
    : `${formatShort(from)} – ${formatShort(to)}`;

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-2 min-h-[38px] px-3 rounded-[8px] border border-[#E3E3E3] bg-[#F6F6F6] hover:bg-[#EBEBEB] text-[13px] font-medium text-[#141414]"
      >
        <Calendar className="w-4 h-4 text-[#565656]" />
        <span className="tabular-nums">{label}</span>
        {(from || to) && (
          <span
            role="button"
            tabIndex={0}
            aria-label="Limpiar rango"
            onClick={(e) => {
              e.stopPropagation();
              onChange("", "");
              setPickingEnd(false);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.stopPropagation();
                onChange("", "");
              }
            }}
            className="ml-0.5 p-0.5 rounded hover:bg-white"
          >
            <X className="w-3.5 h-3.5 text-[#565656]" />
          </span>
        )}
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} aria-hidden="true" />
          <div className="absolute left-0 mt-2 z-40 w-[320px] sm:w-[440px] bg-white border border-[#E3E3E3] rounded-[14px] shadow-xl p-4 flex flex-col sm:flex-row gap-4">
            {/* Atajos rápidos */}
            <div className="flex sm:flex-col flex-wrap gap-1.5 sm:w-[126px] sm:border-r sm:border-[#E3E3E3] sm:pr-3">
              {[
                { label: "Hoy", from: offsetIso(0), to: offsetIso(0) },
                { label: "Ayer", from: offsetIso(1), to: offsetIso(1) },
                { label: "Últimos 7 días", from: offsetIso(6), to: offsetIso(0) },
                { label: "Últimos 30 días", from: offsetIso(29), to: offsetIso(0) },
                { label: "Todas", from: "", to: "" },
              ].map((p) => {
                const active = from === p.from && to === p.to;
                return (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => applyPreset(p.from, p.to)}
                    className={`text-left px-2.5 py-1.5 rounded-[7px] text-[12px] font-medium transition-colors ${
                      active
                        ? "bg-[#141414] text-white"
                        : "bg-[#F6F6F6] text-[#141414] hover:bg-[#EBEBEB]"
                    }`}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>

            {/* Calendario mensual interactivo */}
            <div className="flex-1 flex flex-col gap-2.5">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => shiftMonth(-1)}
                  aria-label="Mes anterior"
                  className="w-7 h-7 rounded-[6px] border border-[#E3E3E3] inline-flex items-center justify-center hover:bg-[#EBEBEB]"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="text-[13.5px] font-semibold text-[#141414]">
                  {MONTHS[cursor.month]} {cursor.year}
                </span>
                <button
                  type="button"
                  onClick={() => shiftMonth(1)}
                  aria-label="Mes siguiente"
                  className="w-7 h-7 rounded-[6px] border border-[#E3E3E3] inline-flex items-center justify-center hover:bg-[#EBEBEB]"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-7 gap-0.5 text-center text-[11px] font-medium text-[#565656]">
                {WEEKDAYS.map((w) => (
                  <span key={w} className="py-1">{w}</span>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-y-1 text-center">
                {cells.map((iso, i) => {
                  if (!iso) return <span key={`empty-${i}`} />;
                  const dayNum = Number(iso.slice(-2));
                  const isStart = Boolean(from && iso === from);
                  const isEnd = Boolean(to && iso === to);
                  const inRange = Boolean(from && to && iso > from && iso < to);
                  return (
                    <button
                      key={iso}
                      type="button"
                      onClick={() => handleDayClick(iso)}
                      className={`h-8 text-[12.5px] tabular-nums transition-colors ${
                        isStart || isEnd
                          ? "bg-[#141414] text-white font-semibold rounded-[7px]"
                          : inRange
                          ? "bg-[#EBEBEB] text-[#141414] font-medium"
                          : "text-[#141414] hover:bg-[#F6F6F6] rounded-[7px]"
                      }`}
                    >
                      {dayNum}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-[#E3E3E3] text-[11.5px] text-[#565656]">
                <span>{pickingEnd ? "Elige la fecha final" : "Elige inicio y fin"}</span>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="px-3 py-1 rounded-[6px] bg-[#141414] text-white text-[12px] font-medium"
                >
                  Listo
                </button>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
