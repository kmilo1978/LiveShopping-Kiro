# ANALISIS_ANALITICA_AGENTES.md — Analítica comercial avanzada y ecosistema de agentes IA

- **Fecha:** 2026-12-28
- **Base:** `main` en el commit `dc7e342`.
- **Alcance de la revisión:** `app/src/data/analytics.ts`, `app/src/data/events.ts`, `app/server/ai/*`, `app/src/pages/AgentesPage.tsx`, `app/src/components/AgentAssistants.tsx` y `PLAN_MAESTRO_BACKEND.md`. No es la auditoría completa del repositorio.
- **Estado:** propuesta. Nada de esto está aprobado ni implementado.

## 1. Analítica comercial avanzada

### 1.1 Problema de fondo
Los eventos (`view`, `product_click`, `add_to_cart`, `begin_checkout`, `checkout_data`, `purchase`) se guardan en el `localStorage` del navegador del comprador (`mi_tienda_events_v1`). El panel Inicio calcula con los eventos de su propio navegador. Los eventos de un comprador que entra desde otro dispositivo no llegan al panel. Hasta que los eventos se guarden en el servidor, los indicadores de audiencia no son reales.

Limitaciones adicionales del esquema actual:
- `product_click` se emite al abrir el selector de talla y no guarda qué producto se tocó.
- Los eventos no registran el minuto del video, el presentador ni la fuente de la visita (directo, QR, WhatsApp, clip).
- Las ventas guardan `broadcast` y `utm`, pero no el segmento de video.

### 1.2 Estado de cada indicador

| Indicador | Estado hoy | Qué falta |
|---|---|---|
| Ventas por producto | Existe (`topProducts`) | Datos desde el servidor |
| Ticket promedio | Existe | Datos desde el servidor |
| Conversión por transmisión | Existe (`byBroadcast`) | Datos desde el servidor |
| Carritos abandonados | Existe (30 min de inactividad) | Datos desde el servidor |
| Rentabilidad | Parcial: solo productos con `costCOP` | Costos completos; aviso de cobertura (ya existe) |
| Espectadores únicos | Aproximado, por navegador | Registro en servidor con identificador de sesión |
| Productos más consultados | No se puede | Guardar el producto en cada evento |
| ROAS y costo de adquisición | No se puede | Gasto en anuncios por campaña (ingreso manual al inicio) |
| Tiempo promedio de visualización | No existe | Señal de presencia cada 15 s |
| Retención por minuto | No existe | Señal de presencia y posición del video |
| Interacción por minuto | No existe | Chat, corazones y clics persistidos con el minuto |
| Ventas atribuidas a segmentos de video | No existe | Registro de qué producto presenta el operador y desde qué minuto |
| Línea de tiempo Video → Producto → Interacciones → Clics → Carritos → Ventas | No existe | Los dos puntos anteriores |
| Conversión por presentador | No existe | Entidad "presentador" asociada a la transmisión |
| Conversión por clip | No existe | Depende del Módulo C (clips) |
| Ventas asistidas por IA | No existe | Hoy el chat con IA es simulado |
| Carritos recuperados | No existe | Recuperación real (Módulo 16) |
| Ventas recuperadas por WhatsApp | No existe | Integración con Lety.ai y atribución |

### 1.3 Diseño propuesto
Extiende el Módulo 17 del plan maestro (`analytics_events`, `POST /api/public/events`), sin crear una estructura paralela.

- **Tabla `analytics_events`:** solo inserción. Campos: `store_id`, `broadcast_id`, `session_id`, `type`, `product_id`, `video_second`, `source`, `value_cop`, `is_demo`, `ts`.
- **Ingesta:** `POST /api/public/events` en lotes. La tienda se resuelve por el `slug` de la sala. Límite de frecuencia por IP y sesión, deduplicación y tamaño máximo del lote. Los eventos de una tienda con `is_demo = true` se marcan y nunca entran en agregados reales.
- **Presencia:** señal cada 15 s con el segundo del video. Se agrega por minuto en `daily_metrics` o una tabla de retención. No se guarda un evento por segundo.
- **Segmentos:** cuando el operador fija un producto en la sala de control se guarda `broadcast_segments` (transmisión, producto, segundo de inicio y fin).
- **Atribución:** una compra se asigna al segmento activo en la ventana anterior al clic (ventana configurable, por defecto 5 minutos). Se documenta como atribución al último segmento, no como causalidad.
- **Cálculos:** las funciones de `analytics.ts` son puras y tienen pruebas. Se reutilizan y se alimentan desde `GET /api/analytics/*`.
- **Costo adicional:** solo PostgreSQL. Sin servicios externos de pago.
- **Gasto en anuncios:** campo manual por campaña/UTM para ROAS y costo de adquisición. La conexión con Meta o Google queda como mejora posterior.

