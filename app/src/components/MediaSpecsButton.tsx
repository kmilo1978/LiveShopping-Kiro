import { useEffect, useId, useState } from "react";
import { Info, X } from "lucide-react";
import { MEDIA_SPECS, type MediaSpecKey } from "../data/mediaSpecs";

interface MediaSpecsButtonProps {
  spec: MediaSpecKey;
}

/** Botón ⓘ que abre un pop-up con las medidas, formatos y pesos permitidos para ese campo. */
export function MediaSpecsButton({ spec }: MediaSpecsButtonProps) {
  const [open, setOpen] = useState(false);
  const titleId = useId();
  const data = MEDIA_SPECS[spec];

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`Ver medidas: ${data.title}`}
        className="inline-flex items-center gap-1 min-h-[36px] px-2 rounded-[8px] text-[12px] text-[#565656] hover:text-[#141414] hover:bg-[#EBEBEB]"
      >
        <Info size={16} aria-hidden="true" />
        <span>Medidas</span>
      </button>

      {open && (
        <div className="fixed inset-0 z-[1400] flex items-center justify-center p-4 bg-black/40" onClick={() => setOpen(false)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[420px] rounded-[12px] bg-white p-5 shadow-lg"
          >
            <div className="flex items-start justify-between gap-3">
              <h3 id={titleId} className="text-[16px] font-semibold text-[#141414]">{data.title}</h3>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Cerrar"
                className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-[8px] text-[#565656] hover:bg-[#EBEBEB]"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>

            <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-[13px] tabular-nums">
              <dt className="text-[#565656]">Medida</dt>
              <dd className="text-[#141414]">{data.size}</dd>
              {data.minimum && (
                <>
                  <dt className="text-[#565656]">Mínimo</dt>
                  <dd className="text-[#141414]">{data.minimum}</dd>
                </>
              )}
              <dt className="text-[#565656]">Formatos</dt>
              <dd className="text-[#141414]">{data.formats}</dd>
              <dt className="text-[#565656]">Peso guardado</dt>
              <dd className="text-[#141414]">{data.savedWeight}</dd>
              <dt className="text-[#565656]">Peso al subir</dt>
              <dd className="text-[#141414]">{data.uploadWeight}</dd>
              {data.duration && (
                <>
                  <dt className="text-[#565656]">Duración</dt>
                  <dd className="text-[#141414]">{data.duration}</dd>
                </>
              )}
            </dl>

            <p className="mt-4 text-[12px] text-[#565656]">{data.tip}</p>
            <p className="mt-2 text-[12px] text-[#565656]">
              Si la imagen pesa más, se reduce y se convierte a WebP para bajar su peso.
            </p>
          </div>
        </div>
      )}
    </>
  );
}
