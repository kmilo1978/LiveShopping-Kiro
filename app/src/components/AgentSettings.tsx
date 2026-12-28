import { useCallback, useEffect, useState } from "react";
import { Bot } from "lucide-react";
import { Switch } from "./Switch";
import { ModelPicker } from "./ModelPicker";
import { useAuth } from "../data/AuthContext";

interface ProviderInfo {
  id: string;
  label: string;
  configured: boolean;
  model: string | null;
}
interface AgentInfo {
  id: string;
  label: string;
  description: string;
  tools: string[];
  configurable: boolean;
  pendingReason: string;
  enabled: boolean;
  provider: string | null;
  model: string | null;
  dailyTokenLimit: number | null;
  monthlyTokenLimit: number | null;
  effective: { provider: string; model: string | null; source: "agente" | "activo" } | null;
  providerMissing: boolean;
  usage: { todayTokens: number; todayCalls: number; monthTokens: number; monthCalls: number; monthErrors: number; monthBlocked: number };
}
interface AgentsResponse {
  providers: ProviderInfo[];
  activeProvider: { id: string; label: string; model: string | null } | null;
  agents: AgentInfo[];
}
interface UsageResponse {
  days: number;
  recent: Array<{ agent: string; kind: string; provider: string | null; model: string | null; status: string; tokens: number; estimated: boolean; durationMs: number | null; error: string | null; at: string; user: string | null }>;
}
interface Draft {
  enabled: boolean;
  provider: string;
  model: string;
  daily: string;
  monthly: string;
}

const fmt = (n: number) => n.toLocaleString("es-CO");
const STATUS_LABEL: Record<string, string> = { ok: "Correcta", error: "Con error", limit: "Bloqueada por límite", disabled: "Agente desactivado" };