### 1.4 Orden sugerido
1. Persistir eventos en servidor y corregir `product_click` para incluir el producto.
2. Presencia y retención por minuto.
3. Segmentos de video y línea de tiempo.
4. ROAS y costo de adquisición.
5. Conversión por presentador.
6. Conversión por clip, ventas asistidas por IA y ventas por WhatsApp, cuando existan sus módulos.

### 1.5 Dependencias
- Pedidos y transmisiones en base de datos (Módulos 5, 11, 14): sin ellos solo se puede hacer el paso 1.
- Módulo 16 para carritos recuperados.
- Módulo 7 para ventas asistidas por IA.
- Módulo C y la integración con Lety.ai para conversión por clip y por WhatsApp.

### 1.6 Criterios de aceptación
- Un evento enviado desde un celular aparece en el panel abierto en otro dispositivo.
- Los eventos de la tienda demo no cambian ningún indicador real.
- Enviar el mismo evento dos veces no lo duplica.
- Los KPIs de `/inicio` coinciden al peso con los pedidos aprobados del periodo.
- Cada indicador sin datos suficientes muestra "sin datos" y no un cero engañoso.
- Pruebas de cálculo con datos conocidos para retención, atribución y ROAS.

## 2. Ecosistema de agentes IA

### 2.1 Estado actual
- Conexiones cifradas (AES-256-GCM) con OpenRouter, NVIDIA, OpenAI, Anthropic, Gemini y Meta (`store_ai_providers`, migración `0003`).
- Un solo proveedor activo por tienda, usado por todos los agentes.
- `POST /api/ai/generate` con tipos de tarea fijos. Si no hay proveedor responde con plantilla y lo avisa.
- Página `/agentes` con tres pestañas: Conexiones, Agente de ventas y Revisar informes.
- "Revisar informes" usa reglas fijas (`reportReview`), no un modelo.
- Cada llamada pide un máximo de 4.000 tokens. No encontré registro de consumo ni límites.

### 2.2 Brecha por agente

| Agente | Qué hay hoy | Qué falta | Depende de |
|---|---|---|---|
| Productor | Guion y teleprompter, dentro de "Agente de ventas" | Planificación de transmisiones, organización de productos, cronograma de promociones | Módulos 5 y 6 |
| Vendedor | Paquete de prompt para Lety, 12 objeciones, alcance limitado a la venta | Chat en vivo real, base de conocimiento validada | Módulo 7 |
| Optimización comercial | Nada | Análisis de comportamiento, upselling, productos complementarios, embudo | Sección 1 y Módulo 12 |
| Editor | Nada | Segmentos, clips, subtítulos, vinculación de productos | Módulo C |
| Analista | Reglas fijas en `reportReview` | Comparación entre transmisiones y recomendaciones sobre datos reales | Sección 1 |
| Seguimiento | Nada | Integración con Lety.ai, recuperación de carritos, seguimiento | Módulos 7 y 16 y decisión de Composio |

### 2.3 Arquitectura propuesta
- **Registro de agentes por tienda** (`store_ai_agents`): agente, proveedor y modelo, interruptor, modalidad (`manual`, `asistida`, `automatica`) y límites diario y mensual.
- **Registro de consumo** (`ai_usage_log`): agente, proveedor, modelo, tokens de entrada y salida, costo estimado, duración, resultado y error. Sin guardar el contenido de las conversaciones ni claves.
- **Lectura de tokens:** los proveedores devuelven el uso en su respuesta. Hoy `callProvider` solo devuelve el texto y hay que ampliarlo.
- **Límites:** si el límite del agente se agota, responde con plantilla y avisa. Nunca falla en silencio.
- **Regla común:** la IA recibe precios, inventario y promociones desde el servidor como datos de entrada y no puede inventarlos ni modificarlos. La modalidad automática solo ejecuta reglas autorizadas de antemano. Las salidas que citen cifras se validan contra los datos de entrada.
- **Permisos:** configurar modelos y límites requiere rol `admin`. Usar los agentes requiere `operator`, como hoy.
- **Interfaz:** reorganizar `/agentes` por agente (modelo, límite, consumo e interruptor), sin construir seis pantallas a la vez.

