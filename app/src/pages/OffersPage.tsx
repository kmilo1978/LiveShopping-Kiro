import { useEffect, useState, type FormEvent } from "react";
import { Trash2, Pencil, Plus, Copy, Upload } from "lucide-react";
import { useStore } from "../data/StoreContext";
import { formatCOP, type Product } from "../data/store";
import { Switch } from "../components/Switch";
import { PackBannerPreview } from "../components/PackBannerPreview";
import { CtaUrlField } from "../components/CtaUrlField";
import { parseCtaUrl } from "../data/links";
import {
  DEFAULT_BADGE_LABEL,
  DEFAULT_PACK_CTA,
  MAX_DISCOUNT_PCT,
  clampPct,
  loadOffers,
  packBadgeText,
  packPrice,
  saveOffers,
  sumProducts,
  type OfferRule,
  type OfferType,
} from "../data/offers";

const inputClass = "min-h-[40px] px-3 rounded-[8px] border border-[#E3E3E3] bg-white text-[13px] text-[#141414]";

interface PackFieldsValue {
  badgeLabel: string;
  discountPct: number;
  compareAtCOP: number;
  ctaLabel: string;
  ctaColor?: string;
  ctaUrl: string;
  productIds: string[];
}

interface PackFieldsProps {
  value: PackFieldsValue;
  products: Product[];
  /** Suma de los precios normales de los productos elegidos. */
  sumCOP: number;
  /** Título del pack (solo para la vista previa). */
  name: string;
  image?: string;
  idPrefix: string;
  onChange: (patch: Partial<PackFieldsValue>) => void;
  onUseSum: () => void;
}

