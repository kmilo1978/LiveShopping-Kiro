import { useRef, useState, type ChangeEvent } from "react";
import { Link } from "react-router-dom";
import { Check, Copy, ArrowLeft, Upload, Trash2, Plus, AlertTriangle } from "lucide-react";
import { formatCOP } from "../data/store";
import { useStore } from "../data/StoreContext";

const STEPS = ["Video", "Productos", "Chat inteligente", "Revisar"];

interface ScriptMessage {
  id: string;
  timeSec: number;
  text: string;
}

interface CueItem {
  productId: string;
  included: boolean;
  startSec: number;
  endSec: number;
}

function fmtTime(sec: number) {
  const m = Math.floor(Math.max(0, sec) / 60);
  const s = Math.floor(Math.max(0, sec) % 60);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function NewBroadcastPage() {
  const { products, addBroadcast, addProduct } = useStore();
  const [step, setStep] = useState(0);
  const [showQuickAdd, setShowQuickAdd] = useState(false);
  const [quickName, setQuickName] = useState("");
  const [quickPrice, setQuickPrice] = useState("79900");
  const [quickCat, setQuickCat] = useState<"Hombre" | "Mujer" | "Niño" | "Niña" | "Unisex">("Unisex");

  // Paso 1: Video
  const [title, setTitle] = useState("Colección Esenciales");
  const [internalName, setInternalName] = useState("");
  const [shortDesc, setShortDesc] = useState("");
  const [mode, setMode] = useState<"Pregrabada" | "Directo">("Pregrabada");
  const [draftSavedMsg, setDraftSavedMsg] = useState("");
  const [loop24h, setLoop24h] = useState(false);
  const [startFromZero, setStartFromZero] = useState(false);
  const [scheduledDate, setScheduledDate] = useState("2026-12-22T19:00");
  const [videoFile, setVideoFile] = useState<{ name: string; sizeMB: string; url: string; durationSec: number } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Paso 2: Productos (sincronizado con el catálogo real de useStore)
  const [cues, setCues] = useState<CueItem[]>(() =>
    products.map((p, idx) => ({
      productId: p.id,
      included: true,
      startSec: idx * 30,
      endSec: (idx + 1) * 30,
    }))
  );

  // Paso 3: Chat inteligente
  const [chatEnabled, setChatEnabled] = useState(true);
  const [chatMode, setChatMode] = useState<"Manual" | "Automático" | "Híbrido">("Híbrido");
  const [messages, setMessages] = useState<ScriptMessage[]>([
    { id: "m1", timeSec: 5, text: "¡Bienvenidos! ¿Qué prenda quieren ver de cerca?" },
    { id: "m2", timeSec: 35, text: "Elige tu talla en la ficha del producto." },
    { id: "m3", timeSec: 65, text: "Toca Comprar para agregarlo a tu carrito." },
  ]);
  const [newMsgTime, setNewMsgTime] = useState("15");
  const [newMsgText, setNewMsgText] = useState("");

  // Paso 4: Revisión
  const [scheduled, setScheduled] = useState(false);
  const [copied, setCopied] = useState(false);

  const slug = title
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "emision";
  const shareUrl = `${window.location.origin}/v/${slug}`;

  function handleVideoUpload(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    const url = URL.createObjectURL(f);
    const sizeMB = (f.size / (1024 * 1024)).toFixed(1);
    const tempVideo = document.createElement("video");
    tempVideo.preload = "metadata";
    tempVideo.src = url;
    tempVideo.onloadedmetadata = () => {
      setVideoFile({
        name: f.name,
        sizeMB,
        url,
        durationSec: Math.round(tempVideo.duration) || 90,
      });
    };
    tempVideo.onerror = () => {
      setVideoFile({ name: f.name, sizeMB, url, durationSec: 90 });
    };
  }

  function getCue(productId: string, idx: number): CueItem {
    return (
      cues.find((c) => c.productId === productId) ?? {
        productId,
        included: true,
        startSec: idx * 30,
        endSec: (idx + 1) * 30,
      }
    );
  }

  function updateCue(productId: string, idx: number, patch: Partial<CueItem>) {
    setCues((prev) => {
      const exists = prev.some((c) => c.productId === productId);
      if (exists) {
        return prev.map((c) => (c.productId === productId ? { ...c, ...patch } : c));
      }
      return [...prev, { ...getCue(productId, idx), ...patch }];
    });
  }

  const includedCues = products
    .map((p, idx) => ({ product: p, cue: getCue(p.id, idx) }))
    .filter((x) => x.cue.included)
    .sort((a, b) => a.cue.startSec - b.cue.startSec);

  const hasOverlap =
    mode === "Pregrabada" &&
    includedCues.some((item, i) => i > 0 && item.cue.startSec < includedCues[i - 1].cue.endSec);

  function handleAddMessage() {
    const text = newMsgText.trim().slice(0, 240);
    if (!text) return;
    setMessages((prev) =>
      [...prev, { id: "m-" + Date.now(), timeSec: Math.max(0, Number(newMsgTime) || 0), text }].sort(
        (a, b) => a.timeSec - b.timeSec
      )
    );
    setNewMsgText("");
  }

  function handlePublish() {
    const d = scheduledDate ? new Date(scheduledDate) : new Date();
    const dateLabel = d.toLocaleString("es-CO", {
      day: "numeric",
      month: "short",
      hour: "numeric",
      minute: "2-digit",
    });
    addBroadcast({
      slug,
      title: title.trim() || "Nueva emisión",
      internalName: internalName.trim() || undefined,
      mode,
      dateLabel,
      status: mode === "Pregrabada" ? (loop24h ? "Pregrabada activa" : "Programada") : "En vivo",
      durationSec: videoFile?.durationSec ?? 90,
      thumbnail: includedCues[0]?.product.image ?? "/images/broadcast-thumb.png",
      actionLabel: "Ver detalles",
    });
    setScheduled(true);
  }

  function handleSaveDraft() {
    addBroadcast({
      slug: `${slug}-borrador`,
      title: title.trim() || "Borrador sin título",
      internalName: internalName.trim() || undefined,
      mode,
      dateLabel: "Sin fecha",
      status: "Borrador",
      durationSec: videoFile?.durationSec ?? 90,
      thumbnail: includedCues[0]?.product.image ?? "/images/broadcast-thumb.png",
      actionLabel: "Continuar",
    });
    setDraftSavedMsg("Borrador guardado en Transmisiones → Borradores.");
    setTimeout(() => setDraftSavedMsg(""), 3000);
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            to="/transmisiones"
            className="inline-flex items-center justify-center w-[40px] h-[40px] rounded-[8px] border border-[#E3E3E3] bg-white hover:bg-[#EBEBEB]"
            aria-label="Volver a Transmisiones"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <h1 className="text-[24px] leading-[30px] font-semibold tracking-[-0.02em]">Nueva transmisión</h1>
        </div>
        <button
          type="button"
          onClick={handleSaveDraft}
          className="min-h-[38px] px-3.5 rounded-[8px] border border-[#141414] bg-white text-[13px] font-medium text-[#141414] hover:bg-[#EBEBEB]"
        >
          Guardar borrador
        </button>
      </div>
      {draftSavedMsg && (
        <div className="px-4 py-2 rounded-[10px] bg-[#EBEBEB] text-[13px] font-medium text-[#141414]">
          {draftSavedMsg}
        </div>
      )}

      {/* Indicador de 4 pasos */}
      <div className="grid grid-cols-4 gap-2">
        {STEPS.map((label, i) => (
          <button key={label} type="button" onClick={() => setStep(i)} className="text-left flex flex-col gap-1.5">
            <div className={`h-1 rounded-full ${i <= step ? "bg-[#141414]" : "bg-[#E3E3E3]"}`} />
            <span className={`text-[12px] truncate ${i === step ? "font-semibold text-[#141414]" : "text-[#565656]"}`}>
              {i + 1}. {label}
            </span>
          </button>
        ))}
      </div>

      {/* Contenido del paso */}
      <div className="bg-white border border-[#E3E3E3] rounded-[12px] p-5 flex flex-col gap-5">
        {/* PASO 1 · VIDEO */}
        {step === 0 && (
          <>
            <div className="grid sm:grid-cols-2 gap-4">
              <div className="flex flex-col gap-1.5">
                <label className="text-[14px] font-medium">Título de la emisión</label>
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="min-h-[44px] px-3 rounded-[8px] border border-[#E3E3E3] text-[14px]"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-[14px] font-medium">Fecha y hora (Colombia)</label>
                <input
                  type="datetime-local"
                  value={scheduledDate}
                  onChange={(e) => setScheduledDate(e.target.value)}
                  className="min-h-[44px] px-3 rounded-[8px] border border-[#E3E3E3] text-[14px]"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-[13px] font-medium text-[#565656]">Nombre interno (opcional)</label>
                <input
                  value={internalName}
                  onChange={(e) => setInternalName(e.target.value)}
                  placeholder="Ej. Campaña Dic · Moda"
                  className="min-h-[42px] px-3 rounded-[8px] border border-[#E3E3E3] text-[14px]"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-[13px] font-medium text-[#565656]">Descripción breve (opcional)</label>
                <input
                  value={shortDesc}
                  onChange={(e) => setShortDesc(e.target.value)}
                  placeholder="Ej. Presentación de colección con cupón LIVE10"
                  className="min-h-[42px] px-3 rounded-[8px] border border-[#E3E3E3] text-[14px]"
                />
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <span className="text-[14px] font-medium">Modalidad</span>
              <div className="grid grid-cols-2 gap-3 max-w-[360px]">
                {(["Pregrabada", "Directo"] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMode(m)}
                    className={`min-h-[44px] px-4 rounded-[8px] border text-[14px] font-medium ${
                      mode === m
                        ? "bg-[#141414] text-white border-[#141414]"
                        : "bg-white text-[#141414] border-[#E3E3E3] hover:bg-[#EBEBEB]"
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            {mode === "Pregrabada" ? (
              <div className="flex flex-col gap-3">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="video/mp4,video/webm,video/*"
                  onChange={handleVideoUpload}
                  className="hidden"
                />
                {!videoFile ? (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full p-8 rounded-[12px] border-2 border-dashed border-[#E3E3E3] bg-[#F6F6F6] hover:bg-[#EBEBEB] transition-colors flex flex-col items-center gap-2 text-center"
                  >
                    <Upload className="w-6 h-6 text-[#141414]" />
                    <span className="text-[14px] font-semibold">Sube tu video MP4</span>
                    <span className="text-[13px] text-[#565656]">Haz clic para elegir un archivo vertical desde tu equipo.</span>
                  </button>
                ) : (
                  <div className="p-4 rounded-[12px] border border-[#E3E3E3] bg-[#F6F6F6] flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-4 min-w-0">
                      <video
                        src={videoFile.url}
                        className="w-20 h-28 rounded-[8px] object-cover bg-[#141414] border border-[#E3E3E3] shrink-0"
                        controls
                      />
                      <div className="min-w-0 text-[13px]">
                        <p className="font-semibold text-[#141414] truncate">{videoFile.name}</p>
                        <p className="text-[#565656] tabular-nums">
                          {videoFile.sizeMB} MB · Duración detectada: {fmtTime(videoFile.durationSec)}
                        </p>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="min-h-[40px] px-3 rounded-[8px] border border-[#141414] bg-white text-[13px] font-medium"
                      >
                        Cambiar video
                      </button>
                      <button
                        type="button"
                        onClick={() => setVideoFile(null)}
                        className="min-h-[40px] px-3 rounded-[8px] border border-[#E3E3E3] bg-white text-[13px]"
                      >
                        Quitar
                      </button>
                    </div>
                  </div>
                )}
                <label className="flex items-center justify-between gap-3 p-3.5 rounded-[10px] border border-[#E3E3E3] bg-white cursor-pointer">
                  <div>
                    <p className="text-[14px] font-medium text-[#141414]">Reproducir 24 horas en bucle</p>
                    <p className="text-[12px] text-[#565656]">El video vuelve a iniciar automáticamente al terminar.</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={loop24h}
                    onChange={(e) => setLoop24h(e.target.checked)}
                    className="w-5 h-5 accent-[#141414] shrink-0"
                  />
                </label>
                <label className="flex items-center justify-between gap-3 p-3.5 rounded-[10px] border border-[#E3E3E3] bg-white cursor-pointer">
                  <div>
                    <p className="text-[14px] font-medium text-[#141414]">Iniciar desde el segundo 0 para cada visitante</p>
                    <p className="text-[12px] text-[#565656]">Cada persona que entre ve la emisión completa desde el principio.</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={startFromZero}
                    onChange={(e) => setStartFromZero(e.target.checked)}
                    className="w-5 h-5 accent-[#141414] shrink-0"
                  />
                </label>
              </div>
            ) : (
              <div className="p-4 rounded-[12px] border border-[#E3E3E3] bg-[#F6F6F6] flex flex-col gap-3 text-[13px]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[14px] font-semibold">Conecta OBS Studio · Estado: Esperando señal</p>
                  <span className="px-2.5 py-0.5 rounded-full bg-white border border-[#E3E3E3] text-[11px] font-medium">RTMP</span>
                </div>
                <ol className="list-decimal list-inside flex flex-col gap-1.5 text-[#565656]">
                  <li>Abre <strong className="text-[#141414]">OBS Studio</strong> (si no lo tienes, descárgalo gratis en <a href="https://obsproject.com/es" target="_blank" rel="noopener noreferrer" className="underline text-[#141414]">obsproject.com</a>).</li>
                  <li>Ve a <strong className="text-[#141414]">Ajustes → Emisión</strong> y en Servicio elige <strong className="text-[#141414]">Personalizado</strong>.</li>
                  <li>Pega la <strong className="text-[#141414]">URL del servidor</strong> y tu <strong className="text-[#141414]">clave de transmisión privada</strong> desde <Link to="/configuracion" className="underline text-[#141414]">Configuración</Link>.</li>
                  <li>Pulsa <strong className="text-[#141414]">Iniciar transmisión</strong> en OBS y espera a que el estado cambie a <strong className="text-[#141414]">Señal recibida</strong>.</li>
                </ol>
                <div className="flex flex-wrap gap-2 pt-1">
                  <a
                    href="https://www.youtube.com/results?search_query=como+configurar+obs+studio+rtmp+personalizado+espanol"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center min-h-[38px] px-3.5 rounded-[8px] border border-[#141414] bg-white text-[12px] font-medium text-[#141414] hover:bg-[#EBEBEB]"
                  >
                    Ver video tutorial de OBS en YouTube
                  </a>
                  <Link
                    to="/configuracion"
                    className="inline-flex items-center min-h-[38px] px-3.5 rounded-[8px] border border-[#E3E3E3] bg-white text-[12px] font-medium text-[#141414] hover:bg-[#EBEBEB]"
                  >
                    Ir a Configuración
                  </Link>
                </div>
              </div>
            )}
          </>
        )}

        {/* PASO 2 · PRODUCTOS */}
        {step === 1 && (
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[14px] text-[#565656]">
                Selecciona los productos de tu catálogo y ajusta cuándo aparecen.
              </p>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setShowQuickAdd((v) => !v)}
                  className="inline-flex items-center gap-1 min-h-[36px] px-3 rounded-[8px] border border-[#141414] bg-white text-[12px] font-medium hover:bg-[#EBEBEB]"
                >
                  <Plus className="w-3.5 h-3.5" /> {showQuickAdd ? "Cerrar" : "Agregar producto rápido"}
                </button>
                <Link to="/productos" className="text-[13px] font-medium underline">
                  Administrar catálogo
                </Link>
              </div>
            </div>
            {showQuickAdd && (
              <div className="p-3.5 rounded-[10px] border border-[#E3E3E3] bg-[#F6F6F6] grid sm:grid-cols-[1.5fr_0.9fr_0.9fr_auto] gap-2 items-end">
                <div className="flex flex-col gap-1">
                  <label className="text-[11px] font-medium text-[#565656]">Nombre del producto</label>
                  <input
                    value={quickName}
                    onChange={(e) => setQuickName(e.target.value)}
                    placeholder="Ej. Buzo Oversize"
                    className="min-h-[38px] px-2.5 rounded-[8px] border border-[#E3E3E3] bg-white text-[13px]"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-[11px] font-medium text-[#565656]">Precio (COP)</label>
                  <input
                    type="number"
                    min="0"
                    value={quickPrice}
                    onChange={(e) => setQuickPrice(e.target.value)}
                    className="min-h-[38px] px-2.5 rounded-[8px] border border-[#E3E3E3] bg-white text-[13px] tabular-nums"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-[11px] font-medium text-[#565656]">Categoría</label>
                  <select
                    value={quickCat}
                    onChange={(e) => setQuickCat(e.target.value as typeof quickCat)}
                    className="min-h-[38px] px-2 rounded-[8px] border border-[#E3E3E3] bg-white text-[13px]"
                  >
                    <option>Unisex</option>
                    <option>Hombre</option>
                    <option>Mujer</option>
                    <option>Niño</option>
                    <option>Niña</option>
                  </select>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const clean = quickName.trim();
                    if (!clean) return;
                    addProduct({
                      sku: "NEW-" + Math.floor(Math.random() * 900 + 100),
                      name: clean,
                      category: quickCat,
                      priceCOP: Math.max(0, Number(quickPrice) || 0),
                      description: "Agregado desde Nueva transmisión.",
                      image: "/images/product-basic.png",
                      variants: [
                        { size: "S", stock: 5 },
                        { size: "M", stock: 10 },
                        { size: "L", stock: 5 },
                      ],
                      cueStartSec: products.length * 30,
                      cueEndSec: (products.length + 1) * 30,
                    });
                    setQuickName("");
                    setShowQuickAdd(false);
                  }}
                  className="min-h-[38px] px-3.5 rounded-[8px] bg-[#141414] text-white text-[12px] font-medium"
                >
                  Guardar
                </button>
              </div>
            )}
            {hasOverlap && (
              <div className="flex items-center gap-2 p-3 rounded-[8px] border border-[#141414] bg-[#F6F6F6] text-[13px] font-medium">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                Un intervalo se cruza con el anterior. Ajusta los tiempos antes de programar.
              </div>
            )}
            <div className="flex flex-col gap-2">
              {products.map((p, idx) => {
                const cue = getCue(p.id, idx);
                return (
                  <div
                    key={p.id}
                    className={`flex flex-wrap items-center justify-between gap-3 p-3 rounded-[10px] border ${
                      cue.included ? "border-[#141414] bg-white" : "border-[#E3E3E3] bg-[#F6F6F6] opacity-70"
                    }`}
                  >
                    <label className="flex items-center gap-3 min-w-0 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={cue.included}
                        onChange={(e) => updateCue(p.id, idx, { included: e.target.checked })}
                        className="w-4 h-4 accent-[#141414]"
                      />
                      <img src={p.image} alt={p.name} className="w-11 h-11 rounded-[8px] object-cover border border-[#E3E3E3]" />
                      <div className="min-w-0">
                        <p className="text-[14px] font-semibold truncate">{p.name}</p>
                        <p className="text-[12px] text-[#565656] tabular-nums">{formatCOP(p.priceCOP)}</p>
                      </div>
                    </label>

                    {mode === "Pregrabada" && cue.included && (
                      <div className="flex items-center gap-2 text-[12px]">
                        <label className="flex items-center gap-1">
                          Desde
                          <input
                            type="number"
                            min="0"
                            value={cue.startSec}
                            onChange={(e) => updateCue(p.id, idx, { startSec: Number(e.target.value) || 0 })}
                            className="w-16 min-h-[36px] px-2 rounded-[6px] border border-[#E3E3E3] tabular-nums"
                          />
                        </label>
                        <label className="flex items-center gap-1">
                          Hasta
                          <input
                            type="number"
                            min="1"
                            value={cue.endSec}
                            onChange={(e) => updateCue(p.id, idx, { endSec: Number(e.target.value) || 0 })}
                            className="w-16 min-h-[36px] px-2 rounded-[6px] border border-[#E3E3E3] tabular-nums"
                          />
                        </label>
                        <span className="text-[#565656]">seg</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* PASO 3 · CHAT INTELIGENTE */}
        {step === 2 && (
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-[18px] font-semibold">Chat inteligente</h2>
                <p className="text-[13px] text-[#565656]">Prepara mensajes para cada momento del video.</p>
              </div>
              <label className="inline-flex items-center gap-2 cursor-pointer min-h-[44px]">
                <span className="text-[14px] font-medium">{chatEnabled ? "Activado" : "Desactivado"}</span>
                <input
                  type="checkbox"
                  checked={chatEnabled}
                  onChange={(e) => setChatEnabled(e.target.checked)}
                  className="w-5 h-5 accent-[#141414]"
                />
              </label>
            </div>

            {chatEnabled && (
              <>
                <div className="inline-flex p-1 rounded-[8px] bg-[#EBEBEB] w-fit">
                  {(["Manual", "Automático", "Híbrido"] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setChatMode(m)}
                      className={`px-3 py-1.5 rounded-[6px] text-[13px] font-medium ${
                        chatMode === m ? "bg-white text-[#141414]" : "text-[#565656]"
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>

                {/* Descripción dinámica según la pestaña */}
                <p className="text-[13px] text-[#565656]">
                  {chatMode === "Manual" && "Escribe tus mensajes o sube una tabla CSV/Excel con formato tiempo,texto."}
                  {chatMode === "Automático" && "La IA prepara la secuencia completa de mensajes según tus productos y tono."}
                  {chatMode === "Híbrido" && "Combina mensajes generados con IA, tu archivo CSV/Excel y ediciones manuales."}
                </p>

                {/* Acciones diferenciadas */}
                <div className="flex flex-wrap gap-2">
                  {(chatMode === "Automático" || chatMode === "Híbrido") && (
                    <button
                      type="button"
                      onClick={() => {
                        setMessages([
                          { id: "ia-1", timeSec: 5, text: "¡Bienvenidos a la transmisión! Cuéntennos qué talla buscan." },
                          { id: "ia-2", timeSec: 32, text: "Ya estamos mostrando el segundo producto. Revisa colores y tallas en Comprar." },
                          { id: "ia-3", timeSec: 62, text: "Aprovecha el combo disponible antes de que termine el video." },
                        ]);
                      }}
                      className="min-h-[40px] px-4 rounded-[8px] bg-[#141414] text-white text-[13px] font-medium hover:opacity-90"
                    >
                      Generar mensajes con IA
                    </button>
                  )}

                  {(chatMode === "Manual" || chatMode === "Híbrido") && (
                    <label className="inline-flex items-center min-h-[40px] px-4 rounded-[8px] border border-[#141414] bg-white text-[13px] font-medium cursor-pointer hover:bg-[#EBEBEB]">
                      Subir CSV / Excel de mensajes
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
                            const imported: ScriptMessage[] = [];
                            lines.forEach((line, idx) => {
                              if (idx === 0 && line.toLowerCase().includes("tiempo")) return;
                              const [timeRaw, ...rest] = line.split(",");
                              const text = rest.join(",").trim().replace(/^"|"$/g, "").slice(0, 240);
                              if (!text) return;
                              let sec = Number(timeRaw) || 0;
                              if (timeRaw && timeRaw.includes(":")) {
                                const parts = timeRaw.split(":").map((n) => Number(n) || 0);
                                sec = parts.length === 3 ? parts[0] * 3600 + parts[1] * 60 + parts[2] : parts[0] * 60 + parts[1];
                              }
                              imported.push({ id: `csv-${Date.now()}-${idx}`, timeSec: Math.max(0, sec), text });
                            });
                            if (imported.length > 0) {
                              setMessages((prev) => [...prev, ...imported].sort((a, b) => a.timeSec - b.timeSec));
                            }
                          };
                          r.readAsText(f);
                        }}
                      />
                    </label>
                  )}
                </div>

                {(chatMode === "Manual" || chatMode === "Híbrido") && (
                  <div className="flex flex-wrap gap-2">
                    <input
                      type="number"
                      min="0"
                      value={newMsgTime}
                      onChange={(e) => setNewMsgTime(e.target.value)}
                      placeholder="Seg"
                      className="w-20 min-h-[42px] px-3 rounded-[8px] border border-[#E3E3E3] text-[14px] tabular-nums"
                    />
                    <input
                      value={newMsgText}
                      maxLength={240}
                      onChange={(e) => setNewMsgText(e.target.value)}
                      placeholder="Escribe un mensaje programado (máx. 240 caracteres)..."
                      className="flex-1 min-w-[200px] min-h-[42px] px-3 rounded-[8px] border border-[#E3E3E3] text-[14px]"
                    />
                    <button
                      type="button"
                      onClick={handleAddMessage}
                      className="inline-flex items-center gap-1 min-h-[42px] px-4 rounded-[8px] bg-[#141414] text-white text-[13px] font-medium"
                    >
                      <Plus className="w-4 h-4" /> Agregar
                    </button>
                  </div>
                )}

                <div className="divide-y divide-[#E3E3E3] border border-[#E3E3E3] rounded-[10px]">
                  {messages.map((m) => (
                    <div key={m.id} className="flex items-center justify-between gap-3 p-3 text-[13px]">
                      <span className="px-2 py-0.5 rounded-[6px] bg-[#EBEBEB] font-medium tabular-nums shrink-0">
                        {fmtTime(m.timeSec)}
                      </span>
                      <span className="flex-1">{m.text}</span>
                      <button
                        type="button"
                        onClick={() => setMessages((prev) => prev.filter((x) => x.id !== m.id))}
                        aria-label="Eliminar mensaje"
                        className="w-[34px] h-[34px] rounded-[6px] border border-[#E3E3E3] inline-flex items-center justify-center hover:bg-[#EBEBEB]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        )}

        {/* PASO 4 · REVISAR */}
        {step === 3 && (
          <div className="flex flex-col gap-4">
            {scheduled ? (
              <div className="p-5 rounded-[12px] bg-[#F6F6F6] border border-[#E3E3E3] flex flex-col gap-3">
                <div className="inline-flex items-center gap-2 text-[16px] font-semibold">
                  <Check className="w-5 h-5" /> Emisión guardada y programada
                </div>
                <p className="text-[14px] text-[#565656]">
                  <strong>{title}</strong> · {mode} · {includedCues.length} productos vinculados.
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <code className="px-3 py-2 rounded-[8px] bg-white border border-[#E3E3E3] text-[13px]">{shareUrl}</code>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(shareUrl);
                      setCopied(true);
                      setTimeout(() => setCopied(false), 2000);
                    }}
                    className="inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-[8px] bg-[#141414] text-white text-[13px] font-medium"
                  >
                    <Copy className="w-4 h-4" /> {copied ? "Copiado" : "Copiar enlace"}
                  </button>
                  <Link
                    to="/transmisiones"
                    className="inline-flex items-center min-h-[40px] px-3 rounded-[8px] border border-[#E3E3E3] bg-white text-[13px] font-medium"
                  >
                    Ver en Transmisiones
                  </Link>
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-2 text-[14px]">
                <p><strong>Título:</strong> {title}</p>
                <p><strong>Modalidad:</strong> {mode}{mode === "Pregrabada" && loop24h ? " · Bucle 24 h" : ""}{mode === "Pregrabada" && startFromZero ? " · Desde 0:00 por visitante" : ""}</p>
                <p><strong>Video:</strong> {videoFile ? `${videoFile.name} (${fmtTime(videoFile.durationSec)})` : mode === "Pregrabada" ? "Aún no has subido archivo MP4" : "Directo vía OBS"}</p>
                <p><strong>Productos:</strong> {includedCues.length} seleccionados</p>
                <p><strong>Chat inteligente:</strong> {chatEnabled ? `${messages.length} mensajes · ${chatMode}` : "Chat desactivado"}</p>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Pie del asistente */}
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          disabled={step === 0}
          onClick={() => setStep((s) => Math.max(0, s - 1))}
          className="min-h-[44px] px-4 rounded-[8px] border border-[#E3E3E3] bg-white text-[14px] font-medium disabled:opacity-40"
        >
          Atrás
        </button>
        {step < 3 ? (
          <button
            type="button"
            disabled={step === 1 && hasOverlap}
            onClick={() => setStep((s) => s + 1)}
            className="min-h-[44px] px-5 rounded-[8px] bg-[#141414] text-white text-[14px] font-medium hover:opacity-90 disabled:opacity-40"
          >
            Continuar
          </button>
        ) : (
          <button
            type="button"
            onClick={handlePublish}
            className="min-h-[44px] px-5 rounded-[8px] bg-[#141414] text-white text-[14px] font-medium hover:opacity-90"
          >
            {mode === "Pregrabada" ? "Programar emisión" : "Iniciar directo"}
          </button>
        )}
      </div>
    </div>
  );
}
