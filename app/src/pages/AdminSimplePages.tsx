import { useEffect, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Plus, Trash2, Pencil, RotateCcw, X, Copy, Upload } from "lucide-react";
import { formatCOP, type Product } from "../data/store";
import { useStore } from "../data/StoreContext";
import { DateRangePicker } from "../components/DateRangePicker";
import { Switch } from "../components/Switch";
import { CtaUrlField } from "../components/CtaUrlField";
import { promoQrTarget } from "../components/PromoQrPopup";
import { parseCtaUrl } from "../data/links";
import {
  PAYMENT_METHODS,
  POLICY_TITLES,
  loadLetyUrl,
  loadPayments,
  loadPolicies,
  saveLetyUrl,
  savePayments,
  savePolicies,
  type PaymentsConfig,
} from "../data/settings";
import { isValidClarity, isValidGa4, isValidMeta, isValidTiktok } from "../data/tracking";
import QRCode from "qrcode";
import { UI_TEXT, setAppLangEvent, useAppLang, type AppLang } from "../data/i18n";

const CATEGORIES: Array<NonNullable<Product["category"]>> = ["Hombre", "Mujer", "Niño", "Niña", "Unisex"];

const PERIOD_DATA = {
  hoy: {
    label: "Hoy",
    sales: "$314.000",
    orders: "4",
    conversion: "7,1%",
    avgTicket: "$78.500",
    views: "342",
    avgWatch: "04:18",
    bars: [
      { day: "9am", value: 42000 },
      { day: "12pm", value: 68000 },
      { day: "3pm", value: 54000 },
      { day: "6pm", value: 92000 },
      { day: "7pm", value: 58000 },
    ],
  },
  semana: {
    label: "7 días",
    sales: "$1.842.000",
    orders: "19",
    conversion: "6,4%",
    avgTicket: "$96.947",
    views: "2.480",
    avgWatch: "04:32",
    bars: [
      { day: "Lun", value: 185000 },
      { day: "Mar", value: 240000 },
      { day: "Mié", value: 198000 },
      { day: "Jue", value: 310000 },
      { day: "Vie", value: 395000 },
      { day: "Sáb", value: 314000 },
      { day: "Dom", value: 200000 },
    ],
  },
  mes: {
    label: "30 días",
    sales: "$7.460.000",
    orders: "78",
    conversion: "6,8%",
    avgTicket: "$95.641",
    views: "9.840",
    avgWatch: "05:06",
    bars: [
      { day: "Sem 1", value: 1620000 },
      { day: "Sem 2", value: 1980000 },
      { day: "Sem 3", value: 1740000 },
      { day: "Sem 4", value: 2120000 },
    ],
  },
};

const FUNNEL_BY_PERIOD = {
  hoy: [
    { label: "Espectadores únicos", count: 56, pct: 100 },
    { label: "Clics en producto", count: 27, pct: 48.2 },
    { label: "Carritos creados", count: 14, pct: 25.0 },
    { label: "Inicios de checkout", count: 8, pct: 14.3 },
    { label: "Compras aprobadas", count: 4, pct: 7.1 },
  ],
  semana: [
    { label: "Espectadores únicos", count: 297, pct: 100 },
    { label: "Clics en producto", count: 138, pct: 46.5 },
    { label: "Carritos creados", count: 69, pct: 23.2 },
    { label: "Inicios de checkout", count: 38, pct: 12.8 },
    { label: "Compras aprobadas", count: 19, pct: 6.4 },
  ],
  mes: [
    { label: "Espectadores únicos", count: 1147, pct: 100 },
    { label: "Clics en producto", count: 528, pct: 46.0 },
    { label: "Carritos creados", count: 264, pct: 23.0 },
    { label: "Inicios de checkout", count: 149, pct: 13.0 },
    { label: "Compras aprobadas", count: 78, pct: 6.8 },
  ],
};

