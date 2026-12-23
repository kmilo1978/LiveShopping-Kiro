import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import {
  PRODUCTS as DEFAULT_PRODUCTS,
  BROADCASTS as DEFAULT_BROADCASTS,
  COUPONS as DEFAULT_COUPONS,
  STORE_INFO as DEFAULT_STORE_INFO,
  type Product,
  type Broadcast,
} from "./store";

interface StoreInfo {
  name: string;
  pickupAddress: string;
  timezone: string;
  logo?: string;
}

interface StoreContextValue {
  storeInfo: StoreInfo;
  updateStoreInfo: (patch: Partial<StoreInfo>) => void;
  products: Product[];
  addProduct: (p: Omit<Product, "id">) => void;
  updateProduct: (id: string, patch: Partial<Product>) => void;
  removeProduct: (id: string) => void;
  broadcasts: Broadcast[];
  addBroadcast: (b: Omit<Broadcast, "id">) => void;
  updateBroadcast: (id: string, patch: Partial<Broadcast>) => void;
  removeBroadcast: (id: string) => void;
  coupons: Record<string, number>;
  setCoupon: (code: string, pct: number) => void;
  removeCoupon: (code: string) => void;
  resetDefaults: () => void;
}

const STORAGE_KEY = "mi_tienda_live_state_v1";

function loadSaved() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

const StoreContext = createContext<StoreContextValue | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const saved = loadSaved();
  const [storeInfo, setStoreInfo] = useState<StoreInfo>(() =>
    saved?.storeInfo
      ? { ...DEFAULT_STORE_INFO, ...saved.storeInfo, logo: saved.storeInfo.logo ?? DEFAULT_STORE_INFO.logo }
      : DEFAULT_STORE_INFO
  );
  const [products, setProducts] = useState<Product[]>(saved?.products ?? DEFAULT_PRODUCTS);
  const [broadcasts, setBroadcasts] = useState<Broadcast[]>(saved?.broadcasts ?? DEFAULT_BROADCASTS);
  const [coupons, setCoupons] = useState<Record<string, number>>(saved?.coupons ?? DEFAULT_COUPONS);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ storeInfo, products, broadcasts, coupons }));
    } catch {
      // Ignorar si almacenamiento está lleno
    }
  }, [storeInfo, products, broadcasts, coupons]);

  function updateStoreInfo(patch: Partial<StoreInfo>) {
    setStoreInfo((prev) => ({ ...prev, ...patch }));
  }

  function addProduct(p: Omit<Product, "id">) {
    const id = "prod-" + Date.now();
    setProducts((prev) => [...prev, { ...p, id }]);
  }

  function updateProduct(id: string, patch: Partial<Product>) {
    setProducts((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  }

  function removeProduct(id: string) {
    setProducts((prev) => prev.filter((item) => item.id !== id));
  }

  function addBroadcast(b: Omit<Broadcast, "id">) {
    const id = "live-" + Date.now();
    setBroadcasts((prev) => [{ ...b, id }, ...prev]);
  }

  function updateBroadcast(id: string, patch: Partial<Broadcast>) {
    setBroadcasts((prev) => prev.map((b) => (b.id === id ? { ...b, ...patch } : b)));
  }

  function removeBroadcast(id: string) {
    setBroadcasts((prev) => prev.filter((b) => b.id !== id));
  }

  function setCoupon(code: string, pct: number) {
    const clean = code.trim().toUpperCase();
    if (!clean) return;
    setCoupons((prev) => ({ ...prev, [clean]: Math.max(1, Math.min(90, Math.round(pct))) }));
  }

  function removeCoupon(code: string) {
    setCoupons((prev) => {
      const next = { ...prev };
      delete next[code];
      return next;
    });
  }

  function resetDefaults() {
    setStoreInfo(DEFAULT_STORE_INFO);
    setProducts(DEFAULT_PRODUCTS);
    setBroadcasts(DEFAULT_BROADCASTS);
    setCoupons(DEFAULT_COUPONS);
    localStorage.removeItem(STORAGE_KEY);
  }

  return (
    <StoreContext.Provider
      value={{
        storeInfo,
        updateStoreInfo,
        products,
        addProduct,
        updateProduct,
        removeProduct,
        broadcasts,
        addBroadcast,
        updateBroadcast,
        removeBroadcast,
        coupons,
        setCoupon,
        removeCoupon,
        resetDefaults,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error("useStore debe usarse dentro de StoreProvider");
  return ctx;
}
