import { useEffect, useState, type ReactNode } from "react";
import { pullPublicSettings } from "../data/settingsSync";

/**
 * Sala pública: antes de dibujarla trae la configuración publicada de la tienda (pagos, envíos, políticas, tracking).
 * Si el servidor no responde en 2,5 s se muestra la sala con lo que haya en este navegador: nunca se queda en blanco.
 */
export function BuyerRoomGate({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let alive = true;
    void pullPublicSettings().finally(() => alive && setReady(true));
    return () => {
      alive = false;
    };
  }, []);
  if (!ready) {
    return (
      <div className="min-h-screen bg-[#F6F6F6] flex items-center justify-center text-[14px] text-[#565656]" role="status">
        Cargando…
      </div>
    );
  }
  return <>{children}</>;
}
