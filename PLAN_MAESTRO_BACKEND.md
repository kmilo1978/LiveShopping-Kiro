# PLAN_MAESTRO_BACKEND.md — Plan de Implementación Real (20 Módulos)

Objetivo: convertir **cada funcionalidad visible en el frontend** en una función real, persistente, segura y probada en backend, manteniendo el diseño aprobado y un modo demo aislado.

> **Orden estricto de implementación:** ejecutar del **Módulo 1 al Módulo 20** por etapas, validando criterios de aceptación antes de avanzar.

---

### Módulo 1 — Base de datos y arquitectura  ✅ COMPLETADO (2026-12-23)
- **Objetivo:** establecer la base de datos persistente (PostgreSQL / Supabase), migraciones reproducibles y arquitectura por capas.
- **Frontend existente:** todo el proyecto hoy usa `localStorage`.
- **Simulado → real:** persistencia global, modo demo aislado por `tenant_id` / flag `is_demo`.
- **Tablas:** `stores`, `migrations_meta` (ver `BASE_DE_DATOS.md`).
- **Endpoints/servicios:** `/api/health`, pool de conexiones, repositorio base, migraciones y seed demo (`Essentials Store`).
- **Librerías reutilizables:** `pg` o Drizzle/Prisma + `zod`.
- **Dependencias:** ninguna (módulo raíz).
- **Env:** `DATABASE_URL`, `NODE_ENV`, `APP_URL`, `DEMO_MODE`.
- **Integraciones:** PostgreSQL / Supabase.
- **Validaciones:** constraints, índices, migraciones reversibles.
- **Criterios de aceptación:** BD arriba, migraciones corren desde cero, seed demo idempotente y `/api/health` responde `200 OK`.

### Módulo 2 — Autenticación, usuarios y permisos  ✅ IMPLEMENTADO Y PROBADO (2026-12-23; falta crear el dueño con tus datos)
- **Objetivo:** proteger todas las rutas administrativas con sesiones seguras y roles.
- **Frontend existente:** acceso directo a `/inicio` sin login.
- **Simulado → real:** login real, logout, roles (`owner`, `admin`, `operator`, `viewer`), auditoría.
- **Tablas:** `users`, `sessions`, `store_members`, `audit_logs`.
- **Endpoints:** `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`, CRUD `/api/members`.
- **Librerías:** hash `argon2` o `scrypt`, cookies `HttpOnly` + `SameSite=Lax`.
- **Dependencias:** Módulo 1.
- **Env:** `AUTH_SECRET`, `SESSION_TTL_HOURS`.
- **Validaciones:** ningún endpoint admin queda público; rate limiting en login.
- **Criterios de aceptación:** sin sesión retorna `401`; con rol insuficiente retorna `403`.

### Módulo 3 — Configuración y personalización de tiendas  🟡 PARCIAL (2026-12-24)
- **Objetivo:** persistir las 10 pestañas de `/configuracion` (identidad, branding, contacto, redes, NIT, idioma, dominio, switches ON/OFF).
- **Frontend existente:** `Configuración` con 10 pestañas (`General`, `En vivo`, `Banners`, `Pagos`, `Envíos`, `Políticas`, `Tracking`, `IA y MCP`, `Dominio`, `Avanzada`).
- **Simulado → real:** guardar en BD, subir logo/favicon/portada, verificación DNS `CNAME` para dominio propio.
- **Tablas:** `stores`, `store_settings`, `store_domains`, `store_policies`.
- **Endpoints:** `GET/PUT /api/store/settings`, `POST /api/store/assets`, `POST /api/store/domains/verify`, `POST /api/store/demo/reset`.
- **Dependencias:** Módulos 1 y 2.
- **Env:** `STORAGE_BUCKET_URL`, `STORAGE_ACCESS_KEY`, `STORAGE_SECRET_KEY`.
- **Validaciones:** colores hex válidos, dominio único, confirmación explícita para restablecer demo.
- **Criterios de aceptación:** recargar en otro navegador mantiene logo, idioma, colores, políticas y dominio.
- **Estado (2026-12-24):** hecho — `GET/PUT /api/store/settings`, `POST /api/store/domains/verify` (CNAME real con `CNAME_TARGET`), `POST /api/store/demo/reset`, versión pública `GET /api/public/stores/:slug/settings`, migración `0002`, sincronización del panel y de la sala. **Falta:** `POST /api/store/assets` (logo, favicon, portada) con almacenamiento, y guardar nombre/logo/colores de la tienda en `branding_json`.

