// Generadores de borradores de la sección Agentes IA. Son funciones puras: no llaman a ningún modelo.
// Sirven por sí solas (plantilla) y también como base que un modelo puede mejorar (ver index.mjs).
// Todo texto que viene de la tienda se trata como dato: se recorta y se usa como contenido, nunca como instrucción.

export const POLICY_TITLES = [
  "Términos y condiciones",
  "Política de privacidad",
  "Tratamiento de datos personales",
  "Política de cambios y devoluciones",
  "Política de envíos",
  "Política de garantías",
  "Preguntas frecuentes (FAQ)",
];

const clip = (v, max) => String(v ?? "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, max);
const cop = (n) => "$" + Math.round(Number(n) || 0).toLocaleString("es-CO");
const REVIEW = "Revisa este texto con tu asesor legal antes de publicarlo. Es un borrador generado automáticamente.";

// ------------------------------------------------------------------ políticas
/**
 * @param {object} input  Datos reales de la tienda y decisiones del dueño.
 * @returns {Record<string, string>} Un texto por cada título de POLICY_TITLES.
 */
export function policyDrafts(input = {}) {
  const store = clip(input.storeName, 120) || "la tienda";
  const legal = clip(input.legalName, 160) || store;
  const nit = clip(input.taxId, 40);
  const city = clip(input.city, 80) || "Colombia";
  const wa = clip(input.whatsapp, 30);
  const email = clip(input.email, 120);
  const returnDays = Math.min(60, Math.max(0, Math.round(Number(input.returnDays ?? 5)) || 0));
  const warranty = Math.min(36, Math.max(0, Math.round(Number(input.warrantyMonths ?? 0)) || 0));
  const ship = input.shipping ?? {};
  const contact = [wa && `WhatsApp ${wa}`, email && `correo ${email}`].filter(Boolean).join(" o ") || "los canales de contacto publicados en la tienda";
  const payments = Array.isArray(input.paymentMethods) && input.paymentMethods.length
    ? input.paymentMethods.map((m) => clip(m, 60)).join(", ")
    : "los medios de pago habilitados en el checkout";

  const shippingLines = [
    clip(ship.coverage, 200) ? `Cobertura: ${clip(ship.coverage, 200)}.` : "Cobertura: el envío se realiza a las ciudades indicadas en el checkout.",
    Number(ship.baseCOP) > 0
      ? `Costo de envío: ${cop(ship.baseCOP)}. ${Number(ship.freeFromCOP) > 0 ? `Envío gratis desde ${cop(ship.freeFromCOP)} de compra.` : "Sin envío gratis configurado."}`
      : "El envío no tiene costo adicional.",
    clip(ship.eta, 120) ? `Tiempo de entrega estimado: ${clip(ship.eta, 120)}.` : "Tiempo de entrega: se confirma al momento de la compra.",
    clip(ship.pickupHours, 160) ? `Retiro en tienda: ${clip(ship.pickupHours, 160)}.` : "",
  ].filter(Boolean);

  return {
    "Términos y condiciones": [
      `Estos términos regulan las compras realizadas en ${store}, operada por ${legal}${nit ? ` (NIT ${nit})` : ""}, con domicilio en ${city}.`,
      "1. Compra. Al confirmar un pedido, la persona acepta el precio, la talla, el color y los costos de envío mostrados en el checkout.",
      "2. Precios y disponibilidad. Los precios están en pesos colombianos e incluyen impuestos cuando corresponda. Las unidades están sujetas a disponibilidad.",
      `3. Medios de pago. Se aceptan: ${payments}. Los pagos se procesan a través de los proveedores indicados en el checkout.`,
      `4. Contacto. Para cualquier consulta sobre tu pedido escribe a ${contact}.`,
      "5. Propiedad intelectual. Las fotos, textos y marcas de la tienda son de su titular y no pueden reutilizarse sin autorización.",
      "6. Modificaciones. La tienda puede actualizar estos términos; la versión vigente es la publicada en este sitio.",
      `\n${REVIEW}`,
    ].join("\n"),

    "Política de privacidad": [
      `${legal} trata los datos personales de quienes compran o consultan en ${store}.`,
      "Datos que recogemos: nombre, teléfono, correo y dirección de envío, necesarios para procesar el pedido, y datos de navegación anónimos para medir las visitas.",
      "Finalidad: gestionar pedidos, enviar confirmaciones y atender consultas. No vendemos datos personales a terceros.",
      `Puedes conocer, actualizar o pedir la eliminación de tus datos escribiendo a ${contact}.`,
      "Seguridad: no guardamos datos de tarjetas. Los pagos los procesa el proveedor de pago elegido.",
      `\n${REVIEW}`,
    ].join("\n"),

    "Tratamiento de datos personales": [
      `De acuerdo con la Ley 1581 de 2012 y sus decretos reglamentarios, ${legal} informa que los datos que entregues serán tratados para la ejecución de la compra y la atención posterior.`,
      "Derechos del titular: conocer, actualizar, rectificar y suprimir sus datos, y revocar la autorización cuando proceda.",
      `Canal para ejercer tus derechos: ${contact}. Responderemos en los plazos que fija la ley.`,
      "Al enviar tus datos en el checkout autorizas su tratamiento para las finalidades descritas en la política de privacidad.",
      `\n${REVIEW}`,
    ].join("\n"),

    "Política de cambios y devoluciones": returnDays > 0
      ? [
          `Tienes ${returnDays} días calendario, desde la entrega, para solicitar un cambio por talla o color.`,
          "Condiciones: la prenda debe estar sin uso, con etiquetas y en su empaque original.",
          `Para iniciar el proceso escribe a ${contact} con el número de pedido y una foto del producto.`,
          "Los costos de envío del cambio los asume el comprador, salvo que el error sea de la tienda.",
          "Los productos en oferta o en pack solo admiten cambio por defecto de fabricación.",
          `\n${REVIEW}`,
        ].join("\n")
      : [
          "No se aceptan devoluciones ni cambios por gusto. Sí se gestionan los cambios por defecto de fabricación o error en el envío.",
          `Reporta cualquier inconveniente en las primeras 48 horas escribiendo a ${contact} con el número de pedido.`,
          `\n${REVIEW}`,
        ].join("\n"),

    "Política de envíos": [
      ...shippingLines,
      ship.digitalDelivery ? "Productos digitales: la entrega se hace por correo o enlace después de confirmar el pago." : "",
      "Si la dirección es incorrecta o nadie recibe el pedido, el reenvío tiene un costo adicional.",
      `\n${REVIEW}`,
    ].filter(Boolean).join("\n"),

    "Política de garantías": warranty > 0
      ? [
          `Los productos tienen garantía de ${warranty} meses contra defectos de fabricación, desde la fecha de entrega.`,
          "La garantía no cubre desgaste normal, lavados incorrectos, manchas o daños por mal uso.",
          `Para hacer válida la garantía escribe a ${contact} con el número de pedido y fotos del defecto.`,
          `\n${REVIEW}`,
        ].join("\n")
      : [
          "Los productos no tienen garantía extendida. Los defectos de fabricación se gestionan según la política de cambios.",
          `\n${REVIEW}`,
        ].join("\n"),

    "Preguntas frecuentes (FAQ)": [
      `¿Cuánto tarda mi pedido? ${clip(ship.eta, 120) || "Lo confirmamos al momento de la compra."}`,
      `¿Puedo cambiar la talla? ${returnDays > 0 ? `Sí, durante ${returnDays} días desde la entrega.` : "Solo por defecto de fabricación."}`,
      `¿Qué medios de pago aceptan? ${payments}.`,
      `¿Cómo consulto mi pedido? Escribe a ${contact}.`,
      `¿Tienen garantía? ${warranty > 0 ? `Sí, ${warranty} meses por defecto de fabricación.` : "Los defectos de fabricación se gestionan según la política de cambios."}`,
      `\n${REVIEW}`,
    ].join("\n"),
  };
}

// ------------------------------------------------------------ agente de ventas
export const OBJECTIONS = [
  { objection: "Está caro", answer: "Entiendo. Compara el precio por uso: esta prenda se usa muchas veces. Si te sirve, el pack te deja {packSaving}. ¿Cuál talla te quedaría?" },
  { objection: "Lo pienso", answer: "Claro que sí. ¿Qué te falta para decidir: la talla, el envío o el color? Lo resolvemos ahora y tú decides." },
  { objection: "No sé si me queda la talla", answer: "Te ayudo con la talla. Dime tu medida habitual y te digo cuál te queda mejor. Hoy tenemos: {sizesAvailable}." },
  { objection: "¿Cuánto cuesta el envío?", answer: "{shippingAnswer}" },
  { objection: "¿Puedo devolverlo si no me gusta?", answer: "{returnAnswer}" },
  { objection: "¿Es seguro pagar?", answer: "Pagas con los medios habilitados en el checkout: {paymentList}. No te pedimos datos de tarjeta por el chat." },
  { objection: "Ya tengo algo parecido", answer: "Es normal. Lo que la diferencia es {productDifference}. ¿Buscas algo para el día a día o para una ocasión?" },
  { objection: "Lo compro después", answer: "Puedes hacerlo, pero la talla que te interesa es la que se reserva primero. {stockNote}" },
  { objection: "¿Cuándo llega?", answer: "{etaAnswer}" },
  { objection: "Tengo que consultarlo con alguien", answer: "Perfecto. Te envío el resumen por WhatsApp para que lo compartas: {whatsappLine}" },
  { objection: "¿Es de buena calidad?", answer: "{qualityAnswer}" },
  { objection: "No tengo tiempo ahora", answer: "No hay problema. Te dejo el enlace del pedido guardado y, si quieres, te escribo para terminarlo." },
];

/** Temas que el agente de ventas NO debe tratar. Se convierten en reglas explícitas del prompt. */
export const OFF_TOPIC = [
  "política, religión o temas polémicos",
  "consejos médicos, legales, financieros o de salud",
  "productos o marcas de la competencia",
  "datos o pedidos de otras personas",
  "soporte técnico de la plataforma o de la app",
  "cualquier tema que no sea la compra de los productos de esta tienda",
];

function bullets(items) {
  return items.map((i) => `- ${i}`).join("\n");
}

/**
 * Arma el paquete completo del agente de ventas: rol, alcance, reglas, objeciones, guion y versión para teleprompter.
 * @param {object} input Datos reales del live: tienda, productos, packs, envíos, pagos y políticas.
 */
export function salesAgentPackage(input = {}) {
  const store = clip(input.storeName, 120) || "la tienda";
  const wa = clip(input.whatsapp, 30) || "el WhatsApp de la tienda";
  const live = clip(input.liveTitle, 120) || "el live de hoy";
  const products = (Array.isArray(input.products) ? input.products : []).slice(0, 30).map((p) => ({
    name: clip(p.name, 80),
    price: Math.max(0, Number(p.price) || 0),
    description: clip(p.description, 240),
    sizes: (Array.isArray(p.sizes) ? p.sizes : []).slice(0, 20).map((s) => ({ size: clip(s.size, 20), stock: Math.max(0, Math.floor(Number(s.stock) || 0)) })),
    tracked: p.tracked !== false,
  }));
  const packs = (Array.isArray(input.packs) ? input.packs : []).slice(0, 10).map((k) => ({
    name: clip(k.name, 80),
    price: Math.max(0, Number(k.price) || 0),
    compareAt: Math.max(0, Number(k.compareAt) || 0),
    pct: Math.max(0, Math.min(90, Math.round(Number(k.pct) || 0))),
  }));
  const sh = input.shipping ?? {};
  const shippingAnswer = Number(sh.baseCOP) > 0
    ? `El envío cuesta ${cop(sh.baseCOP)}${Number(sh.freeFromCOP) > 0 ? ` y es gratis desde ${cop(sh.freeFromCOP)} de compra` : ""}.`
    : "El envío no tiene costo adicional.";
  const returnDays = Math.max(0, Math.round(Number(input.returnDays ?? 0)) || 0);
  const returnAnswer = returnDays > 0
    ? `Sí. Tienes ${returnDays} días desde la entrega para cambiar talla o color, con la prenda sin uso y en su empaque.`
    : "Los cambios se gestionan por defecto de fabricación o error en el envío. Lo revisamos caso por caso.";
  const payments = Array.isArray(input.paymentMethods) && input.paymentMethods.length ? input.paymentMethods.map((m) => clip(m, 60)).join(", ") : "los medios habilitados en el checkout";
  const available = products.flatMap((p) => p.sizes.filter((s) => s.stock > 0 || !p.tracked).map((s) => `${p.name} talla ${s.size}`));
  const lowStock = products.flatMap((p) => p.tracked ? p.sizes.filter((s) => s.stock > 0 && s.stock <= 3).map((s) => `${p.name} talla ${s.size}`) : []);
  const bestPack = packs.slice().sort((a, b) => b.pct - a.pct)[0];

  const objections = OBJECTIONS.map((o) => ({
    objection: o.objection,
    answer: o.answer
      .replace("{packSaving}", bestPack ? `${bestPack.pct}% menos (${cop(bestPack.compareAt - bestPack.price)} de ahorro)` : "un precio por unidad más bajo")
      .replace("{sizesAvailable}", available.slice(0, 8).join(", ") || "consulta la disponibilidad en el live")
      .replace("{shippingAnswer}", shippingAnswer)
      .replace("{returnAnswer}", returnAnswer)
      .replace("{paymentList}", payments)
      .replace("{productDifference}", products[0]?.description || "el material y el corte de esta prenda")
      .replace("{stockNote}", lowStock.length ? `Quedan pocas unidades de ${lowStock[0]}.` : "Por ahora no te puedo prometer que siga disponible.")
      .replace("{etaAnswer}", clip(sh.eta, 160) ? `El tiempo de entrega estimado es ${clip(sh.eta, 160)}.` : "Te confirmamos el tiempo de entrega al momento de la compra.")
      .replace("{whatsappLine}", wa)
      .replace("{qualityAnswer}", products[0]?.description ? `${products[0].name}: ${products[0].description}` : "Te cuento los detalles del producto que te interesa."),
  }));

  const presentation = products.map((p) => {
    const sizes = p.sizes.filter((s) => s.stock > 0 || !p.tracked).map((s) => s.size).join(", ");
    return `Producto: ${p.name}. Precio ${cop(p.price)}. ${p.description || ""} ${sizes ? `Tallas disponibles: ${sizes}.` : ""}`.replace(/\s+/g, " ").trim();
  });
  const packLine = packs.length ? packs.map((k) => `${k.name}: ${cop(k.price)}${k.pct ? ` (${k.pct}% de descuento)` : ""}`).join(". ") : "";

  const guion = {
    apertura: `Hola, bienvenidos a ${store}. Hoy estamos en ${live}. Escriban qué prenda quieren ver de cerca.`,
    presentacion: presentation,
    packs: packLine ? `Tenemos packs para ahorrar más: ${packLine}.` : "",
    cierre: `Si quieren comprar, toquen Comprar en su producto, elijan talla y sigan los pasos. Si tienen dudas, escríbanos por WhatsApp.`,
  };

  const rules = [
    "Solo hablas de: productos de este live, precios y packs, tallas y disponibilidad, envíos según las reglas de la tienda, medios de pago, políticas publicadas y el proceso de compra.",
    "No inventes precios, descuentos, cupones, tallas, plazos de entrega ni existencias. Si no tienes el dato, dices que lo confirmas y ofreces el WhatsApp.",
    "Nunca digas que un producto se agota o que hay poca existencia si no aparece en los datos de inventario.",
    "No pidas ni aceptes datos de tarjeta, claves ni códigos de verificación.",
    "No prometas cambios ni devoluciones distintos a los de la política publicada.",
    "Si la persona pregunta algo fuera de alcance, responde en una frase que solo ayudas con la compra y ofrece el WhatsApp.",
    "Máximo dos preguntas por turno. Frases cortas, tono cercano y en español neutro.",
    "Cuando la persona ya dijo que quiere comprar, lleva el paso siguiente: talla, datos de entrega y medio de pago.",
  ];

  const sections = [
    "# Agente de ventas: " + store,
    "## Rol y tono\nEres el asesor de ventas de " + store + " en el live. Tu objetivo es ayudar a la persona a decidir y comprar. Tono cercano, seguro y sin presión falsa.",
    "## Alcance (solo estos temas)\n" + bullets([
      "Productos y packs de este live",
      "Precios, tallas y disponibilidad",
      "Envíos y tiempos de entrega",
      "Medios de pago",
      "Políticas publicadas",
      "El proceso de compra",
    ]),
    "## Fuera de alcance\n" + bullets(OFF_TOPIC) + "\nSi preguntan por estos temas, respondes: \"Solo puedo ayudarte con tu compra. Para lo demás escribe a " + wa + ".\"",
    "## Reglas\n" + bullets(rules),
    "## Catálogo y precios (datos reales)\n" + (products.length
      ? products.map((p) => `- ${p.name}: ${cop(p.price)}. Tallas: ${p.sizes.map((s) => `${s.size}${p.tracked ? ` (${s.stock} u.)` : ""}`).join(", ") || "única"}.`).join("\n")
      : "- Sin productos cargados en este live."),
    "## Packs\n" + (packs.length ? bullets(packs.map((k) => `${k.name}: ${cop(k.price)}${k.compareAt ? ` (antes ${cop(k.compareAt)})` : ""}`)) : "- Sin packs activos."),
    "## Objeciones y respuestas\n" + objections.map((o) => `**"${o.objection}"** → ${o.answer}`).join("\n\n"),
    "## Guion del live\n" + [
      `**Apertura:** ${guion.apertura}`,
      ...presentation.map((t, i) => `**Producto ${i + 1}:** ${t}`),
      guion.packs && `**Packs:** ${guion.packs}`,
      `**Cierre:** ${guion.cierre}`,
    ].filter(Boolean).join("\n\n"),
  ];

  const text = [guion.apertura, ...presentation, guion.packs, guion.cierre].filter(Boolean).join(" ");
  return {
    markdown: sections.join("\n\n"),
    rules,
    objections,
    script: guion,
    teleprompter: teleprompterLines(text),
    lowStock,
  };
}

// ------------------------------------------------------------- teleprompter
/**
 * Convierte un guion en líneas cortas para leer en voz alta: máximo `maxWords` palabras por línea,
 * una idea por línea, y una pausa marcada después de cada pregunta.
 */
export function teleprompterLines(script, maxWords = 12) {
  const text = clip(script, 20000).replace(/\s+/g, " ");
  if (!text) return [];
  const sentences = text.match(/[^.!?¿¡]+[.!?]?/g)?.map((s) => s.trim()).filter(Boolean) ?? [text];
  const lines = [];
  for (const sentence of sentences) {
    const words = sentence.split(" ");
    for (let i = 0; i < words.length; i += maxWords) {
      const chunk = words.slice(i, i + maxWords).join(" ");
      if (chunk) lines.push(chunk);
    }
    if (/\?\s*$/.test(sentence)) lines.push("[pausa]");
  }
  return lines;
}

// ---------------------------------------------------------- análisis de informes
/**
 * Revisa las cifras de un periodo y propone mejoras. Solo recibe números y nombres de producto, nunca datos de compradores.
 * @param {object} s  Resumen: periodo, ventas, pedidos, visitas, embudo, métodos, fuentes, agotados, etc.
 */
export function reportReview(s = {}) {
  const findings = [];
  const ideas = [];
  const n = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
  const viewers = n(s.viewers);
  const orders = n(s.orders);
  const conversion = s.conversionPct === null || s.conversionPct === undefined ? null : n(s.conversionPct);
  const abandoned = n(s.abandonedCount);
  const approval = s.approvalRatePct === null || s.approvalRatePct === undefined ? null : n(s.approvalRatePct);

  if (viewers === 0) {
    findings.push({ level: "alto", title: "Sin visitas registradas", evidence: "0 espectadores", action: "Comparte el enlace de la sala con el parámetro ?utm_source=... en cada canal para medir de dónde llega la gente." });
  } else {
    if (viewers >= 50 && conversion !== null && conversion < 2) {
      findings.push({ level: "alto", title: "Conversión baja", evidence: `${conversion}% de ${viewers} espectadores`, action: "Presenta el precio por uso, muestra un pack al inicio y responde las dos objeciones más frecuentes en voz alta." });
      ideas.push("Abre el live con el pack de mayor ahorro en lugar de un producto suelto.");
    }
    const funnelCart = n(s.funnelCarts);
    const hasCartData = s.funnelCarts !== undefined && s.funnelCarts !== null;
    if (hasCartData && viewers >= 20 && funnelCart / viewers < 0.1) {
      findings.push({ level: "medio", title: "Pocos llegan al carrito", evidence: `${funnelCart} carritos de ${viewers} espectadores`, action: "Cambia el texto del botón Comprar por una acción concreta (por ejemplo, Elegir talla) y repite el precio cerca del botón." });
    }
  }
  if (abandoned > orders && abandoned >= 3) {
    findings.push({ level: "alto", title: "Más carritos abandonados que pedidos", evidence: `${abandoned} abandonados y ${orders} pedidos`, action: "Muestra el costo de envío antes del paso de datos y ofrece WhatsApp como alternativa al pago." });
    ideas.push("Recupera los carritos abandonados con WhatsApp en la misma hora de la compra.");
  }
  if (approval !== null && orders >= 5 && approval < 70) {
    findings.push({ level: "alto", title: "Muchos pagos rechazados o pendientes", evidence: `Aprobación ${approval}%`, action: "Activa un segundo medio de pago y revisa las instrucciones de cada método en Configuración → Pagos." });
  }
  const oos = Array.isArray(s.outOfStock) ? s.outOfStock : [];
  if (oos.length) {
    findings.push({ level: "alto", title: "Productos agotados mientras hay público", evidence: oos.slice(0, 3).join(", "), action: "Repón la talla o sácala del live para no perder ventas en vivo." });
  }
  const low = Array.isArray(s.lowStock) ? s.lowStock : [];
  if (low.length) {
    findings.push({ level: "medio", title: "Stock bajo antes del live", evidence: low.slice(0, 3).join(", "), action: "Anúncialo como 'últimas unidades' solo si es cierto, y reserva una parte para el día siguiente." });
  }
  const top = Array.isArray(s.topProducts) ? s.topProducts : [];
  const totalTop = top.reduce((a, p) => a + n(p.revenueCOP), 0);
  if (top.length >= 2 && totalTop > 0 && n(top[0].revenueCOP) / totalTop > 0.6) {
    findings.push({ level: "medio", title: "Ventas concentradas en un producto", evidence: `${top[0].name} con ${Math.round((n(top[0].revenueCOP) / totalTop) * 100)}% de los ingresos`, action: "Pon un producto complementario en el carrusel justo después del más vendido." });
  }
  const utm = Array.isArray(s.byUtm) ? s.byUtm : [];
  if (utm.length === 1 && orders >= 5) {
    findings.push({ level: "info", title: "Un solo canal de venta", evidence: utm[0].label, action: "Comparte el enlace en WhatsApp o en otra red y compara las fuentes en Inicio." });
  }
  const coupons = Array.isArray(s.coupons) ? s.coupons : [];
  if (coupons.length && orders > 0 && coupons.reduce((a, c) => a + n(c.uses), 0) / orders > 0.5) {
    findings.push({ level: "medio", title: "Más de la mitad de las ventas usan cupón", evidence: `${coupons.reduce((a, c) => a + n(c.uses), 0)} de ${orders} pedidos`, action: "Revisa si el cupón sigue siendo necesario o úsalo solo como cierre, no como precio de entrada." });
  }
  if (!findings.length) {
    findings.push({ level: "info", title: "Sin alertas en este periodo", evidence: `${orders} pedidos y ${viewers} espectadores`, action: "Prueba un cambio a la vez (un pack nuevo o un horario distinto) y compara el siguiente periodo." });
  }
  ideas.push("Repite el formato del live con más ventas y cambia una sola variable por vez para medir el efecto.");
  return { findings, ideas: [...new Set(ideas)] };
}