export function HomePage() {
  const { products, broadcasts } = useStore();
  const [period, setPeriod] = useState<"hoy" | "semana" | "mes">("semana");
  const current = PERIOD_DATA[period];
  const currentFunnel = FUNNEL_BY_PERIOD[period];
  const nextBroadcast = broadcasts[0];
  const maxSale = Math.max(...current.bars.map((d) => d.value));

  // Contadores operativos reales conectados a mi_tienda_orders_v1
  const liveOrderStats = (() => {
    try {
      const saved = localStorage.getItem("mi_tienda_orders_v1");
      const list = saved ? JSON.parse(saved) : [];
      if (Array.isArray(list) && list.length > 0) {
        const seen = new Set(list.map((o: { reference: string }) => o.reference));
        const merged = [...list, ...SAMPLE_ORDERS.filter((o) => !seen.has(o.reference))];
        return {
          toDispatch: merged.filter((o) => o.paymentStatus === "Aprobado" && o.pickupStatus === "Por entregar").length,
          pending: merged.filter((o) => o.paymentStatus === "Pendiente").length,
        };
      }
    } catch { /* ignore */ }
    return {
      toDispatch: SAMPLE_ORDERS.filter((o) => o.paymentStatus === "Aprobado" && o.pickupStatus === "Por entregar").length,
      pending: SAMPLE_ORDERS.filter((o) => o.paymentStatus === "Pendiente").length,
    };
  })();

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[26px] leading-[32px] font-semibold tracking-[-0.02em]">Inicio</h1>
          <p className="text-[13px] text-[#565656]">Control total del negocio y métricas en tiempo real.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/transmisiones/nueva"
            className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-[8px] bg-[#141414] text-white text-[13px] font-medium hover:opacity-90"
          >
            <Plus className="w-4 h-4" /> Nueva transmisión
          </Link>
          <div className="inline-flex p-1 rounded-[8px] bg-[#EBEBEB]">
            {(["hoy", "semana", "mes"] as const).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setPeriod(k)}
                className={`px-3 py-1.5 rounded-[6px] text-[13px] font-medium ${
                  period === k ? "bg-white text-[#141414]" : "text-[#565656]"
                }`}
              >
                {PERIOD_DATA[k].label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Asistente de configuración guiada (se oculta al finalizar) */}
      {(() => {
        try {
          const raw = localStorage.getItem("mi_tienda_onboarding_v1");
          const ob = raw ? JSON.parse(raw) : { completedSteps: [], finished: false };
          if (ob.finished) return null;
          const doneCount = Array.isArray(ob.completedSteps) ? ob.completedSteps.length : 0;
          const pct = Math.round((doneCount / 7) * 100);
          return (
            <div className="bg-white border border-[#E3E3E3] rounded-[12px] p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex-1 min-w-[220px]">
                <div className="flex items-center justify-between gap-2 text-[13.5px]">
                  <p className="font-semibold text-[#141414]">Completa la configuración de tu tienda</p>
                  <span className="text-[12px] font-semibold tabular-nums text-[#565656]">{pct}%</span>
                </div>
                <p className="text-[12px] text-[#565656] mt-0.5">
                  Te faltan {Math.max(0, 7 - doneCount)} de 7 pasos para dejar lista tu primera transmisión comercial.
                </p>
                <div className="mt-2 h-1.5 w-full rounded-full bg-[#EBEBEB] overflow-hidden">
                  <div className="h-full bg-[#141414] transition-all" style={{ width: `${Math.max(8, pct)}%` }} />
                </div>
              </div>
              <Link
                to="/onboarding"
                className="inline-flex items-center justify-center min-h-[38px] px-4 rounded-[8px] bg-[#141414] text-white text-[13px] font-medium shrink-0 hover:opacity-90"
              >
                {doneCount > 0 ? "Continuar configuración" : "Iniciar recorrido"}
              </Link>
            </div>
          );
        } catch {
          return null;
        }
      })()}

      {/* KPIs principales + visualizaciones y tiempo promedio */}
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
        <div className="bg-white border border-[#E3E3E3] rounded-[12px] p-4">
          <p className="text-[12px] text-[#565656]">Ventas ({current.label})</p>
          <p className="text-[22px] font-semibold tabular-nums mt-1">{current.sales}</p>
        </div>
        <div className="bg-white border border-[#E3E3E3] rounded-[12px] p-4">
          <p className="text-[12px] text-[#565656]">Pedidos aprobados</p>
          <p className="text-[22px] font-semibold tabular-nums mt-1">{current.orders}</p>
        </div>
        <div className="bg-white border border-[#E3E3E3] rounded-[12px] p-4">
          <p className="text-[12px] text-[#565656]">Conversión del en vivo</p>
          <p className="text-[22px] font-semibold tabular-nums mt-1">{current.conversion}</p>
        </div>
        <div className="bg-white border border-[#E3E3E3] rounded-[12px] p-4">
          <p className="text-[12px] text-[#565656]">Ticket promedio</p>
          <p className="text-[22px] font-semibold tabular-nums mt-1">{current.avgTicket}</p>
        </div>
        <div className="bg-white border border-[#E3E3E3] rounded-[12px] p-4">
          <p className="text-[12px] text-[#565656]">Visualizaciones</p>
          <p className="text-[22px] font-semibold tabular-nums mt-1">{current.views}</p>
        </div>
        <div className="bg-white border border-[#E3E3E3] rounded-[12px] p-4">
          <p className="text-[12px] text-[#565656]">Tiempo promedio visto</p>
          <p className="text-[22px] font-semibold tabular-nums mt-1">{current.avgWatch}</p>
        </div>
      </div>

      {/* Gráficas: Ventas por periodo + Embudo de conversión */}
      <div className="grid lg:grid-cols-2 gap-4">
        <div className="bg-white border border-[#E3E3E3] rounded-[12px] p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <h2 className="text-[16px] font-semibold">Ventas ({current.label})</h2>
            <span className="text-[12px] text-[#565656]">COP</span>
          </div>
          <div className="h-[180px] flex items-end justify-between gap-2 pt-4">
            {current.bars.map((d) => {
              const hPct = Math.round((d.value / maxSale) * 100);
              return (
                <div key={d.day} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end">
                  <span className="text-[10px] text-[#565656] tabular-nums hidden sm:inline">
                    ${Math.round(d.value / 1000)}k
                  </span>
                  <div className="w-full max-w-[40px] bg-[#EBEBEB] rounded-t-[6px] h-[120px] flex items-end overflow-hidden">
                    <div
                      className="w-full bg-[#141414] rounded-t-[6px] transition-all"
                      style={{ height: `${hPct}%` }}
                      title={`${d.day}: ${formatCOP(d.value)}`}
                    />
                  </div>
                  <span className="text-[12px] text-[#565656]">{d.day}</span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="bg-white border border-[#E3E3E3] rounded-[12px] p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[16px] font-semibold">Embudo ({current.label})</h2>
            <span className="px-2 py-0.5 rounded-full bg-[#EBEBEB] text-[11px] font-medium text-[#565656]">Coherente con KPIs</span>
          </div>
          <div className="flex flex-col gap-3">
            {currentFunnel.map((f) => (
              <div key={f.label} className="flex flex-col gap-1">
                <div className="flex justify-between text-[13px]">
                  <span className="font-medium">{f.label}</span>
                  <span className="tabular-nums text-[#565656]">
                    {f.count} · <strong className="text-[#141414]">{f.pct}%</strong>
                  </span>
                </div>
                <div className="w-full h-2.5 rounded-full bg-[#EBEBEB] overflow-hidden">
                  <div className="h-full rounded-full bg-[#141414]" style={{ width: `${f.pct}%` }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Alertas operativas: por despachar, pagos pendientes y carritos abandonados */}
      <div className="grid sm:grid-cols-3 gap-4">
        <div className="bg-white border border-[#E3E3E3] rounded-[12px] p-4 flex items-center justify-between gap-2">
          <div>
            <p className="text-[12px] text-[#565656]">Carritos abandonados</p>
            <p className="text-[20px] font-semibold tabular-nums mt-0.5">14</p>
          </div>
          <span className="text-[12px] font-medium text-[#565656] tabular-nums">$1.186.000</span>
        </div>
        <div className="bg-white border border-[#E3E3E3] rounded-[12px] p-4 flex items-center justify-between gap-2">
          <div>
            <p className="text-[12px] text-[#565656]">Pedidos por despachar</p>
            <p className="text-[20px] font-semibold tabular-nums mt-0.5">{liveOrderStats.toDispatch}</p>
          </div>
          <Link to="/pedidos" className="text-[12px] font-medium underline text-[#141414]">Ver</Link>
        </div>
        <div className="bg-white border border-[#E3E3E3] rounded-[12px] p-4 flex items-center justify-between gap-2">
          <div>
            <p className="text-[12px] text-[#565656]">Pagos pendientes</p>
            <p className="text-[20px] font-semibold tabular-nums mt-0.5">{liveOrderStats.pending}</p>
          </div>
          <Link to="/pedidos" className="text-[12px] font-medium underline text-[#141414]">Revisar</Link>
        </div>
      </div>

      {/* Analítica avanzada: Top productos, Métodos de pago y Fuentes UTM */}
      <div className="grid lg:grid-cols-3 gap-4">
        <div className="bg-white border border-[#E3E3E3] rounded-[12px] p-5 flex flex-col gap-3">
          <h2 className="text-[15px] font-semibold">Productos más vendidos</h2>
          <div className="flex flex-col gap-2.5 text-[13px]">
            {[
              { name: "Camiseta Premium", revenue: "$899.100", pct: 49 },
              { name: "Camiseta Básica", revenue: "$559.200", pct: 30 },
              { name: "Gorra Negra", revenue: "$383.700", pct: 21 },
            ].map((item) => (
              <div key={item.name} className="flex flex-col gap-1">
                <div className="flex justify-between">
                  <span className="font-medium truncate">{item.name}</span>
                  <span className="tabular-nums text-[#565656]">{item.revenue}</span>
                </div>
                <div className="w-full h-2 rounded-full bg-[#EBEBEB] overflow-hidden">
                  <div className="h-full rounded-full bg-[#141414]" style={{ width: `${item.pct}%` }} />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white border border-[#E3E3E3] rounded-[12px] p-5 flex flex-col gap-3">
          <h2 className="text-[15px] font-semibold">Métodos de pago</h2>
          <div className="flex flex-col gap-2.5 text-[13px]">
            {[
              { name: "Tarjeta débito/crédito", pct: 46 },
              { name: "Llave / Bre-B", pct: 24 },
              { name: "Transferencia", pct: 18 },
              { name: "Crédito Addi", pct: 12 },
            ].map((m) => (
              <div key={m.name} className="flex items-center justify-between gap-2">
                <span className="text-[#565656]">{m.name}</span>
                <span className="font-semibold tabular-nums">{m.pct}%</span>
              </div>
            ))}
          </div>
          <div className="pt-2 border-t border-[#E3E3E3] flex justify-between text-[12px]">
            <span className="text-[#565656]">Aceptación de upsell / bundle</span>
            <strong className="tabular-nums">28,4%</strong>
          </div>
        </div>

        <div className="bg-white border border-[#E3E3E3] rounded-[12px] p-5 flex flex-col gap-3">
          <h2 className="text-[15px] font-semibold">Top fuentes UTM</h2>
          <div className="flex flex-col gap-2.5 text-[13px]">
            {[
              { source: "instagram / live", orders: 10, pct: 53 },
              { source: "whatsapp / directo", orders: 6, pct: 32 },
              { source: "tiktok / bio", orders: 3, pct: 15 },
            ].map((u) => (
              <div key={u.source} className="flex flex-col gap-1">
                <div className="flex justify-between">
                  <code className="text-[12px] bg-[#F6F6F6] px-1.5 py-0.5 rounded">{u.source}</code>
                  <span className="tabular-nums text-[#565656]">{u.orders} ped.</span>
                </div>
                <div className="w-full h-2 rounded-full bg-[#EBEBEB] overflow-hidden">
                  <div className="h-full rounded-full bg-[#141414]" style={{ width: `${u.pct}%` }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Resumen operativo */}
      <div className="grid sm:grid-cols-3 gap-4">
        <div className="bg-white border border-[#E3E3E3] rounded-[12px] p-4">
          <p className="text-[12px] text-[#565656]">Productos activos</p>
          <p className="text-[20px] font-semibold tabular-nums mt-1">{products.length}</p>
        </div>
        <div className="bg-white border border-[#E3E3E3] rounded-[12px] p-4">
          <p className="text-[12px] text-[#565656]">Transmisiones</p>
          <p className="text-[20px] font-semibold tabular-nums mt-1">{broadcasts.length}</p>
        </div>
        <div className="bg-white border border-[#E3E3E3] rounded-[12px] p-4">
          <p className="text-[12px] text-[#565656]">Siguiente emisión</p>
          <p className="text-[15px] font-semibold mt-1 truncate">{nextBroadcast?.title ?? "Sin programar"}</p>
        </div>
      </div>
    </div>
  );
}

export function ProductsPage() {
  const { products, addProduct, updateProduct, removeProduct } = useStore();
  const [searchTerm, setSearchTerm] = useState("");
  const [csvFeedback, setCsvFeedback] = useState("");

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [ctaUrl, setCtaUrl] = useState("");
  const [sku, setSku] = useState("");
  const [category, setCategory] = useState<NonNullable<Product["category"]>>("Unisex");
  const [price, setPrice] = useState("79900");
  const [description, setDescription] = useState("");
  const [image, setImage] = useState("/images/product-basic.png");
  const [sizes, setSizes] = useState<string[]>(["S", "M", "L", "XL"]);
  const [sizeInput, setSizeInput] = useState("");
  const [colors, setColors] = useState<string[]>(["Negro", "Blanco"]);
  const [colorInput, setColorInput] = useState("");
  const [colorImages, setColorImages] = useState<Record<string, string>>({});
  const [gallery, setGallery] = useState<string[]>([]);
  const [carouselIntervalSec, setCarouselIntervalSec] = useState("3");

  function resetForm() {
    setEditingId(null);
    setName("");
    setCtaUrl("");
    setSku("");
    setCategory("Unisex");
    setPrice("79900");
    setDescription("");
    setImage("/images/product-basic.png");
    setSizes(["S", "M", "L", "XL"]);
    setSizeInput("");
    setColors(["Negro", "Blanco"]);
    setColorInput("");
    setColorImages({});
    setGallery([]);
    setCarouselIntervalSec("3");
  }

  function addSize() {
    const val = sizeInput.trim();
    if (!val || sizes.includes(val)) return;
    setSizes((prev) => [...prev, val]);
    setSizeInput("");
  }

  function addColor() {
    const val = colorInput.trim();
    if (!val || colors.includes(val)) return;
    setColors((prev) => [...prev, val]);
    setColorInput("");
  }

  function handleSave(e: FormEvent) {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) return;
    const priceCOP = Math.max(0, Number(price) || 0);
    const variants = (sizes.length ? sizes : ["Única"]).map((sz) => ({ size: sz, stock: 10 }));

    const parsedInterval = Math.max(1, Math.min(30, Number(carouselIntervalSec) || 3));
    const linkCheck = parseCtaUrl(ctaUrl);
    if (!linkCheck.ok) return;
    if (editingId) {
      updateProduct(editingId, {
        name: cleanName,
        sku: sku.trim() || "SKU-" + Math.floor(Math.random() * 900 + 100),
        category,
        colors,
        colorImages,
        gallery,
        carouselIntervalSec: parsedInterval,
        ctaUrl: linkCheck.value,
        priceCOP,
        description: description.trim() || "Prenda personalizada.",
        image: image.trim() || "/images/product-basic.png",
        variants,
      });
    } else {
      addProduct({
        name: cleanName,
        sku: sku.trim() || "SKU-" + Math.floor(Math.random() * 900 + 100),
        category,
        colors,
        colorImages,
        gallery,
        carouselIntervalSec: parsedInterval,
        ctaUrl: linkCheck.value,
        priceCOP,
        description: description.trim() || "Prenda personalizada.",
        image: image.trim() || "/images/product-basic.png",
        variants,
        cueStartSec: products.length * 30,
        cueEndSec: (products.length + 1) * 30,
      });
    }
    resetForm();
    setShowForm(false);
  }

  function startEdit(p: Product) {
    setEditingId(p.id);
    setName(p.name);
    setCtaUrl(p.ctaUrl ?? "");
    setSku(p.sku);
    setCategory(p.category ?? "Unisex");
    setPrice(String(p.priceCOP));
    setDescription(p.description);
    setImage(p.image);
    setSizes(p.variants.map((v) => v.size));
    setColors(p.colors ?? ["Negro", "Blanco"]);
    setColorImages(p.colorImages ?? {});
    setGallery(p.gallery ?? []);
    setCarouselIntervalSec(String(p.carouselIntervalSec ?? 3));
    setShowForm(true);
  }

  const visibleProducts = searchTerm.trim()
    ? products.filter(
        (p) =>
          p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
          p.sku.toLowerCase().includes(searchTerm.toLowerCase()) ||
          (p.category ?? "").toLowerCase().includes(searchTerm.toLowerCase())
      )
    : products;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[26px] leading-[32px] font-semibold tracking-[-0.02em]">Productos</h1>
          <p className="text-[13px] text-[#565656]">Categorías (Hombre, Mujer, Niño, Niña), tallas y colores personalizables.</p>
        </div>
        <button
          type="button"
          onClick={() => {
            resetForm();
            setShowForm((v) => !v);
          }}
          className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-[8px] bg-[#141414] text-white text-[14px] font-medium hover:opacity-90"
        >
          <Plus className="w-4 h-4" />
          {showForm ? "Cerrar formulario" : "Agregar producto"}
        </button>
      </div>

      {/* Buscador + Importar CSV en Productos */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <input
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          placeholder="Buscar por nombre, SKU o categoría..."
          className="flex-1 min-w-[200px] min-h-[40px] px-3 rounded-[8px] border border-[#E3E3E3] bg-white text-[13px]"
        />
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              const sample = "sku,nombre,categoria,precio,stock\nCAM-03,Camiseta Azul,Unisex,74900,10\nGOR-02,Gorra Blanca,Unisex,39900,0";
              const blob = new Blob([sample], { type: "text/csv;charset=utf-8;" });
              const url = URL.createObjectURL(blob);
              const a = document.createElement("a");
              a.href = url;
              a.download = "plantilla-productos.csv";
              a.click();
              URL.revokeObjectURL(url);
            }}
            className="inline-flex items-center min-h-[40px] px-3 rounded-[8px] border border-[#E3E3E3] bg-white text-[13px] font-medium hover:bg-[#EBEBEB]"
          >
            Plantilla CSV
          </button>
          <label className="inline-flex items-center min-h-[40px] px-3.5 rounded-[8px] border border-[#141414] bg-white text-[13px] font-medium cursor-pointer hover:bg-[#EBEBEB]">
            Importar CSV
          <input
            type="file"
            accept=".csv,.txt"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              const r = new FileReader();
              r.onload = () => {
                const lines = String(r.result || "")
                  .split(/\r?\n/)
                  .map((l) => l.trim())
                  .filter(Boolean);
                let count = 0;
                lines.forEach((line, idx) => {
                  if (idx === 0 && line.toLowerCase().includes("sku")) return;
                  const [skuRaw, nameRaw, catRaw, priceRaw, stockRaw] = line.split(",").map((c) => c.trim().replace(/^"|"$/g, ""));
                  if (!nameRaw) return;
                  const parsedStock = stockRaw !== undefined && stockRaw !== "" ? Number(stockRaw) : 0;
                  const stock = Number.isNaN(parsedStock) ? 0 : Math.max(0, Math.round(parsedStock));
                  addProduct({
                    sku: skuRaw || `CSV-${idx + 1}`,
                    name: nameRaw,
                    category: (["Hombre", "Mujer", "Niño", "Niña", "Unisex"].includes(catRaw) ? catRaw : "Unisex") as NonNullable<Product["category"]>,
                    priceCOP: Math.max(0, Number(priceRaw) || 0),
                    description: "Importado desde CSV.",
                    image: "/images/product-basic.png",
                    variants: [{ size: "Única", stock }],
                    cueStartSec: 0,
                    cueEndSec: 30,
                  });
                  count += 1;
                });
                setCsvFeedback(`Se importaron ${count} producto(s) preservando stock 0.`);
              };
              r.readAsText(f);
            }}
          />
        </label>
        </div>
      </div>
      {csvFeedback && <p className="text-[12px] font-medium text-[#141414]">{csvFeedback}</p>}

      {showForm && (
        <form onSubmit={handleSave} className="bg-white border border-[#E3E3E3] rounded-[12px] p-5 grid sm:grid-cols-2 gap-4">
          <div className="flex flex-col gap-1">
            <label className="text-[13px] font-medium text-[#565656]">Nombre del producto *</label>
            <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Ej. Camiseta Niño" className="min-h-[42px] px-3 rounded-[8px] border border-[#E3E3E3] text-[14px]" />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[13px] font-medium text-[#565656]">Categoría</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as NonNullable<Product["category"]>)}
              className="min-h-[42px] px-3 rounded-[8px] border border-[#E3E3E3] text-[14px] bg-white"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[13px] font-medium text-[#565656]">SKU</label>
            <input value={sku} onChange={(e) => setSku(e.target.value)} placeholder="Ej. NIN-01" className="min-h-[42px] px-3 rounded-[8px] border border-[#E3E3E3] text-[14px]" />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[13px] font-medium text-[#565656]">Precio (COP)</label>
            <input type="number" min="0" value={price} onChange={(e) => setPrice(e.target.value)} className="min-h-[42px] px-3 rounded-[8px] border border-[#E3E3E3] text-[14px] tabular-nums" />
          </div>

          {/* Tallas personalizables */}
          <div className="flex flex-col gap-2">
            <label className="text-[13px] font-medium text-[#565656]">Tallas (ej. 4, 6, 8, S, M, L, XL)</label>
            <div className="flex gap-2">
              <input
                value={sizeInput}
                onChange={(e) => setSizeInput(e.target.value)}
                placeholder="Añadir talla..."
                className="flex-1 min-h-[38px] px-3 rounded-[8px] border border-[#E3E3E3] text-[13px]"
              />
              <button type="button" onClick={addSize} className="min-h-[38px] px-3 rounded-[8px] border border-[#141414] bg-white text-[13px] font-medium">
                Añadir
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {sizes.map((sz) => (
                <span key={sz} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#EBEBEB] text-[12px] font-medium">
                  {sz}
                  <button type="button" onClick={() => setSizes((prev) => prev.filter((x) => x !== sz))} aria-label={`Quitar talla ${sz}`}>
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
          </div>

          {/* Colores personalizables */}
          <div className="flex flex-col gap-2">
            <label className="text-[13px] font-medium text-[#565656]">Colores (ej. Negro, Blanco, Rojo)</label>
            <div className="flex gap-2">
              <input
                value={colorInput}
                onChange={(e) => setColorInput(e.target.value)}
                placeholder="Añadir color..."
                className="flex-1 min-h-[38px] px-3 rounded-[8px] border border-[#E3E3E3] text-[13px]"
              />
              <button type="button" onClick={addColor} className="min-h-[38px] px-3 rounded-[8px] border border-[#141414] bg-white text-[13px] font-medium">
                Añadir
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {colors.map((cl) => (
                <span key={cl} className="inline-flex items-center gap-1.5 pl-1 pr-2 py-1 rounded-full bg-[#EBEBEB] text-[12px] font-medium">
                  {colorImages[cl] && (
                    <img src={colorImages[cl]} alt={cl} className="w-4 h-4 rounded-full object-cover border border-[#E3E3E3]" />
                  )}
                  <span>{cl}</span>
                  <label className="text-[11px] underline text-[#565656] hover:text-[#141414] cursor-pointer">
                    {colorImages[cl] ? "Cambiar" : "Foto"}
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (!f) return;
                        const r = new FileReader();
                        r.onload = () => setColorImages((prev) => ({ ...prev, [cl]: String(r.result || "") }));
                        r.readAsDataURL(f);
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setColors((prev) => prev.filter((x) => x !== cl));
                      setColorImages((prev) => {
                        const next = { ...prev };
                        delete next[cl];
                        return next;
                      });
                    }}
                    aria-label={`Quitar color ${cl}`}
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
          </div>

          <div className="sm:col-span-2">
            <CtaUrlField
              id="product-cta-url"
              label="Enlace del botón del banner (opcional, https://...)"
              value={ctaUrl}
              onChange={setCtaUrl}
              helper="Vacío: el botón abre la elección de talla y color. Con enlace: lo abre en otra pestaña."
            />
          </div>

          {/* Galería / Carrusel de este producto (hasta 5 imágenes o productos) */}
          <div className="sm:col-span-2 flex flex-col gap-2.5 p-3.5 rounded-[10px] border border-[#E3E3E3] bg-[#F6F6F6]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[13px] font-semibold text-[#141414] tabular-nums">
                  Agregar carrusel ({gallery.length}/5)
                </p>
                <p className="text-[12px] text-[#565656]">
                  Sube hasta 5 imágenes o agrega productos del catálogo para el carrusel automático.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="text-[12px] text-[#565656] inline-flex items-center gap-1.5">
                  Cada
                  <input
                    type="number"
                    min="1"
                    max="30"
                    value={carouselIntervalSec}
                    onChange={(e) => setCarouselIntervalSec(e.target.value)}
                    className="w-14 min-h-[34px] px-2 rounded-[6px] border border-[#E3E3E3] bg-white text-[13px] tabular-nums"
                  />
                  s
                </label>
                <select
                  value=""
                  disabled={gallery.length >= 5}
                  onChange={(e) => {
                    const prod = products.find((p) => p.id === e.target.value);
                    if (!prod?.image) return;
                    setGallery((prev) => (prev.length >= 5 ? prev : [...prev, prod.image]));
                  }}
                  aria-label="Agregar producto al carrusel"
                  className="min-h-[34px] px-2.5 rounded-[8px] border border-[#E3E3E3] bg-white text-[12px] font-medium disabled:opacity-45"
                >
                  <option value="">+ Agregar producto</option>
                  {products
                    .filter((p) => p.id !== editingId && p.image)
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                </select>
                <label
                  className={`inline-flex items-center min-h-[34px] px-3 rounded-[8px] border text-[12px] font-medium ${
                    gallery.length >= 5
                      ? "border-[#E3E3E3] bg-[#EBEBEB] text-[#565656] cursor-not-allowed"
                      : "border-[#141414] bg-white text-[#141414] cursor-pointer hover:bg-[#EBEBEB]"
                  }`}
                >
                  {gallery.length >= 5 ? "Límite 5/5" : "Subir imagen"}
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    disabled={gallery.length >= 5}
                    className="hidden"
                    onChange={(e) => {
                      const remaining = Math.max(0, 5 - gallery.length);
                      const files = Array.from(e.target.files ?? []).slice(0, remaining);
                      files.forEach((f) => {
                        const r = new FileReader();
                        r.onload = () =>
                          setGallery((prev) => (prev.length >= 5 ? prev : [...prev, String(r.result || "")]));
                        r.readAsDataURL(f);
                      });
                      e.target.value = "";
                    }}
                  />
                </label>
              </div>
            </div>
            {gallery.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {gallery.map((src, idx) => (
                  <div key={idx} className="relative w-14 h-14">
                    <img src={src} alt={`Elemento ${idx + 1}`} className="w-14 h-14 rounded-[8px] object-cover border border-[#E3E3E3] bg-white" />
                    <span className="absolute bottom-0.5 left-0.5 px-1 rounded-[4px] bg-[#141414]/80 text-white text-[9px] font-semibold tabular-nums">
                      {idx + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() => setGallery((prev) => prev.filter((_, i) => i !== idx))}
                      aria-label={`Quitar elemento ${idx + 1}`}
                      className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-[#141414] text-white inline-flex items-center justify-center"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-col gap-1">
            <label className="text-[13px] font-medium text-[#565656]">URL de foto</label>
            <input value={image} onChange={(e) => setImage(e.target.value)} placeholder="/images/product-basic.png" className="min-h-[42px] px-3 rounded-[8px] border border-[#E3E3E3] text-[14px]" />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[13px] font-medium text-[#565656]">Descripción corta</label>
            <input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Algodón colombiano..." className="min-h-[42px] px-3 rounded-[8px] border border-[#E3E3E3] text-[14px]" />
          </div>

          <div className="sm:col-span-2 flex justify-end gap-2">
            <button type="button" onClick={() => setShowForm(false)} className="min-h-[42px] px-4 rounded-[8px] border border-[#E3E3E3] text-[14px] font-medium">
              Cancelar
            </button>
            <button type="submit" className="min-h-[42px] px-5 rounded-[8px] bg-[#141414] text-white text-[14px] font-medium">
              {editingId ? "Guardar cambios" : "Crear producto"}
            </button>
          </div>
        </form>
      )}

      <div className="bg-white border border-[#E3E3E3] rounded-[12px] overflow-hidden divide-y divide-[#E3E3E3]">
        {visibleProducts.length === 0 ? (
          <div className="p-8 text-center text-[14px] text-[#565656]">No hay productos en esta categoría.</div>
        ) : (
          visibleProducts.map((p) => (
            <div key={p.id} className="flex flex-wrap items-center justify-between gap-4 p-4">
              <div className="flex items-center gap-3 min-w-0">
                <img src={p.image} alt={p.name} className="w-12 h-12 rounded-[8px] object-cover border border-[#E3E3E3] bg-[#F6F6F6]" />
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-[14px] font-semibold">{p.name}</p>
                    <span className="px-2 py-0.5 rounded-full bg-[#EBEBEB] text-[11px] font-medium">{p.category ?? "Unisex"}</span>
                    {p.productType && p.productType !== "Físico" && (
                      <span className="px-2 py-0.5 rounded-full border border-[#E3E3E3] text-[10.5px] text-[#565656]">{p.productType}</span>
                    )}
                    {p.status && p.status !== "Activo" && (
                      <span className="px-2 py-0.5 rounded-full bg-[#F6F6F6] border border-[#E3E3E3] text-[10.5px] text-[#565656]">{p.status}</span>
                    )}
                  </div>
                  <p className="text-[12px] text-[#565656] mt-0.5">
                    {p.sku} · Tallas: {p.variants.map((v) => v.size).join(", ")}
                    {p.colors?.length ? ` · Colores: ${p.colors.join(", ")}` : ""}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3 text-[14px] tabular-nums">
                <span className="font-semibold">{formatCOP(p.priceCOP)}</span>
                <button
                  type="button"
                  onClick={() =>
                    addProduct({
                      sku: `${p.sku}-COPIA`,
                      name: `${p.name} (Copia)`,
                      category: p.category ?? "Unisex",
                      productType: p.productType ?? "Físico",
                      status: "Borrador",
                      description: p.description,
                      priceCOP: p.priceCOP,
                      compareAtPriceCOP: p.compareAtPriceCOP,
                      costCOP: p.costCOP,
                      image: p.image,
                      colors: p.colors,
                      colorImages: p.colorImages,
                      gallery: p.gallery,
                      carouselIntervalSec: p.carouselIntervalSec,
                      variants: p.variants.map((v) => ({ ...v })),
                      cueStartSec: p.cueStartSec,
                      cueEndSec: p.cueEndSec,
                    })
                  }
                  aria-label={`Duplicar ${p.name}`}
                  title="Duplicar producto"
                  className="w-[38px] h-[38px] rounded-[8px] border border-[#E3E3E3] inline-flex items-center justify-center hover:bg-[#EBEBEB]"
                >
                  <Copy className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => startEdit(p)}
                  aria-label={`Editar ${p.name}`}
                  className="w-[38px] h-[38px] rounded-[8px] border border-[#E3E3E3] inline-flex items-center justify-center hover:bg-[#EBEBEB]"
                >
                  <Pencil className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => removeProduct(p.id)}
                  aria-label={`Quitar ${p.name}`}
                  className="w-[38px] h-[38px] rounded-[8px] border border-[#E3E3E3] inline-flex items-center justify-center hover:bg-[#EBEBEB]"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

interface DemoOrder {
  reference: string;
  broadcast: string;
  date: string;
  isoDate?: string;
  buyerName: string;
  buyerPhone: string;
  items: Array<{ sku: string; name: string; size: string; color?: string; priceCOP: number }>;
  coupon?: string;
  discountCOP: number;
  totalCOP: number;
  paymentStatus: "Aprobado" | "Pendiente" | "Rechazado";
  pickupStatus: "Por entregar" | "Entregado" | "Cancelado";
}

function getIsoOffset(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return d.toISOString().slice(0, 10);
}

const SAMPLE_ORDERS: DemoOrder[] = [
  {
    reference: "#1042",
    broadcast: "Colección Esenciales",
    date: "Hoy, 7:14 p. m.",
    isoDate: getIsoOffset(0),
    buyerName: "Laura Gómez",
    buyerPhone: "+57 300 555 0142",
    items: [
      { sku: "CAM-02", name: "Camiseta Premium", size: "M", color: "Negro", priceCOP: 99900 },
      { sku: "GOR-01", name: "Gorra Negra", size: "Única", color: "Negro", priceCOP: 39900 },
    ],
    discountCOP: 0,
    totalCOP: 139800,
    paymentStatus: "Aprobado",
    pickupStatus: "Por entregar",
  },
  {
    reference: "#1041",
    broadcast: "Colección Esenciales",
    date: "Hoy, 7:09 p. m.",
    isoDate: getIsoOffset(0),
    buyerName: "Andrés Ramírez",
    buyerPhone: "+57 311 555 0198",
    items: [
      { sku: "CAM-01", name: "Camiseta Básica", size: "L", color: "Blanco", priceCOP: 69900 },
    ],
    coupon: "BIENVENIDO10",
    discountCOP: 6990,
    totalCOP: 62910,
    paymentStatus: "Pendiente",
    pickupStatus: "Por entregar",
  },
  {
    reference: "#1040",
    broadcast: "Accesorios de temporada",
    date: "Ayer, 6:42 p. m.",
    isoDate: getIsoOffset(1),
    buyerName: "Camila Torres",
    buyerPhone: "+57 320 555 0110",
    items: [
      { sku: "CAM-02", name: "Camiseta Premium", size: "S", color: "Negro", priceCOP: 99900 },
    ],
    discountCOP: 0,
    totalCOP: 99900,
    paymentStatus: "Aprobado",
    pickupStatus: "Entregado",
  },
  {
    reference: "#1039",
    broadcast: "Accesorios de temporada",
    date: "Ayer, 6:18 p. m.",
    isoDate: getIsoOffset(1),
    buyerName: "Santiago Mejía",
    buyerPhone: "+57 315 555 0175",
    items: [
      { sku: "GOR-01", name: "Gorra Negra", size: "Única", color: "Negro", priceCOP: 39900 },
    ],
    discountCOP: 0,
    totalCOP: 39900,
    paymentStatus: "Rechazado",
    pickupStatus: "Cancelado",
  },
];

export function OrdersPage() {
  const [orders, setOrders] = useState<DemoOrder[]>(() => {
    try {
      const saved = localStorage.getItem("mi_tienda_orders_v1");
      if (saved) {
        const parsed = JSON.parse(saved) as DemoOrder[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          const seen = new Set(parsed.map((o) => o.reference));
          return [...parsed, ...SAMPLE_ORDERS.filter((o) => !seen.has(o.reference))];
        }
      }
    } catch { /* ignore */ }
    return SAMPLE_ORDERS;
  });
  const [ordersTab, setOrdersTab] = useState<"pedidos" | "carritos" | "informes">("pedidos");
  const [filter, setFilter] = useState<"Todos" | DemoOrder["paymentStatus"]>("Todos");
  const [orderSearch, setOrderSearch] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [selectedRef, setSelectedRef] = useState<string>(() => orders[0]?.reference ?? SAMPLE_ORDERS[0].reference);
  const [reportCols, setReportCols] = useState<Record<string, boolean>>({
    reference: true,
    date: true,
    buyerName: true,
    paymentStatus: true,
    pickupStatus: true,
    discountCOP: true,
    totalCOP: true,
  });
  const [reportSchedule, setReportSchedule] = useState(() => {
    try {
      const saved = localStorage.getItem("mi_tienda_reports_v1");
      return saved ? JSON.parse(saved) : { freq: "Semanal", day: "Lunes", time: "08:00", email: "" };
    } catch {
      return { freq: "Semanal", day: "Lunes", time: "08:00", email: "" };
    }
  });
  const [scheduleSaved, setScheduleSaved] = useState("");

  const dateFilteredOrders = orders.filter((o) => {
    const d = o.isoDate || (o.date.toLowerCase().includes("ayer") ? getIsoOffset(1) : getIsoOffset(0));
    if (dateFrom && d < dateFrom) return false;
    if (dateTo && d > dateTo) return false;
    return true;
  });
  const approvedOrders = dateFilteredOrders.filter((o) => o.paymentStatus === "Aprobado");
  const approvedSales = approvedOrders.reduce((s, o) => s + o.totalCOP, 0);
  const pendingSales = dateFilteredOrders.filter((o) => o.paymentStatus === "Pendiente").reduce((s, o) => s + o.totalCOP, 0);
  const avgApprovedTicket = approvedOrders.length > 0 ? Math.round(approvedSales / approvedOrders.length) : 0;

  const qOrder = orderSearch.trim().toLowerCase();
  const visible = (filter === "Todos" ? dateFilteredOrders : dateFilteredOrders.filter((o) => o.paymentStatus === filter)).filter(
    (o) =>
      !qOrder ||
      o.reference.toLowerCase().includes(qOrder) ||
      o.buyerName.toLowerCase().includes(qOrder) ||
      o.buyerPhone.toLowerCase().includes(qOrder)
  );
  const selected = orders.find((o) => o.reference === selectedRef) ?? visible[0] ?? null;

  function markDelivered(ref: string) {
    setOrders((prev) => {
      const next = prev.map((o) => (o.reference === ref ? { ...o, pickupStatus: "Entregado" as const } : o));
      try { localStorage.setItem("mi_tienda_orders_v1", JSON.stringify(next)); } catch { /* ignore */ }
      return next;
    });
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[26px] leading-[32px] font-semibold tracking-[-0.02em]">Pedidos</h1>
          <p className="text-[13px] text-[#565656]">Revisa pagos, carritos abandonados e informes descargables.</p>
        </div>
      {/* Calendario real interactivo + buscador por nombre, celular o referencia */}
      {(ordersTab === "pedidos" || ordersTab === "informes") && (
        <div className="flex flex-wrap items-center gap-3 bg-white border border-[#E3E3E3] rounded-[12px] px-4 py-3 text-[13px]">
          <DateRangePicker
            from={dateFrom}
            to={dateTo}
            onChange={(f, t) => {
              setDateFrom(f);
              setDateTo(t);
            }}
          />
          {ordersTab === "pedidos" && (
            <input
              value={orderSearch}
              onChange={(e) => setOrderSearch(e.target.value)}
              placeholder="Buscar por nombre, celular o referencia..."
              className="flex-1 min-w-[200px] min-h-[38px] px-3 rounded-[8px] border border-[#E3E3E3] bg-[#F6F6F6] text-[13px]"
            />
          )}
          <span className="ml-auto text-[12px] text-[#565656] tabular-nums">
            {dateFilteredOrders.length} pedido(s) en rango
          </span>
        </div>
      )}

      {ordersTab === "pedidos" && (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              const header = "referencia,emision,fecha,cliente,telefono,pago,retiro,total";
              const rows = visible.map((o) =>
                [o.reference, o.broadcast, o.date, o.buyerName, o.buyerPhone, o.paymentStatus, o.pickupStatus, o.totalCOP]
                  .map((v) => `"${String(v).replace(/"/g, '""')}"`)
                  .join(",")
              );
              const blob = new Blob([[header, ...rows].join("\n")], { type: "text/csv;charset=utf-8;" });
              const url = URL.createObjectURL(blob);
              const a = document.createElement("a");
              a.href = url;
              a.download = "pedidos-live-shopping.csv";
              a.click();
              URL.revokeObjectURL(url);
            }}
            className="min-h-[36px] px-3.5 rounded-full text-[13px] font-medium border border-[#141414] bg-white text-[#141414] hover:bg-[#EBEBEB]"
          >
            Exportar CSV
          </button>
          {(["Todos", "Aprobado", "Pendiente", "Rechazado"] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setFilter(st)}
              className={`min-h-[36px] px-3.5 rounded-full text-[13px] font-medium border ${
                filter === st
                  ? "bg-[#141414] text-white border-[#141414]"
                  : "bg-white text-[#565656] border-[#E3E3E3] hover:text-[#141414]"
              }`}
            >
              {st}
            </button>
          ))}
        </div>
        )}
      </div>

      {/* Sub-pestañas: Pedidos / Carritos abandonados / Informes */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar border-b border-[#E3E3E3] pb-2">
        {([
          { id: "pedidos", label: `Pedidos (${orders.length})` },
          { id: "carritos", label: "Carritos abandonados (2)" },
          { id: "informes", label: "Informes" },
        ] as const).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setOrdersTab(t.id)}
            className={`min-h-[36px] px-3.5 rounded-full text-[13px] font-medium border whitespace-nowrap shrink-0 ${
              ordersTab === t.id
                ? "bg-[#141414] text-white border-[#141414]"
                : "bg-white text-[#565656] border-[#E3E3E3] hover:text-[#141414]"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Calendario real interactivo para seleccionar rangos de fechas */}
      {(ordersTab === "pedidos" || ordersTab === "informes") && (
        <div className="flex flex-wrap items-center gap-3 bg-white border border-[#E3E3E3] rounded-[12px] px-4 py-3 text-[13px]">
          <span className="font-medium text-[#565656]">Rango de fechas:</span>
          <DateRangePicker
            from={dateFrom}
            to={dateTo}
            onChange={(f, t) => {
              setDateFrom(f);
              setDateTo(t);
            }}
          />
          <span className="ml-auto text-[12px] text-[#565656] tabular-nums">
            {dateFilteredOrders.length} pedido(s) en rango
          </span>
        </div>
      )}

      {ordersTab === "pedidos" && (
      <div className="grid lg:grid-cols-[1.4fr_1fr] gap-5 items-start">
        {/* Tabla de pedidos */}
        <div className="bg-white border border-[#E3E3E3] rounded-[12px] overflow-hidden">
          <div className="hidden sm:grid grid-cols-[0.7fr_1.2fr_0.8fr_0.8fr_0.8fr] gap-3 px-4 py-3 border-b border-[#E3E3E3] text-[12px] font-medium text-[#565656]">
            <span>Pedido</span>
            <span>Emisión</span>
            <span>Total</span>
            <span>Pago</span>
            <span>Retiro</span>
          </div>
          <div className="divide-y divide-[#E3E3E3]">
            {visible.map((o) => {
              const isSelected = selected?.reference === o.reference;
              return (
                <button
                  key={o.reference}
                  type="button"
                  onClick={() => setSelectedRef(o.reference)}
                  className={`w-full text-left flex flex-col sm:grid sm:grid-cols-[0.7fr_1.2fr_0.8fr_0.8fr_0.8fr] gap-2 sm:gap-3 px-4 py-3 sm:items-center transition-colors ${
                    isSelected ? "bg-[#EBEBEB]" : "bg-white hover:bg-[#F6F6F6]"
                  }`}
                >
                  <span className="text-[14px] font-semibold tabular-nums">{o.reference}</span>
                  <div className="min-w-0">
                    <p className="text-[13px] font-medium truncate">{o.broadcast}</p>
                    <p className="text-[12px] text-[#565656]">{o.date}</p>
                  </div>
                  <span className="text-[14px] font-semibold tabular-nums">{formatCOP(o.totalCOP)}</span>
                  <span
                    className={`inline-flex w-fit px-2 py-0.5 rounded-full text-[11px] font-medium ${
                      o.paymentStatus === "Aprobado"
                        ? "bg-[#141414] text-white"
                        : o.paymentStatus === "Pendiente"
                        ? "bg-[#EBEBEB] text-[#141414]"
                        : "border border-[#E3E3E3] text-[#565656] bg-white"
                    }`}
                  >
                    {o.paymentStatus}
                  </span>
                  <span className="text-[12px] text-[#565656]">{o.pickupStatus}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Detalle lateral del pedido */}
        {selected && (
          <aside className="bg-white border border-[#E3E3E3] rounded-[12px] p-5 flex flex-col gap-4">
            <div className="flex items-start justify-between gap-2 border-b border-[#E3E3E3] pb-3">
              <div>
                <h2 className="text-[18px] font-semibold tabular-nums">Pedido {selected.reference}</h2>
                <p className="text-[13px] text-[#565656]">{selected.broadcast} · {selected.date}</p>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-[#EBEBEB] text-[12px] font-medium">
                {selected.paymentStatus}
              </span>
            </div>

            <div className="text-[13px] flex flex-col gap-1">
              <p className="font-semibold text-[#141414]">Contacto del comprador</p>
              <p className="text-[#565656]">{selected.buyerName}</p>
              <p className="text-[#565656] tabular-nums">{selected.buyerPhone}</p>
            </div>

            <div className="flex flex-col gap-2 border-t border-[#E3E3E3] pt-3">
              <p className="text-[13px] font-semibold">Artículos</p>
              {selected.items.map((item) => (
                <div key={item.sku + item.size} className="flex justify-between text-[13px] gap-2">
                  <span>
                    {item.name} · Talla {item.size}
                    {item.color ? ` · ${item.color}` : ""}
                  </span>
                  <span className="font-medium tabular-nums shrink-0">{formatCOP(item.priceCOP)}</span>
                </div>
              ))}
              {selected.coupon && (
                <div className="flex justify-between text-[13px] text-[#565656] tabular-nums">
                  <span>Cupón ({selected.coupon})</span>
                  <span>-{formatCOP(selected.discountCOP)}</span>
                </div>
              )}
              <div className="flex justify-between text-[15px] font-semibold pt-2 border-t border-[#E3E3E3] tabular-nums">
                <span>Total</span>
                <span>{formatCOP(selected.totalCOP)}</span>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              {selected.paymentStatus === "Aprobado" && selected.pickupStatus === "Por entregar" && (
                <button
                  type="button"
                  onClick={() => markDelivered(selected.reference)}
                  className="flex-1 min-h-[42px] px-4 rounded-[8px] bg-[#141414] text-white text-[13px] font-medium hover:opacity-90"
                >
                  Marcar como entregado
                </button>
              )}
              <span className="text-[12px] text-[#565656] self-center">
                Estado de retiro: <strong className="text-[#141414]">{selected.pickupStatus}</strong>
              </span>
            </div>
          </aside>
        )}
      </div>
      )}

      {/* Carritos abandonados para recuperación */}
      {ordersTab === "carritos" && (
      <div className="bg-white border border-[#E3E3E3] rounded-[12px] p-5 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-[16px] font-semibold">Carritos abandonados</h2>
            <p className="text-[12px] text-[#565656]">Personas que iniciaron compra y no la terminaron.</p>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-[#EBEBEB] text-[12px] font-medium tabular-nums">
            2 recientes · $169.800
          </span>
        </div>
        <div className="divide-y divide-[#E3E3E3]">
          {[
            { name: "Valentina Ruiz", phone: "573005550123", items: "Camiseta Premium (M)", amount: 99900, step: "Paso 2 · Datos", time: "Hace 22 min" },
            { name: "Daniel Castro", phone: "573125550188", items: "Camiseta Básica (L)", amount: 69900, step: "Paso 3 · Pago", time: "Hace 1 h" },
          ].map((c) => (
            <div key={c.phone} className="flex flex-wrap items-center justify-between gap-3 py-3 text-[13px]">
              <div>
                <p className="font-semibold text-[#141414]">{c.name}</p>
                <p className="text-[#565656]">{c.items} · {c.step} · {c.time}</p>
              </div>
              <div className="flex items-center gap-3">
                <span className="font-semibold tabular-nums">{formatCOP(c.amount)}</span>
                <a
                  href={`https://wa.me/${c.phone}?text=${encodeURIComponent(`Hola ${c.name}, guardamos tu ${c.items} en el carrito. ¿Te ayudo a finalizar tu compra?`)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center min-h-[36px] px-3 rounded-[8px] border border-[#141414] bg-white text-[12px] font-medium hover:bg-[#EBEBEB]"
                >
                  Recuperar por WhatsApp
                </a>
              </div>
            </div>
          ))}
        </div>
      </div>
      )}

      {/* Informes personalizados y programación automática (simulada) */}
      {ordersTab === "informes" && (
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white border border-[#E3E3E3] rounded-[12px] p-4">
              <p className="text-[12px] text-[#565656]">Ventas aprobadas</p>
              <p className="text-[20px] font-semibold tabular-nums mt-0.5">{formatCOP(approvedSales)}</p>
            </div>
            <div className="bg-white border border-[#E3E3E3] rounded-[12px] p-4">
              <p className="text-[12px] text-[#565656]">Pedidos aprobados</p>
              <p className="text-[20px] font-semibold tabular-nums mt-0.5">{approvedOrders.length}</p>
            </div>
            <div className="bg-white border border-[#E3E3E3] rounded-[12px] p-4">
              <p className="text-[12px] text-[#565656]">Pagos pendientes</p>
              <p className="text-[20px] font-semibold tabular-nums mt-0.5">{formatCOP(pendingSales)}</p>
            </div>
            <div className="bg-white border border-[#E3E3E3] rounded-[12px] p-4">
              <p className="text-[12px] text-[#565656]">Ticket promedio</p>
              <p className="text-[20px] font-semibold tabular-nums mt-0.5">{formatCOP(avgApprovedTicket)}</p>
            </div>
          </div>

          <div className="bg-white border border-[#E3E3E3] rounded-[12px] p-5 flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-[16px] font-semibold">Generar informe personalizado</h2>
                <p className="text-[12px] text-[#565656]">Elige las columnas y descarga en CSV real.</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  const colDefs = [
                    ["reference", "referencia"],
                    ["date", "fecha"],
                    ["buyerName", "comprador"],
                    ["paymentStatus", "estado_pago"],
                    ["pickupStatus", "estado_entrega"],
                    ["discountCOP", "descuento_cop"],
                    ["totalCOP", "total_cop"],
                  ].filter(([k]) => reportCols[k]);
                  const header = colDefs.map(([, label]) => label).join(",");
                  const rows = dateFilteredOrders.map((o) =>
                    colDefs
                      .map(([k]) => `"${String((o as unknown as Record<string, unknown>)[k] ?? "").replace(/"/g, '""')}"`)
                      .join(",")
                  );
                  const blob = new Blob([[header, ...rows].join("\n")], { type: "text/csv;charset=utf-8;" });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement("a");
                  a.href = url;
                  a.download = "informe-pedidos-live-shopping.csv";
                  a.click();
                  URL.revokeObjectURL(url);
                }}
                className="min-h-[38px] px-4 rounded-[8px] bg-[#141414] text-white text-[13px] font-medium hover:opacity-90"
              >
                Generar informe CSV
              </button>
            </div>
            <div className="flex flex-wrap gap-3 text-[12.5px]">
              {[
                { key: "reference", label: "Referencia" },
                { key: "date", label: "Fecha" },
                { key: "buyerName", label: "Comprador" },
                { key: "paymentStatus", label: "Pago" },
                { key: "pickupStatus", label: "Entrega" },
                { key: "discountCOP", label: "Descuento" },
                { key: "totalCOP", label: "Total" },
              ].map((c) => (
                <label key={c.key} className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(reportCols[c.key])}
                    onChange={() => setReportCols((prev) => ({ ...prev, [c.key]: !prev[c.key] }))}
                    className="w-4 h-4 accent-[#141414]"
                  />
                  <span>{c.label}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="bg-white border border-[#E3E3E3] rounded-[12px] p-5 flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-[15px] font-semibold">Programar envío automático</h2>
                <p className="text-[12px] text-[#565656]">Simulado en modo demo (no envía correos reales todavía).</p>
              </div>
              <span className="px-2 py-0.5 rounded-full bg-[#EBEBEB] text-[11px] font-medium">Simulado</span>
            </div>
            <div className="grid sm:grid-cols-4 gap-2.5">
              <select
                value={reportSchedule.freq}
                onChange={(e) => setReportSchedule({ ...reportSchedule, freq: e.target.value })}
                className="min-h-[40px] px-3 rounded-[8px] border border-[#E3E3E3] bg-white text-[13px]"
              >
                <option value="Diario">Diario</option>
                <option value="Semanal">Semanal</option>
                <option value="Mensual">Mensual</option>
              </select>
              <select
                value={reportSchedule.day}
                onChange={(e) => setReportSchedule({ ...reportSchedule, day: e.target.value })}
                className="min-h-[40px] px-3 rounded-[8px] border border-[#E3E3E3] bg-white text-[13px]"
              >
                <option value="Lunes">Lunes</option>
                <option value="Viernes">Viernes</option>
                <option value="Domingo">Domingo</option>
              </select>
              <input
                type="time"
                value={reportSchedule.time}
                onChange={(e) => setReportSchedule({ ...reportSchedule, time: e.target.value })}
                className="min-h-[40px] px-3 rounded-[8px] border border-[#E3E3E3] text-[13px]"
              />
              <input
                type="email"
                value={reportSchedule.email}
                onChange={(e) => setReportSchedule({ ...reportSchedule, email: e.target.value })}
                placeholder="correo@tienda.co"
                className="min-h-[40px] px-3 rounded-[8px] border border-[#E3E3E3] text-[13px]"
              />
            </div>
            <div className="flex items-center justify-between gap-2 pt-1">
              <span className="text-[12px] text-[#565656]">{scheduleSaved}</span>
              <button
                type="button"
                onClick={() => {
                  try { localStorage.setItem("mi_tienda_reports_v1", JSON.stringify(reportSchedule)); } catch { /* ignore */ }
                  setScheduleSaved(`Programación guardada (demo): ${reportSchedule.freq} · ${reportSchedule.day} ${reportSchedule.time}`);
                }}
                className="min-h-[38px] px-4 rounded-[8px] border border-[#141414] bg-white text-[13px] font-medium hover:bg-[#EBEBEB]"
              >
                Guardar programación
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

interface BannerConfig {
  id: string;
  kind?: "text" | "image";
  title: string;
  image?: string;
  ctaText?: string;
  ctaUrl?: string;
  dismissible?: boolean;
  width: string;
  height: number;
  startSec: number;
  durationSec: number;
  active: boolean;
}

export function SettingsPage() {
  const { storeInfo, updateStoreInfo, addProduct, coupons, setCoupon, removeCoupon, resetDefaults } = useStore();
  const [importStatus, setImportStatus] = useState("");
  const [newCode, setNewCode] = useState("");
  const [newPct, setNewPct] = useState("10");

  // Banners programables (guardados en localStorage)
  const [banners, setBanners] = useState<BannerConfig[]>(() => {
    try {
      const saved = localStorage.getItem("mi_tienda_banners_v1");
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [bannerKind, setBannerKind] = useState<"text" | "image">("text");
  const [bannerTitle, setBannerTitle] = useState("");
  const [bannerImage, setBannerImage] = useState("");
  const [bannerCtaText, setBannerCtaText] = useState("Ver oferta");
  const [bannerCtaUrl, setBannerCtaUrl] = useState("");
  const [bannerFormError, setBannerFormError] = useState("");
  const [editingBannerId, setEditingBannerId] = useState<string | null>(null);
  const [bannerDismissible, setBannerDismissible] = useState(true);
  const [bannerWidth, setBannerWidth] = useState("100%");
  const [bannerHeight, setBannerHeight] = useState("64");
  const [bannerStartMin, setBannerStartMin] = useState("0");
  const [bannerDuration, setBannerDuration] = useState("15");

  // Pop-up Promo QR global + Switch de comentarios (sincronizados con Sala de control y Sala pública)
  const [promoQrCfg, setPromoQrCfg] = useState(() => {
    try {
      const saved = localStorage.getItem("mi_tienda_promo_qr_v1");
      if (saved) return JSON.parse(saved);
    } catch { /* ignore */ }
    return {
      enabled: false,
      badge: "OFERTA ESPECIAL",
      title: "20% OFF",
      subtitle: "Tiempo limitado",
      productId: "cam-01",
      bgColor: "#141414",
      textColor: "#FFFFFF",
      qrColor: "#141414",
      qrLabel: "ESCANEA",
      url: "https://mitienda.live/v/coleccion-esenciales",
      position: "bottom-right",
      startMin: "0",
      durationSec: "20",
      dismissible: true,
    };
  });
  function updatePromoQrCfg(patch: Partial<typeof promoQrCfg>) {
    setPromoQrCfg((prev: typeof promoQrCfg) => {
      const next = { ...prev, ...patch };
      try { localStorage.setItem("mi_tienda_promo_qr_v1", JSON.stringify(next)); } catch { /* ignore */ }
      return next;
    });
  }
  const [promoQrPreview, setPromoQrPreview] = useState("");
  useEffect(() => {
    const target = promoQrTarget(promoQrCfg.url, "https://mitienda.live");
    const dark = promoQrCfg.qrColor || "#141414";
    let active = true;
    QRCode.toDataURL(target, { width: 180, margin: 1, color: { dark, light: "#FFFFFF" } })
      .then((u) => { if (active) setPromoQrPreview(u); })
      .catch(() => { if (active) setPromoQrPreview(""); });
    return () => { active = false; };
  }, [promoQrCfg.url, promoQrCfg.qrColor]);
  const [cardStyle, setCardStyle] = useState<{
    bgColor: string;
    textColor: string;
    ctaBg?: string;
    ctaTextColor?: string;
    ctaLabel?: string;
    ctaRadius?: string;
  }>(() => {
    try {
      const saved = localStorage.getItem("mi_tienda_product_card_style_v1");
      if (saved) return JSON.parse(saved);
    } catch { /* ignore */ }
    return { bgColor: "#FFFFFF", textColor: "#141414", ctaBg: "#141414", ctaTextColor: "#FFFFFF", ctaLabel: "Comprar", ctaRadius: "8px" };
  });
  function updateCardStyle(patch: Partial<typeof cardStyle>) {
    setCardStyle((prev) => {
      const next = { ...prev, ...patch };
      try { localStorage.setItem("mi_tienda_product_card_style_v1", JSON.stringify(next)); } catch { /* ignore */ }
      return next;
    });
  }
  const [checkoutFlow, setCheckoutFlow] = useState<"bold" | "whatsapp" | "lety">(() => {
    try {
      const saved = localStorage.getItem("mi_tienda_checkout_flow_v1");
      if (saved === "bold" || saved === "whatsapp" || saved === "lety") return saved;
    } catch { /* ignore */ }
    return "bold";
  });
  function selectCheckoutFlow(next: "bold" | "whatsapp" | "lety") {
    setCheckoutFlow(next);
    try { localStorage.setItem("mi_tienda_checkout_flow_v1", next); } catch { /* ignore */ }
  }
  const [letyUrl, setLetyUrl] = useState<string>(loadLetyUrl);
  function updateLetyUrl(raw: string) {
    setLetyUrl(raw);
    saveLetyUrl(raw);
  }

  // Tracking, UTM, Píxeles y Mapa de calor
  const [tracking, setTracking] = useState(() => {
    try {
      const saved = localStorage.getItem("mi_tienda_tracking_v1");
      return saved
        ? JSON.parse(saved)
        : {
            metaPixelId: "",
            tiktokPixelId: "",
            ga4Id: "",
            clarityId: "",
            utmSource: "instagram",
            utmMedium: "live",
            utmCampaign: "coleccion-esenciales",
          };
    } catch {
      return {
        metaPixelId: "",
        tiktokPixelId: "",
        ga4Id: "",
        clarityId: "",
        utmSource: "instagram",
        utmMedium: "live",
        utmCampaign: "coleccion-esenciales",
      };
    }
  });
  const [copiedUtm, setCopiedUtm] = useState(false);

  function updateTracking(patch: Partial<typeof tracking>) {
    setTracking((prev: typeof tracking) => {
      const next = { ...prev, ...patch };
      localStorage.setItem("mi_tienda_tracking_v1", JSON.stringify(next));
      return next;
    });
  }

  const baseLiveUrl = `${window.location.origin}/v/coleccion-esenciales`;
  const utmParams = new URLSearchParams();
  if (tracking.utmSource) utmParams.set("utm_source", tracking.utmSource);
  if (tracking.utmMedium) utmParams.set("utm_medium", tracking.utmMedium);
  if (tracking.utmCampaign) utmParams.set("utm_campaign", tracking.utmCampaign);
  const fullUtmUrl = `${baseLiveUrl}${utmParams.toString() ? "?" + utmParams.toString() : ""}`;
  const qrImgUrl = `https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(fullUtmUrl)}`;

  function saveBanners(next: BannerConfig[]) {
    setBanners(next);
    localStorage.setItem("mi_tienda_banners_v1", JSON.stringify(next));
  }

  function handleAddBanner(e: FormEvent) {
    e.preventDefault();
    if (!bannerTitle.trim() && !bannerImage) {
      setBannerFormError(bannerKind === "image" ? "Sube la imagen PNG del banner." : "Escribe el texto del banner.");
      return;
    }
    const link = parseCtaUrl(bannerCtaUrl);
    if (!link.ok) {
      setBannerFormError(link.message);
      return;
    }
    setBannerFormError("");
    const next: BannerConfig[] = [
      ...banners,
      {
        id: "ban-" + Date.now(),
        kind: bannerKind,
        title: bannerTitle.trim() || (bannerKind === "image" ? "Banner imagen PNG" : "Banner promocional"),
        image: bannerImage || undefined,
        ctaText: bannerCtaText.trim() || undefined,
        ctaUrl: link.value,
        dismissible: bannerDismissible,
        width: bannerWidth.trim() || "100%",
        height: Math.max(32, Number(bannerHeight) || 64),
        startSec: Math.max(0, Math.round((Number(bannerStartMin) || 0) * 60)),
        durationSec: Math.max(3, Number(bannerDuration) || 15),
        active: true,
      },
    ];
    saveBanners(next);
    setBannerTitle("");
    setBannerImage("");
    setBannerCtaUrl("");
  }

  // Preferencias del en vivo (guardadas en localStorage)
  const [livePrefs, setLivePrefs] = useState(() => {
    try {
      const saved = localStorage.getItem("mi_tienda_live_prefs_v1");
      return saved
        ? JSON.parse(saved)
        : {
            showComments: true,
            showReserveTimer: true,
            reserveMinutes: 15,
            buyButtonText: "Comprar",
            welcomeMessage: "¡Bienvenidos! ¿Qué prenda quieren ver de cerca?",
            pickupNote: "Recoges en tienda sin costo adicional.",
          };
    } catch {
      return {
        showComments: true,
        showReserveTimer: true,
        reserveMinutes: 15,
        buyButtonText: "Comprar",
        welcomeMessage: "¡Bienvenidos! ¿Qué prenda quieren ver de cerca?",
        pickupNote: "Recoges en tienda sin costo adicional.",
      };
    }
  });

  function updatePref(patch: Partial<typeof livePrefs>) {
    setLivePrefs((prev: typeof livePrefs) => {
      const next = { ...prev, ...patch };
      localStorage.setItem("mi_tienda_live_prefs_v1", JSON.stringify(next));
      return next;
    });
  }

  // Datos empresariales, contacto, redes y dominio (persistidos en localStorage)
  const [extraSettings, setExtraSettings] = useState(() => {
    const defaults = {
      legalName: "",
      taxId: "",
      whatsapp: "",
      email: "",
      customDomain: "",
      instagram: "",
      tiktok: "",
      facebook: "",
      youtube: "",
    };
    try {
      const saved = localStorage.getItem("mi_tienda_extra_settings_v1");
      return saved ? { ...defaults, ...JSON.parse(saved) } : defaults;
    } catch {
      return defaults;
    }
  });

  function updateExtra(patch: Partial<typeof extraSettings>) {
    setExtraSettings((prev: typeof extraSettings) => {
      const next = { ...prev, ...patch };
      try { localStorage.setItem("mi_tienda_extra_settings_v1", JSON.stringify(next)); } catch { /* ignore */ }
      return next;
    });
  }

  const [searchParams] = useSearchParams();
  const tabParam = searchParams.get("tab");
  const [settingsTab, setSettingsTab] = useState<"general" | "live" | "banners" | "pagos" | "envios" | "dominio" | "politicas" | "tracking" | "integraciones" | "avanzada">(() => {
    const valid = ["general", "live", "banners", "pagos", "envios", "dominio", "politicas", "tracking", "integraciones", "avanzada"];
    return (valid.includes(tabParam ?? "") ? tabParam : "general") as "general" | "live" | "banners" | "pagos" | "envios" | "dominio" | "politicas" | "tracking" | "integraciones" | "avanzada";
  });
  const lang = useAppLang();
  const ui = UI_TEXT[lang];
  const [dnsStatus, setDnsStatus] = useState<"idle" | "checking" | "demo">("idle");
  const SETTINGS_TABS = [
    { id: "general", label: ui.tabs.general },
    { id: "live", label: ui.tabs.live },
    { id: "banners", label: ui.tabs.banners },
    { id: "pagos", label: ui.tabs.pagos },
    { id: "envios", label: ui.tabs.envios },
    { id: "dominio", label: ui.tabs.dominio },
    { id: "politicas", label: ui.tabs.politicas },
    { id: "tracking", label: ui.tabs.tracking },
    { id: "integraciones", label: ui.tabs.integraciones },
    { id: "avanzada", label: ui.tabs.avanzada },
  ] as const;

  const [openMethod, setOpenMethod] = useState<string | null>(null);
  const [payments, setPayments] = useState<PaymentsConfig>(loadPayments);
  const enabledPaymentCount = PAYMENT_METHODS.filter((m) => payments.enabled[m.id]).length;
  function updatePayments(patch: Partial<PaymentsConfig>) {
    setPayments((prev) => {
      const next = { ...prev, ...patch };
      savePayments(next);
      return next;
    });
  }
  const [policies, setPolicies] = useState<Record<string, string>>(loadPolicies);
  function updatePolicy(title: string, text: string) {
    setPolicies((prev) => {
      const next = { ...prev, [title]: text };
      savePolicies(next);
      return next;
    });
  }

  function handleAddCoupon(e: FormEvent) {
    e.preventDefault();
    if (!newCode.trim()) return;
    setCoupon(newCode, Number(newPct) || 10);
    setNewCode("");
    setNewPct("10");
  }

  return (
    <div className="flex flex-col gap-5 max-w-[1060px]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[26px] leading-[32px] font-semibold tracking-[-0.02em]">{ui.settingsTitle}</h1>
          <p className="text-[13px] text-[#565656]">{ui.settingsSubtitle}</p>
        </div>
      </div>

      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar border-b border-[#E3E3E3] pb-2">
        {SETTINGS_TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSettingsTab(t.id)}
            className={`min-h-[36px] px-3 rounded-full text-[13px] font-medium border transition-colors whitespace-nowrap shrink-0 ${
              settingsTab === t.id
                ? "bg-[#141414] text-white border-[#141414]"
                : "bg-white text-[#565656] border-[#E3E3E3] hover:text-[#141414]"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Personalizar la tienda */}
      <div className={settingsTab === "general" ? "bg-white border border-[#E3E3E3] rounded-[12px] p-5 flex flex-col gap-4" : "hidden"}>
        <h2 className="text-[16px] font-semibold">{ui.customizeStore}</h2>
        <div className="flex flex-wrap items-center gap-4 pb-2 border-b border-[#E3E3E3]">
          {storeInfo.logo ? (
            <img src={storeInfo.logo} alt="Logo de la tienda" className="w-14 h-14 rounded-[10px] object-cover border border-[#E3E3E3]" />
          ) : (
            <div className="w-14 h-14 rounded-[10px] bg-[#141414] text-white text-[20px] font-bold flex items-center justify-center">
              {(storeInfo.name || "M").charAt(0).toUpperCase()}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center min-h-[40px] px-3.5 rounded-[8px] border border-[#141414] bg-white text-[13px] font-medium cursor-pointer hover:bg-[#EBEBEB]">
              Subir logo
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  const reader = new FileReader();
                  reader.onload = () => updateStoreInfo({ logo: String(reader.result || "") });
                  reader.readAsDataURL(f);
                }}
              />
            </label>
            {storeInfo.logo && (
              <button
                type="button"
                onClick={() => updateStoreInfo({ logo: "" })}
                className="min-h-[40px] px-3 text-[13px] text-[#565656] underline hover:text-[#141414]"
              >
                Quitar logo
              </button>
            )}
          </div>
        </div>
        <div className="grid sm:grid-cols-2 gap-4">
          <div className="flex flex-col gap-1">
            <label className="text-[13px] font-medium text-[#565656]">Nombre de la tienda</label>
            <input
              value={storeInfo.name}
              onChange={(e) => updateStoreInfo({ name: e.target.value })}
              className="min-h-[44px] px-3 rounded-[8px] border border-[#E3E3E3] text-[14px]"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[13px] font-medium text-[#565656]">Mensaje de retiro / entrega</label>
            <input
              value={livePrefs.pickupNote}
              onChange={(e) => updatePref({ pickupNote: e.target.value })}
              className="min-h-[44px] px-3 rounded-[8px] border border-[#E3E3E3] text-[14px]"
            />
          </div>
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-[13px] font-medium text-[#565656]">Dirección de retiro en tienda</label>
          <input
            value={storeInfo.pickupAddress}
            onChange={(e) => updateStoreInfo({ pickupAddress: e.target.value })}
            className="min-h-[44px] px-3 rounded-[8px] border border-[#E3E3E3] text-[14px]"
          />
        </div>
        <div className="grid sm:grid-cols-2 gap-4 pt-2 border-t border-[#E3E3E3]">
          <div className="flex flex-col gap-1">
            <label className="text-[13px] font-medium text-[#565656]">Razón social</label>
            <input value={extraSettings.legalName} onChange={(e) => updateExtra({ legalName: e.target.value })} placeholder="Ej. Essentials Store S.A.S." className="min-h-[42px] px-3 rounded-[8px] border border-[#E3E3E3] text-[14px]" />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[13px] font-medium text-[#565656]">NIT / RUT</label>
            <input value={extraSettings.taxId} onChange={(e) => updateExtra({ taxId: e.target.value })} placeholder="Ej. 901.234.567-8" className="min-h-[42px] px-3 rounded-[8px] border border-[#E3E3E3] text-[14px] tabular-nums" />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[13px] font-medium text-[#565656]">WhatsApp comercial</label>
            <input value={extraSettings.whatsapp} onChange={(e) => updateExtra({ whatsapp: e.target.value })} placeholder="+57 300 000 0000" className="min-h-[42px] px-3 rounded-[8px] border border-[#E3E3E3] text-[14px]" />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[13px] font-medium text-[#565656]">Correo comercial</label>
            <input type="email" value={extraSettings.email} onChange={(e) => updateExtra({ email: e.target.value })} placeholder="hola@mitienda.co" className="min-h-[42px] px-3 rounded-[8px] border border-[#E3E3E3] text-[14px]" />
          </div>
          <div className="flex flex-col gap-1 sm:col-span-2">
            <label className="text-[13px] font-medium text-[#565656]">{ui.platformLanguage}</label>
            <select
              value={extraSettings.language ?? "es"}
              onChange={(e) => {
                const nextLang = e.target.value as AppLang;
                updateExtra({ language: nextLang });
                setAppLangEvent(nextLang);
              }}
              className="min-h-[42px] px-3 rounded-[8px] border border-[#E3E3E3] bg-white text-[14px] sm:max-w-[260px]"
            >
              <option value="es">Español</option>
              <option value="en">English</option>
              <option value="pt">Português</option>
            </select>
          </div>
        </div>
        <div className="pt-2 border-t border-[#E3E3E3] flex flex-col gap-2">
          <label className="text-[13px] font-medium text-[#565656]">Dominio propio</label>
          <div className="flex flex-wrap gap-2">
            <input value={extraSettings.customDomain} onChange={(e) => updateExtra({ customDomain: e.target.value })} placeholder="ej. tienda.tudominio.com" className="flex-1 min-w-[200px] min-h-[42px] px-3 rounded-[8px] border border-[#E3E3E3] text-[14px]" />
            <span className="inline-flex items-center px-3 rounded-[8px] bg-[#EBEBEB] text-[12px] font-medium">Pendiente de verificación</span>
          </div>
          <p className="text-[12px] text-[#565656]">
            En tu proveedor DNS crea un registro <code>CNAME</code> apuntando a <code>live.mitienda.co</code>.
          </p>
        </div>
        <div className="grid sm:grid-cols-2 gap-3 pt-2 border-t border-[#E3E3E3]">
          <div className="flex flex-col gap-1">
            <label className="text-[12px] font-medium text-[#565656]">Instagram</label>
            <input value={extraSettings.instagram} onChange={(e) => updateExtra({ instagram: e.target.value })} placeholder="@mitienda" className="min-h-[40px] px-3 rounded-[8px] border border-[#E3E3E3] text-[13px]" />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[12px] font-medium text-[#565656]">TikTok</label>
            <input value={extraSettings.tiktok} onChange={(e) => updateExtra({ tiktok: e.target.value })} placeholder="@mitienda" className="min-h-[40px] px-3 rounded-[8px] border border-[#E3E3E3] text-[13px]" />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[12px] font-medium text-[#565656]">Facebook</label>
            <input value={extraSettings.facebook} onChange={(e) => updateExtra({ facebook: e.target.value })} placeholder="facebook.com/mitienda" className="min-h-[40px] px-3 rounded-[8px] border border-[#E3E3E3] text-[13px]" />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[12px] font-medium text-[#565656]">YouTube</label>
            <input value={extraSettings.youtube} onChange={(e) => updateExtra({ youtube: e.target.value })} placeholder="youtube.com/@mitienda" className="min-h-[40px] px-3 rounded-[8px] border border-[#E3E3E3] text-[13px]" />
          </div>
        </div>
      </div>

      {/* Personalizar el en vivo */}
      <div className={settingsTab === "live" ? "bg-white border border-[#E3E3E3] rounded-[12px] p-5 flex flex-col gap-4" : "hidden"}>
        <h2 className="text-[16px] font-semibold">Personalizar el en vivo</h2>
        <div className="flex items-center justify-between gap-3 p-3 rounded-[8px] border border-[#E3E3E3] bg-[#F6F6F6]">
          <div>
            <h3 className="text-[13.5px] font-semibold">Comentarios en la sala pública</h3>
            <p className="text-[12px] text-[#565656]">Activa o desactiva el chat de comentarios para los compradores durante la transmisión.</p>
          </div>
          <Switch checked={livePrefs.showComments ?? true} onChange={(v) => updatePref({ showComments: v })} label="Activar comentarios" />
        </div>
        <div className="grid sm:grid-cols-2 gap-4">
          <div className="flex flex-col gap-1">
            <label className="text-[13px] font-medium text-[#565656]">Texto del botón de compra</label>
            <input
              value={livePrefs.buyButtonText}
              onChange={(e) => updatePref({ buyButtonText: e.target.value })}
              placeholder="Comprar"
              className="min-h-[44px] px-3 rounded-[8px] border border-[#E3E3E3] text-[14px]"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[13px] font-medium text-[#565656]">Minutos de reserva del carrito</label>
            <input
              type="number"
              min="5"
              max="60"
              value={livePrefs.reserveMinutes}
              onChange={(e) => updatePref({ reserveMinutes: Number(e.target.value) || 15 })}
              className="min-h-[44px] px-3 rounded-[8px] border border-[#E3E3E3] text-[14px] tabular-nums"
            />
          </div>
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-[13px] font-medium text-[#565656]">Mensaje de bienvenida en el chat</label>
          <input
            value={livePrefs.welcomeMessage}
            onChange={(e) => updatePref({ welcomeMessage: e.target.value })}
            className="min-h-[44px] px-3 rounded-[8px] border border-[#E3E3E3] text-[14px]"
          />
        </div>
        <div className="flex flex-col gap-3.5 pt-1">
          <Switch
            label="Mostrar contador de reserva en el carrito"
            checked={livePrefs.showReserveTimer}
            onChange={(v) => updatePref({ showReserveTimer: v })}
          />
          <Switch
            label="Activar botón flotante de WhatsApp"
            checked={livePrefs.showWhatsappFloat ?? true}
            onChange={(v) => updatePref({ showWhatsappFloat: v })}
          />
          <div className="grid sm:grid-cols-2 gap-3 pt-2 border-t border-[#E3E3E3]">
            <div className="flex flex-col gap-1">
              <label className="text-[12px] font-medium text-[#565656]">Horarios de atención</label>
              <input
                value={livePrefs.businessHours ?? "Lun–Sáb · 9:00 a. m. a 6:00 p. m."}
                onChange={(e) => updatePref({ businessHours: e.target.value })}
                className="min-h-[40px] px-3 rounded-[8px] border border-[#E3E3E3] text-[13px]"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-[12px] font-medium text-[#565656]">Favicon (PNG / SVG / ICO)</label>
              <label className="inline-flex items-center justify-center min-h-[40px] px-3 rounded-[8px] border border-[#E3E3E3] bg-[#F6F6F6] text-[13px] font-medium cursor-pointer hover:bg-[#EBEBEB]">
                {livePrefs.favicon ? "Favicon cargado" : "Subir favicon"}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    const r = new FileReader();
                    r.onload = () => updatePref({ favicon: String(r.result || "") });
                    r.readAsDataURL(f);
                  }}
                />
              </label>
            </div>
          </div>

          {/* Identidad visual: colores, tipografía, estilo de botones y vista previa */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-[#E3E3E3]">
            <label className="flex flex-col gap-1 text-[12px] text-[#565656]">
              Color primario
              <input type="color" value={livePrefs.primaryColor ?? "#141414"} onChange={(e) => updatePref({ primaryColor: e.target.value })} className="w-full h-9 rounded-[6px] border border-[#E3E3E3] cursor-pointer" />
            </label>
            <label className="flex flex-col gap-1 text-[12px] text-[#565656]">
              Color secundario
              <input type="color" value={livePrefs.secondaryColor ?? "#EBEBEB"} onChange={(e) => updatePref({ secondaryColor: e.target.value })} className="w-full h-9 rounded-[6px] border border-[#E3E3E3] cursor-pointer" />
            </label>
            <label className="flex flex-col gap-1 text-[12px] text-[#565656]">
              Color de fondo
              <input type="color" value={livePrefs.bgColor ?? "#F6F6F6"} onChange={(e) => updatePref({ bgColor: e.target.value })} className="w-full h-9 rounded-[6px] border border-[#E3E3E3] cursor-pointer" />
            </label>
            <label className="flex flex-col gap-1 text-[12px] text-[#565656]">
              Botón de compra
              <input type="color" value={livePrefs.ctaColor ?? "#141414"} onChange={(e) => updatePref({ ctaColor: e.target.value })} className="w-full h-9 rounded-[6px] border border-[#E3E3E3] cursor-pointer" />
            </label>
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <div className="flex flex-col gap-1">
              <label className="text-[12px] font-medium text-[#565656]">Tipografía</label>
              <select value={livePrefs.fontFamily ?? "Inter"} onChange={(e) => updatePref({ fontFamily: e.target.value })} className="min-h-[40px] px-3 rounded-[8px] border border-[#E3E3E3] bg-white text-[13px]">
                <option value="Inter">Inter</option>
                <option value="System UI">System UI</option>
                <option value="Plus Jakarta Sans">Plus Jakarta Sans</option>
                <option value="DM Sans">DM Sans</option>
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-[12px] font-medium text-[#565656]">Estilo de botones</label>
              <select value={livePrefs.buttonStyle ?? "rounded"} onChange={(e) => updatePref({ buttonStyle: e.target.value })} className="min-h-[40px] px-3 rounded-[8px] border border-[#E3E3E3] bg-white text-[13px]">
                <option value="rounded">Redondeados (8 px)</option>
                <option value="pill">Píldora (9999 px)</option>
                <option value="square">Rectos (2 px)</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-[10px] border border-[#E3E3E3]" style={{ backgroundColor: livePrefs.bgColor ?? "#F6F6F6", fontFamily: livePrefs.fontFamily ?? "Inter" }}>
            <div className="flex items-center gap-3">
              <span className="text-[13px] font-semibold" style={{ color: livePrefs.primaryColor ?? "#141414" }}>Vista previa</span>
              <span
                aria-hidden="true"
                className="inline-block px-4 py-2 text-[13px] font-semibold"
                style={{
                  backgroundColor: livePrefs.ctaColor ?? "#141414",
                  color: "#FFFFFF",
                  borderRadius: livePrefs.buttonStyle === "pill" ? "9999px" : livePrefs.buttonStyle === "square" ? "2px" : "8px",
                }}
              >
                {livePrefs.buyButtonText || "Comprar ahora"}
              </span>
            </div>
            <button
              type="button"
              onClick={() => updatePref({ primaryColor: "#141414", secondaryColor: "#EBEBEB", bgColor: "#F6F6F6", ctaColor: "#141414", fontFamily: "Inter", buttonStyle: "rounded" })}
              className="text-[12px] font-medium underline text-[#565656] hover:text-[#141414]"
            >
              Restablecer diseño predeterminado
            </button>
          </div>
          <label className="inline-flex items-center justify-between gap-3 cursor-pointer min-h-[40px]">
            <span className="text-[14px]">Mostrar contador de oferta en el live</span>
            <input
              type="checkbox"
              checked={livePrefs.showPromoTimer ?? true}
              onChange={(e) => updatePref({ showPromoTimer: e.target.checked })}
              className="w-5 h-5 accent-[#141414]"
            />
          </label>
          <div className="grid sm:grid-cols-2 gap-3 pt-1">
            <div className="flex flex-col gap-1">
              <label className="text-[12px] font-medium text-[#565656]">Texto del contador de oferta</label>
              <input
                value={livePrefs.promoLabel ?? "Promo en vivo"}
                onChange={(e) => updatePref({ promoLabel: e.target.value })}
                placeholder="Promo en vivo"
                className="min-h-[40px] px-3 rounded-[8px] border border-[#E3E3E3] text-[14px]"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-[12px] font-medium text-[#565656]">Duración de la oferta (minutos)</label>
              <input
                type="number"
                min="1"
                max="60"
                value={livePrefs.promoMinutes ?? 3}
                onChange={(e) => updatePref({ promoMinutes: Number(e.target.value) || 3 })}
                className="min-h-[40px] px-3 rounded-[8px] border border-[#E3E3E3] text-[14px] tabular-nums"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-[12px] font-medium text-[#565656]">Aparece en el minuto</label>
              <input
                type="number"
                min="0"
                max="180"
                value={livePrefs.promoStartMin ?? 0}
                onChange={(e) => updatePref({ promoStartMin: Math.max(0, Number(e.target.value) || 0) })}
                className="min-h-[40px] px-3 rounded-[8px] border border-[#E3E3E3] text-[14px] tabular-nums"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-[12px] font-medium text-[#565656]">Aparece en el segundo (0–59)</label>
              <input
                type="number"
                min="0"
                max="59"
                value={livePrefs.promoStartSec ?? 0}
                onChange={(e) => updatePref({ promoStartSec: Math.min(59, Math.max(0, Number(e.target.value) || 0)) })}
                className="min-h-[40px] px-3 rounded-[8px] border border-[#E3E3E3] text-[14px] tabular-nums"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor="promo-cta-text" className="text-[12px] font-medium text-[#565656]">Texto del botón de la promo</label>
              <input
                id="promo-cta-text"
                value={livePrefs.promoCtaText ?? ""}
                maxLength={16}
                onChange={(e) => updatePref({ promoCtaText: e.target.value })}
                placeholder="Ver >"
                className="min-h-[40px] px-3 rounded-[8px] border border-[#E3E3E3] text-[14px]"
              />
            </div>
            <CtaUrlField
              id="promo-cta-url"
              label="Enlace del botón de la promo (https://... o #carrito)"
              value={livePrefs.promoCtaUrl ?? ""}
              onChange={(raw) => updatePref({ promoCtaUrl: raw })}
              helper="Vacío: el botón abre la elección de talla del producto."
            />
          </div>
        </div>
      </div>

      {/* Banners programables */}
      <div className={settingsTab === "banners" ? "bg-white border border-[#E3E3E3] rounded-[12px] p-5 flex flex-col gap-4" : "hidden"}>
        <div>
          <h2 className="text-[16px] font-semibold">Banners programables</h2>
          <p className="text-[13px] text-[#565656]">Elige banner de texto o imagen PNG, personaliza su botón CTA, enlace y si se puede cerrar.</p>
        </div>
        <form onSubmit={handleAddBanner} className="grid sm:grid-cols-2 gap-3">
          <div className="sm:col-span-2 flex items-center gap-2">
            <div className="inline-flex p-1 rounded-[8px] bg-[#EBEBEB] text-[12.5px]">
              <button
                type="button"
                onClick={() => setBannerKind("text")}
                className={`px-3 py-1.5 rounded-[6px] font-medium ${bannerKind === "text" ? "bg-white text-[#141414] shadow-sm" : "text-[#565656]"}`}
              >
                Banner de texto
              </button>
              <button
                type="button"
                onClick={() => setBannerKind("image")}
                className={`px-3 py-1.5 rounded-[6px] font-medium ${bannerKind === "image" ? "bg-white text-[#141414] shadow-sm" : "text-[#565656]"}`}
              >
                Banner de imagen (PNG)
              </button>
            </div>
          </div>
          {bannerKind === "text" ? (
            <div className="sm:col-span-2 flex flex-col gap-1">
              <label className="text-[12px] font-medium text-[#565656]">Texto o título del banner</label>
              <input
                value={bannerTitle}
                onChange={(e) => setBannerTitle(e.target.value)}
                placeholder="Ej. 10% OFF con LIVE10"
                className="min-h-[40px] px-3 rounded-[8px] border border-[#E3E3E3] text-[14px]"
              />
            </div>
          ) : (
            <>
              <div className="flex flex-col gap-1">
                <label className="text-[12px] font-medium text-[#565656]">Imagen del banner (PNG recomendado)</label>
                <label className="inline-flex items-center justify-center min-h-[40px] px-3 rounded-[8px] border border-[#141414] bg-[#F6F6F6] text-[13px] font-medium cursor-pointer hover:bg-[#EBEBEB]">
                  {bannerImage ? "Cambiar imagen PNG" : "Subir banner PNG"}
                  <input
                    type="file"
                    accept="image/png"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      const r = new FileReader();
                      r.onload = () => setBannerImage(String(r.result || ""));
                      r.readAsDataURL(f);
                    }}
                  />
                </label>
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[12px] font-medium text-[#565656]">Texto alternativo / descripción (opcional)</label>
                <input
                  value={bannerTitle}
                  onChange={(e) => setBannerTitle(e.target.value)}
                  placeholder="Ej. Promo fin de semana"
                  className="min-h-[40px] px-3 rounded-[8px] border border-[#E3E3E3] text-[14px]"
                />
              </div>
              {bannerImage && (
                <div className="sm:col-span-2 flex items-center gap-3 p-2 rounded-[8px] border border-[#E3E3E3] bg-[#F6F6F6]">
                  <img src={bannerImage} alt="Vista previa PNG" className="h-10 w-auto object-contain rounded-[4px]" />
                  <span className="text-[12px] text-[#565656]">Vista previa PNG cargada</span>
                  <button type="button" onClick={() => setBannerImage("")} className="ml-auto text-[12px] underline text-[#565656] hover:text-[#141414]">
                    Quitar
                  </button>
                </div>
              )}
            </>
          )}
          <div className="flex flex-col gap-1">
            <label className="text-[12px] font-medium text-[#565656]">Ancho (ej. 100% o 320px)</label>
            <input value={bannerWidth} onChange={(e) => setBannerWidth(e.target.value)} className="min-h-[40px] px-3 rounded-[8px] border border-[#E3E3E3] text-[14px]" />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[12px] font-medium text-[#565656]">Alto (px)</label>
            <input type="number" min="32" max="240" value={bannerHeight} onChange={(e) => setBannerHeight(e.target.value)} className="min-h-[40px] px-3 rounded-[8px] border border-[#E3E3E3] text-[14px] tabular-nums" />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[12px] font-medium text-[#565656]">Minuto en que aparece</label>
            <input type="number" min="0" step="0.5" value={bannerStartMin} onChange={(e) => setBannerStartMin(e.target.value)} className="min-h-[40px] px-3 rounded-[8px] border border-[#E3E3E3] text-[14px] tabular-nums" />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[12px] font-medium text-[#565656]">Duración visible (segundos)</label>
            <input type="number" min="3" max="300" value={bannerDuration} onChange={(e) => setBannerDuration(e.target.value)} className="min-h-[40px] px-3 rounded-[8px] border border-[#E3E3E3] text-[14px] tabular-nums" />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[12px] font-medium text-[#565656]">Texto del botón (CTA)</label>
            <input value={bannerCtaText} onChange={(e) => setBannerCtaText(e.target.value)} placeholder="Ej. Ver oferta" className="min-h-[40px] px-3 rounded-[8px] border border-[#E3E3E3] text-[14px]" />
          </div>
          <CtaUrlField
            id="banner-cta-url"
            label="Enlace del botón (https://... o #carrito)"
            value={bannerCtaUrl}
            onChange={(raw) => {
              setBannerCtaUrl(raw);
              setBannerFormError("");
            }}
            helper="Vacío: el botón abre el carrito."
          />
          <label className="sm:col-span-2 inline-flex items-center justify-between gap-3 cursor-pointer min-h-[38px] px-3 rounded-[8px] border border-[#E3E3E3] bg-[#F6F6F6]">
            <span className="text-[13px] font-medium text-[#141414]">Permitir que el usuario cierre el banner (×)</span>
            <Switch checked={bannerDismissible} onChange={setBannerDismissible} label="Permitir cerrar banner" />
          </label>
          {bannerFormError && (
            <p role="alert" className="sm:col-span-2 rounded-[8px] border border-[#141414] bg-[#F6F6F6] px-3 py-2 text-[12.5px] text-[#141414]">
              {bannerFormError}
            </p>
          )}
          <div className="sm:col-span-2 flex justify-end">
            <button type="submit" className="min-h-[42px] px-4 rounded-[8px] bg-[#141414] text-white text-[13px] font-medium">
              Agregar banner
            </button>
          </div>
        </form>

        {/* Configuración del Pop-up Promo QR */}
        <div className="border-t border-[#E3E3E3] pt-4 flex flex-col gap-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-[15px] font-semibold">Pop-up Promo QR</h3>
              <p className="text-[12.5px] text-[#565656]">Activa el pop-up con oferta y QR real, define su tiempo, posición y si el comprador puede cerrarlo.</p>
            </div>
            <Switch checked={Boolean(promoQrCfg.enabled)} onChange={(v) => updatePromoQrCfg({ enabled: v })} label="Activar Pop-up Promo QR" />
          </div>
          <div className="grid sm:grid-cols-3 gap-3">
            <div className="flex flex-col gap-1">
              <label className="text-[12px] font-medium text-[#565656]">Minuto en que aparece</label>
              <input
                type="number"
                min="0"
                step="0.5"
                value={promoQrCfg.startMin ?? "0"}
                onChange={(e) => updatePromoQrCfg({ startMin: e.target.value })}
                className="min-h-[40px] px-3 rounded-[8px] border border-[#E3E3E3] text-[14px] tabular-nums"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-[12px] font-medium text-[#565656]">Duración visible (seg)</label>
              <input
                type="number"
                min="5"
                value={promoQrCfg.durationSec ?? "20"}
                onChange={(e) => updatePromoQrCfg({ durationSec: e.target.value })}
                className="min-h-[40px] px-3 rounded-[8px] border border-[#E3E3E3] text-[14px] tabular-nums"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-[12px] font-medium text-[#565656]">Lugar en pantalla</label>
              <select
                value={promoQrCfg.position ?? "bottom-right"}
                onChange={(e) => updatePromoQrCfg({ position: e.target.value })}
                className="min-h-[40px] px-3 rounded-[8px] border border-[#E3E3E3] bg-white text-[13.5px]"
              >
                <option value="bottom-right">Inferior derecha</option>
                <option value="bottom-left">Inferior izquierda</option>
                <option value="top-right">Superior derecha</option>
                <option value="top-left">Superior izquierda</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <label className="flex flex-col gap-1">
              <span className="text-[12px] font-medium text-[#565656]">Color de fondo</span>
              <input
                type="color"
                value={promoQrCfg.bgColor ?? "#141414"}
                onChange={(e) => updatePromoQrCfg({ bgColor: e.target.value })}
                className="w-full h-10 rounded-[8px] border border-[#E3E3E3] cursor-pointer bg-white p-1"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[12px] font-medium text-[#565656]">Color de letras</span>
              <input
                type="color"
                value={promoQrCfg.textColor ?? "#FFFFFF"}
                onChange={(e) => updatePromoQrCfg({ textColor: e.target.value })}
                className="w-full h-10 rounded-[8px] border border-[#E3E3E3] cursor-pointer bg-white p-1"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[12px] font-medium text-[#565656]">Color del QR</span>
              <input
                type="color"
                value={promoQrCfg.qrColor ?? "#141414"}
                onChange={(e) => updatePromoQrCfg({ qrColor: e.target.value })}
                className="w-full h-10 rounded-[8px] border border-[#E3E3E3] cursor-pointer bg-white p-1"
              />
            </label>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {promoQrCfg.customImage && (
              <img
                src={promoQrCfg.customImage}
                alt="Imagen del Pop-up Promo QR"
                className="w-12 h-12 rounded-[8px] object-cover border border-[#E3E3E3] bg-white"
              />
            )}
            <label className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3.5 rounded-[8px] border border-[#E3E3E3] bg-white text-[13px] font-medium cursor-pointer hover:bg-[#EBEBEB]">
              <Upload className="w-4 h-4" /> {promoQrCfg.customImage ? "Cambiar imagen (JPG o PNG)" : "Subir imagen (JPG o PNG)"}
              <input
                type="file"
                accept=".jpg,.jpeg,.png,image/jpeg,image/png"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const reader = new FileReader();
                  reader.onload = () => updatePromoQrCfg({ customImage: String(reader.result || "") });
                  reader.readAsDataURL(file);
                }}
              />
            </label>
            {promoQrCfg.customImage && (
              <button
                type="button"
                onClick={() => updatePromoQrCfg({ customImage: "" })}
                className="text-[12px] text-[#565656] underline"
              >
                Quitar imagen
              </button>
            )}
          </div>
          <div className="grid sm:grid-cols-[1fr_auto] gap-3 items-center p-3 rounded-[8px] border border-[#E3E3E3] bg-[#F6F6F6]">
            <div className="flex flex-col gap-2">
              <CtaUrlField
                id="promo-qr-url"
                label="Enlace del código QR (https://...)"
                value={promoQrCfg.url ?? ""}
                onChange={(raw) => updatePromoQrCfg({ url: raw })}
                placeholder="https://mitienda.live/v/coleccion-esenciales"
                helper="Lo abre el comprador al tocar el QR en la sala. Vacío: lleva a la sala."
              />
              <div className="flex flex-wrap items-center gap-2">
                <input
                  value={promoQrCfg.qrLabel ?? "ESCANEA"}
                  onChange={(e) => updatePromoQrCfg({ qrLabel: e.target.value })}
                  placeholder="Texto debajo del QR"
                  className="min-h-[36px] px-3 rounded-[8px] border border-[#E3E3E3] bg-white text-[12.5px] flex-1 min-w-[140px]"
                />
                {promoQrPreview && (
                  <a
                    href={promoQrPreview}
                    download="promo-qr.png"
                    className="inline-flex items-center justify-center min-h-[36px] px-3 rounded-[8px] border border-[#141414] bg-white text-[12.5px] font-medium text-[#141414] hover:bg-[#EBEBEB]"
                  >
                    Descargar QR (PNG)
                  </a>
                )}
              </div>
            </div>
            <div className="bg-white border border-[#E3E3E3] rounded-[8px] p-2 flex flex-col items-center justify-center w-[92px] mx-auto sm:mx-0">
              {promoQrPreview ? (
                <img src={promoQrPreview} alt="Vista previa del código QR" className="w-[72px] h-[72px] object-contain" />
              ) : (
                <div className="w-[72px] h-[72px] bg-[#EBEBEB] rounded" />
              )}
              <span className="text-[9px] font-bold mt-1 truncate max-w-full">{promoQrCfg.qrLabel || "ESCANEA"}</span>
            </div>
          </div>
          <div className="inline-flex items-center justify-between gap-3 min-h-[40px] px-3 rounded-[8px] border border-[#E3E3E3] bg-[#F6F6F6]">
            <span className="text-[13px] font-medium text-[#141414]">Permitir que el usuario cierre el Pop-up QR (×)</span>
            <Switch
              checked={promoQrCfg.dismissible !== false}
              onChange={(v) => updatePromoQrCfg({ dismissible: v })}
              label="Permitir cerrar pop-up QR"
            />
          </div>

          {/* Simulador en vivo del Pop-up Promo QR */}
          <div className="rounded-[12px] border border-[#E3E3E3] bg-[#F6F6F6] p-4 flex flex-col items-center gap-2">
            <span className="text-[11px] font-medium text-[#565656] uppercase tracking-wide">
              Vista previa en vivo del Pop-up Promo QR ({promoQrCfg.position === "bottom-left" ? "Inferior izquierda" : promoQrCfg.position === "top-right" ? "Superior derecha" : promoQrCfg.position === "top-left" ? "Superior izquierda" : "Inferior derecha"})
            </span>
            <div
              className="relative w-[220px] rounded-[14px] border border-white/25 p-3 shadow-xl"
              style={{ backgroundColor: promoQrCfg.bgColor || "#141414", color: promoQrCfg.textColor || "#FFFFFF" }}
            >
              {promoQrCfg.dismissible !== false && (
                <span
                  aria-hidden="true"
                  className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-white text-[#141414] text-[13px] font-bold flex items-center justify-center shadow"
                >
                  ×
                </span>
              )}
              <p
                className="text-[10px] font-semibold tracking-wider uppercase text-center rounded-full px-2.5 py-0.5 truncate"
                style={{ backgroundColor: promoQrCfg.textColor || "#FFFFFF", color: promoQrCfg.bgColor || "#141414" }}
              >
                {promoQrCfg.badge || "OFERTA ESPECIAL"}
              </p>
              <p className="text-[26px] font-extrabold leading-tight text-center mt-1.5 tabular-nums truncate">
                {promoQrCfg.title || "20% OFF"}
              </p>
              <p className="text-[12px] opacity-85 text-center truncate">{promoQrCfg.subtitle || "Tiempo limitado"}</p>
              <div className="mt-2.5 grid grid-cols-2 gap-2 items-center">
                <div className="w-full aspect-square rounded-[8px] overflow-hidden bg-white">
                  <img
                    src={promoQrCfg.customImage || "/images/product-basic.png"}
                    alt="Producto promo"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="bg-white rounded-[8px] p-1.5 flex flex-col items-center justify-center">
                  {promoQrPreview ? (
                    <img src={promoQrPreview} alt="Código QR real" className="w-full aspect-square object-contain" />
                  ) : (
                    <div className="w-full aspect-square bg-[#EBEBEB] rounded" />
                  )}
                  <span
                    className="text-[8px] font-bold leading-none mt-1 px-1.5 py-[2px] rounded text-white truncate max-w-full"
                    style={{ backgroundColor: promoQrCfg.bgColor || "#141414" }}
                  >
                    {promoQrCfg.qrLabel || "ESCANEA"}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Colores de la tarjeta de producto del carrusel */}
        <div className="border-t border-[#E3E3E3] pt-4 flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-[15px] font-semibold">Estilo de banners de producto (carrusel)</h3>
              <p className="text-[12.5px] text-[#565656]">Personaliza el fondo y las letras de las tarjetas que aparecen sobre el video.</p>
            </div>
            <button
              type="button"
              onClick={() => updateCardStyle({ bgColor: "#FFFFFF", textColor: "#141414", ctaBg: "#141414", ctaTextColor: "#FFFFFF", ctaLabel: "Comprar", ctaRadius: "8px" })}
              className="min-h-[34px] px-3 rounded-[8px] border border-[#E3E3E3] bg-white text-[12px] font-medium hover:bg-[#EBEBEB]"
            >
              Restablecer por defecto
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <label className="flex flex-col gap-1">
              <span className="text-[12px] font-medium text-[#565656]">Fondo de tarjeta</span>
              <input
                type="color"
                value={cardStyle.bgColor}
                onChange={(e) => updateCardStyle({ bgColor: e.target.value })}
                className="w-full h-10 rounded-[8px] border border-[#E3E3E3] cursor-pointer bg-white p-1"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[12px] font-medium text-[#565656]">Letras de tarjeta</span>
              <input
                type="color"
                value={cardStyle.textColor}
                onChange={(e) => updateCardStyle({ textColor: e.target.value })}
                className="w-full h-10 rounded-[8px] border border-[#E3E3E3] cursor-pointer bg-white p-1"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[12px] font-medium text-[#565656]">Color del CTA</span>
              <input
                type="color"
                value={cardStyle.ctaBg || "#141414"}
                onChange={(e) => updateCardStyle({ ctaBg: e.target.value })}
                className="w-full h-10 rounded-[8px] border border-[#E3E3E3] cursor-pointer bg-white p-1"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[12px] font-medium text-[#565656]">Letra del CTA</span>
              <input
                type="color"
                value={cardStyle.ctaTextColor || "#FFFFFF"}
                onChange={(e) => updateCardStyle({ ctaTextColor: e.target.value })}
                className="w-full h-10 rounded-[8px] border border-[#E3E3E3] cursor-pointer bg-white p-1"
              />
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
            <label className="flex flex-col gap-1">
              <span className="text-[12px] font-medium text-[#565656]">Texto del botón (CTA)</span>
              <input
                value={cardStyle.ctaLabel ?? "Comprar"}
                onChange={(e) => updateCardStyle({ ctaLabel: e.target.value })}
                placeholder="Comprar"
                className="min-h-[38px] px-3 rounded-[8px] border border-[#E3E3E3] bg-white text-[13px]"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[12px] font-medium text-[#565656]">Estilo del botón</span>
              <select
                value={cardStyle.ctaRadius ?? "8px"}
                onChange={(e) => updateCardStyle({ ctaRadius: e.target.value })}
                className="min-h-[38px] px-3 rounded-[8px] border border-[#E3E3E3] bg-white text-[13px]"
              >
                <option value="2px">Cuadrado</option>
                <option value="8px">Redondeado</option>
                <option value="9999px">Píldora (muy redondeado)</option>
              </select>
            </label>
            <div
              className="rounded-[10px] border border-[#E3E3E3] px-3 py-2 flex items-center justify-between gap-2"
              style={{ backgroundColor: cardStyle.bgColor, color: cardStyle.textColor }}
            >
              <div className="min-w-0">
                <p className="text-[12px] font-semibold truncate">Camiseta Premium</p>
                <p className="text-[11px] opacity-80 tabular-nums">$99.900</p>
              </div>
              <span
                className="px-2.5 py-1 text-[10.5px] font-medium shrink-0"
                style={{
                  backgroundColor: cardStyle.ctaBg || "#141414",
                  color: cardStyle.ctaTextColor || "#FFFFFF",
                  borderRadius: cardStyle.ctaRadius || "8px",
                }}
              >
                {cardStyle.ctaLabel || "Comprar"}
              </span>
            </div>
          </div>
        </div>

        {banners.length > 0 && (
          <div className="divide-y divide-[#E3E3E3] border-t border-[#E3E3E3] pt-2">
            {banners.map((b) => (
              <div key={b.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-[13px]">
                <div className="flex items-center gap-3 min-w-0">
                  {b.image && <img src={b.image} alt={b.title} className="w-12 h-8 rounded-[6px] object-cover border border-[#E3E3E3]" />}
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="font-semibold">{b.title}</p>
                      <span className="px-2 py-0.5 rounded-full bg-[#EBEBEB] text-[10.5px] font-medium">
                        {b.kind === "image" ? "PNG" : "Texto"}
                      </span>
                      {b.ctaText && (
                        <span className="px-2 py-0.5 rounded-full bg-[#141414] text-white text-[10.5px] font-medium">
                          CTA: {b.ctaText}
                        </span>
                      )}
                      {b.ctaUrl && (
                        <span className="px-2 py-0.5 rounded-full bg-[#EBEBEB] text-[10.5px] font-medium max-w-[240px] truncate" title={b.ctaUrl}>
                          → {b.ctaUrl}
                        </span>
                      )}
                    </div>
                    <p className="text-[#565656] tabular-nums">
                      {b.width} × {b.height}px · Sale en el minuto {(b.startSec / 60).toFixed(1)} · Dura {b.durationSec}s · {b.dismissible === false ? "Fijo" : "Cerrable (×)"}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setEditingBannerId(editingBannerId === b.id ? null : b.id)}
                    aria-expanded={editingBannerId === b.id}
                    className="inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-[8px] border border-[#E3E3E3] bg-white text-[12px] font-medium hover:bg-[#EBEBEB]"
                  >
                    <Pencil className="w-3.5 h-3.5" /> {editingBannerId === b.id ? "Cerrar" : "Editar botón"}
                  </button>
                  <button
                    type="button"
                    onClick={() => saveBanners(banners.filter((x) => x.id !== b.id))}
                    aria-label="Eliminar banner"
                    className="w-[36px] h-[36px] rounded-[8px] border border-[#E3E3E3] inline-flex items-center justify-center hover:bg-[#EBEBEB]"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
                {editingBannerId === b.id && (
                  <div className="w-full grid sm:grid-cols-2 gap-3 pt-2">
                    <div className="flex flex-col gap-1">
                      <label htmlFor={`banner-${b.id}-cta`} className="text-[12px] font-medium text-[#565656]">Texto del botón (CTA)</label>
                      <input
                        id={`banner-${b.id}-cta`}
                        value={b.ctaText ?? ""}
                        maxLength={24}
                        onChange={(e) => saveBanners(banners.map((x) => (x.id === b.id ? { ...x, ctaText: e.target.value || undefined } : x)))}
                        placeholder="Ej. Ver oferta"
                        className="min-h-[40px] px-3 rounded-[8px] border border-[#E3E3E3] text-[14px]"
                      />
                    </div>
                    <CtaUrlField
                      id={`banner-${b.id}-url`}
                      label="Enlace del botón (https://... o #carrito)"
                      value={b.ctaUrl ?? ""}
                      onChange={(raw) => saveBanners(banners.map((x) => (x.id === b.id ? { ...x, ctaUrl: raw || undefined } : x)))}
                      helper="Vacío: el botón abre el carrito."
                    />
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Pagos (activación individual + credenciales desplegables) */}
      <div className={settingsTab === "pagos" ? "bg-white border border-[#E3E3E3] rounded-[12px] p-5 flex flex-col gap-4" : "hidden"}>
        {/* Selector de flujo de cierre de pedido (3 opciones) */}
        <div className="flex flex-col gap-2.5 pb-4 border-b border-[#E3E3E3]">
          <div>
            <h2 className="text-[16px] font-semibold">Flujo de cierre de pedido</h2>
            <p className="text-[13px] text-[#565656]">Elige cómo se cierra cada compra. El comprador lo ve en el paso 3 del checkout.</p>
          </div>
          <div className="grid sm:grid-cols-3 gap-2.5">
            {([
              { id: "bold", title: "Integración con Bold", desc: "Pago en línea (Sandbox) con los métodos que actives abajo." },
              { id: "whatsapp", title: "Resumen por WhatsApp", desc: "Abre WhatsApp con el resumen del pedido, productos y total, para cerrar la venta ahí." },
              { id: "lety", title: "Conectar con Lety.ai", desc: "Lleva al comprador al asistente de Lety para cierre y seguimiento." },
            ] as const).map((opt) => {
              const active = checkoutFlow === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => selectCheckoutFlow(opt.id)}
                  className={`p-3 rounded-[10px] border text-left transition-colors ${
                    active
                      ? "border-[#141414] bg-[#141414] text-white"
                      : "border-[#E3E3E3] bg-[#F6F6F6] text-[#141414] hover:bg-[#EBEBEB]"
                  }`}
                >
                  <p className="text-[13px] font-semibold">{opt.title}</p>
                  <p className={`text-[11.5px] mt-1 leading-snug ${active ? "text-white/80" : "text-[#565656]"}`}>{opt.desc}</p>
                </button>
              );
            })}
          </div>
          {checkoutFlow === "whatsapp" && (
            <p className="text-[12.5px] text-[#565656]">
              Usa el número de WhatsApp de <strong className="text-[#141414]">Configuración → General</strong>
              {extraSettings.whatsapp ? `: ${extraSettings.whatsapp}.` : ". Aún no lo has escrito."}
            </p>
          )}
          {checkoutFlow === "lety" && (
            <CtaUrlField
              id="lety-url"
              label="Enlace del asistente de Lety.ai (https://...)"
              value={letyUrl}
              onChange={updateLetyUrl}
              placeholder="https://lety.ai/tu-asistente"
              helper="El comprador lo abre desde el paso 3, con la referencia del pedido al final."
            />
          )}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-[16px] font-semibold">Métodos de pago</h2>
            <p className="text-[13px] text-[#565656]">
              Activa los métodos que verá el comprador en el paso 3 y, si quieres, escribe una instrucción para cada uno.
              {checkoutFlow !== "bold" ? " Con el flujo de cierre elegido arriba, el comprador no elige método en línea." : ""}
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-[#EBEBEB] text-[11px] font-medium text-[#565656]">Modo demo · los cobros reales llegan con el Módulo 13</span>
        </div>
        <div className="divide-y divide-[#E3E3E3] border border-[#E3E3E3] rounded-[10px]">
          {PAYMENT_METHODS.map((m) => (
            <div key={m.id} className="p-3.5 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-3">
                <label className="inline-flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(payments.enabled[m.id])}
                    onChange={(e) => updatePayments({ enabled: { ...payments.enabled, [m.id]: e.target.checked } })}
                    className="w-4 h-4 accent-[#141414]"
                  />
                  <span className="text-[14px] font-medium">{m.label}</span>
                </label>
                <button
                  type="button"
                  aria-expanded={openMethod === m.id}
                  onClick={() => setOpenMethod(openMethod === m.id ? null : m.id)}
                  className="text-[12px] font-medium underline text-[#565656] hover:text-[#141414]"
                >
                  {openMethod === m.id ? "Ocultar detalles" : "Detalles"}
                </button>
              </div>
              {openMethod === m.id && (
                <div className="flex flex-col gap-2.5 pt-2 border-t border-[#E3E3E3]">
                  <div className="flex flex-col gap-1">
                    <label htmlFor={`pay-${m.id}-note`} className="text-[12px] font-medium text-[#565656]">
                      Instrucciones para el comprador (opcional)
                    </label>
                    <input
                      id={`pay-${m.id}-note`}
                      value={payments.instructions[m.id] ?? ""}
                      maxLength={200}
                      onChange={(e) => updatePayments({ instructions: { ...payments.instructions, [m.id]: e.target.value } })}
                      placeholder="Ej. Envía el comprobante por WhatsApp"
                      className="min-h-[38px] px-3 rounded-[8px] border border-[#E3E3E3] text-[13px]"
                    />
                  </div>
                  <p className="text-[12px] text-[#565656]">
                    Las claves de este método se guardarán cifradas en el servidor (Módulo 13). Por seguridad no se escriben ni se guardan en este navegador.
                  </p>
                </div>
              )}
            </div>
          ))}
        </div>
        {checkoutFlow === "bold" && enabledPaymentCount === 0 && (
          <p role="alert" className="rounded-[8px] border border-[#141414] bg-[#F6F6F6] px-3 py-2 text-[12.5px] text-[#141414]">
            No hay métodos activos: el comprador solo verá Bold Sandbox (prueba). Activa al menos uno.
          </p>
        )}
      </div>

      {/* Envíos y entregas */}
      <div className={settingsTab === "envios" ? "bg-white border border-[#E3E3E3] rounded-[12px] p-5 flex flex-col gap-4" : "hidden"}>
        <h2 className="text-[16px] font-semibold">Envíos y entregas</h2>
        <div className="grid sm:grid-cols-2 gap-3 text-[13px]">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={livePrefs.allowHomeDelivery ?? true}
              onChange={(e) => updatePref({ allowHomeDelivery: e.target.checked })}
              className="w-4 h-4 accent-[#141414]"
            />
            Envío a domicilio
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={livePrefs.allowStorePickup ?? true}
              onChange={(e) => updatePref({ allowStorePickup: e.target.checked })}
              className="w-4 h-4 accent-[#141414]"
            />
            Recogida en tienda
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={livePrefs.digitalDelivery ?? false}
              onChange={(e) => updatePref({ digitalDelivery: e.target.checked })}
              className="w-4 h-4 accent-[#141414]"
            />
            Entrega de productos digitales (por correo)
          </label>
        </div>
        <div className="grid sm:grid-cols-2 gap-3">
          <div className="flex flex-col gap-1">
            <label htmlFor="ship-coverage" className="text-[12px] font-medium text-[#565656]">Cobertura</label>
            <input id="ship-coverage" value={livePrefs.shippingCoverage ?? ""} onChange={(e) => updatePref({ shippingCoverage: e.target.value })} placeholder="Ej. Toda Colombia" className="min-h-[40px] px-3 rounded-[8px] border border-[#E3E3E3] text-[13px]" />
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="ship-base" className="text-[12px] font-medium text-[#565656]">Tarifa base de envío (COP)</label>
            <input id="ship-base" type="number" min="0" value={livePrefs.shippingBaseCOP ?? ""} onChange={(e) => updatePref({ shippingBaseCOP: e.target.value === "" ? "" : Math.max(0, Number(e.target.value) || 0) })} placeholder="Ej. 12000" className="min-h-[40px] px-3 rounded-[8px] border border-[#E3E3E3] text-[13px] tabular-nums" />
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="ship-free" className="text-[12px] font-medium text-[#565656]">Envío gratis desde (COP)</label>
            <input id="ship-free" type="number" min="0" value={livePrefs.freeShippingFromCOP ?? ""} onChange={(e) => updatePref({ freeShippingFromCOP: e.target.value === "" ? "" : Math.max(0, Number(e.target.value) || 0) })} placeholder="Ej. 150000 (vacío: nunca es gratis)" className="min-h-[40px] px-3 rounded-[8px] border border-[#E3E3E3] text-[13px] tabular-nums" />
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="ship-eta" className="text-[12px] font-medium text-[#565656]">Tiempo estimado</label>
            <input id="ship-eta" value={livePrefs.shippingEta ?? ""} onChange={(e) => updatePref({ shippingEta: e.target.value })} placeholder="Ej. 2 a 4 días hábiles" className="min-h-[40px] px-3 rounded-[8px] border border-[#E3E3E3] text-[13px]" />
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="ship-pickup" className="text-[12px] font-medium text-[#565656]">Horarios de recogida</label>
            <input id="ship-pickup" value={livePrefs.pickupHours ?? ""} onChange={(e) => updatePref({ pickupHours: e.target.value })} placeholder="Ej. Lun–Sáb 9 a.m.–6 p.m." className="min-h-[40px] px-3 rounded-[8px] border border-[#E3E3E3] text-[13px]" />
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="ship-carriers" className="text-[12px] font-medium text-[#565656]">Transportadoras</label>
            <input id="ship-carriers" value={livePrefs.shippingCarriers ?? ""} onChange={(e) => updatePref({ shippingCarriers: e.target.value })} placeholder="Ej. Coordinadora, Servientrega" className="min-h-[40px] px-3 rounded-[8px] border border-[#E3E3E3] text-[13px]" />
          </div>
        </div>
        <p className="text-[12px] text-[#565656]">
          El comprador ve la cobertura, el tiempo estimado y los horarios en el paso 2. La tarifa se suma al total solo con envío a domicilio; recoger en tienda es gratis.
        </p>
      </div>

      {/* Dominio y subdominio personalizado */}
      <div className={settingsTab === "dominio" ? "bg-white border border-[#E3E3E3] rounded-[12px] p-5 flex flex-col gap-5" : "hidden"}>
        <div>
          <h2 className="text-[16px] font-semibold">Dominio y subdominio personalizado</h2>
          <p className="text-[13px] text-[#565656]">Usa un subdominio gratuito o conecta tu propio dominio para tus transmisiones.</p>
        </div>

        {/* Subdominio gratuito */}
        <div className="p-4 rounded-[10px] border border-[#E3E3E3] bg-[#F6F6F6] flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[14px] font-semibold">1. Subdominio gratuito</p>
            <span className="px-2 py-0.5 rounded-full bg-white border border-[#E3E3E3] text-[11px] font-medium">Activo en demo</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center flex-1 min-w-[220px] rounded-[8px] border border-[#E3E3E3] bg-white overflow-hidden">
              <input
                value={extraSettings.subdomain ?? "mitienda"}
                onChange={(e) =>
                  updateExtra({
                    subdomain: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""),
                  })
                }
                placeholder="tutienda"
                className="flex-1 min-h-[40px] px-3 text-[14px] focus:outline-none"
              />
              <span className="px-3 text-[13px] text-[#565656] bg-[#F6F6F6] border-l border-[#E3E3E3] min-h-[40px] inline-flex items-center">
                .mitienda.live
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                const sub = extraSettings.subdomain || "mitienda";
                navigator.clipboard?.writeText(`https://${sub}.mitienda.live`);
              }}
              className="min-h-[40px] px-3.5 rounded-[8px] border border-[#141414] bg-white text-[13px] font-medium hover:bg-[#EBEBEB]"
            >
              Copiar enlace
            </button>
          </div>
          <p className="text-[12px] text-[#565656]">
            Dirección pública: <strong className="text-[#141414]">https://{extraSettings.subdomain || "mitienda"}.mitienda.live</strong>
          </p>
        </div>

        {/* Dominio propio con guía DNS */}
        <div className="p-4 rounded-[10px] border border-[#E3E3E3] bg-white flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[14px] font-semibold">2. Conectar dominio propio</p>
            <span className="px-2 py-0.5 rounded-full bg-[#EBEBEB] text-[11px] font-medium">
              {dnsStatus === "demo" ? "Simulado · Pendiente backend" : "Pendiente de verificación"}
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            <input
              value={extraSettings.customDomain}
              onChange={(e) => {
                updateExtra({ customDomain: e.target.value.trim() });
                setDnsStatus("idle");
              }}
              placeholder="ej. live.tudominio.com"
              className="flex-1 min-w-[220px] min-h-[42px] px-3 rounded-[8px] border border-[#E3E3E3] text-[14px]"
            />
            <button
              type="button"
              onClick={() => {
                setDnsStatus("checking");
                setTimeout(() => setDnsStatus("demo"), 600);
              }}
              className="min-h-[42px] px-4 rounded-[8px] bg-[#141414] text-white text-[13px] font-medium hover:opacity-90"
            >
              {dnsStatus === "checking" ? "Verificando..." : "Verificar conexión DNS"}
            </button>
          </div>

          <div className="rounded-[8px] border border-[#E3E3E3] overflow-hidden text-[12.5px]">
            <div className="grid grid-cols-[0.6fr_0.9fr_1.4fr_0.7fr] gap-2 px-3 py-2 bg-[#F6F6F6] border-b border-[#E3E3E3] font-medium text-[#565656]">
              <span>Tipo</span>
              <span>Nombre / Host</span>
              <span>Valor / Destino</span>
              <span>SSL</span>
            </div>
            <div className="grid grid-cols-[0.6fr_0.9fr_1.4fr_0.7fr] gap-2 px-3 py-2.5 items-center">
              <span className="font-semibold">CNAME</span>
              <span className="truncate font-mono text-[12px]">{extraSettings.customDomain ? extraSettings.customDomain.split(".")[0] : "live"}</span>
              <div className="flex items-center gap-2 min-w-0">
                <code className="text-[12px] truncate">live.mitienda.co</code>
                <button
                  type="button"
                  onClick={() => navigator.clipboard?.writeText("live.mitienda.co")}
                  className="text-[11px] underline text-[#565656] hover:text-[#141414] shrink-0"
                >
                  Copiar
                </button>
              </div>
              <span className="text-[#565656]">Automático</span>
            </div>
          </div>
          <p className="text-[12px] text-[#565656]">
            Crea ese registro en tu proveedor DNS (Cloudflare, GoDaddy, Hostinger, etc.). La verificación real y el certificado SSL se activarán al conectar el backend.
          </p>
        </div>
      </div>

      {/* Políticas comerciales */}
      <div className={settingsTab === "politicas" ? "bg-white border border-[#E3E3E3] rounded-[12px] p-5 flex flex-col gap-4" : "hidden"}>
        <h2 className="text-[16px] font-semibold">Políticas comerciales</h2>
        {POLICY_TITLES.map((pol, idx) => (
          <div key={pol} className="flex flex-col gap-1">
            <label htmlFor={`policy-${idx}`} className="text-[12px] font-medium text-[#565656]">{pol}</label>
            <textarea
              id={`policy-${idx}`}
              rows={3}
              value={policies[pol] ?? ""}
              onChange={(e) => updatePolicy(pol, e.target.value)}
              placeholder={`Escribe o pega tu ${pol.toLowerCase()}...`}
              className="w-full p-2.5 rounded-[8px] border border-[#E3E3E3] bg-[#F6F6F6] text-[13px]"
            />
          </div>
        ))}
        <p className="text-[12px] text-[#565656]">
          Los textos que escribas aquí los ve el comprador en la sala (botón <strong className="text-[#141414]">Políticas</strong> y enlaces del carrito). Si dejas uno vacío, no se muestra.
        </p>
      </div>

      {/* Píxeles, Mapa de calor, UTM, QR y Enlaces */}
      <div className={settingsTab === "tracking" ? "bg-white border border-[#E3E3E3] rounded-[12px] p-5 flex flex-col gap-4" : "hidden"}>
        <div>
          <h2 className="text-[16px] font-semibold">Analítica, Píxeles y Mapa de calor</h2>
          <p className="text-[13px] text-[#565656]">Los píxeles con un ID válido se cargan en la sala pública y registran la visita, agregar al carrito e iniciar el pago. Las compras de la demo no se envían, para no contaminar tus métricas reales.</p>
        </div>
        <div className="grid sm:grid-cols-2 gap-3">
          <div className="flex flex-col gap-1">
            <label className="text-[12px] font-medium text-[#565656]">Meta Pixel ID (Facebook / Instagram)</label>
            <input value={tracking.metaPixelId} onChange={(e) => updateTracking({ metaPixelId: e.target.value })} placeholder="Ej. 123456789012345" className="min-h-[40px] px-3 rounded-[8px] border border-[#E3E3E3] text-[14px]" />
            {tracking.metaPixelId && !isValidMeta(tracking.metaPixelId) && (
              <p role="alert" className="text-[11.5px] font-medium text-[#141414]">Formato no válido. Ejemplo: 123456789012345</p>
            )}
            {tracking.metaPixelId && isValidMeta(tracking.metaPixelId) && <p className="text-[11.5px] text-[#565656]">ID válido: se cargará en la sala pública.</p>}
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[12px] font-medium text-[#565656]">TikTok Pixel ID</label>
            <input value={tracking.tiktokPixelId} onChange={(e) => updateTracking({ tiktokPixelId: e.target.value })} placeholder="Ej. CXXXXXXXXXXXX" className="min-h-[40px] px-3 rounded-[8px] border border-[#E3E3E3] text-[14px]" />
            {tracking.tiktokPixelId && !isValidTiktok(tracking.tiktokPixelId) && (
              <p role="alert" className="text-[11.5px] font-medium text-[#141414]">Formato no válido. Ejemplo: CABC12DEF3GH4IJK</p>
            )}
            {tracking.tiktokPixelId && isValidTiktok(tracking.tiktokPixelId) && <p className="text-[11.5px] text-[#565656]">ID válido: se cargará en la sala pública.</p>}
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[12px] font-medium text-[#565656]">Google Analytics 4 (Measurement ID)</label>
            <input value={tracking.ga4Id} onChange={(e) => updateTracking({ ga4Id: e.target.value })} placeholder="Ej. G-XXXXXXXXXX" className="min-h-[40px] px-3 rounded-[8px] border border-[#E3E3E3] text-[14px]" />
            {tracking.ga4Id && !isValidGa4(tracking.ga4Id) && (
              <p role="alert" className="text-[11.5px] font-medium text-[#141414]">Formato no válido. Ejemplo: G-ABC123XYZ9</p>
            )}
            {tracking.ga4Id && isValidGa4(tracking.ga4Id) && <p className="text-[11.5px] text-[#565656]">ID válido: se cargará en la sala pública.</p>}
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[12px] font-medium text-[#565656]">Mapa de calor (Microsoft Clarity / Hotjar ID)</label>
            <input value={tracking.clarityId} onChange={(e) => updateTracking({ clarityId: e.target.value })} placeholder="Ej. k9abc12345" className="min-h-[40px] px-3 rounded-[8px] border border-[#E3E3E3] text-[14px]" />
            {tracking.clarityId && !isValidClarity(tracking.clarityId) && (
              <p role="alert" className="text-[11.5px] font-medium text-[#141414]">Formato no válido. Ejemplo: k9abc12345</p>
            )}
            {tracking.clarityId && isValidClarity(tracking.clarityId) && <p className="text-[11.5px] text-[#565656]">ID válido: se cargará en la sala pública.</p>}
          </div>
        </div>
      </div>

      {/* Generador UTM + Código QR + Compartir */}
      <div className={settingsTab === "tracking" ? "bg-white border border-[#E3E3E3] rounded-[12px] p-5 flex flex-col gap-4" : "hidden"}>
        <div>
          <h2 className="text-[16px] font-semibold">Enlaces UTM, Código QR y Compartir</h2>
          <p className="text-[13px] text-[#565656]">Genera enlaces rastreables y un código QR listo para tu transmisión.</p>
        </div>
        <div className="grid sm:grid-cols-3 gap-3">
          <div className="flex flex-col gap-1">
            <label className="text-[12px] font-medium text-[#565656]">utm_source</label>
            <input value={tracking.utmSource} onChange={(e) => updateTracking({ utmSource: e.target.value })} placeholder="instagram" className="min-h-[40px] px-3 rounded-[8px] border border-[#E3E3E3] text-[14px]" />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[12px] font-medium text-[#565656]">utm_medium</label>
            <input value={tracking.utmMedium} onChange={(e) => updateTracking({ utmMedium: e.target.value })} placeholder="live" className="min-h-[40px] px-3 rounded-[8px] border border-[#E3E3E3] text-[14px]" />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[12px] font-medium text-[#565656]">utm_campaign</label>
            <input value={tracking.utmCampaign} onChange={(e) => updateTracking({ utmCampaign: e.target.value })} placeholder="coleccion-esenciales" className="min-h-[40px] px-3 rounded-[8px] border border-[#E3E3E3] text-[14px]" />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-[#E3E3E3]">
          <img
            src={qrImgUrl}
            alt="Código QR de la transmisión"
            className="w-[128px] h-[128px] rounded-[8px] border border-[#E3E3E3] bg-white p-1 shrink-0"
          />
          <div className="flex-1 min-w-[220px] flex flex-col gap-2">
            <code className="block p-2.5 rounded-[8px] bg-[#F6F6F6] border border-[#E3E3E3] text-[12px] break-all">
              {fullUtmUrl}
            </code>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(fullUtmUrl);
                  setCopiedUtm(true);
                  setTimeout(() => setCopiedUtm(false), 2000);
                }}
                className="min-h-[40px] px-4 rounded-[8px] bg-[#141414] text-white text-[13px] font-medium"
              >
                {copiedUtm ? "Enlace copiado" : "Copiar enlace UTM"}
              </button>
              <a
                href={`https://wa.me/?text=${encodeURIComponent(`¡Estamos en vivo! Mira la transmisión aquí: ${fullUtmUrl}`)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center min-h-[40px] px-4 rounded-[8px] border border-[#E3E3E3] bg-white text-[13px] font-medium hover:bg-[#EBEBEB]"
              >
                Compartir por WhatsApp
              </a>
            </div>
          </div>
        </div>
      </div>

      {/* Cargar base de datos de productos e inventario (CSV) */}
      <div className={settingsTab === "avanzada" ? "bg-white border border-[#E3E3E3] rounded-[12px] p-5 flex flex-col gap-3" : "hidden"}>
        <div>
          <h2 className="text-[16px] font-semibold">Cargar base de datos (CSV)</h2>
          <p className="text-[13px] text-[#565656]">
            Importa productos con su inventario. Formato: <code>sku,nombre,categoria,precio,stock</code>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex items-center min-h-[40px] px-4 rounded-[8px] border border-[#141414] bg-white text-[13px] font-medium cursor-pointer hover:bg-[#EBEBEB]">
            Subir archivo CSV
            <input
              type="file"
              accept=".csv,.txt"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                const reader = new FileReader();
                reader.onload = () => {
                  const lines = String(reader.result || "")
                    .split(/\r?\n/)
                    .map((l) => l.trim())
                    .filter(Boolean);
                  let count = 0;
                  lines.forEach((line, idx) => {
                    if (idx === 0 && line.toLowerCase().includes("sku")) return;
                    const [sku, name, cat, priceRaw, stockRaw] = line.split(",").map((c) => c.trim());
                    if (!name) return;
                    const stockParsed = stockRaw !== undefined && stockRaw !== "" ? Number(stockRaw) : 0;
                    const stock = Number.isNaN(stockParsed) ? 0 : Math.max(0, Math.round(stockParsed));
                    addProduct({
                      sku: sku || `CSV-${idx + 1}`,
                      name,
                      category: (["Hombre", "Mujer", "Niño", "Niña", "Unisex"].includes(cat) ? cat : "Unisex") as NonNullable<Product["category"]>,
                      priceCOP: Math.max(0, Number(priceRaw) || 0),
                      description: "Importado desde base de datos CSV.",
                      image: "/images/product-basic.png",
                      variants: [{ size: "Única", stock }],
                      cueStartSec: 0,
                      cueEndSec: 30,
                    });
                    count += 1;
                  });
                  setImportStatus(`Se importaron ${count} producto(s) con su stock.`);
                };
                reader.readAsText(f);
              }}
            />
          </label>
          {importStatus && <span className="text-[13px] font-medium text-[#141414]">{importStatus}</span>}
        </div>
      </div>

      {/* Integraciones de IA, Lety.ai y MCP (Frontend) */}
      <div className={settingsTab === "integraciones" ? "bg-white border border-[#E3E3E3] rounded-[12px] p-5 flex flex-col gap-4" : "hidden"}>
        <div>
          <h2 className="text-[16px] font-semibold">Integraciones · IA, Lety.ai y MCP</h2>
          <p className="text-[13px] text-[#565656]">
            Estos campos están bloqueados hasta conectar el backend (Módulos 7 y 19). Las claves nunca se guardan en el navegador: irán cifradas en el servidor.
          </p>
        </div>
        <div className="grid sm:grid-cols-2 gap-3">
          <div className="flex flex-col gap-1">
            <label className="text-[12px] font-medium text-[#565656]">Modelo / proveedor de IA</label>
            <select disabled
              defaultValue="local"
              className="min-h-[40px] px-3 rounded-[8px] border border-[#E3E3E3] bg-white text-[14px]"
            >
              <option value="local">Plantillas locales (sin API)</option>
              <option value="openrouter">OpenRouter (multi-modelo)</option>
              <option value="openai">OpenAI (GPT)</option>
              <option value="gemini">Google Gemini</option>
              <option value="claude">Anthropic Claude</option>
              <option value="lety">Lety.ai</option>
            </select>
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[12px] font-medium text-[#565656]">API Key del proveedor</label>
            <input
              disabled
              type="password"
              placeholder="••••••••••••••••"
              className="min-h-[40px] px-3 rounded-[8px] border border-[#E3E3E3] text-[14px]"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[12px] font-medium text-[#565656]">Endpoint Lety.ai (opcional)</label>
            <input
              disabled
              type="url"
              placeholder="https://api.lety.ai/v1"
              className="min-h-[40px] px-3 rounded-[8px] border border-[#E3E3E3] text-[14px]"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[12px] font-medium text-[#565656]">Estado servidor MCP local</label>
            <div className="min-h-[40px] px-3 rounded-[8px] border border-[#E3E3E3] bg-[#F6F6F6] text-[13px] flex items-center justify-between">
              <span>stdio · 8 herramientas</span>
              <span className="px-2 py-0.5 rounded-full bg-[#EBEBEB] text-[11px] font-medium">Pendiente backend</span>
            </div>
          </div>
        </div>

        {/* Canales y catálogos externos: Shopify y MercadoLibre */}
        <div className="pt-4 mt-2 border-t border-[#E3E3E3] flex flex-col gap-3">
          <div>
            <h3 className="text-[15px] font-semibold text-[#141414]">Canales externos · Shopify y MercadoLibre</h3>
            <p className="text-[12.5px] text-[#565656]">Sincroniza catálogo, inventario y pedidos cuando activemos el backend.</p>
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <div className="p-3.5 rounded-[10px] border border-[#E3E3E3] bg-[#F6F6F6] flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[14px] font-semibold text-[#141414]">Shopify</p>
                <span className="px-2 py-0.5 rounded-full bg-white border border-[#E3E3E3] text-[11px] font-medium">Pendiente backend</span>
              </div>
              <input disabled placeholder="tutienda.myshopify.com" className="min-h-[38px] px-3 rounded-[8px] border border-[#E3E3E3] bg-white text-[13px]" />
              <input disabled type="password" placeholder="Admin API Access Token" className="min-h-[38px] px-3 rounded-[8px] border border-[#E3E3E3] bg-white text-[13px]" />
              <div className="flex flex-col gap-1.5 text-[12px] text-[#565656]">
                <label className="inline-flex items-center gap-2"><input disabled type="checkbox" defaultChecked className="w-3.5 h-3.5 accent-[#141414]" /> Sincronizar productos</label>
                <label className="inline-flex items-center gap-2"><input disabled type="checkbox" defaultChecked className="w-3.5 h-3.5 accent-[#141414]" /> Descontar inventario</label>
                <label className="inline-flex items-center gap-2"><input disabled type="checkbox" className="w-3.5 h-3.5 accent-[#141414]" /> Enviar pedidos a Shopify</label>
              </div>
            </div>
            <div className="p-3.5 rounded-[10px] border border-[#E3E3E3] bg-[#F6F6F6] flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[14px] font-semibold text-[#141414]">MercadoLibre</p>
                <span className="px-2 py-0.5 rounded-full bg-white border border-[#E3E3E3] text-[11px] font-medium">Pendiente backend</span>
              </div>
              <input disabled placeholder="Seller ID / App ID" className="min-h-[38px] px-3 rounded-[8px] border border-[#E3E3E3] bg-white text-[13px]" />
              <input disabled type="password" placeholder="Access Token / Secret" className="min-h-[38px] px-3 rounded-[8px] border border-[#E3E3E3] bg-white text-[13px]" />
              <div className="flex flex-col gap-1.5 text-[12px] text-[#565656]">
                <label className="inline-flex items-center gap-2"><input disabled type="checkbox" defaultChecked className="w-3.5 h-3.5 accent-[#141414]" /> Importar publicaciones</label>
                <label className="inline-flex items-center gap-2"><input disabled type="checkbox" defaultChecked className="w-3.5 h-3.5 accent-[#141414]" /> Sincronizar stock en tiempo real</label>
                <label className="inline-flex items-center gap-2"><input disabled type="checkbox" className="w-3.5 h-3.5 accent-[#141414]" /> Traer pedidos aprobados</label>
              </div>
            </div>
          </div>
        </div>

        {/* Conector a Composio (herramientas externas y automatizaciones) */}
        <div className="border-t border-[#E3E3E3] pt-4 flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-[15px] font-semibold text-[#141414]">Conector a Composio</h3>
              <p className="text-[12.5px] text-[#565656]">Conecta herramientas externas (Google Sheets, Gmail, WhatsApp, Notion, Slack, CRMs) para que tu agente IA y automatizaciones puedan usarlas desde el backend.</p>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-[#EBEBEB] text-[11px] font-medium text-[#565656]">Pendiente backend</span>
          </div>
          <div className="p-4 rounded-[10px] border border-[#E3E3E3] bg-[#F6F6F6] grid sm:grid-cols-2 gap-3">
            <div className="flex flex-col gap-1">
              <label className="text-[12px] font-medium text-[#565656]">Composio API Key</label>
              <input disabled type="password" placeholder="cmp_... (se guardará en backend)" className="min-h-[38px] px-3 rounded-[8px] border border-[#E3E3E3] bg-white text-[13px]" />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-[12px] font-medium text-[#565656]">Entity ID / Workspace</label>
              <input disabled placeholder="ej. mi-tienda-live" className="min-h-[38px] px-3 rounded-[8px] border border-[#E3E3E3] bg-white text-[13px]" />
            </div>
            <div className="sm:col-span-2 flex flex-wrap gap-x-4 gap-y-1.5 text-[12px] text-[#565656] pt-1">
              <label className="inline-flex items-center gap-1.5"><input disabled type="checkbox" defaultChecked className="w-3.5 h-3.5 accent-[#141414]" /> Google Sheets</label>
              <label className="inline-flex items-center gap-1.5"><input disabled type="checkbox" defaultChecked className="w-3.5 h-3.5 accent-[#141414]" /> Gmail</label>
              <label className="inline-flex items-center gap-1.5"><input disabled type="checkbox" className="w-3.5 h-3.5 accent-[#141414]" /> Notion</label>
              <label className="inline-flex items-center gap-1.5"><input disabled type="checkbox" className="w-3.5 h-3.5 accent-[#141414]" /> Slack</label>
              <label className="inline-flex items-center gap-1.5"><input disabled type="checkbox" className="w-3.5 h-3.5 accent-[#141414]" /> HubSpot / CRM</label>
            </div>
          </div>
        </div>
      </div>

      {/* Cupones */}
      <div className={settingsTab === "avanzada" ? "bg-white border border-[#E3E3E3] rounded-[12px] p-5 flex flex-col gap-4" : "hidden"}>
        <h2 className="text-[16px] font-semibold">Cupones de descuento</h2>
        <form onSubmit={handleAddCoupon} className="flex flex-wrap gap-2">
          <input
            value={newCode}
            onChange={(e) => setNewCode(e.target.value)}
            placeholder="Código (ej. VERANO20)"
            className="flex-1 min-w-[160px] min-h-[42px] px-3 rounded-[8px] border border-[#E3E3E3] text-[14px]"
          />
          <input
            type="number"
            min="1"
            max="90"
            value={newPct}
            onChange={(e) => setNewPct(e.target.value)}
            className="w-[88px] min-h-[42px] px-3 rounded-[8px] border border-[#E3E3E3] text-[14px] tabular-nums"
          />
          <button type="submit" className="min-h-[42px] px-4 rounded-[8px] bg-[#141414] text-white text-[14px] font-medium">
            Agregar
          </button>
        </form>
        <div className="flex flex-wrap gap-2">
          {Object.entries(coupons).map(([code, pct]) => (
            <span
              key={code}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#EBEBEB] text-[13px] font-medium tabular-nums"
            >
              {code} · -{pct}%
              <button
                type="button"
                onClick={() => removeCoupon(code)}
                aria-label={`Quitar cupón ${code}`}
                className="hover:opacity-60"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </span>
          ))}
        </div>
        <div className="pt-4 mt-2 border-t border-[#E3E3E3] flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[13px] font-semibold text-[#141414]">Restablecer datos de demostración</p>
            <p className="text-[12px] text-[#565656]">Vuelve el catálogo, cupones y configuración a los valores iniciales.</p>
          </div>
          <button
            type="button"
            onClick={() => {
              if (!window.confirm("¿Restaurar todos los datos de demostración a sus valores iniciales?")) return;
              resetDefaults();
              localStorage.removeItem("mi_tienda_orders_v1");
              localStorage.removeItem("mi_tienda_extra_settings_v1");
              setExtraSettings({
                legalName: "",
                taxId: "",
                whatsapp: "",
                email: "",
                customDomain: "",
                instagram: "",
                tiktok: "",
                facebook: "",
                youtube: "",
              });
            }}
            className="min-h-[38px] px-3.5 rounded-[8px] border border-[#E3E3E3] bg-white text-[13px] font-medium text-[#565656] hover:text-[#141414] hover:border-[#141414]"
          >
            Restaurar valores por defecto
          </button>
        </div>
      </div>
    </div>
  );
}
