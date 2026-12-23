import { useEffect, useState, type FormEvent } from "react";
import { Trash2, Pencil, Plus, Copy, Upload } from "lucide-react";
import { useStore } from "../data/StoreContext";
import { formatCOP } from "../data/store";
import { Switch } from "../components/Switch";

interface OfferRule {
  id: string;
  type?: "Upsell" | "Order bump" | "Bundle" | "Poscompra";
  name: string;
  desc: string;
  priceCOP: number;
  productId: string;
  bundleProductIds?: string[];
  discountPct?: number;
  compareAtCOP?: number;
  image?: string;
  active: boolean;
}

const DEFAULT_RULES: OfferRule[] = [
  { id: "upsell", name: "Upsell: Básica → Premium", desc: "Sustituye la prenda conservando talla.", priceCOP: 30000, productId: "cam-02", active: true },
  { id: "bump", name: "Order bump: Gorra Negra", desc: "Complemento discreto en Paso 1.", priceCOP: 39900, productId: "gor-01", active: true },
  { id: "bundle", name: "Bundle: Premium + Gorra", desc: "Precio especial en combo.", priceCOP: 119900, productId: "cam-02", active: true },
  { id: "post", name: "Upsell poscompra", desc: "Oferta opcional en confirmación, pago separado.", priceCOP: 39900, productId: "gor-01", active: false },
];

