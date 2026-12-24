import { useEffect } from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../data/AuthContext";

/** Protege las pantallas del panel: sin sesión envía a /login y recuerda a dónde quería ir. */
export function RequireAuth() {
  const { status, refresh, ensureLoaded } = useAuth();
  const location = useLocation();
  useEffect(() => ensureLoaded(), [ensureLoaded]);

  if (status === "loading") {
    return (
      <div className="min-h-screen bg-[#F6F6F6] flex items-center justify-center text-[14px] text-[#565656]" role="status">
        Cargando…
      </div>
    );
  }

  if (status === "unavailable") {
    return (
      <div className="min-h-screen bg-[#F6F6F6] flex items-center justify-center px-4">
        <div className="w-full max-w-[400px] bg-white border border-[#E3E3E3] rounded-[12px] p-6 text-center">
          <h1 className="text-[18px] font-semibold text-[#141414]">No hay conexión con el servidor</h1>
          <p className="mt-2 text-[14px] text-[#565656]">
            El panel necesita el servidor encendido para verificar tu sesión. Enciéndelo e inténtalo de nuevo.
          </p>
          <button
            type="button"
            onClick={() => void refresh()}
            className="mt-5 min-h-[44px] px-5 rounded-[8px] bg-[#141414] text-white text-[14px] font-semibold hover:bg-[#2A2A2A]"
          >
            Reintentar
          </button>
        </div>
      </div>
    );
  }

  if (status === "anonymous") {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  }

  return <Outlet />;
}
