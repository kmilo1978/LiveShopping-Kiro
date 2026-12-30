import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowDownRight, ArrowUpRight, Plus } from "lucide-react";
import { formatCOP } from "../data/store";
import { useStore } from "../data/StoreContext";
import { computeDashboard, PERIOD_LABEL, type DashboardData, type Period } from "../data/analytics";
import { EVENTS_KEY, loadEvents } from "../data/events";
import { ORDERS_KEY, isSampleOrder, loadAllOrders, refreshOrdersFromServer } from "../data/orders";
import { isValidClarity, isValidGa4, isValidMeta, isValidTiktok, loadTrackingConfig } from "../data/tracking";

const fmtPct = (n: number) => `${n.toLocaleString("es-CO", { maximumFractionDigits: 1 })}%`;
const fmtNum = (n: number) => n.toLocaleString("es-CO");

function trackingConfigured(): boolean {
  const t = loadTrackingConfig();
  return [t.ga4Id && isValidGa4(t.ga4Id), t.metaPixelId && isValidMeta(t.metaPixelId), t.tiktokPixelId && isValidTiktok(t.tiktokPixelId), t.clarityId && isValidClarity(t.clarityId)].some(Boolean);
}

function Delta({ pct }: { pct: number | null }) {
  if (pct === null) return <span className="text-[11px] text-[#565656]">Sin base de comparación</span>;
  const up = pct >= 0;
  const Icon = up ? ArrowUpRight : ArrowDownRight;
  return (
    <span className="inline-flex items-center gap-0.5 text-[11px] text-[#565656] tabular-nums">
      <Icon className="w-3.5 h-3.5" aria-hidden="true" />
      <strong className="text-[#141414]">{fmtPct(Math.abs(pct))}</strong> {up ? "más" : "menos"} que antes
    </span>
  );
}

function Kpi({ label, value, hint, children }: { label: string; value: string; hint?: string; children?: ReactNode }) {
  return (
    <div className="bg-white border border-[#E3E3E3] rounded-[12px] p-4 flex flex-col gap-1 min-w-0">
      <p className="text-[12px] text-[#565656]">{label}</p>
      <p className="text-[22px] leading-[28px] font-semibold tabular-nums truncate">{value}</p>
      {children}
      {hint && <p className="text-[11px] text-[#565656]">{hint}</p>}
    </div>
  );
}