/** Campos de un pack: porcentaje, precio tachado, etiqueta, botón y productos incluidos, con vista previa. */
function PackFields({ value, products, sumCOP, name, image, idPrefix, onChange, onUseSum }: PackFieldsProps) {
  const finalCOP = packPrice(value.compareAtCOP, value.discountPct);
  const chosen = products.filter((p) => value.productIds.includes(p.id));
  const previewImages = image ? [image] : chosen.map((p) => p.image);
  const label = (text: string) => <span className="text-[12px] font-medium text-[#565656]">{text}</span>;

  return (
    <div className="sm:col-span-2 flex flex-col gap-3 rounded-[10px] border border-[#E3E3E3] bg-[#F6F6F6] p-3">
      <div className="flex flex-col gap-1.5">
        <p className="text-[12.5px] font-semibold text-[#141414]">Productos incluidos en el pack</p>
        <div className="flex flex-wrap gap-2">
          {products.map((p) => {
            const selected = value.productIds.includes(p.id);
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
                    onChange({ productIds: e.target.checked ? [...value.productIds, p.id] : value.productIds.filter((id) => id !== p.id) })
                  }
                  className="accent-white"
                />
                <span>{p.name}</span>
                <span className="opacity-75 tabular-nums">{formatCOP(p.priceCOP)}</span>
              </label>
            );
          })}
        </div>
      </div>

      <div className="grid sm:grid-cols-3 gap-3">
        <div className="flex flex-col gap-1">
          <label htmlFor={`${idPrefix}-pct`}>{label("% de descuento")}</label>
          <input
            id={`${idPrefix}-pct`}
            type="number"
            min="0"
            max={MAX_DISCOUNT_PCT}
            value={value.discountPct}
            onChange={(e) => onChange({ discountPct: clampPct(Number(e.target.value)) })}
            className={`${inputClass} tabular-nums`}
          />
          <span className="text-[11px] text-[#565656]">De 0 a {MAX_DISCOUNT_PCT}.</span>
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor={`${idPrefix}-compare`}>{label("Precio tachado (COP)")}</label>
          <input
            id={`${idPrefix}-compare`}
            type="number"
            min="0"
            value={value.compareAtCOP}
            onChange={(e) => onChange({ compareAtCOP: Math.max(0, Number(e.target.value) || 0) })}
            className={`${inputClass} tabular-nums`}
          />
          <button type="button" onClick={onUseSum} className="self-start text-[11px] text-[#565656] underline">
            Usar la suma de los productos ({formatCOP(sumCOP)})
          </button>
        </div>
        <div className="flex flex-col gap-1">
          {label("Precio final del pack")}
          <div className="min-h-[40px] px-3 rounded-[8px] border border-[#E3E3E3] bg-[#EBEBEB] text-[14px] font-semibold tabular-nums flex items-center">
            {formatCOP(finalCOP)}
          </div>
          <span className="text-[11px] text-[#565656]">Se calcula con el tachado y el porcentaje.</span>
        </div>
      </div>

      <div className="grid sm:grid-cols-3 gap-3">
        <div className="flex flex-col gap-1">
          <label htmlFor={`${idPrefix}-badge`}>{label("Etiqueta del banner")}</label>
          <input
            id={`${idPrefix}-badge`}
            value={value.badgeLabel}
            maxLength={24}
            onChange={(e) => onChange({ badgeLabel: e.target.value })}
            placeholder={DEFAULT_BADGE_LABEL}
            className={inputClass}
          />
          <span className="text-[11px] text-[#565656]">El porcentaje se agrega solo.</span>
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor={`${idPrefix}-cta`}>{label("Texto del botón")}</label>
          <input
            id={`${idPrefix}-cta`}
            value={value.ctaLabel}
            maxLength={20}
            onChange={(e) => onChange({ ctaLabel: e.target.value })}
            placeholder={DEFAULT_PACK_CTA}
            className={inputClass}
          />
        </div>
        <div className="flex flex-col gap-1">
          {label("Color del botón")}
          <div className="flex items-center gap-2 min-h-[40px]">
            <input
              type="color"
              aria-label="Color del botón"
              value={value.ctaColor || "#141414"}
              onChange={(e) => onChange({ ctaColor: e.target.value })}
              className="h-[40px] w-[48px] cursor-pointer rounded-[8px] border border-[#E3E3E3] bg-white p-1"
            />
            <label className="inline-flex items-center gap-1.5 text-[12px] text-[#565656] cursor-pointer">
              <input
                type="checkbox"
                checked={!value.ctaColor}
                onChange={(e) => onChange({ ctaColor: e.target.checked ? undefined : "#141414" })}
                className="accent-[#141414]"
              />
              Usar el de la tienda
            </label>
          </div>
        </div>
      </div>

      <CtaUrlField
        id={`${idPrefix}-url`}
        label="Enlace del botón (opcional, https://...)"
        value={value.ctaUrl}
        onChange={(raw) => onChange({ ctaUrl: raw })}
        helper="Vacío: el botón agrega el pack al carrito. Con enlace: lo abre en otra pestaña."
      />

      <div className="flex flex-col gap-1.5">
        <p className="text-[11.5px] font-semibold uppercase tracking-wide text-[#565656]">Así lo verá el comprador</p>
        <PackBannerPreview
          name={name}
          badgeText={packBadgeText({ badgeLabel: value.badgeLabel, discountPct: value.discountPct })}
          images={previewImages}
          priceCOP={finalCOP}
          compareAtCOP={value.compareAtCOP}
          ctaLabel={value.ctaLabel.trim() || DEFAULT_PACK_CTA}
          ctaColor={value.ctaColor}
        />
      </div>
    </div>
  );
}