### Módulo 4 — Productos, variantes e inventario (**completado**)
- **Objetivo:** CRUD real de catálogo, variantes, galería (hasta 5 imágenes), tipos (`físico/digital/servicio/curso`), estados e importación CSV.
- **Frontend existente:** `/productos` con carrusel `(X/5)`, duplicar, variantes.
- **Simulado → real:** persistencia real, subida de fotos, stock atómico con reservas.
- **Tablas:** `products`, `product_variants`, `product_images`, `inventory_reservations`.
- **Endpoints:** CRUD `/api/products`, `POST /api/products/:id/duplicate`, `POST /api/products/import-csv`, `GET /api/products/export-csv`.
- **Dependencias:** Módulos 1, 2 y 3.
- **Validaciones:** SKU único, precio ≥ 0, stock ≥ 0, validar cada fila del CSV sin romper las válidas.
- **Criterios de aceptación:** crear/duplicar producto, importar CSV con errores controlados y verificar imágenes por producto.

### Módulo 5 — Transmisiones reales y pregrabadas
- **Objetivo:** gestionar emisiones en directo, pregrabadas programadas, 24/7 e individuales con 7 estados.
- **Frontend existente:** `/transmisiones`, `/transmisiones/nueva` (4 pasos), QR y menú contextual.
- **Simulado → real:** entidades persistentes con `slug` único, biblioteca de video y estado real.
- **Tablas:** `videos`, `broadcasts`, `broadcast_products`.
- **Endpoints:** CRUD `/api/broadcasts`, `POST /api/broadcasts/:id/duplicate`, `POST /api/broadcasts/:id/status`, `GET /api/public/broadcasts/:slug`.
- **Dependencias:** Módulos 1–4.
- **Env:** `VIDEO_PROVIDER`, `VIDEO_API_KEY`, `VIDEO_WEBHOOK_SECRET`.
- **Integraciones:** Mux / Cloudflare Stream / S3 (adaptador reemplazable).
- **Validaciones:** no marcar `LIVE` si no hay señal real; duplicar sin alterar la original.
- **Criterios de aceptación:** crear borrador en paso 1–4, duplicarlo, publicarlo y abrir `/v/:slug` desde otro navegador.

### Módulo 6 — Línea de tiempo y eventos programados
- **Objetivo:** sincronizar productos destacados, banners, promos y mensajes al reloj de la emisión.
- **Frontend existente:** línea de tiempo y programación por minuto/segundo en asistente y sala de control.
- **Teleprompter de referencia (solo visible para el presentador):** switch ON/OFF, franja semitransparente oscura superpuesta al video del estudio, flechas laterales en la línea activa, desvanecimiento superior/inferior y editor de guion con formato básico (`B`, `I`, `U`, `S`) persistido por emisión.
- **Simulado → real:** motor de eventos persistente y emisión en tiempo real vía SSE/WebSocket.
- **Tablas:** `broadcast_events`.
- **Endpoints:** CRUD `/api/broadcasts/:id/events`, `GET /api/public/broadcasts/:slug/stream` (SSE).
- **Dependencias:** Módulo 5.
- **Validaciones:** tiempos dentro de la duración del video; idempotencia para no duplicar eventos.
- **Criterios de aceptación:** recargar sala mantiene el minuto correcto y los eventos se disparan una sola vez.

