import { useState } from "react";
import { NavLink, Outlet, Link, useLocation } from "react-router-dom";
import { Home, Video, Tag, Percent, Receipt, Settings, Menu, X, ExternalLink, HelpCircle, LogOut, Sparkles } from "lucide-react";
import { STORE_INFO } from "../data/store";
import { useStore } from "../data/StoreContext";
import { UI_TEXT, useAppLang } from "../data/i18n";
import { useAuth } from "../data/AuthContext";

const NAV_ITEMS = [
  { to: "/inicio", key: "navHome" as const, icon: Home },
  { to: "/transmisiones", key: "navBroadcasts" as const, icon: Video },
  { to: "/productos", key: "navProducts" as const, icon: Tag },
  { to: "/ofertas", key: "navOffers" as const, icon: Percent },
  { to: "/pedidos", key: "navOrders" as const, icon: Receipt },
  { to: "/agentes", key: "navAgents" as const, icon: Sparkles },
];

export function AdminLayout() {
  const { storeInfo, broadcasts } = useStore();
  const { user, logout } = useAuth();
  const lang = useAppLang();
  const t = UI_TEXT[lang];
  const { pathname } = useLocation();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const matchControl = pathname.match(/^\/transmisiones\/([^/]+)$/);
  const selectedId = matchControl && matchControl[1] !== "nueva" ? matchControl[1] : null;
  const selectedBroadcast = selectedId ? broadcasts.find((b) => b.id === selectedId) : null;
  const defaultSlug = broadcasts.find((b) => b.status === "En vivo")?.slug ?? broadcasts[0]?.slug ?? "coleccion-esenciales";
  const roomSlug = selectedBroadcast?.slug ?? defaultSlug;
  const moreActive = ["/productos", "/ofertas", "/configuracion"].some((p) => pathname.startsWith(p));

  return (
    <div className="min-h-screen bg-[#F6F6F6] text-[#141414]">
      {/* Cabecera superior fija */}
      <header className="fixed top-0 left-0 right-0 h-[60px] bg-white border-b border-[#E3E3E3] z-30 flex items-center justify-between px-4 lg:px-6">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label="Abrir menú"
            className="lg:hidden inline-flex items-center justify-center w-[44px] h-[44px] rounded-[8px] border border-[#E3E3E3] text-[#141414] hover:bg-[#EBEBEB]"
          >
            <Menu className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-2.5 min-w-0">
            {storeInfo.logo ? (
              <img src={storeInfo.logo} alt={storeInfo.name} className="w-7 h-7 rounded-[7px] object-cover border border-[#E3E3E3] shrink-0" />
            ) : (
              <span className="w-7 h-7 rounded-[7px] bg-[#141414] text-white text-[13px] font-bold inline-flex items-center justify-center shrink-0">
                {(storeInfo.name || "M").charAt(0).toUpperCase()}
              </span>
            )}
            <span className="text-[15px] font-semibold truncate">{storeInfo.name}</span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {!selectedId && (
            <Link
              to={`/v/${roomSlug}`}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-[8px] border border-[#E3E3E3] bg-white text-[13px] font-medium text-[#141414] hover:bg-[#EBEBEB]"
            >
              <ExternalLink className="w-4 h-4" />
              <span className="hidden sm:inline">{t.viewRoom}</span>
            </Link>
          )}
          {user && (
            <span className="hidden md:block max-w-[180px] truncate text-[13px] text-[#565656]" title={user.email}>
              {user.fullName}
            </span>
          )}
          <button
            type="button"
            onClick={() => void logout()}
            aria-label="Cerrar sesión"
            title="Cerrar sesión"
            className="inline-flex items-center justify-center gap-1.5 min-h-[44px] min-w-[44px] px-2.5 rounded-[8px] border border-[#E3E3E3] bg-white text-[13px] font-medium text-[#141414] hover:bg-[#EBEBEB]"
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
            <span className="hidden lg:inline">Cerrar sesión</span>
          </button>
        </div>      </header>

      {/* Fondo translúcido drawer móvil */}
      {drawerOpen && (
        <div
          className="fixed inset-0 bg-[#141414]/40 z-35 lg:hidden"
          onClick={() => setDrawerOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Barra lateral fija en escritorio (224px) / drawer en móvil */}
      <aside
        className={`fixed top-0 lg:top-[60px] left-0 bottom-0 w-[260px] lg:w-[224px] bg-white border-r border-[#E3E3E3] z-40 flex flex-col justify-between p-3 transition-transform duration-200 ${
          drawerOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
        }`}
        aria-label="Navegación del panel"
      >
        <div>
          <div className="flex items-center justify-between pb-3 mb-2 border-b border-[#E3E3E3] lg:hidden">
            <span className="text-[15px] font-semibold">{STORE_INFO.name}</span>
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              aria-label="Cerrar menú"
              className="inline-flex items-center justify-center w-[40px] h-[40px] rounded-[8px] border border-[#E3E3E3]"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <nav className="flex flex-col gap-1">
            {NAV_ITEMS.map(({ to, key, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                onClick={() => setDrawerOpen(false)}
                className={({ isActive }) =>
                  `min-h-[44px] px-3 rounded-[8px] flex items-center gap-3 text-[14px] transition-colors ${
                    isActive
                      ? "bg-[#EBEBEB] font-semibold text-[#141414]"
                      : "text-[#565656] hover:bg-[#F6F6F6] hover:text-[#141414]"
                  }`
                }
              >
                <Icon className="w-[18px] h-[18px] shrink-0" />
                <span>{t[key]}</span>
              </NavLink>
            ))}
          </nav>
        </div>

        <div className="border-t border-[#E3E3E3] pt-2 flex flex-col gap-0.5">
          <NavLink
            to="/onboarding"
            onClick={() => setDrawerOpen(false)}
            className={({ isActive }) =>
              `min-h-[42px] px-3 rounded-[8px] flex items-center gap-3 text-[14px] transition-colors ${
                isActive
                  ? "bg-[#EBEBEB] font-semibold text-[#141414]"
                  : "text-[#565656] hover:bg-[#F6F6F6] hover:text-[#141414]"
              }`
            }
          >
            <HelpCircle className="w-[18px] h-[18px] shrink-0" />
            <span>Guía de inicio</span>
          </NavLink>
          <NavLink
            to="/configuracion"
            onClick={() => setDrawerOpen(false)}
            className={({ isActive }) =>
              `min-h-[44px] px-3 rounded-[8px] flex items-center gap-3 text-[14px] transition-colors ${
                isActive
                  ? "bg-[#EBEBEB] font-semibold text-[#141414]"
                  : "text-[#565656] hover:bg-[#F6F6F6] hover:text-[#141414]"
              }`
            }
          >
            <Settings className="w-[18px] h-[18px] shrink-0" />
            <span>{t.navSettings}</span>
          </NavLink>
        </div>
      </aside>

      {/* Contenido principal */}
      <main className="pt-[60px] lg:pl-[224px] pb-[80px] lg:pb-10">
        <div className="max-w-[1120px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <Outlet />
        </div>
      </main>

      {/* Barra inferior fija en móvil (4 accesos exactos: Inicio, Transmisiones, Pedidos y Más) */}
      <nav
        className="lg:hidden fixed bottom-0 left-0 right-0 h-[64px] bg-white border-t border-[#E3E3E3] grid grid-cols-4 z-30"
        aria-label="Navegación móvil"
      >
        {[
          NAV_ITEMS[0], // Inicio
          NAV_ITEMS[1], // Transmisiones
          NAV_ITEMS[4], // Pedidos
        ].map(({ to, key, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-1 text-[10.5px] sm:text-[11px] min-h-[44px] ${
                isActive ? "text-[#141414] font-semibold" : "text-[#565656]"
              }`
            }
          >
            <Icon className="w-5 h-5" />
            <span className="truncate max-w-full px-1">{t[key]}</span>
          </NavLink>
        ))}
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          className={`flex flex-col items-center justify-center gap-1 text-[10.5px] sm:text-[11px] min-h-[44px] ${
            moreActive ? "text-[#141414] font-semibold" : "text-[#565656] hover:text-[#141414]"
          }`}
        >
          <Menu className="w-5 h-5" />
          <span>{t.navMore}</span>
        </button>
      </nav>
    </div>
  );
}
