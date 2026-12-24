import { Navigate, Route, Routes } from "react-router-dom";
import { AdminLayout } from "./components/AdminLayout";
import { BroadcastsPage } from "./pages/BroadcastsPage";
import { BroadcastControlPage } from "./pages/BroadcastControlPage";
import { NewBroadcastPage } from "./pages/NewBroadcastPage";
import { ProductsPage, OrdersPage, SettingsPage } from "./pages/AdminSimplePages";
import { HomePage } from "./pages/DashboardPage";
import { AgentesPage } from "./pages/AgentesPage";
import { OffersPage } from "./pages/OffersPage";
import { BuyerRoomPage } from "./pages/BuyerRoomPage";
import { BuyerRoomGate } from "./components/BuyerRoomGate";
import { OnboardingPage } from "./pages/OnboardingPage";
import { LoginPage } from "./pages/LoginPage";
import { RequireAuth } from "./components/RequireAuth";

export default function App() {
  return (
    <Routes>
      {/* Mundo 1: Panel del vendedor (privado) */}
      <Route path="/login" element={<LoginPage />} />
      <Route element={<RequireAuth />}>
      <Route element={<AdminLayout />}>
        <Route path="/" element={<Navigate to="/transmisiones" replace />} />
        <Route path="/inicio" element={<HomePage />} />
        <Route path="/transmisiones" element={<BroadcastsPage />} />
        <Route path="/transmisiones/nueva" element={<NewBroadcastPage />} />
        <Route path="/transmisiones/:id" element={<BroadcastControlPage />} />
        <Route path="/productos" element={<ProductsPage />} />
        <Route path="/ofertas" element={<OffersPage />} />
          <Route path="/agentes" element={<AgentesPage />} />
        <Route path="/pedidos" element={<OrdersPage />} />
        <Route path="/configuracion" element={<SettingsPage />} />
        <Route path="/onboarding" element={<OnboardingPage />} />
      </Route>
      </Route>

      {/* Mundo 2: Sala pública del comprador (sin menús administrativos) */}
      <Route path="/v/:slug" element={<BuyerRoomGate><BuyerRoomPage /></BuyerRoomGate>} />

      <Route path="*" element={<Navigate to="/transmisiones" replace />} />
    </Routes>
  );
}
