import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { X } from "lucide-react";
import { parseCtaUrl } from "../data/links";

export interface PromoQrConfig {
  enabled?: boolean;
  badge?: string;
  title?: string;
  subtitle?: string;
  productId?: string;
  customImage?: string;
  bgColor?: string;
  textColor?: string;
  qrColor?: string;
  qrLabel?: string;
  url?: string;
  position?: string;
  startMin?: string | number;
  durationSec?: string | number;
  dismissible?: boolean;
}

export const PROMO_QR_KEY = "mi_tienda_promo_qr_v1";

export function loadPromoQr(): PromoQrConfig {
  try {
    const raw = JSON.parse(localStorage.getItem(PROMO_QR_KEY) || "null");
    if (raw && typeof raw === "object") return raw as PromoQrConfig;
  } catch {
    /* sin pop-up */
  }
  return {};
}

/** Enlace al que lleva el QR: solo https. Si falta o no es válido, el de la propia sala. */
export function promoQrTarget(url: string | undefined, fallback: string): string {
  const parsed = parseCtaUrl(url);
  return parsed.ok && parsed.link.kind === "external" ? parsed.link.url : fallback;
}

const POSITIONS: Record<string, string> = {
  "bottom-right": "bottom-[196px] right-3",
  "bottom-left": "bottom-[196px] left-3",
  "top-right": "top-16 right-3",
  "top-left": "top-16 left-3",
};

interface PromoQrPopupProps {
  config: PromoQrConfig;
  /** Foto del producto si no se subió una imagen propia. */
  fallbackImage?: string;
  /** Segundos transcurridos de la transmisión. */
  elapsedSec: number;
  /** Enlace de la sala, para el QR cuando no hay enlace propio. */
  roomUrl: string;
  hidden?: boolean;
}

/** Pop-up de oferta con QR que ve el comprador en la sala, según lo programado en Configuración y en la sala de control. */
export function PromoQrPopup({ config, fallbackImage, elapsedSec, roomUrl, hidden }: PromoQrPopupProps) {
  const [dismissed, setDismissed] = useState(false);
  const [qr, setQr] = useState("");
  const target = promoQrTarget(config.url, roomUrl);
  const dark = config.qrColor || "#141414";

  useEffect(() => {
    if (!config.enabled) return;
    let active = true;
    QRCode.toDataURL(target, { width: 240, margin: 1, color: { dark, light: "#FFFFFF" } })
      .then((u) => active && setQr(u))
      .catch(() => active && setQr(""));
    return () => {
      active = false;
    };
  }, [config.enabled, target, dark]);

  const start = Math.max(0, Number(config.startMin) || 0) * 60;
  const duration = Math.max(5, Number(config.durationSec) || 20);
  const visible = Boolean(config.enabled) && elapsedSec >= start && elapsedSec < start + duration && !dismissed;
  if (!visible) return null;

  const bg = config.bgColor || "#141414";
  const fg = config.textColor || "#FFFFFF";
  const image = config.customImage || fallbackImage;

  return (
    <div
      className={`absolute z-20 w-[150px] rounded-[14px] p-2.5 shadow-xl animate-sheet-up flex flex-col gap-1.5 ${POSITIONS[config.position ?? "bottom-right"] ?? POSITIONS["bottom-right"]} ${
        hidden ? "max-lg:hidden" : ""
      }`}
      style={{ backgroundColor: bg, color: fg }}
      role="complementary"
      aria-label="Oferta con código QR"
    >
      {config.dismissible !== false && (
        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label="Cerrar oferta"
          className="absolute -top-2 -right-2 w-[22px] h-[22px] rounded-full inline-flex items-center justify-center shadow"
          style={{ backgroundColor: "#FFFFFF", color: "#141414" }}
        >
          <X className="w-3 h-3" />
        </button>
      )}
      <span
        className="self-center px-1.5 py-[1px] rounded-[4px] text-[8.5px] font-bold uppercase tracking-wide"
        style={{ backgroundColor: fg, color: bg }}
      >
        {config.badge || "Oferta"}
      </span>
      <p className="text-center text-[17px] font-extrabold leading-none truncate">{config.title}</p>
      <p className="text-center text-[10px] opacity-85 truncate">{config.subtitle}</p>
      {image && <img src={image} alt="" className="w-full h-[54px] object-cover rounded-[8px] bg-white/10" />}
      <a
        href={target}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Abrir la oferta"
        className="block rounded-[8px] bg-white p-1"
      >
        {qr ? <img src={qr} alt="Código QR de la oferta" className="w-full aspect-square object-contain" /> : <span className="block aspect-square" />}
      </a>
      <p className="text-center text-[9.5px] font-bold tracking-wide">{config.qrLabel || "ESCANEA"}</p>
    </div>
  );
}