### Módulo 7 — Chat, comentarios y agentes IA
**Avance (2026-12-24):** agentes de políticas, de ventas (prompt, objeciones, guion y teleprompter) e informes funcionan, con plantilla o con el proveedor activo. Conexiones a seis proveedores con clave cifrada (migración `0003_ai_providers`) y pantalla explicada (`0f4a0f6`). Falta: chat en vivo con compradores (este módulo), cuota por tienda y pruebas con claves reales. Ver `AGENTS.md` §5 y `ESTADO_ACTUAL.md` ("Estado de la sección Agentes IA").
- **Objetivo:** chat en vivo persistente, moderación y agente IA configurable (OpenRouter / OpenAI / otro).
- **Frontend existente:** chat público, simulación de escritura IA, respuestas frecuentes, pestañas `Chat/IA/Teleprompter` en sala de control.
- **Simulado → real:** mensajes reales en BD, moderación (ocultar/fijar/bloquear), IA con contexto de productos y límites.
- **Tablas:** `messages`, `faq_entries`, `ai_configs`, `ai_usage_logs`.
- **Endpoints:** `GET/POST /api/public/broadcasts/:slug/messages`, `PATCH /api/messages/:id/moderate`, `POST /api/ai/reply`, `POST /api/ai/test`.
- **Dependencias:** Módulos 3, 5 y 6.
- **Env:** solo `AI_KEYS_SECRET` (cifra las claves). Las claves de proveedores no van en `.env`: se pegan en Agentes IA → Conexiones y se guardan cifradas en `store_ai_providers`. Ver `AGENTS.md` §5.
- **Integraciones (estado 2026-12-24):** conexiones a OpenRouter, NVIDIA, ChatGPT (OpenAI), Claude (Anthropic), Gemini (Google) y Meta (Llama API) hechas con clave cifrada; agentes de políticas, ventas e informes usan el proveedor activo. Pendiente: chat en vivo con compradores, cuota por tienda y pruebas con claves reales.
- **Validaciones:** filtro de palabras prohibidas, límite de tokens por tienda/hora; si la IA falla, no bloquea la compra.
- **Criterios de aceptación:** enviar mensaje, ver respuesta IA contextual y moderar desde sala de control.

### Módulo 8 — Banners y promociones
- **Objetivo:** banners de texto o imagen PNG con CTA, enlace/`#carrito`, botón cerrar (`×`) y `Promo en vivo` programable.
- **Frontend existente:** `Configuración → Banners`, `En vivo`, carrusel de 4 banners en sala pública.
- **Simulado → real:** almacenamiento en BD y entrega sincronizada con la emisión.
- **Tablas:** `banners`.
- **Endpoints:** CRUD `/api/banners`, `GET /api/public/broadcasts/:slug/banners`.
- **Dependencias:** Módulos 3, 5 y 6.
- **Validaciones:** URL segura (`https://` o `#carrito`), posición por preset, duración > 0.
- **Criterios de aceptación:** crear banner PNG/texto y verlo aparecer y cerrarse en el segundo exacto.

### Módulo 9 — Shoppable Videos
- **Objetivo:** permitir clips cortos reutilizables con productos etiquetados incrustables en la tienda.
- **Frontend existente:** reutilizar tarjeta de producto y reproductor vertical de `BuyerRoomPage`.
- **Simulado → real:** librería de clips, productos anclados y script/embed seguro.
- **Tablas:** `shoppable_videos`, `shoppable_video_tags`.
- **Endpoints:** CRUD `/api/shoppable-videos`, `GET /api/public/shoppable/:slug`.
- **Dependencias:** Módulos 4 y 5.
- **Criterios de aceptación:** reproducir clip corto con compra directa al carrito.

### Módulo 10 — Video Commerce Landing
- **Objetivo:** páginas de aterrizaje centradas en video con catálogo, reseñas y CTA de compra.
- **Frontend existente:** bloques de confianza, branding, NIT y redes sociales ya diseñados.
- **Simulado → real:** constructor ligero por bloques persistidos en BD con URL SEO propia.
- **Tablas:** `landing_pages`, `landing_blocks`.
- **Endpoints:** CRUD `/api/landings`, `GET /api/public/l/:slug`.
- **Dependencias:** Módulos 3, 4 y 9.
- **Criterios de aceptación:** publicar landing con video, productos y compra funcional en móvil 360 px.

### Módulo 11 — Carrito y checkout
- **Objetivo:** carrito persistente y checkout de 4 pasos con cálculo autoritativo en servidor.
- **Frontend existente:** panel derecho escritorio / bottom sheet móvil de 4 pasos.
- **Simulado → real:** totales recalculados en backend, reserva temporal de stock (15 min) e idempotencia.
- **Tablas:** `carts`, `cart_items`, `inventory_reservations`.
- **Endpoints:** `GET/POST /api/public/carts`, `PATCH /api/public/carts/:id/items`, `POST /api/public/checkout`.
- **Dependencias:** Módulos 3 y 4.
- **Validaciones:** nunca confiar en precios enviados por el cliente; bloquear stock cero.
- **Criterios de aceptación:** totales idénticos en los 4 pasos y reserva liberada al expirar.