function Panel({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="bg-white border border-[#E3E3E3] rounded-[12px] p-5 flex flex-col gap-3 min-w-0">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[15px] font-semibold">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="text-[12.5px] text-[#565656] bg-[#F6F6F6] rounded-[8px] px-3 py-2.5">{children}</p>;
}

function BarList({ rows, empty }: { rows: Array<{ label: string; right: string; pct: number }>; empty: string }) {
  if (rows.length === 0) return <Empty>{empty}</Empty>;
  return (
    <div className="flex flex-col gap-2.5 text-[13px]">
      {rows.map((r) => (
        <div key={r.label} className="flex flex-col gap-1">
          <div className="flex justify-between gap-2">
            <span className="font-medium truncate">{r.label}</span>
            <span className="tabular-nums text-[#565656] shrink-0">{r.right}</span>
          </div>
          <div className="w-full h-2 rounded-full bg-[#EBEBEB] overflow-hidden" role="presentation">
            <div className="h-full rounded-full bg-[#141414]" style={{ width: `${Math.max(2, Math.min(100, r.pct))}%` }} />
          </div>
        </div>
      ))}
    </div>
  );
}

const LEVEL_LABEL = { alto: "Urgente", medio: "Revisar", info: "Info" } as const;

export function HomePage() {
  const { products, broadcasts } = useStore();
  const [period, setPeriod] = useState<Period>("semana");
  const [tick, setTick] = useState(0);

  // Se actualiza solo: baja los pedidos de la tienda al entrar, al volver a esta pestaña y cada minuto.
  // También reacciona a los eventos que guarda la sala pública en otra pestaña.
  useEffect(() => {
    const refresh = () => setTick((t) => t + 1);
    const traer = async () => {
      await refreshOrdersFromServer();
      refresh();
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === null || e.key === ORDERS_KEY || e.key === EVENTS_KEY) refresh();
    };
    const onVisible = () => document.visibilityState === "visible" && void traer();
    void traer();
    window.addEventListener("storage", onStorage);
    document.addEventListener("visibilitychange", onVisible);
    const timer = window.setInterval(() => void traer(), 60_000);
    return () => {
      window.removeEventListener("storage", onStorage);
      document.removeEventListener("visibilitychange", onVisible);
      window.clearInterval(timer);
    };
  }, []);

  const data: DashboardData = useMemo(
    () =>
      computeDashboard({
        period,
        now: new Date(),
        orders: loadAllOrders(),
        events: loadEvents(),
        products,
        broadcasts,
        isSampleOrder,
        flags: { trackingConfigured: trackingConfigured() },
      }),
    // `tick` fuerza a releer pedidos y eventos del navegador
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [period, products, broadcasts, tick],
  );
  const { kpis, status, inventory } = data;
  const maxBar = Math.max(1, ...data.bars.map((b) => b.value));
  const nextBroadcast = broadcasts.find((b) => b.status === "Programada") ?? broadcasts[0];
  const roomSlug = broadcasts[0]?.slug ?? "coleccion-esenciales";

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[26px] leading-[32px] font-semibold tracking-[-0.02em]">Inicio</h1>
          <p className="text-[13px] text-[#565656]">Ventas, público, pedidos e inventario de tu tienda en un solo lugar.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/transmisiones/nueva"
            className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-[8px] bg-[#141414] text-white text-[13px] font-medium hover:opacity-90"
          >
            <Plus className="w-4 h-4" aria-hidden="true" /> Nueva transmisión
          </Link>
          <div className="inline-flex p-1 rounded-[8px] bg-[#EBEBEB]" role="group" aria-label="Periodo">
            {(["hoy", "semana", "mes"] as const).map((k) => (
              <button
                key={k}
                type="button"
                aria-pressed={period === k}
                onClick={() => setPeriod(k)}
                className={`px-3 py-1.5 rounded-[6px] text-[13px] font-medium ${period === k ? "bg-white text-[#141414]" : "text-[#565656]"}`}
              >
                {PERIOD_LABEL[k]}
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

      {/* Control: lo que requiere atención ahora */}
      <Panel title="Atención ahora" aside={<span className="text-[12px] text-[#565656] tabular-nums">{data.alerts.length} aviso(s)</span>}>
        {data.alerts.length === 0 ? (
          <Empty>Todo en orden: no hay pagos por confirmar, entregas pendientes ni productos agotados.</Empty>
        ) : (
          <ul className="divide-y divide-[#E3E3E3]">
            {data.alerts.map((a) => (
              <li key={a.id} className="flex items-center justify-between gap-3 py-2 text-[13px]">
                <span className="flex items-center gap-2 min-w-0">
                  <span
                    className={`shrink-0 px-2 py-0.5 rounded-full text-[11px] font-medium ${
                      a.level === "alto" ? "bg-[#141414] text-white" : "bg-[#EBEBEB] text-[#141414]"
                    }`}
                  >
                    {LEVEL_LABEL[a.level]}
                  </span>
                  <span className="truncate">{a.text}</span>
                </span>
                {a.to && (
                  <Link to={a.to} className="shrink-0 text-[12px] font-medium underline text-[#141414]">
                    Abrir
                  </Link>
                )}
              </li>
            ))}
          </ul>
        )}
      </Panel>

      {/* KPIs del periodo */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Kpi label={`Ventas aprobadas (${data.label})`} value={formatCOP(kpis.salesCOP.value)} hint={kpis.shippingCOP ? `Incluye ${formatCOP(kpis.shippingCOP)} de envío` : undefined}>
          <Delta pct={kpis.salesCOP.deltaPct} />
        </Kpi>
        <Kpi label="Pedidos aprobados" value={fmtNum(kpis.orders.value)} hint={`${fmtNum(kpis.units)} unidad(es) vendida(s)`}>
          <Delta pct={kpis.orders.deltaPct} />
        </Kpi>
        <Kpi label="Ticket promedio" value={formatCOP(kpis.avgTicketCOP.value)}>
          <Delta pct={kpis.avgTicketCOP.deltaPct} />
        </Kpi>
        <Kpi label="Conversión del en vivo" value={kpis.conversionPct === null ? "—" : fmtPct(kpis.conversionPct)} hint={kpis.conversionPct === null ? "Aún no hay visitas registradas" : "Compras aprobadas ÷ espectadores únicos"} />
        <Kpi label="Espectadores únicos" value={fmtNum(kpis.viewers.value)}>
          <Delta pct={kpis.viewers.deltaPct} />
        </Kpi>
        <Kpi label="Tasa de aprobación" value={kpis.approvalRatePct === null ? "—" : fmtPct(kpis.approvalRatePct)} hint="Pedidos aprobados ÷ pedidos creados" />
        <Kpi label="Descuentos otorgados" value={formatCOP(kpis.discountsCOP)} hint="Cupones y packs en pedidos aprobados" />
        <Kpi
          label="Margen estimado"
          value={data.margin ? formatCOP(data.margin.marginCOP) : "—"}
          hint={data.margin ? `Con costo cargado en el ${fmtPct(data.margin.coveragePct)} de las ventas` : "Carga el costo de tus productos en Productos"}
        />
      </div>

      {/* Ventas y embudo */}
      <div className="grid lg:grid-cols-2 gap-4">
        <Panel title={`Ventas (${data.label})`} aside={<span className="text-[12px] text-[#565656]">COP</span>}>
          {kpis.salesCOP.value === 0 ? (
            <Empty>Aún no hay ventas aprobadas en este periodo.</Empty>
          ) : (
            <div className="h-[180px] flex items-end justify-between gap-2 pt-4">
              {data.bars.map((d) => (
                <div key={d.label} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end min-w-0">
                  <span className="text-[10px] text-[#565656] tabular-nums hidden sm:inline">{d.value ? `$${Math.round(d.value / 1000)}k` : ""}</span>
                  <div className="w-full max-w-[40px] bg-[#EBEBEB] rounded-t-[6px] h-[120px] flex items-end overflow-hidden">
                    <div
                      className="w-full bg-[#141414] rounded-t-[6px]"
                      style={{ height: `${Math.round((d.value / maxBar) * 100)}%` }}
                      title={`${d.label}: ${formatCOP(d.value)}`}
                    />
                  </div>
                  <span className="text-[12px] text-[#565656]">{d.label}</span>
                </div>
              ))}
            </div>
          )}
        </Panel>

        <Panel title={`Embudo (${data.label})`} aside={<span className="text-[11px] text-[#565656]">Según visitas registradas</span>}>
          {!data.hasEvents ? (
            <Empty>
              Aún no hay visitas registradas. Abre la <Link className="underline font-medium text-[#141414]" to={`/v/${roomSlug}`} target="_blank">sala pública</Link> y
              recorre una compra: el embudo se llena solo.
            </Empty>
          ) : (
            <div className="flex flex-col gap-3">
              {data.funnel.map((f) => (
                <div key={f.label} className="flex flex-col gap-1">
                  <div className="flex justify-between text-[13px]">
                    <span className="font-medium">{f.label}</span>
                    <span className="tabular-nums text-[#565656]">
                      {fmtNum(f.count)} · <strong className="text-[#141414]">{fmtPct(f.pct)}</strong>
                    </span>
                  </div>
                  <div className="w-full h-2.5 rounded-full bg-[#EBEBEB] overflow-hidden" role="presentation">
                    <div className="h-full rounded-full bg-[#141414]" style={{ width: `${Math.max(f.count ? 2 : 0, f.pct)}%` }} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </Panel>
      </div>

      {/* Qué se vende, dónde y cómo se paga */}
      <div className="grid lg:grid-cols-3 gap-4">
        <Panel title="Ventas por transmisión">
          <BarList
            empty="Sin ventas aprobadas por transmisión en este periodo."
            rows={data.byBroadcast.map((g) => ({ label: g.label, right: `${formatCOP(g.salesCOP)} · ${g.orders} ped.`, pct: g.pct }))}
          />
        </Panel>
        <Panel title="Productos más vendidos">
          <BarList
            empty="Sin productos vendidos en este periodo."
            rows={data.topProducts.map((p) => ({ label: p.name, right: `${formatCOP(p.revenueCOP)} · ${fmtNum(p.units)} u.`, pct: p.pct }))}
          />
        </Panel>
        <Panel title="Métodos de pago">
          <BarList
            empty="Sin pedidos aprobados en este periodo."
            rows={data.byPayment.map((g) => ({ label: g.label, right: `${fmtPct(g.pct)} · ${g.orders} ped.`, pct: g.pct }))}
          />
        </Panel>
      </div>

      <div className="grid lg:grid-cols-3 gap-4">
        <Panel title="Fuentes de las ventas (UTM)">
          <BarList
            empty="Sin ventas aprobadas con fuente registrada."
            rows={data.byUtm.map((g) => ({ label: g.label, right: `${formatCOP(g.salesCOP)} · ${g.orders} ped.`, pct: g.pct }))}
          />
          <p className="text-[11px] text-[#565656]">Agrega <code className="bg-[#F6F6F6] px-1 rounded">?utm_source=instagram&amp;utm_medium=live</code> al enlace de tu sala para medir cada canal.</p>
        </Panel>
        <Panel title="Cupones usados">
          {data.coupons.length === 0 ? (
            <Empty>Ningún cupón se usó en pedidos aprobados de este periodo.</Empty>
          ) : (
            <ul className="flex flex-col gap-2 text-[13px]">
              {data.coupons.map((c) => (
                <li key={c.code} className="flex items-center justify-between gap-2">
                  <code className="text-[12px] bg-[#F6F6F6] px-1.5 py-0.5 rounded">{c.code}</code>
                  <span className="tabular-nums text-[#565656]">
                    {c.uses} uso(s) · {formatCOP(c.discountCOP)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title="Estado de los pedidos" aside={<Link to="/pedidos" className="text-[12px] font-medium underline text-[#141414]">Ver pedidos</Link>}>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-[13px]">
            {[
              ["Aprobados", status.approved],
              ["Pendientes", status.pending],
              ["Rechazados", status.rejected],
              ["Entregados", status.delivered],
            ].map(([label, n]) => (
              <div key={label as string} className="flex justify-between gap-2 border-b border-[#EBEBEB] pb-1.5">
                <dt className="text-[#565656]">{label}</dt>
                <dd className="font-semibold tabular-nums">{n}</dd>
              </div>
            ))}
          </dl>
          <p className="text-[12px] text-[#565656]">
            Por entregar ahora: <strong className="text-[#141414] tabular-nums">{status.toDispatch}</strong> · Pagos pendientes ahora:{" "}
            <strong className="text-[#141414] tabular-nums">{status.pendingPayments}</strong>
          </p>
        </Panel>
      </div>

      {/* Inventario y carritos */}
      <div className="grid lg:grid-cols-2 gap-4">
        <Panel title="Inventario" aside={<Link to="/productos" className="text-[12px] font-medium underline text-[#141414]">Ver productos</Link>}>
          <div className="grid grid-cols-3 gap-3 text-[13px]">
            <div>
              <p className="text-[12px] text-[#565656]">Productos activos</p>
              <p className="text-[18px] font-semibold tabular-nums">{inventory.activeProducts}</p>
            </div>
            <div>
              <p className="text-[12px] text-[#565656]">Unidades</p>
              <p className="text-[18px] font-semibold tabular-nums">{fmtNum(inventory.units)}</p>
            </div>
            <div>
              <p className="text-[12px] text-[#565656]">{inventory.valueAtCost !== null ? "Valor a costo" : "Valor a precio"}</p>
              <p className="text-[18px] font-semibold tabular-nums">{formatCOP(inventory.valueAtCost ?? inventory.valueAtPrice)}</p>
            </div>
          </div>
          {inventory.outOfStock.length === 0 && inventory.low.length === 0 ? (
            <Empty>Sin productos agotados ni con stock bajo.</Empty>
          ) : (
            <ul className="flex flex-col gap-1.5 text-[13px]">
              {inventory.outOfStock.map((p) => (
                <li key={`o-${p.id}`} className="flex justify-between gap-2">
                  <span className="truncate">{p.name} · {p.sizes.join(", ")}</span>
                  <span className="shrink-0 px-2 py-0.5 rounded-full bg-[#141414] text-white text-[11px] font-medium">Agotado</span>
                </li>
              ))}
              {inventory.low.map((p) => (
                <li key={`l-${p.id}`} className="flex justify-between gap-2">
                  <span className="truncate">{p.name} · {p.sizes.join(", ")}</span>
                  <span className="shrink-0 px-2 py-0.5 rounded-full bg-[#EBEBEB] text-[11px] font-medium">Stock bajo</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="Carritos abandonados" aside={<Link to="/pedidos?tab=carritos" className="text-[12px] font-medium underline text-[#141414]">Recuperar</Link>}>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <p className="text-[12px] text-[#565656]">En {data.label.toLowerCase()}</p>
              <p className="text-[18px] font-semibold tabular-nums">{data.abandoned.count}</p>
            </div>
            <div>
              <p className="text-[12px] text-[#565656]">Valor sin cobrar</p>
              <p className="text-[18px] font-semibold tabular-nums">{formatCOP(data.abandoned.valueCOP)}</p>
            </div>
          </div>
          <p className="text-[12px] text-[#565656]">
            Cuenta a quien armó un carrito y lleva más de 30 minutos sin comprar. Quien llegó al paso de datos deja su teléfono para escribirle por WhatsApp.
          </p>
        </Panel>
      </div>

      {/* Resumen de operación */}
      <div className="grid sm:grid-cols-3 gap-4">
        <Kpi label="Transmisiones" value={fmtNum(broadcasts.length)} />
        <Kpi label="Siguiente emisión" value={nextBroadcast?.title ?? "Sin programar"} hint={nextBroadcast?.dateLabel} />
        <Kpi label="Productos en catálogo" value={fmtNum(products.length)} />
      </div>

      {data.includesSamples && (
        <p className="text-[12px] text-[#565656]">
          Las cifras incluyen pedidos de demostración de «Essentials Store». Los pedidos reales de tu tienda se suman a ellos en cuanto entran.
        </p>
      )}
    </div>
  );
}