### 2.4 Orden sugerido
1. Registro de consumo y límites (base de todo lo demás).
2. Analista.
3. Productor.
4. Vendedor.
5. Optimización, Editor y Seguimiento, cuando existan sus dependencias.

### 2.5 Criterios de aceptación
- Cada agente puede usar un proveedor y modelo distinto.
- Al superar el límite de un agente, responde con plantilla y lo indica.
- Cada llamada deja un registro con tokens y costo estimado, visible para admin.
- Ningún agente devuelve un precio o descuento que no venga de la base de datos (prueba automática).
- Un usuario `operator` no puede cambiar modelos ni límites.

## 3. Backlog evaluado una por una (2026-12-29)

Evaluación pedida por el dueño: "dime realmente qué sí vale la pena, qué mejora el sistema y qué eliminarías".

Complejidad: **S** = horas, **M** = 1 a 3 días, **L** = 1 a 2 semanas, **XL** = más de 2 semanas. Es criterio de revisión, no medición.

| Idea | Impacto real | Depende de | Complejidad | Costo adicional | Riesgo | Recomendación |
|---|---|---|---|---|---|---|
| Códigos QR con atribución | Medio: dice de dónde llega la gente | Eventos en servidor (ya listos) y QR y UTM (ya existen) | S | Ninguno | Bajo | **Hacer.** Pendiente anotado (P2) |
| PWA (instalar como app) | Bajo hoy: no hay tráfico que lo pida | Nada | S | Ninguno | Medio: el caché puede servir respuestas viejas del API | **Esperar.** Primero que haya compradores reales |
| Listas de espera | Bajo: no hay inventario real que se agote | Inventario y consentimiento | M | Ninguno | Bajo | **Esperar** |
| Ofertas flash con vigencia | Alto: es la mecánica del live shopping | Precios validados en servidor (Módulos 11 y 12) | M | Ninguno | Alto si el precio se calcula en el navegador | **Hacer después de pedidos.** Pendiente anotado (P3) |
| Plantillas por industria | Bajo: optimiza algo que todavía no funciona | Demo guiada (Módulo G) | M | Ninguno | Bajo | **Esperar** |
| Encuestas y votaciones en vivo | Medio: sube la interacción | Tiempo real persistente (hoy la transmisión vive en memoria) | M | Ninguno | Medio | **Esperar** |
| Pruebas A/B | Nulo hoy: sin tráfico no hay resultado válido | Analítica real y volumen de visitas | L | Ninguno | Alto: decidir con muestras pequeñas lleva a conclusiones falsas | **Eliminar del backlog cercano** |
| Páginas de aterrizaje con video | Medio | Módulo D (videos comprables) | L | Ninguno | Medio | **Esperar** |
| Fidelización (puntos) | Bajo: premia compras que todavía no se registran | Identidad del comprador con consentimiento | L | Ninguno | Medio: datos personales, Ley 1581 | **Esperar** |
| Referidos y afiliados | Medio a futuro | Atribución, comisiones y antifraude | L | Ninguno | Alto: dinero a terceros sin control de fraude | **Esperar** |
| Marca blanca | Bajo: es venta a otros, no al comprador | Dominios propios | L | Certificados y DNS | Medio | **Esperar** |
| Cuenta de agencia con varias tiendas | Bajo hoy: una sola tienda | `stores` y `store_members` ya existen; faltan interfaz y permisos | L | Ninguno | Medio: fugas de datos entre tiendas | **Esperar** |
| Compras grupales | Bajo | Retención de pagos | XL | Comisiones y retenciones | Alto | **Eliminar** |
| Subastas | Bajo | Pagos y aspectos legales | XL | Asesoría legal | Alto: regulación de subastas en Colombia | **Eliminar** |
| Recomendación de tallas | Medio: reduce devoluciones | Medidas de las prendas | M | Ninguno | Medio | **Bloqueada.** Choca con la decisión vigente de no guardar medidas. Sin decisión nueva, no se desarrolla |

**Resumen:** de 15 ideas, 1 se hace pronto (QR), 1 después de pedidos (ofertas flash), 3 se eliminan (pruebas A/B, compras grupales, subastas), 1 está bloqueada (tallas) y 9 esperan a que exista el sistema del que dependen.

### 3.1 Hallazgos de la auditoría del código (2026-12-29)

