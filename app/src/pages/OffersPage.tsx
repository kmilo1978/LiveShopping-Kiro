import { useState, type FormEvent } from "react";
import { Trash2 } from "lucide-react";
import { useStore } from "../data/StoreContext";

export function OffersPage() {
  const { coupons, setCoupon, removeCoupon } = useStore();
  const [newCode, setNewCode] = useState("");
  const [newPct, setNewPct] = useState("10");
  const [rules, setRules] = useState([
    { id: "upsell", name: "Upsell: Básica → Premium", desc: "Sustituye la prenda conservando talla (+ $30.000).", active: true },
    { id: "bump", name: "Order bump: Gorra Negra", desc: "Complemento discreto en Paso 1 (+ $39.900).", active: true },
    { id: "bundle", name: "Bundle: Premium + Gorra", desc: "Precio especial $119.900 (ahorro $19.900).", active: true },
    { id: "post", name: "Upsell poscompra", desc: "Oferta opcional en confirmación, pago separado.", active: false },
  ]);

  function handleAddCoupon(e: FormEvent) {
    e.preventDefault();
    if (!newCode.trim()) return;
    setCoupon(newCode, Number(newPct) || 10);
    setNewCode("");
    setNewPct("10");
  }

  return (
    <div className="flex flex-col gap-5 max-w-[820px]">
      <div>
        <h1 className="text-[26px] leading-[32px] font-semibold tracking-[-0.02em]">Ofertas y cupones</h1>
        <p className="text-[13px] text-[#565656]">Reglas comerciales para aumentar el ticket promedio sin cargos ocultos.</p>
      </div>

      {/* Mecánicas de oferta */}
      <div className="bg-white border border-[#E3E3E3] rounded-[12px] overflow-hidden divide-y divide-[#E3E3E3]">
        {rules.map((r) => (
          <label key={r.id} className="flex items-center justify-between gap-4 p-4 cursor-pointer hover:bg-[#F6F6F6]">
            <div>
              <p className="text-[14px] font-semibold">{r.name}</p>
              <p className="text-[13px] text-[#565656]">{r.desc}</p>
            </div>
            <input
              type="checkbox"
              checked={r.active}
              onChange={() =>
                setRules((prev) => prev.map((x) => (x.id === r.id ? { ...x, active: !x.active } : x)))
              }
              className="w-5 h-5 accent-[#141414] shrink-0"
            />
          </label>
        ))}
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
