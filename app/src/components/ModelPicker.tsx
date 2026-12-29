import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, ChevronDown, ChevronUp, RefreshCw, Search } from "lucide-react";

interface ModelItem {
  id: string;
  name: string;
  description: string | null;
  owner: string | null;
  contextTokens: number | null;
  maxOutputTokens: number | null;
  inputPerMillion: number | null;
  outputPerMillion: number | null;
  free: boolean | null;
  inputs: string[];
  outputs: string[];
  tools: boolean | null;
  structured: boolean | null;
  thinking: boolean | null;
  created: string | null;
  knowledgeCutoff: string | null;
  deprecated: boolean;
  chat: boolean;
}
interface ModelsResponse {
  provider: string;
  label: string;
  current: string;
  fetchedAt: string;
  cached: boolean;
  total: number;
  truncated: boolean;
  fields: string[];
  note: string;
  models: ModelItem[];
}
type SortKey = "reciente" | "nombre" | "contexto" | "precio";

const MAX_ROWS = 80;
const MODALITY: Record<string, string> = { text: "texto", image: "imagen", file: "archivo", audio: "audio", video: "video" };

const tokens = (n: number) => (n >= 1_000_000 ? `${(n / 1_000_000).toLocaleString("es-CO", { maximumFractionDigits: 1 })} M` : n >= 1000 ? `${Math.round(n / 1000).toLocaleString("es-CO")} mil` : String(n));
const usd = (n: number) => `US$ ${n.toLocaleString("es-CO", { minimumFractionDigits: 2, maximumFractionDigits: 4 })}`;
const modalities = (list: string[]) => list.map((m) => MODALITY[m] ?? m).join(", ");

/** Texto corto con lo que se sabe de un modelo. Lo que el proveedor no informa no se muestra. */
function facts(m: ModelItem): string[] {
  const out: string[] = [];
  if (m.contextTokens) out.push(`Contexto ${tokens(m.contextTokens)}`);
  if (m.maxOutputTokens) out.push(`Salida máx. ${tokens(m.maxOutputTokens)}`);
  if (m.free) out.push("Gratis");
  else if (m.inputPerMillion !== null && m.outputPerMillion !== null) out.push(`${usd(m.inputPerMillion)} entrada · ${usd(m.outputPerMillion)} salida por millón`);
  if (m.inputs.length) out.push(`Entrada: ${modalities(m.inputs)}`);
  if (m.tools) out.push("Herramientas");
  if (m.structured) out.push("Salida estructurada");
  if (m.thinking) out.push("Razonamiento");
  if (m.created) out.push(`Desde ${m.created}`);
  return out;
}

async function load(providerId: string, refresh: boolean): Promise<{ ok: true; data: ModelsResponse } | { ok: false; message: string }> {
  try {
    const res = await fetch(`/api/ai/providers/${encodeURIComponent(providerId)}/models${refresh ? "?refresh=1" : ""}`);
    const data = (await res.json().catch(() => ({}))) as ModelsResponse & { message?: string };
    if (!res.ok) return { ok: false, message: data.message ?? `Error ${res.status}.` };
    return { ok: true, data };
  } catch {
    return { ok: false, message: "Sin conexión con el servidor." };
  }
}

/**
 * Lista los modelos que ofrece un proveedor ya conectado, con las características que ese proveedor informa.
 * Elegir uno rellena el campo del modelo. También se puede escribir a mano un modelo que no aparezca.
 */