export function OffersPage() {
  const { products, coupons, setCoupon, removeCoupon } = useStore();
  const [newCode, setNewCode] = useState("");
  const [newPct, setNewPct] = useState("10");
  const [openRuleId, setOpenRuleId] = useState<string | null>(null);
  const [showNewForm, setShowNewForm] = useState(false);
  const [formError, setFormError] = useState("");
  const [draftType, setDraftType] = useState<OfferType>("Upsell");
  const [draftName, setDraftName] = useState("");
  const [draftDesc, setDraftDesc] = useState("");
  const [draftPrice, setDraftPrice] = useState("29900");
  const [draftProductId, setDraftProductId] = useState(products[0]?.id ?? "cam-01");
  const [draftBundleIds, setDraftBundleIds] = useState<string[]>(() => products.slice(0, 3).map((p) => p.id));
  const [draftDiscountPct, setDraftDiscountPct] = useState(15);
  /** null = sigue la suma de los productos; un número = el que escribió la persona. */
  const [draftCompareAt, setDraftCompareAt] = useState<number | null>(null);
  const [draftBadge, setDraftBadge] = useState(DEFAULT_BADGE_LABEL);
  const [draftCta, setDraftCta] = useState(DEFAULT_PACK_CTA);
  const [draftCtaColor, setDraftCtaColor] = useState<string | undefined>(undefined);
  const [draftCtaUrl, setDraftCtaUrl] = useState("");
  const [draftImage, setDraftImage] = useState("");
  const [rules, setRules] = useState<OfferRule[]>(loadOffers);

  useEffect(() => {
    saveOffers(rules);
  }, [rules]);

  function updateRule(id: string, patch: Partial<OfferRule>) {
    setRules((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  }

  /** Cambia un dato del pack y recalcula su precio final y el número tachado cuando corresponde. */
  function updatePack(rule: OfferRule, patch: Partial<PackFieldsValue>) {
    const oldIds = rule.bundleProductIds ?? [];
    const oldSum = sumProducts(oldIds, products);
    const ids = patch.productIds ?? oldIds;
    const currentCompare = rule.compareAtCOP ?? oldSum;
    // Si el tachado era la suma automática y cambian los productos, sigue a la nueva suma.
    const compare =
      patch.compareAtCOP !== undefined
        ? patch.compareAtCOP
        : patch.productIds && currentCompare === oldSum
        ? sumProducts(ids, products)
        : currentCompare;
    const pct = patch.discountPct !== undefined ? clampPct(patch.discountPct) : clampPct(rule.discountPct ?? 0);
    updateRule(rule.id, {
      bundleProductIds: ids,
      productId: ids[0] ?? rule.productId,
      compareAtCOP: compare,
      discountPct: pct,
      priceCOP: packPrice(compare, pct),
      badgeLabel: patch.badgeLabel ?? rule.badgeLabel,
      ctaLabel: patch.ctaLabel ?? rule.ctaLabel,
      ctaColor: "ctaColor" in patch ? patch.ctaColor : rule.ctaColor,
      ctaUrl: patch.ctaUrl !== undefined ? patch.ctaUrl || undefined : rule.ctaUrl,
    });
  }

  function handleAddCoupon(e: FormEvent) {
    e.preventDefault();
    if (!newCode.trim()) return;
    setCoupon(newCode, Number(newPct) || 10);
    setNewCode("");
    setNewPct("10");
  }

  const draftSumCOP = sumProducts(draftBundleIds, products);
  const draftCompareCOP = draftCompareAt ?? draftSumCOP;

  function handleCreate(e: FormEvent) {
    e.preventDefault();
    setFormError("");
    if (!draftName.trim()) {
      setFormError(draftType === "Bundle" ? "Escribe el nombre del pack." : "Escribe el nombre de la oferta.");
      return;
    }
    const id = "offer-" + Date.now();
    if (draftType === "Bundle") {
      if (draftBundleIds.length < 2) {
        setFormError("Elige al menos 2 productos para el pack.");
        return;
      }
      if (draftCompareCOP <= 0) {
        setFormError("El precio tachado debe ser mayor que 0.");
        return;
      }
      const link = parseCtaUrl(draftCtaUrl);
      if (!link.ok) {
        setFormError(link.message);
        return;
      }
      const pct = clampPct(draftDiscountPct);
      setRules((prev) => [
        ...prev,
        {
          id,
          type: "Bundle",
          name: draftName.trim(),
          desc: draftDesc.trim() || `Pack de ${draftBundleIds.length} productos${pct > 0 ? ` con -${pct}%` : ""}`,
          priceCOP: packPrice(draftCompareCOP, pct),
          productId: draftBundleIds[0],
          bundleProductIds: draftBundleIds,
          discountPct: pct,
          compareAtCOP: draftCompareCOP,
          image: draftImage || undefined,
          badgeLabel: draftBadge.trim() || DEFAULT_BADGE_LABEL,
          ctaLabel: draftCta.trim() || DEFAULT_PACK_CTA,
          ctaColor: draftCtaColor,
          ctaUrl: link.value,
          active: true,
        },
      ]);
    } else {
      setRules((prev) => [
        ...prev,
        {
          id,
          type: draftType,
          name: draftName.trim(),
          desc: draftDesc.trim() || "Oferta personalizada.",
          priceCOP: Math.max(0, Number(draftPrice) || 0),
          productId: draftProductId,
          image: draftImage || undefined,
          active: true,
        },
      ]);
    }
    setDraftName("");
    setDraftDesc("");
    setDraftPrice("29900");
    setDraftImage("");
    setDraftCompareAt(null);
    setDraftBadge(DEFAULT_BADGE_LABEL);
    setDraftCta(DEFAULT_PACK_CTA);
    setDraftCtaColor(undefined);
    setDraftCtaUrl("");
    setShowNewForm(false);
  }

  function readImage(file: File | undefined, done: (dataUrl: string) => void) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => done(String(reader.result || ""));
    reader.readAsDataURL(file);
  }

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
        <form onSubmit={handleCreate} className="bg-white border border-[#E3E3E3] rounded-[12px] p-4 grid sm:grid-cols-2 gap-3">
          <select
            value={draftType}
            onChange={(e) => setDraftType(e.target.value as OfferType)}
            aria-label="Tipo de oferta"
            className={inputClass}
          >
            <option value="Upsell">Upsell (Mejora tu compra)</option>
            <option value="Order bump">Order bump (Completa tu compra)</option>
            <option value="Bundle">Bundle (Pack ahorro)</option>
            <option value="Poscompra">Upsell poscompra</option>
          </select>
          <input
            value={draftName}
            onChange={(e) => setDraftName(e.target.value)}
            aria-label={draftType === "Bundle" ? "Nombre del pack" : "Nombre de la oferta"}
            placeholder={draftType === "Bundle" ? "Nombre del pack (ej. Pack completo (3 productos))" : "Nombre (ej. Combo fin de semana)"}
            className={inputClass}
          />
          {draftType === "Bundle" ? (
            <PackFields
              idPrefix="new-pack"
              name={draftName}
              image={draftImage || undefined}
              products={products}
              sumCOP={draftSumCOP}
              value={{
                badgeLabel: draftBadge,
                discountPct: draftDiscountPct,
                compareAtCOP: draftCompareCOP,
                ctaLabel: draftCta,
                ctaColor: draftCtaColor,
                ctaUrl: draftCtaUrl,
                productIds: draftBundleIds,
              }}
              onChange={(patch) => {
                if (patch.productIds) setDraftBundleIds(patch.productIds);
                if (patch.discountPct !== undefined) setDraftDiscountPct(patch.discountPct);
                if (patch.compareAtCOP !== undefined) setDraftCompareAt(patch.compareAtCOP);
                if (patch.badgeLabel !== undefined) setDraftBadge(patch.badgeLabel);
                if (patch.ctaLabel !== undefined) setDraftCta(patch.ctaLabel);
                if ("ctaColor" in patch) setDraftCtaColor(patch.ctaColor);
                if (patch.ctaUrl !== undefined) setDraftCtaUrl(patch.ctaUrl);
              }}
              onUseSum={() => setDraftCompareAt(null)}
            />
          ) : (
            <>
              <input
                type="number"
                min="0"
                value={draftPrice}
                onChange={(e) => setDraftPrice(e.target.value)}
                aria-label="Precio en pesos"
                placeholder="Precio (COP)"
                className={`${inputClass} tabular-nums`}
              />
              <select
                value={draftProductId}
                onChange={(e) => setDraftProductId(e.target.value)}
                aria-label="Producto vinculado"
                className={inputClass}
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
            aria-label="Descripción corta"
            placeholder="Descripción corta"
            className={inputClass}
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
                onChange={(e) => readImage(e.target.files?.[0], setDraftImage)}
              />
            </label>
            {draftImage && (
              <button type="button" onClick={() => setDraftImage("")} className="text-[11.5px] text-[#565656] underline shrink-0">
                Quitar
              </button>
            )}
          </div>
          {formError && (
            <p role="alert" className="sm:col-span-2 rounded-[8px] border border-[#141414] bg-[#F6F6F6] px-3 py-2 text-[12.5px] text-[#141414]">
              {formError}
            </p>
          )}
          <div className="sm:col-span-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setShowNewForm(false);
                setFormError("");
              }}
              className="min-h-[38px] px-3.5 rounded-[8px] border border-[#E3E3E3] text-[13px]"
            >
              Cancelar
            </button>
            <button type="submit" className="min-h-[38px] px-4 rounded-[8px] bg-[#141414] text-white text-[13px] font-medium">
              {draftType === "Bundle" ? "Crear pack" : "Crear oferta"}
            </button>
          </div>
        </form>
      )}

      {/* Mecánicas de oferta editables */}
      <div className="bg-white border border-[#E3E3E3] rounded-[12px] overflow-hidden divide-y divide-[#E3E3E3]">
        {rules.map((r) => {
          const isOpen = openRuleId === r.id;
          const isBundle = r.type === "Bundle";
          const linked = products.find((p) => p.id === r.productId);
          const thumb = r.image || linked?.image || "/images/product-basic.png";
          const packIds = r.bundleProductIds ?? [];
          const packSum = sumProducts(packIds, products);
          const packCompare = r.compareAtCOP ?? packSum;
          const descField = (
            <div className="flex flex-col gap-1">
              <label htmlFor={`${r.id}-desc`} className="text-[12px] font-medium text-[#565656]">
                Descripción corta
              </label>
              <input
                id={`${r.id}-desc`}
                value={r.desc}
                onChange={(e) => updateRule(r.id, { desc: e.target.value })}
                className={inputClass}
              />
            </div>
          );

          return (
            <div key={r.id} className="p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-11 shrink-0">
                    <Switch checked={r.active} onChange={(next) => updateRule(r.id, { active: next })} />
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
                        <span className="px-1.5 py-[1px] rounded bg-[#141414] text-white text-[10.5px] font-bold">-{r.discountPct}%</span>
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
                    onClick={() => setRules((prev) => [...prev, { ...r, id: "offer-" + Date.now(), name: `${r.name} (Copia)`, active: false }])}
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
                    <label htmlFor={`${r.id}-name`} className="text-[12px] font-medium text-[#565656]">
                      {isBundle ? "Nombre del pack (lo ve el comprador)" : "Nombre de la oferta"}
                    </label>
                    <input
                      id={`${r.id}-name`}
                      value={r.name}
                      onChange={(e) => updateRule(r.id, { name: e.target.value })}
                      className={inputClass}
                    />
                  </div>
                  {isBundle ? (
                    <>
                    {descField}
                    <PackFields
                      idPrefix={`pack-${r.id}`}
                      name={r.name}
                      image={r.image}
                      products={products}
                      sumCOP={packSum}
                      value={{
                        badgeLabel: r.badgeLabel ?? "",
                        discountPct: clampPct(r.discountPct ?? 0),
                        compareAtCOP: packCompare,
                        ctaLabel: r.ctaLabel ?? "",
                        ctaColor: r.ctaColor,
                        ctaUrl: r.ctaUrl ?? "",
                        productIds: packIds,
                      }}
                      onChange={(patch) => updatePack(r, patch)}
                      onUseSum={() => updatePack(r, { compareAtCOP: packSum })}
                    />
                    </>
                  ) : (
                    <>
                      <div className="flex flex-col gap-1">
                        <label htmlFor={`${r.id}-price`} className="text-[12px] font-medium text-[#565656]">
                          {r.type === "Upsell" ? "Paga de más por cambiar (COP)" : "Precio / diferencia (COP)"}
                        </label>
                        <input
                          id={`${r.id}-price`}
                          type="number"
                          min="0"
                          value={r.priceCOP}
                          onChange={(e) => updateRule(r.id, { priceCOP: Math.max(0, Number(e.target.value) || 0) })}
                          className={`${inputClass} tabular-nums`}
                        />
                      </div>
                      {r.type === "Upsell" && (
                        <div className="flex flex-col gap-1">
                          <label htmlFor={`${r.id}-from`} className="text-[12px] font-medium text-[#565656]">
                            Cambia de (prenda base)
                          </label>
                          <select
                            id={`${r.id}-from`}
                            value={r.fromProductId ?? ""}
                            onChange={(e) => updateRule(r.id, { fromProductId: e.target.value })}
                            className={inputClass}
                          >
                            <option value="">Elige la prenda base</option>
                            {products.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.name} ({formatCOP(p.priceCOP)})
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                      <div className="flex flex-col gap-1">
                        <label htmlFor={`${r.id}-product`} className="text-[12px] font-medium text-[#565656]">
                          {r.type === "Upsell" ? "Mejora a (prenda que compra)" : "Producto vinculado"}
                        </label>
                        <select
                          id={`${r.id}-product`}
                          value={r.productId}
                          onChange={(e) => updateRule(r.id, { productId: e.target.value })}
                          className={inputClass}
                        >
                          {products.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name} ({formatCOP(p.priceCOP)})
                            </option>
                          ))}
                        </select>
                      </div>
                      {descField}
                    </>
                  )}

                  <div className="sm:col-span-2 flex flex-wrap items-center gap-3">
                    <label className="inline-flex items-center min-h-[38px] px-3 rounded-[8px] border border-[#141414] bg-white text-[12px] font-medium cursor-pointer hover:bg-[#EBEBEB]">
                      {isBundle ? "Subir imagen del banner (opcional)" : "Subir imagen de la oferta"}
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => readImage(e.target.files?.[0], (url) => updateRule(r.id, { image: url }))}
                      />
                    </label>
                    {r.image && (
                      <button type="button" onClick={() => updateRule(r.id, { image: "" })} className="text-[12px] text-[#565656] underline">
                        {isBundle ? "Mostrar las fotos de los productos" : "Usar foto del producto"}
                      </button>
                    )}
                  </div>

                  {/* Vista previa realista del carrito (sin preselección) */}
                  {!isBundle && (
                    <div className="sm:col-span-2 p-3 rounded-[10px] border border-[#E3E3E3] bg-[#F6F6F6] flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <img src={thumb} alt={r.name} className="w-10 h-10 rounded-[6px] object-cover border border-[#E3E3E3] bg-white shrink-0" />
                        <div className="min-w-0">
                          <p className="text-[10.5px] font-semibold uppercase tracking-wide text-[#565656]">
                            {r.type === "Order bump" ? "Completa tu compra" : "Mejora tu compra"} · Vista previa
                          </p>
                          <p className="text-[13px] font-semibold truncate">
                            {r.name} · <span className="tabular-nums">{formatCOP(r.priceCOP)}</span>
                          </p>
                        </div>
                      </div>
                      <span className="px-2.5 py-1 rounded-[7px] border border-[#141414] bg-white text-[11.5px] font-medium shrink-0">Agregar</span>
                    </div>
                  )}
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
            aria-label="Código del cupón"
            placeholder="Código (ej. LIVE10)"
            className="flex-1 min-w-[160px] min-h-[42px] px-3 rounded-[8px] border border-[#E3E3E3] text-[14px]"
          />
          <input
            type="number"
            min="1"
            max="90"
            value={newPct}
            onChange={(e) => setNewPct(e.target.value)}
            aria-label="Porcentaje del cupón"
            className="w-[88px] min-h-[42px] px-3 rounded-[8px] border border-[#E3E3E3] text-[14px] tabular-nums"
          />
          <button type="submit" className="min-h-[42px] px-4 rounded-[8px] bg-[#141414] text-white text-[14px] font-medium">
            Agregar
          </button>
        </form>
        <div className="flex flex-wrap gap-2">
          {Object.entries(coupons).map(([code, pct]) => (
            <span key={code} className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#EBEBEB] text-[13px] font-medium tabular-nums">
              {code} · -{pct}%
              <button type="button" onClick={() => removeCoupon(code)} aria-label={`Quitar cupón ${code}`} className="hover:opacity-60">
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
