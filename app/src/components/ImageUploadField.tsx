import { useId, useState } from "react";
import { MediaSpecsButton } from "./MediaSpecsButton";

export type StoreMediaKind = "logo" | "favicon" | "cover";

const ACCEPT: Record<StoreMediaKind, string> = {
  logo: "image/png,image/jpeg,image/webp",
  favicon: "image/png",
  cover: "image/jpeg,image/webp",
};

/** Envía la imagen al servidor. El servidor revisa el formato real, la reduce y la guarda en Supabase. */
export async function uploadStoreMedia(kind: StoreMediaKind, file: File): Promise<{ ok: true; url: string } | { ok: false; message: string }> {
  try {
    const res = await fetch(`/api/store/media/${kind}`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": file.type || "application/octet-stream" },
      body: file,
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) return { ok: false, message: data?.message ?? "No se pudo subir la imagen. Intenta de nuevo." };
    return { ok: true, url: String(data.url) };
  } catch {
    return { ok: false, message: "Sin conexión con el servidor. Intenta de nuevo." };
  }
}

interface ImageUploadFieldProps {
  kind: StoreMediaKind;
  label: string;
  value?: string;
  onChange: (url: string) => void;
}

/** Campo para subir logo, favicon o portada con su botón de medidas. */
export function ImageUploadField({ kind, label, value, onChange }: ImageUploadFieldProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const inputId = useId();

  async function handleFile(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError("");
    const result = await uploadStoreMedia(kind, file);
    setBusy(false);
    if (result.ok) onChange(result.url);
    else setError(result.message);
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[13px] font-medium text-[#565656]">{label}</span>
        <MediaSpecsButton spec={kind} />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        {value ? (
          <img src={value} alt={label} className="w-14 h-14 rounded-[10px] object-cover border border-[#E3E3E3] bg-[#F6F6F6]" />
        ) : (
          <div className="w-14 h-14 rounded-[10px] border border-dashed border-[#E3E3E3] bg-[#F6F6F6]" aria-hidden="true" />
        )}
        <label
          htmlFor={inputId}
          className={`inline-flex items-center min-h-[40px] px-3.5 rounded-[8px] border border-[#141414] bg-white text-[13px] font-medium ${busy ? "opacity-60 cursor-wait" : "cursor-pointer hover:bg-[#EBEBEB]"}`}
        >
          {busy ? "Subiendo..." : value ? "Cambiar" : "Subir"}
          <input
            id={inputId}
            type="file"
            accept={ACCEPT[kind]}
            disabled={busy}
            className="sr-only"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              void handleFile(file);
            }}
          />
        </label>
        {value && !busy && (
          <button type="button" onClick={() => onChange("")} className="min-h-[40px] px-3 text-[13px] text-[#565656] underline hover:text-[#141414]">
            Quitar
          </button>
        )}
      </div>
      {error && (
        <p role="alert" className="text-[12.5px] text-[#DC2626]">
          {error}
        </p>
      )}
    </div>
  );
}