export function ModelPicker({
  providerId,
  value,
  onChange,
  disabled = false,
  autoOpenKey = 0,
  defaultOpen = false,
}: {
  providerId: string;
  value: string;
  onChange: (id: string) => void;
  disabled?: boolean;
  /** Cada vez que sube este número (y es mayor que 0) la lista se abre sola. Sirve para abrirla justo después de guardar la clave. */
  autoOpenKey?: number;
  /** Si es true, la lista arranca abierta (por ejemplo en proveedores que ya tienen clave guardada). */
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const [data, setData] = useState<ModelsResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [showOther, setShowOther] = useState(false);
  const [sort, setSort] = useState<SortKey>("reciente");

  const fetchList = useCallback(
    async (refresh: boolean) => {
      setLoading(true);
      setError("");
      const r = await load(providerId, refresh);
      setLoading(false);
      if (r.ok) setData(r.data);
      else setError(r.message);
    },
    [providerId],
  );

  // Si cambia el proveedor, se descarta la lista anterior.
  useEffect(() => {
    setData(null);
    setError("");
    setQuery("");
    setOpen(defaultOpen);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [providerId]);
  // Va después del efecto que reinicia al cambiar de proveedor, para que el aviso de abrir no se pierda al montar.
  useEffect(() => {
    if (autoOpenKey > 0) setOpen(true);
  }, [autoOpenKey]);
  useEffect(() => {
    if (open && !data && !loading && !error) void fetchList(false);
  }, [open, data, loading, error, fetchList]);

  const has = (f: string) => data?.fields.includes(f) ?? false;
  const sortOptions: Array<{ id: SortKey; label: string }> = [
    { id: "reciente", label: "Más nuevos" },
    { id: "nombre", label: "Nombre" },
    ...(has("context") ? [{ id: "contexto" as SortKey, label: "Mayor contexto" }] : []),
    ...(has("price") ? [{ id: "precio" as SortKey, label: "Menor precio" }] : []),
  ];

  const rows = useMemo(() => {
    if (!data) return { list: [] as ModelItem[], matches: 0, hiddenOther: 0 };
    const q = query.trim().toLowerCase();
    let items = data.models.filter((m) => (showOther || m.chat) && (!q || `${m.id} ${m.name} ${m.owner ?? ""} ${m.description ?? ""}`.toLowerCase().includes(q)));
    const hiddenOther = showOther ? 0 : data.models.filter((m) => !m.chat && (!q || `${m.id} ${m.name} ${m.owner ?? ""}`.toLowerCase().includes(q))).length;
    if (sort === "nombre") items = [...items].sort((a, b) => a.name.localeCompare(b.name));
    else if (sort === "contexto") items = [...items].sort((a, b) => (b.contextTokens ?? -1) - (a.contextTokens ?? -1));
    else if (sort === "precio") items = [...items].sort((a, b) => (a.inputPerMillion ?? Infinity) - (b.inputPerMillion ?? Infinity));
    return { list: items.slice(0, MAX_ROWS), matches: items.length, hiddenOther };
  }, [data, query, showOther, sort]);

  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        disabled={disabled}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="w-fit min-h-[36px] px-3 rounded-[8px] border border-[#141414] bg-white text-[13px] font-medium inline-flex items-center gap-1.5 disabled:opacity-40"
      >
        {open ? <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" /> : <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />}
        {open ? "Ocultar modelos" : "Ver modelos disponibles"}
      </button>
      {open && (
        <div className="rounded-[12px] border border-[#E3E3E3] bg-white p-3 flex flex-col gap-3" role="region" aria-label="Modelos disponibles">
          {loading && !data && <p role="status" className="text-[12.5px] text-[#565656]">Pidiendo la lista de modelos al proveedor…</p>}
          {error && (
            <div role="alert" className="text-[12.5px] text-[#141414] flex flex-col gap-2">
              <p>{error}</p>
              <button type="button" onClick={() => void fetchList(true)} className="w-fit min-h-[34px] px-3 rounded-[8px] border border-[#141414] bg-white text-[13px] font-medium">Reintentar</button>
              <p className="text-[#565656]">Mientras tanto puedes escribir el nombre del modelo a mano.</p>
            </div>
          )}
          {data && (
            <>
              <p className="text-[12.5px] text-[#141414]">
                Modelo predeterminado de {data.label}: <strong className="font-mono text-[12px]">{data.current}</strong>
              </p>
              <p className="text-[12.5px] text-[#565656]">{data.note}</p>
              <div className="flex flex-wrap items-end gap-2">
                <label className="flex-1 min-w-[200px] flex flex-col gap-1 text-[12px] font-medium text-[#565656]">
                  Buscar
                  <span className="relative">
                    <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[#565656]" aria-hidden="true" />
                    <input
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Nombre, autor o parte del identificador"
                      className="w-full min-h-[38px] pl-8 pr-3 rounded-[8px] border border-[#E3E3E3] bg-white text-[13px] text-[#141414]"
                    />
                  </span>
                </label>
                <label className="flex flex-col gap-1 text-[12px] font-medium text-[#565656]">
                  Ordenar por
                  <select value={sort} onChange={(e) => setSort(e.target.value as SortKey)} className="min-h-[38px] px-2.5 rounded-[8px] border border-[#E3E3E3] bg-white text-[13px] text-[#141414]">
                    {sortOptions.map((o) => (
                      <option key={o.id} value={o.id}>{o.label}</option>
                    ))}
                  </select>
                </label>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => void fetchList(true)}
                  title={`Lista del ${new Date(data.fetchedAt).toLocaleString("es-CO", { dateStyle: "short", timeStyle: "short" })}`}
                  className="min-h-[38px] px-3 rounded-[8px] border border-[#E3E3E3] bg-white text-[13px] font-medium inline-flex items-center gap-1.5 text-[#565656] hover:text-[#141414] disabled:opacity-40"
                >
                  <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" /> {loading ? "Actualizando…" : "Actualizar lista"}
                </button>
              </div>
              <label className="inline-flex items-center gap-2 text-[12.5px] text-[#565656] cursor-pointer w-fit">
                <input type="checkbox" checked={showOther} onChange={(e) => setShowOther(e.target.checked)} className="w-4 h-4 accent-[#141414]" />
                Incluir modelos que no son de chat (embeddings, voz, imágenes) {rows.hiddenOther > 0 ? `· ${rows.hiddenOther} ocultos` : ""}
              </label>
              <p className="text-[12px] text-[#565656] tabular-nums" role="status">
                {rows.matches === 0 ? "Ningún modelo coincide." : `Mostrando ${rows.list.length} de ${rows.matches} modelos${rows.matches > MAX_ROWS ? ". Escribe en Buscar para acotar la lista." : "."}`}
              </p>
              <ul className="flex flex-col gap-1.5 max-h-[420px] overflow-y-auto pr-1">
                {rows.list.map((m) => {
                  const selected = m.id === value;
                  const f = facts(m);
                  return (
                    <li key={m.id}>
                      <button
                        type="button"
                        disabled={disabled}
                        aria-current={selected ? "true" : undefined}
                        onClick={() => {
                          onChange(m.id);
                          setOpen(false);
                        }}
                        className={`w-full text-left p-2.5 rounded-[10px] border flex flex-col gap-1 ${selected ? "border-[#141414] bg-[#F6F6F6]" : "border-[#E3E3E3] bg-white hover:border-[#141414]"} disabled:opacity-50`}
                      >
                        <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className="text-[13px] font-semibold text-[#141414]">{m.name}</span>
                          {selected && <Check className="w-3.5 h-3.5 text-[#141414]" aria-label="Elegido" />}
                          {m.deprecated && <span className="text-[11px] px-1.5 py-0.5 rounded-full border border-[#141414] text-[#141414]">Se retirará pronto</span>}
                          {!m.chat && <span className="text-[11px] px-1.5 py-0.5 rounded-full border border-[#E3E3E3] text-[#565656]">No es de chat</span>}
                        </span>
                        {m.name !== m.id && <span className="text-[11.5px] font-mono text-[#565656] break-all">{m.id}</span>}
                        {f.length > 0 && <span className="text-[12px] text-[#141414] tabular-nums">{f.join(" · ")}</span>}
                        {f.length === 0 && m.owner && <span className="text-[12px] text-[#565656]">Autor: {m.owner}</span>}
                        {m.description && <span className="text-[12px] text-[#565656] line-clamp-2">{m.description}</span>}
                      </button>
                    </li>
                  );
                })}
              </ul>
              <p className="text-[12px] text-[#565656]">¿No aparece el que buscas? Escribe su nombre exacto en el campo Modelo.</p>
            </>
          )}
        </div>
      )}
    </div>
  );
}
