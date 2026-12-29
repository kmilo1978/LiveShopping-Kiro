import { useCallback, useEffect, useState } from "react";
import { Check, KeyRound } from "lucide-react";
import { ModelPicker } from "./ModelPicker";

interface ProviderState {
  id: string;
  label: string;
  help: string;
  defaultModel: string;
  configured: boolean;
  model: string | null;
  keyHint: string | null;
  active: boolean;
  updatedAt: string | null;
}
interface ListResponse {
  secretConfigured: boolean;
  providers: ProviderState[];
}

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

/**
 * Conexiones a proveedores de IA. La clave se pega aquí, viaja cifrada al servidor y nunca vuelve a mostrarse:
 * después solo aparecen los últimos 4 caracteres.
 */
export function AiConnections({ onChanged }: { onChanged?: () => void } = {}) {
  const [data, setData] = useState<ListResponse | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<Record<string, { ok: boolean; text: string }>>({});
  const [keys, setKeys] = useState<Record<string, string>>({});
  const [models, setModels] = useState<Record<string, string>>({});
  /** Sube cuando hay que abrir la lista de modelos de un proveedor (por ejemplo, justo después de guardar su clave). */
  const [openKey, setOpenKey] = useState<Record<string, number>>({});

  const load = useCallback(async () => {
    const r = await call<ListResponse>("GET", "/api/ai/providers");
    if (r.ok) {
      setData(r.data);
      setError("");
    } else setError(r.message);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const say = (id: string, ok: boolean, text: string) => setMessage((m) => ({ ...m, [id]: { ok, text } }));

  async function save(p: ProviderState) {
    setBusy(p.id);
    const apiKey = (keys[p.id] ?? "").trim();
    const model = (models[p.id] ?? "").trim();
    const r = await call<ListResponse>("PUT", `/api/ai/providers/${p.id}`, { ...(apiKey ? { apiKey } : {}), ...(model ? { model } : {}) });
    setBusy(null);
    if (!r.ok) return say(p.id, false, r.message);
    setKeys((k) => ({ ...k, [p.id]: "" }));
    setData(r.data);
    onChanged?.();
    if (apiKey) {
      say(p.id, true, "Clave guardada cifrada en el servidor. Abajo puedes elegir el modelo predeterminado.");
      setOpenKey((k) => ({ ...k, [p.id]: (k[p.id] ?? 0) + 1 }));
    } else {
      say(p.id, true, "Modelo actualizado.");
    }
  }

  /** Elegir un modelo de la lista lo deja guardado como el predeterminado de ese proveedor, sin otro clic. */
  async function choose(p: ProviderState, model: string) {
    const previo = models[p.id] ?? "";
    setModels((m) => ({ ...m, [p.id]: model }));
    setBusy(p.id);
    const r = await call<ListResponse>("PUT", `/api/ai/providers/${p.id}`, { model });
    setBusy(null);
    if (!r.ok) {
      // No dejar el campo mostrando un modelo que el servidor no aceptó.
      setModels((m) => ({ ...m, [p.id]: previo }));
      return say(p.id, false, `No se pudo elegir ${model}: ${r.message}`);
    }
    setData(r.data);
    setModels((m) => ({ ...m, [p.id]: "" }));
    onChanged?.();
    say(p.id, true, `Modelo predeterminado de ${p.label}: ${model}.`);
  }

  async function test(p: ProviderState) {
    setBusy(p.id);
    const apiKey = (keys[p.id] ?? "").trim();
    const r = await call<{ ok: boolean; message: string }>("POST", `/api/ai/providers/${p.id}/test`, apiKey ? { apiKey } : {});
    setBusy(null);
    if (!r.ok) return say(p.id, false, r.message);
    say(p.id, r.data.ok, r.data.message);
  }

  async function activate(p: ProviderState) {
    setBusy(p.id);
    const r = await call<ListResponse>("POST", `/api/ai/providers/${p.id}/activate`, {});
    setBusy(null);
    if (!r.ok) return say(p.id, false, r.message);
    setData(r.data);
    onChanged?.();
    say(p.id, true, `${p.label} es ahora el proveedor de los agentes.`);
  }

  async function remove(p: ProviderState) {
    if (!window.confirm(`¿Quitar la clave de ${p.label}? Tendrás que pegarla otra vez para volver a usarla.`)) return;
    setBusy(p.id);
    const r = await call<ListResponse>("DELETE", `/api/ai/providers/${p.id}`);
    setBusy(null);
    if (!r.ok) return say(p.id, false, r.message);
    setData(r.data);
    onChanged?.();
    say(p.id, true, "Conexión quitada.");
  }

  if (error && !data) {
    return (
      <div role="alert" className="text-[13px] text-[#141414] flex flex-col gap-2">
        <p>{error}</p>
        <button type="button" onClick={() => void load()} className="w-fit min-h-[36px] px-3 rounded-[8px] border border-[#141414] bg-white text-[13px] font-medium">Reintentar</button>
      </div>
    );
  }
  if (!data) return <p className="text-[13px] text-[#565656]" role="status">Cargando conexiones…</p>;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <p className="text-[12.5px] text-[#565656]">
          Pega la clave de cada proveedor y guárdala. La clave se cifra en el servidor y no se vuelve a mostrar: solo ves los últimos 4 caracteres. Luego elige qué proveedor usan los agentes.
        </p>
        {!data.secretConfigured && (
          <div role="alert" className="mt-1 p-3 rounded-[10px] border border-[#141414] bg-[#F6F6F6] flex flex-col gap-1">
            <p className="text-[13px] font-semibold text-[#141414]">Todavía no se pueden guardar claves: falta una configuración del servidor.</p>
            <p className="text-[12.5px] text-[#141414]">
              Agrega la variable <code className="font-mono text-[12px]">AI_KEYS_SECRET</code> (mínimo 32 caracteres) al archivo <code className="font-mono text-[12px]">.env</code> del proyecto y reinicia la aplicación. Es la llave con la que se cifran tus claves. Mientras falte, el botón Guardar queda bloqueado y la lista de modelos no aparece.
            </p>
          </div>
        )}
      </div>

      <ul className="flex flex-col gap-3">
        {data.providers.map((p) => {
          const msg = message[p.id];
          const working = busy === p.id;
          return (
            <li key={p.id} className="p-4 rounded-[12px] border border-[#E3E3E3] bg-white flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-[#565656]" aria-hidden="true" />
                  <p className="text-[14px] font-semibold text-[#141414]">{p.label}</p>
                  {p.active && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#141414] text-white text-[11px] font-medium">
                      <Check className="w-3 h-3" aria-hidden="true" /> Activo
                    </span>
                  )}
                </div>
                <span className="text-[12px] text-[#565656] tabular-nums">
                  {p.configured ? `Clave guardada ••••${p.keyHint} · modelo ${p.model}` : "Sin conectar"}
                </span>
              </div>
              <p className="text-[12px] text-[#565656]">{p.help}</p>

              <div className="grid sm:grid-cols-[1fr_200px] gap-2">
                <label className="flex flex-col gap-1 text-[12px] font-medium text-[#565656]">
                  {p.configured ? "Reemplazar clave (opcional)" : "Clave de API"}
                  <input
                    type="password"
                    autoComplete="off"
                    spellCheck={false}
                    value={keys[p.id] ?? ""}
                    onChange={(e) => setKeys((k) => ({ ...k, [p.id]: e.target.value }))}
                    placeholder={p.configured ? "Déjalo vacío para conservar la clave" : "Pega aquí tu clave"}
                    className="min-h-[40px] px-3 rounded-[8px] border border-[#E3E3E3] bg-white text-[13px] text-[#141414] font-mono"
                  />
                </label>
                <label className="flex flex-col gap-1 text-[12px] font-medium text-[#565656]">
                  Modelo
                  <input
                    value={models[p.id] ?? ""}
                    onChange={(e) => setModels((m) => ({ ...m, [p.id]: e.target.value }))}
                    placeholder={p.model ?? p.defaultModel}
                    maxLength={100}
                    className="min-h-[40px] px-3 rounded-[8px] border border-[#E3E3E3] bg-white text-[13px] text-[#141414] font-mono"
                  />
                </label>
              </div>

              {!p.configured && (
                <p className="text-[12px] text-[#565656]">
                  {data.secretConfigured
                    ? `Guarda la clave para ver aquí todos los modelos de ${p.label} y elegir el predeterminado.`
                    : "Guardar está bloqueado hasta que el servidor tenga AI_KEYS_SECRET (mira el aviso de arriba)."}
                </p>
              )}
              {p.configured && (
                <ModelPicker providerId={p.id} value={models[p.id] || p.model || ""} onChange={(id) => void choose(p, id)} disabled={working} autoOpenKey={openKey[p.id] ?? 0} defaultOpen />
              )}
              <div className="flex flex-wrap gap-2">
                <button type="button" disabled={working || !data.secretConfigured} onClick={() => save(p)} className="min-h-[38px] px-3.5 rounded-[8px] bg-[#141414] text-white text-[13px] font-medium disabled:opacity-40">
                  {working ? "Guardando…" : "Guardar"}
                </button>
                <button type="button" disabled={working || (!p.configured && !(keys[p.id] ?? "").trim())} onClick={() => test(p)} className="min-h-[38px] px-3.5 rounded-[8px] border border-[#141414] bg-white text-[13px] font-medium disabled:opacity-40">
                  Probar conexión
                </button>
                {p.configured && !p.active && (
                  <button type="button" disabled={working} onClick={() => activate(p)} className="min-h-[38px] px-3.5 rounded-[8px] border border-[#141414] bg-white text-[13px] font-medium disabled:opacity-40">
                    Usar este proveedor
                  </button>
                )}
                {p.configured && (
                  <button type="button" disabled={working} onClick={() => remove(p)} className="min-h-[38px] px-3.5 rounded-[8px] border border-[#E3E3E3] bg-white text-[13px] font-medium text-[#565656] hover:text-[#141414] disabled:opacity-40">
                    Quitar
                  </button>
                )}
              </div>
              {msg && (
                <p role="status" className={`text-[12.5px] ${msg.ok ? "text-[#141414]" : "text-[#141414] font-medium"}`}>{msg.text}</p>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