async function call<T>(method: string, path: string, body?: unknown): Promise<{ ok: true; data: T } | { ok: false; message: string }> {
  try {
    const res = await fetch(path, {
      method,
      headers: body !== undefined ? { "Content-Type": "application/json" } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const data = (await res.json().catch(() => ({}))) as T & { message?: string };
    if (!res.ok) return { ok: false, message: data.message ?? `Error ${res.status}.` };
    return { ok: true, data };
  } catch {
    return { ok: false, message: "Sin conexión con el servidor." };
  }
}

const toDraft = (a: AgentInfo): Draft => ({
  enabled: a.enabled,
  provider: a.provider ?? "",
  model: a.model ?? "",
  daily: a.dailyTokenLimit !== null ? String(a.dailyTokenLimit) : "",
  monthly: a.monthlyTokenLimit !== null ? String(a.monthlyTokenLimit) : "",
});

/** Convierte el texto de un límite: vacío = sin límite; si no es un entero positivo, devuelve undefined. */
function parseLimit(text: string): number | null | undefined {
  const t = text.trim().replace(/[.\s]/g, "");
  if (t === "") return null;
  if (!/^\d+$/.test(t)) return undefined;
  const n = Number(t);
  return n >= 1 && n <= 1_000_000_000 ? n : undefined;
}

function UsageBar({ label, used, limit }: { label: string; used: number; limit: number | null }) {
  const pct = limit ? Math.min(100, Math.round((used / limit) * 100)) : 0;
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between gap-2 text-[12px] text-[#565656] tabular-nums">
        <span>{label}</span>
        <span className="text-[#141414]">
          {fmt(used)} {limit ? `de ${fmt(limit)}` : ""} tokens{limit ? ` · ${pct}%` : " · sin límite"}
        </span>
      </div>
      {limit ? (
        <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={limit} aria-valuenow={Math.min(used, limit)} className="h-1.5 rounded-full bg-[#EBEBEB] overflow-hidden">
          <div className="h-full bg-[#141414]" style={{ width: `${pct}%` }} />
        </div>
      ) : null}
    </div>
  );
}

/**
 * Modelo, interruptor y límites por agente, y consumo. Solo admin y dueño pueden cambiar la configuración;
 * el resto la ve sin poder editarla. Los agentes que todavía no usan un modelo se muestran con el motivo, sin controles.
 */
export function AgentSettings() {
  const { membership } = useAuth();
  const canEdit = membership?.role === "owner" || membership?.role === "admin";
  const [data, setData] = useState<AgentsResponse | null>(null);
  const [usage, setUsage] = useState<UsageResponse | null>(null);
  const [error, setError] = useState("");
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<Record<string, { ok: boolean; text: string }>>({});

  const load = useCallback(async () => {
    const r = await call<AgentsResponse>("GET", "/api/ai/agents");
    if (!r.ok) return setError(r.message);
    setError("");
    setData(r.data);
    setDrafts(Object.fromEntries(r.data.agents.map((a) => [a.id, toDraft(a)])));
    if (canEdit) {
      const u = await call<UsageResponse>("GET", "/api/ai/usage?days=30");
      if (u.ok) setUsage(u.data);
    }
  }, [canEdit]);
  useEffect(() => {
    void load();
  }, [load]);

  const say = (id: string, ok: boolean, text: string) => setMessage((m) => ({ ...m, [id]: { ok, text } }));
  const patch = (id: string, change: Partial<Draft>) => setDrafts((d) => ({ ...d, [id]: { ...d[id], ...change } }));

  async function save(a: AgentInfo) {
    const d = drafts[a.id];
    const daily = parseLimit(d.daily);
    const monthly = parseLimit(d.monthly);
    if (daily === undefined || monthly === undefined) return say(a.id, false, "Los límites deben ser números enteros mayores que 0, o quedar vacíos para no limitar.");
    if (daily !== null && monthly !== null && daily > monthly) return say(a.id, false, "El límite diario no puede ser mayor que el mensual.");
    setBusy(a.id);
    const r = await call<AgentsResponse>("PUT", `/api/ai/agents/${a.id}`, {
      enabled: d.enabled,
      provider: d.provider || null,
      model: d.provider && d.model.trim() ? d.model.trim() : null,
      dailyTokenLimit: daily,
      monthlyTokenLimit: monthly,
    });
    setBusy(null);
    if (!r.ok) return say(a.id, false, r.message);
    setData(r.data);
    setDrafts((prev) => ({ ...prev, [a.id]: toDraft(r.data.agents.find((x) => x.id === a.id)!) }));
    say(a.id, true, "Configuración guardada.");
  }

  if (error && !data) {
    return (
      <div role="alert" className="text-[13px] text-[#141414] flex flex-col gap-2">
        <p>{error}</p>
        <button type="button" onClick={() => void load()} className="w-fit min-h-[36px] px-3 rounded-[8px] border border-[#141414] bg-white text-[13px] font-medium">Reintentar</button>
      </div>
    );
  }
  if (!data) return <p className="text-[13px] text-[#565656]" role="status">Cargando agentes…</p>;

  const connected = data.providers.filter((p) => p.configured);
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <p className="text-[12.5px] text-[#565656]">
          Cada agente puede usar un modelo distinto y tener su propio tope de tokens por día y por mes. Si un agente llega a su tope, está desactivado o no hay proveedor, la herramienta sigue funcionando con plantillas.
        </p>
        <p className="text-[12.5px] text-[#565656]">
          {data.activeProvider ? (
            <>Proveedor activo de la tienda: <strong className="text-[#141414]">{data.activeProvider.label}</strong>{data.activeProvider.model ? ` (${data.activeProvider.model})` : ""}.</>
          ) : (
            <>No hay un proveedor activo. Conéctalo en la pestaña Conexiones.</>
          )}{" "}
          Los tokens se cuentan con lo que informa cada proveedor; si no lo informa, se estiman y se marcan con «~».
        </p>
        {!canEdit && <p className="text-[12.5px] font-medium text-[#141414]">Solo el administrador puede cambiar esta configuración.</p>}
      </div>

      <ul className="flex flex-col gap-3">
        {data.agents.map((a) => {
          const d = drafts[a.id];
          const msg = message[a.id];
          const working = busy === a.id;
          // Proveedor cuya lista de modelos se muestra: el elegido para este agente o, si no hay, el activo de la tienda.
          const pickerProvider = d?.provider || data.activeProvider?.id || "";
          const pickerConnected = connected.some((p) => p.id === pickerProvider);
          const defaultModel = connected.find((p) => p.id === pickerProvider)?.model ?? "";
          return (
            <li key={a.id} className="p-4 rounded-[12px] border border-[#E3E3E3] bg-white flex flex-col gap-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex items-start gap-2 min-w-0">
                  <Bot className="w-4 h-4 mt-0.5 text-[#565656] shrink-0" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="text-[14px] font-semibold text-[#141414]">{a.label}</p>
                    <p className="text-[12.5px] text-[#565656]">{a.description}</p>
                  </div>
                </div>
                {a.configurable && a.effective && (
                  <span className="text-[12px] text-[#565656] tabular-nums">
                    Usa {a.effective.provider}{a.effective.model ? ` · ${a.effective.model}` : ""}{a.effective.source === "activo" ? " (proveedor activo)" : ""}
                  </span>
                )}
              </div>
              {a.tools.length > 0 && <p className="text-[12px] text-[#565656]">Herramientas: {a.tools.join(" · ")}.</p>}

              {!a.configurable || !d ? (
                <p className="text-[12.5px] text-[#565656] p-3 rounded-[10px] bg-[#F6F6F6] border border-[#E3E3E3]">
                  Todavía no usa un modelo. {a.pendingReason}
                </p>
              ) : (
                <>
                  <Switch
                    checked={d.enabled}
                    onChange={(v) => patch(a.id, { enabled: v })}
                    disabled={!canEdit || working}
                    label="Agente activo"
                    description={d.enabled ? "Usa el modelo para mejorar los textos." : "Apagado: siempre responde con plantillas."}
                  />
                  <div className="grid sm:grid-cols-2 gap-2">
                    <label className="flex flex-col gap-1 text-[12px] font-medium text-[#565656]">
                      Proveedor
                      <select
                        value={d.provider}
                        disabled={!canEdit || working}
                        onChange={(e) => patch(a.id, { provider: e.target.value, model: "" })}
                        className="min-h-[40px] px-3 rounded-[8px] border border-[#E3E3E3] bg-white text-[13px] text-[#141414] disabled:bg-[#F6F6F6]"
                      >
                        <option value="">Proveedor activo de la tienda{data.activeProvider ? ` (${data.activeProvider.label})` : ""}</option>
                        {connected.map((p) => (
                          <option key={p.id} value={p.id}>{p.label}</option>
                        ))}
                        {a.provider && !connected.some((p) => p.id === a.provider) && <option value={a.provider}>{a.provider} (sin conexión)</option>}
                      </select>
                    </label>
                    <label className="flex flex-col gap-1 text-[12px] font-medium text-[#565656]">
                      Modelo
                      <input
                        value={d.model}
                        disabled={!canEdit || working || !pickerConnected}
                        onChange={(e) => patch(a.id, { model: e.target.value, provider: d.provider || pickerProvider })}
                        placeholder={pickerConnected ? (defaultModel || "Modelo del proveedor") : "Conecta primero un proveedor"}
                        maxLength={100}
                        className="min-h-[40px] px-3 rounded-[8px] border border-[#E3E3E3] bg-white text-[13px] text-[#141414] font-mono disabled:bg-[#F6F6F6]"
                      />
                    </label>
                    <label className="flex flex-col gap-1 text-[12px] font-medium text-[#565656]">
                      Límite diario (tokens)
                      <input
                        inputMode="numeric"
                        value={d.daily}
                        disabled={!canEdit || working}
                        onChange={(e) => patch(a.id, { daily: e.target.value })}
                        placeholder="Sin límite"
                        className="min-h-[40px] px-3 rounded-[8px] border border-[#E3E3E3] bg-white text-[13px] text-[#141414] tabular-nums disabled:bg-[#F6F6F6]"
                      />
                    </label>
                    <label className="flex flex-col gap-1 text-[12px] font-medium text-[#565656]">
                      Límite mensual (tokens)
                      <input
                        inputMode="numeric"
                        value={d.monthly}
                        disabled={!canEdit || working}
                        onChange={(e) => patch(a.id, { monthly: e.target.value })}
                        placeholder="Sin límite"
                        className="min-h-[40px] px-3 rounded-[8px] border border-[#E3E3E3] bg-white text-[13px] text-[#141414] tabular-nums disabled:bg-[#F6F6F6]"
                      />
                    </label>
                  </div>
                  {pickerConnected && (
                    <p className="text-[12.5px] text-[#565656]">
                      {d.model
                        ? <>Modelo elegido para este agente: <strong className="font-mono text-[12px] text-[#141414]">{d.model}</strong>. Pulsa Guardar para aplicarlo.</>
                        : <>Usa el modelo predeterminado del proveedor: <strong className="font-mono text-[12px] text-[#141414]">{defaultModel || "no definido"}</strong>. Puedes elegir otro solo para este agente.</>}
                    </p>
                  )}
                  {canEdit && pickerConnected && (
                    <ModelPicker providerId={pickerProvider} value={d.model || defaultModel} onChange={(id) => patch(a.id, { model: id, provider: d.provider || pickerProvider })} disabled={working} />
                  )}
                  {a.providerMissing && (
                    <p role="alert" className="text-[12.5px] font-medium text-[#141414]">
                      El proveedor elegido para este agente ya no está conectado. Mientras tanto usa el proveedor activo de la tienda.
                    </p>
                  )}
                  <div className="flex flex-col gap-2 p-3 rounded-[10px] bg-[#F6F6F6] border border-[#E3E3E3]">
                    <UsageBar label={`Hoy · ${fmt(a.usage.todayCalls)} ${a.usage.todayCalls === 1 ? "llamada" : "llamadas"}`} used={a.usage.todayTokens} limit={a.dailyTokenLimit} />
                    <UsageBar label={`Este mes · ${fmt(a.usage.monthCalls)} ${a.usage.monthCalls === 1 ? "llamada" : "llamadas"}`} used={a.usage.monthTokens} limit={a.monthlyTokenLimit} />
                    {(a.usage.monthErrors > 0 || a.usage.monthBlocked > 0) && (
                      <p className="text-[12px] text-[#565656]">
                        Este mes: {fmt(a.usage.monthErrors)} con error y {fmt(a.usage.monthBlocked)} sin ejecutar por límite o por estar apagado.
                      </p>
                    )}
                  </div>
                  {canEdit && (
                    <div className="flex flex-wrap items-center gap-2">
                      <button type="button" disabled={working} onClick={() => void save(a)} className="min-h-[38px] px-3.5 rounded-[8px] bg-[#141414] text-white text-[13px] font-medium disabled:opacity-40">
                        {working ? "Guardando…" : "Guardar"}
                      </button>
                    </div>
                  )}
                  {msg && <p role="status" className={`text-[12.5px] text-[#141414] ${msg.ok ? "" : "font-medium"}`}>{msg.text}</p>}
                </>
              )}
            </li>
          );
        })}
      </ul>

      {canEdit && (
        <section className="flex flex-col gap-2" aria-label="Últimas llamadas">
          <h3 className="text-[14px] font-semibold text-[#141414]">Últimas llamadas</h3>
          {!usage ? (
            <p className="text-[12.5px] text-[#565656]">No se pudo cargar el consumo.</p>
          ) : usage.recent.length === 0 ? (
            <p className="text-[12.5px] text-[#565656]">Todavía no hay llamadas registradas. Aparecerán cuando un agente use un modelo.</p>
          ) : (
            <div className="overflow-x-auto rounded-[10px] border border-[#E3E3E3]">
              <table className="w-full text-[12.5px] tabular-nums">
                <thead className="bg-[#F6F6F6] text-[#565656] text-left">
                  <tr>
                    <th className="px-3 py-2 font-medium">Fecha</th>
                    <th className="px-3 py-2 font-medium">Agente</th>
                    <th className="px-3 py-2 font-medium">Modelo</th>
                    <th className="px-3 py-2 font-medium">Estado</th>
                    <th className="px-3 py-2 font-medium text-right">Tokens</th>
                  </tr>
                </thead>
                <tbody>
                  {usage.recent.map((r, i) => (
                    <tr key={`${r.at}-${i}`} className="border-t border-[#E3E3E3] text-[#141414]">
                      <td className="px-3 py-2 whitespace-nowrap">{new Date(r.at).toLocaleString("es-CO", { dateStyle: "short", timeStyle: "short" })}</td>
                      <td className="px-3 py-2">{data.agents.find((x) => x.id === r.agent)?.label ?? r.agent}</td>
                      <td className="px-3 py-2 font-mono text-[12px]">{r.provider ? `${r.provider} · ${r.model ?? ""}` : "—"}</td>
                      <td className="px-3 py-2">{STATUS_LABEL[r.status] ?? r.status}{r.error && r.status !== "ok" ? ` (${r.error})` : ""}</td>
                      <td className="px-3 py-2 text-right">{r.status === "ok" ? `${r.estimated ? "~" : ""}${fmt(r.tokens)}` : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
