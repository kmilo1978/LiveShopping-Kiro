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
  /** `sm` para paneles angostos como la sala de control. */
  size?: "md" | "sm";
}

/** Campo para el enlace de un botón (CTA). Valida mientras se escribe y avisa a dónde llevará. */
export function CtaUrlField({ label, value, onChange, id, helper, placeholder = "https://... o #carrito", size = "md" }: CtaUrlFieldProps) {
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
      <label htmlFor={fieldId} className={`font-medium text-[#565656] ${size === "sm" ? "text-[11px]" : "text-[12px]"}`}>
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
        className={`rounded-[8px] border bg-white text-[#141414] ${size === "sm" ? "min-h-[34px] px-2.5 text-[12px]" : "min-h-[40px] px-3 text-[14px]"} ${error ? "border-[#141414]" : "border-[#E3E3E3]"}`}
      />
      {note && (
        <p id={messageId} role={error ? "alert" : undefined} className={`text-[11.5px] break-all ${error ? "font-medium text-[#141414]" : "text-[#565656]"}`}>
          {note}
        </p>
      )}
    </div>
  );
}