export function OffersPage() {
  const { products, coupons, setCoupon, removeCoupon } = useStore();
  const [newCode, setNewCode] = useState("");
  const [newPct, setNewPct] = useState("10");
  const [openRuleId, setOpenRuleId] = useState<string | null>(null);
  const [showNewForm, setShowNewForm] = useState(false);
  const [draftType, setDraftType] = useState<NonNullable<OfferRule["type"]>>("Upsell");
  const [draftName, setDraftName] = useState("");
  const [draftDesc, setDraftDesc] = useState("");
  const [draftPrice, setDraftPrice] = useState("29900");
  const [draftProductId, setDraftProductId] = useState(products[0]?.id ?? "cam-01");
  const [draftBundleIds, setDraftBundleIds] = useState<string[]>(() => products.slice(0, 3).map((p) => p.id));
  const [draftDiscountPct, setDraftDiscountPct] = useState("15");
  const [draftImage, setDraftImage] = useState("");
  const [rules, setRules] = useState<OfferRule[]>(() => {
    try {
      const saved = localStorage.getItem("mi_tienda_offers_v1");
      return saved ? JSON.parse(saved) : DEFAULT_RULES;
    } catch {
      return DEFAULT_RULES;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem("mi_tienda_offers_v1", JSON.stringify(rules));
    } catch { /* ignore */ }
  }, [rules]);

  function updateRule(id: string, patch: Partial<OfferRule>) {
    setRules((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  }

  function handleAddCoupon(e: FormEvent) {
    e.preventDefault();
    if (!newCode.trim()) return;
    setCoupon(newCode, Number(newPct) || 10);
    setNewCode("");
    setNewPct("10");
  }

  const bundleSumCOP = products
    .filter((p) => draftBundleIds.includes(p.id))
    .reduce((acc, p) => acc + p.priceCOP, 0);
  const clampedPct = Math.max(0, Math.min(90, Number(draftDiscountPct) || 0));
  const bundleFinalCOP = Math.round(bundleSumCOP * (1 - clampedPct / 100));

  return (
    <div className="flex flex-col gap-5 max-w-[820px]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[26px] leading-[32px] font-semibold tracking-[-0.02em]">Ofertas y cupones</h1>
          <p className="text-[13px] text-[#565656]">Edita o crea reglas comerciales vinculadas a tu catálogo.</p>
        </div>
        <button
          type="button"
          onClick={() => setShowNewForm((v) => !v)}
          className="inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-[8px] bg-[#141414] text-white text-[13px] font-medium hover:opacity-90"
        >
          <Plus className="w-4 h-4" /> Nueva oferta
        </button>
      </div>

      {showNewForm && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!draftName.trim()) return;
            const id = "offer-" + Date.now();
            const isBundle = draftType === "Bundle";
            setRules((prev) => [
              ...prev,
              {
                id,
                type: draftType,
                name: draftName.trim(),
                desc:
                  draftDesc.trim() ||
                  (isBundle ? `Pack de ${draftBundleIds.length} productos con -${clampedPct}%` : "Oferta personalizada."),
                priceCOP: isBundle ? bundleFinalCOP : Math.max(0, Number(draftPrice) || 0),
                productId: isBundle ? (draftBundleIds[0] ?? draftProductId) : draftProductId,
                bundleProductIds: isBundle ? draftBundleIds : undefined,
                discountPct: isBundle ? clampedPct : undefined,
                compareAtCOP: isBundle ? bundleSumCOP : undefined,
                image: draftImage || undefined,
                active: true,
              },
            ]);
            setDraftName("");
            setDraftDesc("");
            setDraftPrice("29900");
            setDraftImage("");
            setShowNewForm(false);
          }}
          className="bg-white border border-[#E3E3E3] rounded-[12px] p-4 grid sm:grid-cols-2 gap-3"
        >
          <select
            value={draftType}
            onChange={(e) => setDraftType(e.target.value as NonNullable<OfferRule["type"]>)}
            className="min-h-[40px] px-3 rounded-[8px] border border-[#E3E3E3] bg-white text-[13px]"
          >
            <option value="Upsell">Upsell (Mejora tu compra)</option>
            <option value="Order bump">Order bump (Completa tu compra)</option>
            <option value="Bundle">Bundle (Pack ahorro)</option>
            <option value="Poscompra">Upsell poscompra</option>
          </select>
          <input
            value={draftName}
            onChange={(e) => setDraftName(e.target.value)}
            placeholder="Nombre (ej. Combo fin de semana)"
            className="min-h-[40px] px-3 rounded-[8px] border border-[#E3E3E3] text-[13px]"
          />
          {draftType === "Bundle" ? (
            <div className="sm:col-span-2 rounded-[10px] border border-[#E3E3E3] bg-[#F6F6F6] p-3 flex flex-col gap-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[12.5px] font-semibold text-[#141414]">Productos incluidos en el bundle</p>
                <div className="flex items-center gap-2">
                  <label className="text-[12px] text-[#565656]" htmlFor="bundle-pct">% de descuento</label>
                  <input
                    id="bundle-pct"
                    type="number"
                    min="0"
                    max="90"
                    value={draftDiscountPct}
                    onChange={(e) => setDraftDiscountPct(e.target.value)}
                    className="w-20 min-h-[34px] px-2.5 rounded-[8px] border border-[#E3E3E3] bg-white text-[13px] font-semibold tabular-nums"
                  />
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {products.map((p) => {
                  const selected = draftBundleIds.includes(p.id);
                  return (
                    <label
                      key={p.id}
                      className={`inline-flex items-center gap-2 px-2.5 py-1.5 rounded-[8px] border text-[12px] cursor-pointer ${
                        selected ? "bg-[#141414] text-white border-[#141414]" : "bg-white text-[#141414] border-[#E3E3E3]"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={selected}
                        onChange={(e) =>
                          setDraftBundleIds((prev) =>
                            e.target.checked ? [...prev, p.id] : prev.filter((id) => id !== p.id)
                          )
                        }
                        className="accent-white"
                      />
                      <span>{p.name}</span>
                      <span className="opacity-75 tabular-nums">{formatCOP(p.priceCOP)}</span>
                    </label>
                  );
                })}
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[13px] pt-1 border-t border-[#E3E3E3]">
                <span className="text-[#565656]">Total del pack:</span>
                <strong className="text-[#141414] tabular-nums">{formatCOP(bundleFinalCOP)}</strong>
                {clampedPct > 0 && bundleSumCOP > 0 && (
                  <>
                    <span className="text-[#565656] line-through tabular-nums">{formatCOP(bundleSumCOP)}</span>
                    <span className="px-1.5 py-0.5 rounded bg-[#141414] text-white text-[11px] font-bold">-{clampedPct}%</span>
                  </>
                )}
              </div>
            </div>
          ) : (
            <>
              <input
                type="number"
                min="0"
                value={draftPrice}
                onChange={(e) => setDraftPrice(e.target.value)}
                placeholder="Precio (COP)"
                className="min-h-[40px] px-3 rounded-[8px] border border-[#E3E3E3] text-[13px] tabular-nums"
              />
              <select
                value={draftProductId}
                onChange={(e) => setDraftProductId(e.target.value)}
                className="min-h-[40px] px-3 rounded-[8px] border border-[#E3E3E3] bg-white text-[13px]"
              >
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({formatCOP(p.priceCOP)})
                  </option>
                ))}
              </select>
            </>
          )}
          <input
            value={draftDesc}
            onChange={(e) => setDraftDesc(e.target.value)}
            placeholder="Descripción corta"
            className="min-h-[40px] px-3 rounded-[8px] border border-[#E3E3E3] text-[13px]"
          />
          <div className="flex items-center gap-2.5 min-h-[40px]">
            <img
              src={draftImage || products.find((p) => p.id === draftProductId)?.image || products[0]?.image}
              alt="Vista previa de oferta"
              className="w-10 h-10 rounded-[8px] object-cover border border-[#E3E3E3] shrink-0 bg-[#F6F6F6]"
            />
            <label className="inline-flex items-center justify-center gap-1.5 flex-1 min-h-[40px] px-3 rounded-[8px] border border-[#E3E3E3] bg-[#F6F6F6] text-[12.5px] font-medium cursor-pointer hover:bg-[#EBEBEB]">
              <Upload className="w-3.5 h-3.5" /> {draftImage ? "Cambiar imagen" : "Subir imagen (opcional)"}
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const reader = new FileReader();
                  reader.onload = () => setDraftImage(String(reader.result || ""));
                  reader.readAsDataURL(file);
                }}
              />
            </label>
            {draftImage && (
              <button
                type="button"
                onClick={() => setDraftImage("")}
                className="text-[11.5px] text-[#565656] underline shrink-0"
              >
                Quitar
              </button>
            )}
          </div>
          <div className="sm:col-span-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowNewForm(false)}
              className="min-h-[38px] px-3.5 rounded-[8px] border border-[#E3E3E3] text-[13px]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="min-h-[38px] px-4 rounded-[8px] bg-[#141414] text-white text-[13px] font-medium"
            >
              Crear oferta
            </button>
          </div>
        </form>
      )}

      {/* Mecánicas de oferta editables */}
      <div className="bg-white border border-[#E3E3E3] rounded-[12px] overflow-hidden divide-y divide-[#E3E3E3]">
        {rules.map((r) => {
          const isOpen = openRuleId === r.id;
          const linked = products.find((p) => p.id === r.productId);
          const thumb = r.image || linked?.image || "/images/product-basic.png";
          const bundleSumCOP = products
    .filter((p) => draftBundleIds.includes(p.id))
    .reduce((acc, p) => acc + p.priceCOP, 0);
  const clampedPct = Math.max(0, Math.min(90, Number(draftDiscountPct) || 0));
  const bundleFinalCOP = Math.round(bundleSumCOP * (1 - clampedPct / 100));

  return (
            <div key={r.id} className="p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-11 shrink-0">
                    <Switch
                      checked={r.active}
                      onChange={(next) => updateRule(r.id, { active: next })}
                    />
                  </div>
                  <img
                    src={thumb}
                    alt={r.name}
                    className="w-11 h-11 rounded-[8px] object-cover border border-[#E3E3E3] bg-[#F6F6F6] shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="text-[14px] font-semibold truncate">{r.name}</p>
                      {r.discountPct ? (
                        <span className="px-1.5 py-[1px] rounded bg-[#141414] text-white text-[10.5px] font-bold">
                          -{r.discountPct}%
                        </span>
                      ) : null}
                    </div>
                    <p className="text-[13px] text-[#565656] truncate">
                      {r.desc} · <strong className="text-[#141414] tabular-nums">{formatCOP(r.priceCOP)}</strong>
                      {r.compareAtCOP && r.compareAtCOP > r.priceCOP ? (
                        <span className="ml-1.5 text-[#565656] line-through tabular-nums">{formatCOP(r.compareAtCOP)}</span>
                      ) : null}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      setRules((prev) => [
                        ...prev,
                        { ...r, id: "offer-" + Date.now(), name: `${r.name} (Copia)`, active: false },
                      ])
                    }
                    aria-label={`Duplicar ${r.name}`}
                    title="Duplicar oferta"
                    className="w-[36px] h-[36px] rounded-[8px] border border-[#E3E3E3] bg-white inline-flex items-center justify-center hover:bg-[#EBEBEB]"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setOpenRuleId(isOpen ? null : r.id)}
                    className="inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-[8px] border border-[#E3E3E3] bg-white text-[12px] font-medium hover:bg-[#EBEBEB]"
                  >
                    <Pencil className="w-3.5 h-3.5" /> {isOpen ? "Cerrar" : "Editar"}
                  </button>
                  {r.id.startsWith("offer-") && (
                    <button
                      type="button"
                      onClick={() => setRules((prev) => prev.filter((x) => x.id !== r.id))}
                      aria-label={`Eliminar ${r.name}`}
                      className="w-[36px] h-[36px] rounded-[8px] border border-[#E3E3E3] bg-white inline-flex items-center justify-center hover:bg-[#EBEBEB]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {isOpen && (
                <div className="grid sm:grid-cols-2 gap-3 pt-3 border-t border-[#E3E3E3]">
                  <div className="flex flex-col gap-1">
                    <label className="text-[12px] font-medium text-[#565656]">Nombre de la oferta</label>
                    <input
                      value={r.name}
                      onChange={(e) => updateRule(r.id, { name: e.target.value })}
                      className="min-h-[40px] px-3 rounded-[8px] border border-[#E3E3E3] text-[13px]"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-[12px] font-medium text-[#565656]">Precio / diferencia (COP)</label>
                    <input
                      type="number"
                      min="0"
                      value={r.priceCOP}
                      onChange={(e) => updateRule(r.id, { priceCOP: Math.max(0, Number(e.target.value) || 0) })}
                      className="min-h-[40px] px-3 rounded-[8px] border border-[#E3E3E3] text-[13px] tabular-nums"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-[12px] font-medium text-[#565656]">Producto vinculado</label>
                    <select
                      value={r.productId}
                      onChange={(e) => updateRule(r.id, { productId: e.target.value })}
                      className="min-h-[40px] px-3 rounded-[8px] border border-[#E3E3E3] bg-white text-[13px]"
                    >
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({formatCOP(p.priceCOP)})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-[12px] font-medium text-[#565656]">Descripción corta</label>
                    <input
                      value={r.desc}
                      onChange={(e) => updateRule(r.id, { desc: e.target.value })}
                      className="min-h-[40px] px-3 rounded-[8px] border border-[#E3E3E3] text-[13px]"
                    />
                  </div>
                  <div className="sm:col-span-2 flex flex-wrap items-center gap-3">
                    <label className="inline-flex items-center min-h-[38px] px-3 rounded-[8px] border border-[#141414] bg-white text-[12px] font-medium cursor-pointer hover:bg-[#EBEBEB]">
                      Subir imagen de la oferta
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (!f) return;
                          const reader = new FileReader();
                          reader.onload = () => updateRule(r.id, { image: String(reader.result || "") });
                          reader.readAsDataURL(f);
                        }}
                      />
                    </label>
                    {r.image && (
                      <button
                        type="button"
                        onClick={() => updateRule(r.id, { image: "" })}
                        className="text-[12px] text-[#565656] underline"
                      >
                        Usar foto del producto
                      </button>
                    )}
                  </div>
                  {/* Vista previa realista del carrito (sin preselección) */}
                  <div className="sm:col-span-2 p-3 rounded-[10px] border border-[#E3E3E3] bg-[#F6F6F6] flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <img src={thumb} alt={r.name} className="w-10 h-10 rounded-[6px] object-cover border border-[#E3E3E3] bg-white shrink-0" />
                      <div className="min-w-0">
                        <p className="text-[10.5px] font-semibold uppercase tracking-wide text-[#565656]">
                          {r.type === "Order bump" ? "Completa tu compra" : "Mejora tu compra"} · Vista previa
                        </p>
                        <p className="text-[13px] font-semibold truncate">{r.name} · <span className="tabular-nums">{formatCOP(r.priceCOP)}</span></p>
                      </div>
                    </div>
                    <span className="px-2.5 py-1 rounded-[7px] border border-[#141414] bg-white text-[11.5px] font-medium shrink-0">
                      Agregar
                    </span>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Cupones */}
      <div className="bg-white border border-[#E3E3E3] rounded-[12px] p-5 flex flex-col gap-4">
        <h2 className="text-[16px] font-semibold">Cupones de descuento</h2>
        <form onSubmit={handleAddCoupon} className="flex flex-wrap gap-2">
          <input
            value={newCode}
            onChange={(e) => setNewCode(e.target.value)}
            placeholder="Código (ej. LIVE10)"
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
      </div>
    </div>
  );
}