### Módulo 12 — Upsells, bundles y cupones
- **Objetivo:** aplicar reglas reales de `Upsell`, `Order bump`, `Bundle`, `Cupón` y `Upsell poscompra`.
- **Frontend existente:** `/ofertas` con selector de tipo, duplicar y vista previa.
- **Simulado → real:** motor de descuentos autoritativo en backend (vigencia, usos máximos, compatibilidad).
- **Tablas:** `offers`, `coupons`, `offer_redemptions`.
- **Endpoints:** CRUD `/api/offers`, CRUD `/api/coupons`, `POST /api/public/carts/:id/apply-coupon`.
- **Dependencias:** Módulos 4 y 11.
- **Validaciones:** no preseleccionar cargos extra; rechazar cupones expirados o agotados.
- **Criterios de aceptación:** `LIVE10` funciona en demo; cupón inválido o vencido devuelve error claro.

### Módulo 13 — Pasarelas y métodos de pago
**Nota (2026-12-24):** el patrón de guardado de claves de IA (cifrado AES-256-GCM con secreto del servidor, valor nunca devuelto, solo últimos 4 caracteres) es el mismo que debe usarse para las credenciales de pasarela de pago de este módulo. Ver `AGENTS.md` §5.
- **Objetivo:** encapsular proveedores de pago reales y el modo sandbox con adaptadores reemplazables.
- **Frontend existente:** `Configuración → Pagos` y selector de escenarios en Paso 3.
- **Simulado → real:** intención de pago, webhook firmado y estados (`approved`, `pending`, `processing`, `rejected`, `expired`, `refunded`).
- **Tablas:** `payment_methods`, `payment_attempts`.
- **Endpoints:** `POST /api/public/payments/intent`, `POST /api/webhooks/payments/:provider`.
- **Dependencias:** Módulos 11 y 12.
- **Env:** `PAYMENT_WEBHOOK_SECRET`, claves por proveedor (Wompi / MercadoPago / Stripe / Addi).
- **Validaciones:** solo `approved` descuenta stock definitivo y cuenta como venta.
- **Criterios de aceptación:** escenarios aprobado, pendiente, rechazado y vencido verificados en sandbox.

### Módulo 14 — Pedidos y clientes
- **Objetivo:** gestión completa de pedidos, estados separados de pago/entrega e historial de clientes.
- **Frontend existente:** `/pedidos` con listado izquierdo, detalle derecho, buscador y `DateRangePicker`.
- **Simulado → real:** CRUD de estado logístico, notas internas, historial y perfil de cliente.
- **Tablas:** `customers`, `orders`, `order_items`, `order_status_history`.
- **Endpoints:** `GET /api/orders`, `GET /api/orders/:id`, `PATCH /api/orders/:id/fulfillment`, `GET /api/customers`.
- **Dependencias:** Módulos 11–13.
- **Criterios de aceptación:** filtrar por rango de fechas, búsqueda y estado; comprobante persistente.

### Módulo 15 — Envíos y entregas
- **Objetivo:** tarifas por zona, envío gratis desde monto mínimo, recogida en tienda y guías de transportadora.
- **Frontend existente:** `Configuración → Envíos` y selector Domicilio / Recoger en tienda en Paso 2.
- **Simulado → real:** cálculo real de flete según ciudad/zona y configuración de la tienda.
- **Tablas:** `shipping_zones`, `shipping_methods`, `shipments`.
- **Endpoints:** CRUD `/api/shipping/zones`, `POST /api/public/shipping/quote`, `POST /api/orders/:id/shipment`.
- **Dependencias:** Módulos 3 y 14.
- **Criterios de aceptación:** cambiar entre domicilio y recogida actualiza el total desde el servidor.