Medidos sobre `main` = `ddf8655`, no estimados.

1. **Crítico — el vendedor nunca ve los pedidos reales.** El comprador escribe su pedido en el `localStorage` de **su propio** navegador (`app/src/pages/BuyerRoomPage.tsx:798`) y el panel lo lee del `localStorage` del navegador **del vendedor** (`app/src/pages/AdminSimplePages.tsx`). Son dos navegadores distintos: el pedido no llega. Checkout, pedidos y pagos no tienen **ningún** endpoint, **ninguna** prueba y **ninguna** tabla.
2. **20 claves `mi_tienda_*` con datos de negocio viven en el navegador.** Si el dueño borra el historial, pierde los datos. Si cambia de computador, no los ve.
3. **Desbalance de esfuerzo.** Agentes IA: 10 de 26 endpoints (38%) y 118 de 287 pruebas (42%). Transmisiones, carrito, checkout, pedidos y pagos juntos: 0 endpoints, 0 pruebas, 0 tablas.
4. **La transmisión es una variable en memoria** en `app/server/index.mjs`, con una sola emisión escrita a mano. Al reiniciar el servidor se pierde.
5. **Avance real del plan:** de 20 módulos, 3 cerrados y 1 parcial. Las funciones nuevas de las últimas sesiones no estaban en el plan maestro.

**Conclusión de la auditoría:** las funciones de IA están bien hechas y probadas; el problema no es su calidad sino dónde se invirtió el esfuerzo. La recomendación es **congelar Agentes IA sin borrar nada** y pasar el esfuerzo a pedidos en base de datos, que es lo único que bloquea que la tienda venda de verdad.

### 3.2 Dos archivos demasiado grandes

`AdminSimplePages.tsx` tiene 2.844 líneas y `BuyerRoomPage.tsx` 2.575. Cualquier cambio en pedidos tocará los dos. Conviene partirlos **durante** el trabajo de pedidos, no en una tarea aparte de "limpieza" que no agrega función.

## 4. Decisiones del dueño (2026-12-28)
1. **Aprobada:** la analítica mantiene siempre los datos demo separados de los reales.
2. **Aprobada:** el gasto en anuncios se ingresa manualmente al inicio. Conectar Meta o Google se evalúa después.
3. **Reabierta:** la decisión "sin peso ni medidas de la prenda" se reabre solo para evaluar la recomendación de tallas. No hay una nueva decisión todavía. Hasta definirla, el catálogo sigue sin medidas de la prenda y la recomendación de tallas no se desarrolla.
4. **Aprobado:** el orden de las secciones 1.4 y 2.4. Cada paso se implementa en su propia rama y Pull Request, y solo después de la Fase 1 cuando dependa de ella.

**Primera tarea derivada:** persistir los eventos en el servidor y corregir `product_click` para que incluya el producto (sección 1.4, paso 1). **Hecho** en el Pull Request #10.

### 4.1 Decisiones del dueño (2026-12-29)
5. **Aprobado:** tres tareas quedan como **pendientes anotados**, no se implementan ahora:
   - **P1 — Resolver la tienda por la URL** (hoy la sala pública depende del `slug` fijo). "Esto lo hacemos luego, guárdalo en pendientes".
   - **P2 — Códigos QR con atribución.** "Lo dejo en pendiente para implementar".
   - **P3 — Fechas de vigencia en las ofertas.** Va después de que los pedidos estén en base de datos.
6. **Aprobado:** `RESUMEN_PARA_AGENTE.md` se actualiza al cerrar **cada** sesión, con el estado, los pendientes y el registro de la sesión. Regla añadida a `AGENTS.md`, sección 4.
7. **Aprobado solo para esta vez:** el agente escribió `AI_KEYS_SECRET` en el `.env` local por pedido explícito del dueño ("soluciona ya"), pese a la regla de la sección 5 de `AGENTS.md`. **La regla sigue vigente**: queda pendiente que el dueño decida si la cambia de forma permanente.

### 4.2 Decisiones pendientes de respuesta del dueño
1. ¿Se empieza por los pedidos en base de datos (hallazgo crítico) antes que cualquier función nueva?
2. ¿Se congelan los Agentes IA hasta que la tienda pueda vender, sin borrar el código?
3. ¿Se eliminan del backlog las pruebas A/B, las compras grupales y las subastas?
4. ¿Se cambia de forma permanente la regla de `AGENTS.md` sobre escribir secretos en `.env`?
