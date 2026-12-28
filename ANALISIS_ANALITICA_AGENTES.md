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

## 3. Backlog a evaluar

Estimaciones de complejidad: criterio de revisión, no medición.

| Idea | Complejidad | Depende de | Recomendación |
|---|---|---|---|
| Códigos QR con atribución | Baja | Eventos en servidor (ya hay QR y UTM) | Pronto |
| PWA | Baja | Nada. Cuidar que el caché no guarde respuestas del API | Pronto |
| Listas de espera | Baja | Inventario y consentimiento | Pronto |
| Ofertas flash | Media | Precios validados en servidor (Módulos 11 y 12) | Después de la Fase 1 |
| Plantillas por industria | Baja-media | Demo guiada (Módulo G) | Fase 5 |
| Encuestas y votaciones en vivo | Media | Tiempo real persistente | Fase 4 |
| Pruebas A/B | Media-alta | Analítica y suficiente tráfico | Fase 4 |
| Páginas de aterrizaje con video | Media | Módulo D (videos comprables) | Fase 3 |
| Fidelización | Media | Identidad del comprador con consentimiento | Fase 5 |
| Referidos y afiliados | Media-alta | Atribución, comisiones y antifraude | Fase 5 |
| Marca blanca | Media-alta | Dominios propios | Fase 5 |
| Cuenta de agencia con varias tiendas | Alta | `stores` y `store_members` ya existen; faltan interfaz y permisos | Fase 5 |
| Compras grupales | Alta | Retención de pagos | Posponer |
| Subastas | Alta | Pagos y aspectos legales | Posponer |
| Recomendación de tallas | Media | Medidas de las prendas | Choca con la decisión del dueño de no guardar medidas de la prenda. Requiere reabrirla |

## 4. Decisiones del dueño (2026-12-28)
1. **Aprobada:** la analítica mantiene siempre los datos demo separados de los reales.
2. **Aprobada:** el gasto en anuncios se ingresa manualmente al inicio. Conectar Meta o Google se evalúa después.
3. **Reabierta:** la decisión "sin peso ni medidas de la prenda" se reabre solo para evaluar la recomendación de tallas. No hay una nueva decisión todavía. Hasta definirla, el catálogo sigue sin medidas de la prenda y la recomendación de tallas no se desarrolla.
4. **Aprobado:** el orden de las secciones 1.4 y 2.4. Cada paso se implementa en su propia rama y Pull Request, y solo después de la Fase 1 cuando dependa de ella.

**Primera tarea derivada:** persistir los eventos en el servidor y corregir `product_click` para que incluya el producto (sección 1.4, paso 1).
