import { useId } from "react";
import { parseCtaUrl } from "../data/links";

interface CtaUrlFieldProps {
  label: string;
  /** Lo que la persona escribió, tal cual. La validación se hace al guardar y al mostrar. */
  value: string;
  onChange: (raw: string) => void;
  id?: string;
  helper?: string;
  placeholder?: string;
}

/** Campo para el enlace de un botón (CTA). Valida mientras se escribe y avisa a dónde llevará. */
export function CtaUrlField({ label, value, onChange, id, helper, placeholder = "https://... o #carrito" }: CtaUrlFieldProps) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  const messageId = `${fieldId}-msg`;
  const parsed = parseCtaUrl(value);
  const error = parsed.ok ? "" : parsed.message;
  const preview =
    parsed.ok && parsed.link.kind === "external" && parsed.value !== value.trim()
      ? `Se abrirá: ${parsed.value}`
      : parsed.ok && parsed.link.kind === "cart"
      ? "Abre el carrito del comprador."
      : "";
  const note = error || preview || helper || "";

  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={fieldId} className="text-[12px] font-medium text-[#565656]">
        {label}
      </label>
      <input
        id={fieldId}
        type="text"
        inputMode="url"
        autoComplete="off"
        spellCheck={false}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-invalid={error ? true : undefined}
        aria-describedby={note ? messageId : undefined}
        className={`min-h-[40px] px-3 rounded-[8px] border bg-white text-[14px] text-[#141414] ${error ? "border-[#141414]" : "border-[#E3E3E3]"}`}
      />
      {note && (
        <p id={messageId} role={error ? "alert" : undefined} className={`text-[11.5px] break-all ${error ? "font-medium text-[#141414]" : "text-[#565656]"}`}>
          {note}
        </p>
      )}
    </div>
  );
}
