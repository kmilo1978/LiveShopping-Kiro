import { formatCOP } from "../data/store";

interface PackBannerPreviewProps {
  name: string;
  badgeText: string;
  images: string[];
  priceCOP: number;
  compareAtCOP?: number;
  ctaLabel: string;
  /** Color de fondo del botón. Si falta, usa el negro de la marca. */
  ctaColor?: string;
}

/** Texto negro o blanco según el fondo, para que el botón siempre se lea. */
function readableOn(hex: string): string {
  const clean = hex.replace("#", "").trim();
  const full = clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return "#FFFFFF";
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.6 ? "#141414" : "#FFFFFF";
}

/** Vista previa del banner del pack tal como lo ve el comprador en la sala. */
export function PackBannerPreview({ name, badgeText, images, priceCOP, compareAtCOP, ctaLabel, ctaColor }: PackBannerPreviewProps) {
  const bg = ctaColor || "#141414";
  return (
    <div className="rounded-[12px] bg-[#141414]/90 p-3">
      <article className="flex items-center justify-between gap-2.5 rounded-[12px] border border-[#E3E3E3] bg-white p-2.5 text-[#141414] shadow-sm">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex shrink-0 items-center -space-x-3" aria-hidden="true">
            {images.slice(0, 3).map((src, i) => (
              <img key={i} src={src} alt="" className="h-10 w-10 rounded-[8px] border-2 border-white bg-[#F6F6F6] object-cover shadow-sm" />
            ))}
          </div>
          <div className="min-w-0">
            <span className="mb-0.5 inline-flex rounded-[4px] bg-[#141414] px-1.5 py-[1px] text-[9.5px] font-semibold uppercase tracking-wide text-white">
              {badgeText}
            </span>
            <p className="truncate text-[13px] font-medium">{name || "Nombre del pack"}</p>
            <div className="flex items-baseline gap-1.5 tabular-nums">
              <p className="text-[13px] font-semibold">{formatCOP(priceCOP)}</p>
              {compareAtCOP && compareAtCOP > priceCOP ? (
                <span className="text-[11px] text-[#565656] line-through">{formatCOP(compareAtCOP)}</span>
              ) : null}
            </div>
          </div>
        </div>
        <span
          className="inline-flex min-h-[36px] shrink-0 items-center whitespace-nowrap rounded-[8px] px-3 text-[12.5px] font-medium"
          style={{ backgroundColor: bg, color: readableOn(bg) }}
        >
          {ctaLabel || "Ver pack"}
        </span>
      </article>
    </div>
  );
}
