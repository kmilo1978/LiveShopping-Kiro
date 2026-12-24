import { useState } from "react";
import { useStore } from "../data/StoreContext";
import { SalesAgentPanel, ReportAnalysisPanel } from "../components/AgentAssistants";
import { AiConnections } from "../components/AiConnections";

type Tab = "conexiones" | "ventas" | "analisis";

/** Agentes IA: agente de ventas para Lety (con guion y teleprompter) y análisis de informes. Las políticas están en Configuración → Políticas. */
export function AgentesPage() {
  const { products, broadcasts, storeInfo } = useStore();
  const [tab, setTab] = useState<Tab>("ventas");
  const live = broadcasts.find((b) => b.status === "En vivo" || b.status === "Pregrabada activa") ?? broadcasts.find((b) => b.status === "Programada") ?? broadcasts[0];

  return (
    <div className="flex flex-col gap-5 max-w-[1060px]">
      <div>
        <h1 className="text-[26px] leading-[32px] font-semibold tracking-[-0.02em]">Agentes IA</h1>
        <p className="text-[13px] text-[#565656]">Prepara el agente de ventas de Lety, el guion del live y el análisis de tus informes.</p>
      </div>
      <div className="flex items-center gap-1.5 border-b border-[#E3E3E3] pb-2" role="tablist" aria-label="Agentes">
        {([
          { id: "conexiones", label: "Conexiones" },
          { id: "ventas", label: "Agente de ventas" },
          { id: "analisis", label: "Revisar informes" },
        ] as const).map((t) => (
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
      <div className="bg-white border border-[#E3E3E3] rounded-[12px] p-5">
        {tab === "conexiones" ? (
          <AiConnections />
        ) : tab === "ventas" ? (
          <SalesAgentPanel storeName={storeInfo.name} products={products} liveTitle={live?.title ?? ""} />
        ) : (
          <ReportAnalysisPanel products={products} broadcasts={broadcasts} />
        )}
      </div>
    </div>
  );
}
