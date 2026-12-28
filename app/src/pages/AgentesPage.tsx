import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useStore } from "../data/StoreContext";
import { SalesAgentPanel, ReportAnalysisPanel } from "../components/AgentAssistants";
import { AiConnections } from "../components/AiConnections";
import { AgentSettings } from "../components/AgentSettings";

type Tab = "conexiones" | "modelos" | "ventas" | "analisis";
interface ProvidersResponse {
  providers: Array<{ id: string; label: string; active: boolean; model: string | null; configured: boolean }>;
}
/** "loading" mientras consulta; "none" si no hay proveedor activo; "error" si no se pudo consultar. */
type AiState = "loading" | "none" | "error" | { label: string; model: string | null };

/** Dice con qué se generan los textos: con un proveedor conectado o con plantillas. */
function AiStatus({ onConnect, refreshKey }: { onConnect: () => void; refreshKey: string }) {
  const [state, setState] = useState<AiState>("loading");
  useEffect(() => {
    let alive = true;
    fetch("/api/ai/providers")
      .then((r) => (r.ok ? (r.json() as Promise<ProvidersResponse>) : Promise.reject(new Error(String(r.status)))))
      .then((d) => {
        if (!alive) return;
        const a = d.providers.find((p) => p.active);
        setState(a ? { label: a.label, model: a.model } : "none");
      })
      .catch(() => alive && setState("error"));
    return () => {
      alive = false;
    };
  }, [refreshKey]);

  if (state === "loading") return null;
  if (state === "error") {
    return <p className="text-[12.5px] text-[#565656]">No pudimos revisar tus conexiones de IA. Los textos se generarán con plantillas.</p>;
  }
  if (state !== "none") {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-[10px] bg-[#F6F6F6] border border-[#E3E3E3]">
        <p className="text-[13px] text-[#141414]">
          Los textos se mejoran con <strong>{state.label}</strong>{state.model ? ` (${state.model})` : ""}.
        </p>
      </div>
    );
  }
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-[10px] bg-[#F6F6F6] border border-[#E3E3E3]">
      <p className="text-[13px] text-[#141414]">
        No tienes ningún proveedor de IA conectado. Los textos salen de plantillas: son útiles, pero se pueden mejorar con un modelo.
      </p>
      <button type="button" onClick={onConnect} className="min-h-[36px] px-3 rounded-[8px] border border-[#141414] bg-white text-[13px] font-medium">
        Conectar un proveedor
      </button>
    </div>
  );
}

/** Agentes IA: conexiones a proveedores, agente de ventas para Lety (con guion y teleprompter) y revisión de informes. Las políticas están en Configuración → Políticas. */
export function AgentesPage() {
  const { products, broadcasts, storeInfo } = useStore();
  const [tab, setTab] = useState<Tab>("ventas");
  /** Sube cada vez que cambian las conexiones, para que el aviso de arriba se vuelva a consultar. */
  const [providersVersion, setProvidersVersion] = useState(0);
  const live = broadcasts.find((b) => b.status === "En vivo" || b.status === "Pregrabada activa") ?? broadcasts.find((b) => b.status === "Programada") ?? broadcasts[0];

  const tabs: Array<{ id: Tab; label: string; help: string }> = [
    { id: "conexiones", label: "Conexiones", help: "Pega aquí la clave de tu proveedor de IA." },
    { id: "modelos", label: "Modelos y consumo", help: "Elige el modelo de cada agente, pon límites y mira cuánto consumen." },
    { id: "ventas", label: "Agente de ventas", help: "Prepara el agente para Lety, el guion y el teleprompter." },
    { id: "analisis", label: "Revisar informes", help: "Revisa tus cifras y te dice qué cambiar." },
  ];
  const current = tabs.find((t) => t.id === tab)!;

  return (
    <div className="flex flex-col gap-5 max-w-[1060px]">
      <div className="flex flex-col gap-2">
        <h1 className="text-[26px] leading-[32px] font-semibold tracking-[-0.02em]">Agentes IA</h1>
        <p className="text-[13px] text-[#565656]">Conectas un modelo, eliges cuál usa cada agente y cuánto puede gastar, preparas el agente de ventas y revisas tus informes.</p>
        <AiStatus onConnect={() => setTab("conexiones")} refreshKey={`${tab}-${providersVersion}`} />
      </div>
      <div className="flex items-center gap-1.5 border-b border-[#E3E3E3] pb-2" role="tablist" aria-label="Agentes">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`min-h-[36px] px-3 rounded-full text-[13px] font-medium border ${tab === t.id ? "bg-[#141414] text-white border-[#141414]" : "bg-white text-[#565656] border-[#E3E3E3] hover:text-[#141414]"}`}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div className="bg-white border border-[#E3E3E3] rounded-[12px] p-5 flex flex-col gap-4">
        <div>
          <h2 className="text-[16px] font-semibold text-[#141414]">{current.label}</h2>
          <p className="text-[12.5px] text-[#565656]">{current.help}</p>
        </div>
        {tab === "conexiones" && <AiConnections onChanged={() => setProvidersVersion((v) => v + 1)} />}
        {tab === "modelos" && <AgentSettings />}
        {tab === "ventas" && <SalesAgentPanel storeName={storeInfo.name} products={products} liveTitle={live?.title ?? ""} />}
        {tab === "analisis" && <ReportAnalysisPanel products={products} broadcasts={broadcasts} />}
      </div>
      <p className="text-[12px] text-[#565656]">
        ¿Buscas las políticas? Están en <Link to="/configuracion?tab=politicas" className="underline text-[#141414]">Configuración → Políticas</Link>.
      </p>
    </div>
  );
}