### Módulo 16 — Recuperación de carritos abandonados
- **Objetivo:** detectar carritos inactivos y ejecutar secuencias con consentimiento.
- **Frontend existente:** pestaña `Carritos abandonados` en `/pedidos`.
- **Simulado → real:** job programado, enlace de recuperación único, registro de envíos y opt-out.
- **Tablas:** `abandoned_cart_events`, `notification_logs`.
- **Endpoints:** `GET /api/abandoned-carts`, `POST /api/abandoned-carts/:id/remind`.
- **Dependencias:** Módulos 11 y 14.
- **Validaciones:** nunca enviar mensajes reales en modo demo ni sin consentimiento del comprador.
- **Criterios de aceptación:** carrito abandonado aparece en lista y genera enlace de recuperación válido.

### Módulo 17 — Analítica y seguimiento
- **Objetivo:** KPIs reales, embudo de conversión y scripts opcionales (`GA4`, `GTM`, `Meta`, `TikTok`, `Clarity`, `Hotjar`).
- **Frontend existente:** `/inicio` y `Configuración → Tracking`.
- **Simulado → real:** ingesta de eventos con deduplicación, atribución por emisión/UTM y agregados consistentes.
- **Tablas:** `analytics_events`, `daily_metrics`.
- **Endpoints:** `POST /api/public/events`, `GET /api/analytics/summary`, `GET /api/analytics/funnel`.
- **Dependencias:** Módulos 5, 13 y 14.
- **Criterios de aceptación:** los 4 KPIs de `/inicio` coinciden al peso con los pedidos aprobados del periodo.
- **Avance (2026-12-28):** ingesta implementada (`POST /api/public/events`, `analytics_events`, migración `0005`). Pendiente: `GET /api/analytics/*`, `daily_metrics` y que `/inicio` lea del servidor.
- **Propuesta de ampliación (sin aprobar):** retención por minuto, segmentos de video, ROAS y conversión por presentador. Ver `ANALISIS_ANALITICA_AGENTES.md`, sección 1.

### Módulo 18 — Informes personalizados y envíos automáticos
- **Objetivo:** generar CSV reales con columnas configurables y programar envíos periódicos por correo.
- **Frontend existente:** pestaña `Informes` en `/pedidos` con checkboxes, rango de fechas y scheduler demo.
- **Simulado → real:** generación en servidor y cron job con proveedor de correo real.
- **Tablas:** `report_schedules`, `report_runs`.
- **Endpoints:** `POST /api/reports/export`, CRUD `/api/reports/schedules`.
- **Dependencias:** Módulos 14 y 17.
- **Env:** `SMTP_HOST`, `SMTP_USER`, `SMTP_PASS` o `RESEND_API_KEY`.
- **Criterios de aceptación:** descarga CSV real y ejecución de un envío programado en prueba.

### Módulo 19 — Integraciones externas, API, webhooks y MCP
- **Objetivo:** conectores opcionales (Shopify, MercadoLibre, Lety.ai, GoHighLevel, n8n), webhooks firmados y servidor MCP propio.
- **Frontend existente:** `Configuración → IA y MCP` (incluye Shopify y MercadoLibre).
- **Simulado → real:** cola de webhooks con reintentos, firma HMAC y herramientas MCP de lectura y borradores.
- **Tablas:** `integrations`, `webhook_endpoints`, `webhook_deliveries`, `mcp_tokens`.
- **Endpoints:** `/api/integrations/*`, `/api/webhooks/*`, `/mcp/*`.
- **Dependencias:** Módulos 1–18.
- **Criterios de aceptación:** webhook firmado verificado; MCP responde `list_products`, `list_broadcasts`, `list_orders` respetando scopes.

### Módulo 20 — Seguridad, pruebas y despliegue
**Avance (2026-12-24):** imagen Docker de la aplicación (`app/Dockerfile`, servicio `app` en compose) que sirve API y panel en un puerto. Falta: despliegue en un host con HTTPS y dominio, y pruebas de carga.
- **Objetivo:** endurecer el sistema para producción (HTTPS, CORS, CSP, backups, tests E2E y monitoreo).
- **Pruebas:** unitarias de totales/cupones, integración de API/pagos, E2E móvil 360/390 px, concurrencia de stock.
- **Criterios de aceptación:** recorrido demo completo sin fallos críticos, checklist de lanzamiento aprobado y documentación actualizada.
