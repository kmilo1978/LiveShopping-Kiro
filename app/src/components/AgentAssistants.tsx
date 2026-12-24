import { useState } from "react";
import { Link } from "react-router-dom";
import { Copy, Sparkles, Check, Circle } from "lucide-react";
import { loadPayments, PAYMENT_METHODS, shippingFromPrefs } from "../data/settings";
import { loadOffers, isPackOffer } from "../data/offers";
import { formatCOP } from "../data/store";
import type { Product } from "../data/store";
import { loadPolicies, savePolicies, POLICY_TITLES } from "../data/settings";
import { policyInput, publishedPolicySummary, reportSnapshot, salesInput, storeFacts } from "../data/agentData";
import { PERIOD_LABEL, type Period } from "../data/analytics";

type Source = "modelo" | "plantilla";
interface AiResponse<T> {
  source: Source;
  notice: string;
  output: T;
}

/** Llama al servidor. La clave del modelo nunca sale del servidor. */
async function askAgent<T>(kind: "policies" | "sales" | "report" | "teleprompter", input: unknown): Promise<AiResponse<T> | { error: string }> {
  try {
    const res = await fetch("/api/ai/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind, input }),
    });
    const data = (await res.json().catch(() => ({}))) as { message?: string } & Partial<AiResponse<T>>;
    if (!res.ok) return { error: data.message ?? `No se pudo generar (error ${res.status}).` };
    return data as AiResponse<T>;
  } catch {
    return { error: "Sin conexión con el servidor. Enciéndelo e inténtalo de nuevo." };
  }
}

function SourceNote({ source, notice }: { source: Source; notice: string }) {
  return (
    <div className="text-[12px] text-[#565656] flex flex-col gap-1">
      <span className="inline-flex w-fit px-2 py-0.5 rounded-full bg-[#EBEBEB] text-[11px] font-medium text-[#141414]">
        {source === "modelo" ? "Mejorado con IA" : "Borrador con plantillas"}
      </span>
      {notice && <p>{notice}</p>}
    </div>
  );
}

function CopyButton({ value, label = "Copiar" }: { value: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        navigator.clipboard?.writeText(value);
        setDone(true);
        window.setTimeout(() => setDone(false), 1500);
      }}
      className="min-h-[36px] px-3 rounded-[8px] border border-[#E3E3E3] bg-white text-[13px] font-medium inline-flex items-center gap-1.5 hover:bg-[#EBEBEB]"
    >
      {done ? <Check className="w-4 h-4" aria-hidden="true" /> : <Copy className="w-4 h-4" aria-hidden="true" />}
      {done ? "Copiado" : label}
    </button>
  );
}

// ---------------------------------------------------------------- políticas
/** Asistente de políticas: genera los 7 textos con los datos reales y los pasa a Políticas al confirmar. */
export function PolicyAssistant({ storeName, products }: { storeName: string; products: Product[] }) {
  const [city, setCity] = useState("Bogotá");
  const [returnDays, setReturnDays] = useState("5");
  const [warranty, setWarranty] = useState("0");
  const [drafts, setDrafts] = useState<Record<string, string> | null>(null);
  const [source, setSource] = useState<Source>("plantilla");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function generate() {
    setBusy(true);
    setMessage("");
    const facts = storeFacts(storeName, products);
    const res = await askAgent<Record<string, string>>("policies", policyInput(facts, {
      city: city.trim(),
      returnDays: Math.max(0, Math.floor(Number(returnDays) || 0)),
      warrantyMonths: Math.max(0, Math.floor(Number(warranty) || 0)),
    }));
    setBusy(false);
    if ("error" in res) {
      setMessage(res.error);
      return;
    }
    setDrafts(res.output);
    setSource(res.source);
    setNotice(res.notice);
  }

  function useDraft(title: string) {
    const current = loadPolicies();
    const existing = (current[title] ?? "").trim();
    if (existing && !window.confirm(`«${title}» ya tiene texto. ¿Reemplazarlo por el borrador?`)) return;
    savePolicies({ ...current, [title]: drafts?.[title] ?? "" });
    setMessage(`«${title}» quedó guardado en Políticas.`);
  }

  function useAll() {
    if (!drafts) return;
    const current = loadPolicies();
    const overwrites = POLICY_TITLES.filter((t) => (current[t] ?? "").trim() && drafts[t]).length;
    if (overwrites && !window.confirm(`${overwrites} política(s) ya tienen texto. ¿Reemplazarlas todas por los borradores?`)) return;
    const next = { ...current };
    for (const t of POLICY_TITLES) if (drafts[t]) next[t] = drafts[t];
    savePolicies(next);
    setMessage("Las políticas quedaron guardadas. Revísalas antes de publicar.");
  }

  return (
    <section className="flex flex-col gap-4 p-4 rounded-[12px] border border-[#E3E3E3] bg-[#F6F6F6]" aria-labelledby="policy-assistant">
      <div className="flex items-start gap-2">
        <Sparkles className="w-5 h-5 mt-0.5 shrink-0 text-[#141414]" aria-hidden="true" />
        <div>
          <h3 id="policy-assistant" className="text-[15px] font-semibold text-[#141414]">Asistente de políticas</h3>
          <p className="text-[12.5px] text-[#565656]">
            Genera los textos con los datos de tu tienda (nombre, NIT, envíos, pagos). Tú decides cuáles usar y los puedes editar.
          </p>
        </div>
      </div>
      <div className="grid sm:grid-cols-3 gap-3">
        <label className="flex flex-col gap-1 text-[12px] font-medium text-[#565656]">
          Ciudad
          <input value={city} onChange={(e) => setCity(e.target.value)} maxLength={80} className="min-h-[40px] px-3 rounded-[8px] border border-[#E3E3E3] bg-white text-[13px] text-[#141414]" />
        </label>
        <label className="flex flex-col gap-1 text-[12px] font-medium text-[#565656]">
          Días para cambios
          <input type="number" min="0" max="60" value={returnDays} onChange={(e) => setReturnDays(e.target.value)} className="min-h-[40px] px-3 rounded-[8px] border border-[#E3E3E3] bg-white text-[13px] text-[#141414] tabular-nums" />
        </label>
        <label className="flex flex-col gap-1 text-[12px] font-medium text-[#565656]">
          Meses de garantía (0 = sin garantía)
          <input type="number" min="0" max="36" value={warranty} onChange={(e) => setWarranty(e.target.value)} className="min-h-[40px] px-3 rounded-[8px] border border-[#E3E3E3] bg-white text-[13px] text-[#141414] tabular-nums" />
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" disabled={busy} onClick={generate} className="min-h-[40px] px-4 rounded-[8px] bg-[#141414] text-white text-[13px] font-medium disabled:opacity-40">
          {busy ? "Generando…" : drafts ? "Generar de nuevo" : "Generar borradores"}
        </button>
        {drafts && (
          <button type="button" onClick={useAll} className="min-h-[40px] px-4 rounded-[8px] border border-[#141414] bg-white text-[13px] font-medium hover:bg-[#EBEBEB]">
            Usar los 7 textos
          </button>
        )}
      </div>
      {message && <p role="status" className="text-[12.5px] text-[#141414] font-medium">{message}</p>}
      {drafts && (
        <div className="flex flex-col gap-3">
          <SourceNote source={source} notice={notice} />
          {POLICY_TITLES.map((title) => (
            <div key={title} className="flex flex-col gap-1.5 p-3 rounded-[10px] bg-white border border-[#E3E3E3]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[13px] font-semibold text-[#141414]">{title}</p>
                <div className="flex gap-2">
                  <CopyButton value={drafts[title] ?? ""} />
                  <button type="button" onClick={() => useDraft(title)} className="min-h-[36px] px-3 rounded-[8px] bg-[#141414] text-white text-[13px] font-medium">
                    Usar este texto
                  </button>
                </div>
              </div>
              <textarea
                aria-label={`Borrador de ${title}`}
                rows={5}
                value={drafts[title] ?? ""}
                onChange={(e) => setDrafts((prev) => ({ ...(prev ?? {}), [title]: e.target.value }))}
                className="w-full p-2.5 rounded-[8px] border border-[#E3E3E3] text-[13px] text-[#141414] whitespace-pre-wrap"
              />
            </div>
          ))}
          <p className="text-[12px] text-[#565656]">Antes de publicar, revisa estos textos con tu asesor legal.</p>
        </div>
      )}
    </section>
  );
}

// -------------------------------------------------------- estado de los datos
/** Qué datos de la tienda ya están listos para que el agente los use, y dónde se completa cada uno. */
function SalesReadiness({ products }: { products: Product[] }) {
  const payments = loadPayments();
  const enabledPayments = PAYMENT_METHODS.filter((m) => payments.enabled[m.id]).length;
  const prefs = (() => {
    try {
      return JSON.parse(localStorage.getItem("mi_tienda_live_prefs_v1") || "{}") as Record<string, unknown>;
    } catch {
      return {};
    }
  })();
  const shipping = shippingFromPrefs(prefs);
  const extra = (() => {
    try {
      return JSON.parse(localStorage.getItem("mi_tienda_extra_settings_v1") || "{}") as Record<string, string>;
    } catch {
      return {} as Record<string, string>;
    }
  })();
  const packs = loadOffers().filter((o) => o.active && isPackOffer(o)).length;
  const policies = loadPolicies();
  const items = [
    { ok: products.length > 0, label: `Productos cargados: ${products.length}`, todo: "Agrega productos con sus tallas y unidades", to: "/productos" },
    { ok: extra.whatsapp?.trim().length > 0, label: "WhatsApp de la tienda", todo: "Escríbelo en el campo WhatsApp (el agente lo da cuando no sabe algo)", to: "/configuracion?tab=general" },
    { ok: shipping.baseCOP > 0 || shipping.coverage.trim().length > 0 || shipping.eta.trim().length > 0, label: "Envíos configurados", todo: "Define costo, cobertura o tiempo de entrega", to: "/configuracion?tab=envios" },
    { ok: enabledPayments > 0, label: `Medios de pago activos: ${enabledPayments}`, todo: "Activa al menos un medio de pago", to: "/configuracion?tab=pagos" },
    { ok: packs > 0, label: `Packs activos: ${packs}`, todo: "Opcional: crea un pack para responder a 'está caro'", to: "/ofertas" },
    { ok: Boolean((policies["Política de cambios y devoluciones"] ?? "").trim()), label: "Política de cambios publicada", todo: "Genérala en Configuración → Políticas", to: "/configuracion?tab=politicas" },
  ];
  const ready = items.filter((i) => i.ok).length;
  return (
    <div className="flex flex-col gap-2 p-3 rounded-[10px] border border-[#E3E3E3] bg-[#F6F6F6]">
      <p className="text-[13px] font-semibold text-[#141414]">Datos que usará el agente · {ready} de {items.length} listos</p>
      <ul className="flex flex-col gap-1.5">
        {items.map((i) => (
          <li key={i.label} className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
            <span className="flex items-center gap-2 text-[#141414]">
              {i.ok ? <Check className="w-4 h-4" aria-label="Listo" /> : <Circle className="w-4 h-4 text-[#565656]" aria-label="Pendiente" />}
              {i.label}
              {!i.ok && <span className="text-[12px] text-[#565656]">· {i.todo}</span>}
            </span>
            {!i.ok && (
              <Link to={i.to} className="text-[12px] font-medium underline text-[#141414]">Completar</Link>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Cifras del periodo antes de pedir el análisis, para saber si hay suficientes datos. */
function ReportPreview({ period, products, broadcasts }: { period: Period; products: Product[]; broadcasts: Array<{ id: string; title: string; status: string }> }) {
  const s = reportSnapshot(period, products, broadcasts);
  const tiles = [
    { label: "Ventas aprobadas", value: formatCOP(s.salesCOP) },
    { label: "Pedidos aprobados", value: String(s.orders) },
    { label: "Espectadores", value: String(s.viewers) },
    { label: "Conversión", value: s.conversionPct === null ? "—" : `${s.conversionPct}%` },
    { label: "Carritos abandonados", value: String(s.abandonedCount) },
    { label: "Agotados", value: String(s.outOfStock.length) },
  ];
  const enough = s.viewers > 0 || s.orders > 0;
  return (
    <div className="flex flex-col gap-2">
      <p className="text-[13px] font-semibold text-[#141414]">Cifras de {PERIOD_LABEL[period].toLowerCase()}</p>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
        {tiles.map((t) => (
          <div key={t.label} className="p-3 rounded-[10px] border border-[#E3E3E3] bg-white">
            <p className="text-[11.5px] text-[#565656]">{t.label}</p>
            <p className="text-[16px] font-semibold tabular-nums text-[#141414]">{t.value}</p>
          </div>
        ))}
      </div>
      {!enough && (
        <p className="text-[12.5px] text-[#565656]">
          Aún no hay visitas ni pedidos en este periodo, así que el análisis solo podrá decir que falta tráfico. Cambia el periodo o espera a tu próxima transmisión.
        </p>
      )}
    </div>
  );
}

// -------------------------------------------------------------- agente de ventas
/** Teleprompter: texto grande, en líneas cortas, para leer en cámara. */
function Teleprompter({ lines }: { lines: string[] }) {
  const [size, setSize] = useState(28);
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <button type="button" onClick={() => setSize((s) => Math.max(18, s - 4))} className="min-h-[34px] px-3 rounded-[8px] border border-[#E3E3E3] bg-white text-[13px]" aria-label="Letra más pequeña">A−</button>
        <button type="button" onClick={() => setSize((s) => Math.min(48, s + 4))} className="min-h-[34px] px-3 rounded-[8px] border border-[#E3E3E3] bg-white text-[13px]" aria-label="Letra más grande">A+</button>
        <CopyButton value={lines.filter((l) => l !== "[pausa]").join("\n")} label="Copiar guion" />
      </div>
      <div className="max-h-[360px] overflow-y-auto rounded-[12px] bg-[#141414] text-white p-5 flex flex-col gap-3" style={{ fontSize: size, lineHeight: 1.35 }}>
        {lines.map((line, i) =>
          line === "[pausa]" ? (
            <span key={i} className="text-[#9A9A9A] text-[14px]">· pausa ·</span>
          ) : (
            <p key={i} className="font-semibold">{line}</p>
          ),
        )}
      </div>
    </div>
  );
}

/** Agente de ventas para Lety: prompt, guion, objeciones y versión para teleprompter. */
export function SalesAgentPanel({ storeName, products, liveTitle }: { storeName: string; products: Product[]; liveTitle: string }) {
  const [returnDays, setReturnDays] = useState("5");
  const [out, setOut] = useState<{ markdown: string; teleprompter: string[]; objections: Array<{ objection: string; answer: string }>; script: Record<string, unknown> } | null>(null);
  const [source, setSource] = useState<Source>("plantilla");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [pasted, setPasted] = useState("");
  const [optimized, setOptimized] = useState<string[] | null>(null);

  async function generate() {
    setBusy(true);
    setError("");
    const facts = storeFacts(storeName, products);
    const res = await askAgent<NonNullable<typeof out>>("sales", salesInput(facts, liveTitle.trim() || "el live de hoy", Math.max(0, Math.floor(Number(returnDays) || 0))));
    setBusy(false);
    if ("error" in res) {
      setError(res.error);
      return;
    }
    setOut(res.output);
    setSource(res.source);
    setNotice(res.notice);
  }

  async function optimize() {
    const res = await askAgent<{ lines: string[] }>("teleprompter", { script: pasted, maxWords: 12 });
    if ("error" in res) {
      setError(res.error);
      return;
    }
    setOptimized(res.output.lines);
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-2">
          <p className="text-[13px] font-semibold text-[#141414]">Qué obtienes al generar</p>
          <ul className="list-disc pl-5 text-[13px] text-[#141414] flex flex-col gap-1">
            <li><strong>Prompt del agente:</strong> el texto para pegar en la configuración del agente de Lety. Incluye lo que puede responder y lo que no.</li>
            <li><strong>Respuestas a objeciones:</strong> 12 frases para "está caro", "lo pienso", "¿me queda la talla?" y similares, con tus precios y envíos reales.</li>
            <li><strong>Guion del live:</strong> apertura, presentación de cada producto, packs y cierre.</li>
            <li><strong>Versión para leer en cámara:</strong> el mismo guion en líneas cortas.</li>
          </ul>
          <p className="text-[12px] text-[#565656]">El agente solo responde sobre la compra: productos, precios, tallas, envíos, pagos y políticas. Cualquier otro tema lo remite a WhatsApp.</p>
        </div>
        <SalesReadiness products={products} />
        <label className="flex flex-col gap-1 text-[12px] font-medium text-[#565656] max-w-[280px]">
          Días para cambios (se escribe en la frase de cambios que cita el agente)
          <input type="number" min="0" max="60" value={returnDays} onChange={(e) => setReturnDays(e.target.value)} className="min-h-[40px] px-3 rounded-[8px] border border-[#E3E3E3] bg-white text-[13px] text-[#141414] tabular-nums" />
        </label>
        <div>
          <button type="button" disabled={busy} onClick={generate} className="min-h-[40px] px-4 rounded-[8px] bg-[#141414] text-white text-[13px] font-medium disabled:opacity-40">
            {busy ? "Generando…" : out ? "Generar de nuevo" : "Generar agente y guion"}
          </button>
        </div>
        {error && <p role="alert" className="text-[12.5px] text-[#141414] font-medium">{error}</p>}
      </div>

      {out && (
        <>
          <SourceNote source={source} notice={notice} />
          <section className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-[15px] font-semibold">Prompt del agente de Lety</h3>
              <CopyButton value={out.markdown} label="Copiar prompt" />
            </div>
            <p className="text-[12px] text-[#565656]">Pégalo en la configuración del agente de Lety. Incluye el alcance, las reglas, las objeciones y el catálogo.</p>
            <pre className="max-h-[420px] overflow-auto whitespace-pre-wrap rounded-[10px] border border-[#E3E3E3] bg-white p-3 text-[12.5px] text-[#141414]">{out.markdown}</pre>
          </section>
          <section className="flex flex-col gap-2">
            <h3 className="text-[15px] font-semibold">Guion para leer en el live</h3>
            <Teleprompter lines={out.teleprompter} />
          </section>
          <section className="flex flex-col gap-2 p-4 rounded-[12px] border border-[#E3E3E3] bg-[#F6F6F6]">
            <h3 className="text-[15px] font-semibold">Optimizar tu propio guion</h3>
            <p className="text-[12px] text-[#565656]">Pega tu guion y lo partimos en líneas cortas, una idea por línea, con pausa después de cada pregunta.</p>
            <textarea aria-label="Guion a optimizar" rows={4} maxLength={20000} value={pasted} onChange={(e) => setPasted(e.target.value)} className="w-full p-2.5 rounded-[8px] border border-[#E3E3E3] bg-white text-[13px] text-[#141414]" />
            <div>
              <button type="button" disabled={!pasted.trim()} onClick={optimize} className="min-h-[38px] px-3.5 rounded-[8px] border border-[#141414] bg-white text-[13px] font-medium disabled:opacity-40">
                Optimizar para teleprompter
              </button>
            </div>
            {optimized && <Teleprompter lines={optimized} />}
          </section>
        </>
      )}
    </div>
  );
}

// ------------------------------------------------------------- análisis
const LEVEL: Record<string, string> = { alto: "Urgente", medio: "Revisar", info: "Info" };

/** Revisa un periodo con las cifras reales y propone mejoras. */
export function ReportAnalysisPanel({ products, broadcasts }: { products: Product[]; broadcasts: Array<{ id: string; title: string; status: string }> }) {
  const [period, setPeriod] = useState<Period>("semana");
  const [result, setResult] = useState<{ findings: Array<{ level: string; title: string; evidence: string; action: string }>; ideas: string[] } | null>(null);
  const [source, setSource] = useState<Source>("plantilla");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function analyze() {
    setBusy(true);
    setError("");
    const snapshot = reportSnapshot(period, products, broadcasts);
    const res = await askAgent<NonNullable<typeof result>>("report", snapshot);
    setBusy(false);
    if ("error" in res) {
      setError(res.error);
      return;
    }
    setResult(res.output);
    setSource(res.source);
    setNotice(res.notice);
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex p-1 rounded-[8px] bg-[#EBEBEB]" role="group" aria-label="Periodo a analizar">
          {(["hoy", "semana", "mes"] as const).map((k) => (
            <button key={k} type="button" aria-pressed={period === k} onClick={() => setPeriod(k)} className={`px-3 py-1.5 rounded-[6px] text-[13px] font-medium ${period === k ? "bg-white text-[#141414]" : "text-[#565656]"}`}>
              {PERIOD_LABEL[k]}
            </button>
          ))}
        </div>
        <button type="button" disabled={busy} onClick={analyze} className="min-h-[40px] px-4 rounded-[8px] bg-[#141414] text-white text-[13px] font-medium disabled:opacity-40">
          {busy ? "Analizando…" : "Analizar informe"}
        </button>
      </div>
      <div className="flex flex-col gap-2">
        <p className="text-[13px] font-semibold text-[#141414]">Qué revisa</p>
        <p className="text-[12.5px] text-[#565656]">
          Ventas, pedidos, espectadores, conversión, carritos abandonados, productos agotados, métodos de pago y fuentes de visita. Con eso te dice qué está funcionando, qué frena la compra y qué cambiar en el próximo live.
        </p>
      </div>
      <ReportPreview period={period} products={products} broadcasts={broadcasts} />
      <p className="text-[12px] text-[#565656]">Se envían solo cifras y nombres de producto. No se envían datos de compradores.</p>
      {error && <p role="alert" className="text-[12.5px] text-[#141414] font-medium">{error}</p>}
      {result && (
        <>
          <SourceNote source={source} notice={notice} />
          <ul className="flex flex-col gap-2">
            {result.findings.map((f) => (
              <li key={f.title} className="p-3 rounded-[10px] border border-[#E3E3E3] bg-white flex flex-col gap-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${f.level === "alto" ? "bg-[#141414] text-white" : "bg-[#EBEBEB] text-[#141414]"}`}>{LEVEL[f.level] ?? f.level}</span>
                  <p className="text-[13.5px] font-semibold text-[#141414]">{f.title}</p>
                </div>
                <p className="text-[12px] text-[#565656]">Evidencia: {f.evidence}</p>
                <p className="text-[13px] text-[#141414]">Qué hacer: {f.action}</p>
              </li>
            ))}
          </ul>
          <div className="flex flex-col gap-1.5">
            <h3 className="text-[14px] font-semibold">Ideas para el próximo live</h3>
            <ul className="list-disc pl-5 text-[13px] text-[#141414] flex flex-col gap-1">
              {result.ideas.map((i) => <li key={i}>{i}</li>)}
            </ul>
          </div>
        </>
      )}
    </div>
  );
}
