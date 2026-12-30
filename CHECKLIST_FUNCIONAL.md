# CHECKLIST_FUNCIONAL.md — Inventario de Funcionalidades

Leyenda: `[x]` Completo en frontend demo · `[~]` Parcial · `[ ]` Pendiente de backend real.

## Navegación y UX global
- [x] Sidebar monocromático en escritorio con `Configuración` solo abajo a la izquierda
- [x] Barra inferior móvil de 4 accesos (`Inicio`, `Transmisiones`, `Pedidos`, `Más`)
- [x] Enlace dinámico a sala pública según emisión activa
- [x] Favicon SVG limpio monocromático
- [x] Componente reusable `Switch` ON/OFF
- [~] Idioma en tiempo real (`es / en / pt`) en navegación y Configuración (pendiente extender a resto de vistas)
- [x] Autenticación, sesiones y control de roles (pantalla `/login`, botón `Cerrar sesión`, panel protegido; falta pantalla de gestión de equipo)

## Panel `/inicio`
- [x] 4 KPIs centrales, gráfica y embudo coherentes en demo
- [ ] Datos reales desde pedidos aprobados en BD

## Transmisiones y Sala de control
- [x] Listado con 7 estados, pestaña `Borradores`, filtros y búsqueda
- [x] Menú contextual de 3 puntos con vista previa, duplicar, enlace y QR
- [x] Asistente de 4 pasos con `Guardar borrador` desde cualquier paso
- [x] Sala de control con monitor panorámico `16:9`, Teleprompter estilo OneStream Live (`Leer/Parar`, `A−/A+`, `−Vel/+Vel`, pantalla grande, `B/I/U/S`)
- [x] Pop-up **Promo QR** real (`qrcode`), personalizable (fondo, texto, etiqueta, porcentaje, imagen, color QR) con switch ON/OFF y descarga PNG
- [x] Línea de tiempo comercial con botón eliminar (`×`), contador y diseño responsive
- [ ] CRUD persistente, video real y sincronización SSE/WebSocket

## Sala pública `/v/:slug`
- [x] Pantalla completa CSS (`Esc`)
- [x] Corazones orgánicos flotantes + clic toggle rojo/normal
- [x] Carrusel de 4 banners retráctil (3 productos + `Pack 3 prendas -15%`)
- [x] `Lista de productos` con buscador y fila uniforme del Pack
- [x] Chat en vivo con indicador de escritura IA simulado
- [x] Píldora `PROMO EN VIVO` con botón `×` para que el comprador la cierre
- [x] QR en escritorio (`xl:`)
- [ ] Persistencia real de mensajes, moderación y eventos programados

## Productos y Ofertas
- [x] Productos se guardan en la base de datos (crear, editar, duplicar, quitar)
- [x] Tallas con stock; stock nunca negativo
- [x] Importar y exportar CSV con errores por fila
- [x] Costo visible solo para admin y dueño
- [ ] Fotos de producto (depende de Módulo 3, storage)
- [ ] Reserva de stock al comprar (Módulo 11)
- [x] CRUD local, variantes, duplicar producto y `Agregar carrusel (X/5)`
- [x] Ofertas con selector de tipo, duplicar, switches y vista previa en carrito
- [x] Packs (Bundle) personalizables: nombre, `%`, precio tachado, etiqueta y botón (texto y color); el banner de la sala y el carrito usan esos datos
- [x] Botones con enlace (URL `https://` o `#carrito`): banner `Ver oferta` (crear y editar) y botón de la promo en vivo `Ver >` (texto y enlace en `Configuración → En vivo`)
- [x] Productos agregados con `+` y packs pasan por carrito, datos, pago, confirmación y se guardan en `/pedidos`
- [ ] Subida real de imágenes, importación/exportación CSV en servidor y motor de cupones

## Checkout, Pedidos e Informes
- [x] Checkout de 4 pasos en panel derecho escritorio / bottom sheet móvil
- [x] Checkout Paso 2: Departamento y Municipio dependientes (Colombia, DANE) y casilla obligatoria de autorización de datos (Ley 1581 de 2012) guardada en el pedido
- [~] Agentes IA: selector con el catálogo de modelos de cada proveedor y sus características (probado con OpenRouter y NVIDIA reales; falta probar con clave real Anthropic, Gemini, OpenAI y Meta)
- [x] Agentes IA → Modelos y consumo: proveedor y modelo por agente, interruptor, límites diario y mensual de tokens y registro de consumo (solo productor y vendedor usan modelo hoy; los otros 4 explican qué les falta)
- [~] Eventos de la sala guardados en el servidor (`POST /api/public/events`, tabla `analytics_events`, demo separado, sin datos personales). Pendiente: que el Inicio los lea del servidor
- [x] Paso 3 con 4 escenarios (`Aprobado / Pendiente / Rechazado / Vencido`)
- [x] Paso 4 con NIT, redes sociales, `Copiar` referencia y `Compartir`
- [x] `/pedidos` con `DateRangePicker` de rangos, buscador y exportación CSV real
- [x] Pestañas `Pedidos`, `Carritos abandonados` e `Informes`
- [~] Pedidos en base de datos (tablas `orders` y `order_items`, migración `0007`): el servidor crea el pedido, calcula todo el dinero desde el catálogo, guarda la autorización de la Ley 1581 con fecha e IP, numera consecutivo, no duplica por doble clic y descuenta inventario al aprobar
- [x] La sala del comprador registra el pedido en la tienda antes de pagar; la referencia y el total los confirma el servidor, y si el pedido se rechaza el comprador ve el motivo
- [x] **El panel del vendedor y el Inicio leen los pedidos de la tienda.** Un pedido hecho desde un celular aparece en el panel abierto en otro equipo (comprobado en dos navegadores). Los pedidos viejos del navegador quedan marcados «En este navegador» y los de ejemplo solo salen si la tienda no responde
- [x] Confirmar o rechazar el pago desde el panel; al confirmar, el servidor descuenta las unidades y no deja confirmar si ya no quedan
- [x] En la lista de productos de la sala se puede sumar con `+` y quitar con `−`, con la cantidad a la vista
- [x] Ofertas y cupones con precio en el servidor (`commercial_json.offers` y `commercial_json.coupons`): el pack se reconoce cuando el carrito trae todos sus productos, y los cupones admiten porcentaje o importe fijo
- [ ] Reserva de stock 15 min (`inventory_reservations` existe pero no se usa), pasarelas reales y envío programado real
- [ ] El upsell «mejora a Premium» con precio en el servidor (el pack y el order bump ya lo tienen)

## Configuración (10 pestañas)
- [x] `General`, `En vivo`, `Banners`, `Pagos`, `Envíos`, `Políticas`, `Tracking`, `IA y MCP`, `Dominio`, `Avanzada`
- [x] Contenedor ampliado sin recortes en las pestañas
- [ ] Persistencia en BD, verificación DNS real y secretos cifrados

## Backend real
- [x] Módulo 1: PostgreSQL local en Docker, migración `0001_base` reversible, seed idempotente de `Essentials Store` y `GET /api/health` con verificación de base de datos (probado: 200 con base arriba, 503 con base caída, 200 al recuperarse)
- [x] Módulo 1: 14 pruebas automáticas (`pnpm test:db`) sobre migraciones, restricciones del esquema y seed
- [x] Módulo 2: login/logout/me, sesiones con cookie `HttpOnly` + `SameSite=Lax`, roles, API `/api/members`, límite de intentos, protección CSRF y auditoría (sin sesión `401`, rol insuficiente `403`, verificado)
- [x] Módulo 2: 34 pruebas automáticas (`pnpm test:auth`) y prueba real de login a través del proxy de Vite
- [ ] Módulo 2 (pendiente menor): pantalla de equipo en Configuración y cambio de contraseña desde el panel
- [ ] Módulos 3 a 20 (ver `PLAN_MAESTRO_BACKEND.md`)
## Nuevos módulos y cierre técnico
- [ ] Shoppable Videos (Módulo 9)
- [ ] Video Commerce Landing (Módulo 10)
- [ ] Integraciones externas, webhooks firmados y MCP (Módulo 19)
- [ ] Pruebas E2E, seguridad y despliegue (Módulo 20)

## Auditoría de conectividad (2026-12-24)
- [x] CTA con URL validada: promo `Ver >`, banners, packs, productos y Promo QR
- [x] Promo QR visible en la sala pública (minuto, duración, posición, cierre)
- [x] Configuración → Pagos: métodos e instrucciones; flujo de compra Bold / WhatsApp / Lety
- [x] Configuración → Envíos: costo base y envío gratis suman al total del comprador
- [x] Configuración → Políticas: modal y enlaces en la sala del comprador
- [x] Configuración → Tracking: GA4 / Meta / TikTok / Clarity con ID validado y eventos `add_to_cart` y `begin_checkout`
- [x] Guía de inicio con datos reales, guardado en la configuración y lista de verificación final
- [ ] Credenciales de pago reales y webhooks (Módulo 13)
- [ ] Integraciones IA / MCP / Shopify / MercadoLibre / Composio (Módulos 7 y 19)
- [ ] Persistir Configuración en base de datos (Módulo 3)

## Inicio y Módulo 3 (2026-12-24)
- [x] Inicio con ventas, pedidos, ticket, conversión, espectadores, aprobación, descuentos y margen calculados de pedidos reales
- [x] Embudo, productos, transmisiones, métodos de pago, fuentes UTM y cupones desde datos reales
- [x] Alertas de control: pagos pendientes, por entregar, agotados, stock bajo, carritos abandonados, transmisión, tracking
- [x] Carritos abandonados reales con recuperación por WhatsApp
- [x] Configuración guardada en base de datos y visible desde otro navegador
- [x] Sala pública con la configuración publicada (sin datos privados)
- [x] Verificación DNS real del dominio propio (requiere `CNAME_TARGET`)
- [x] Restablecer demo en servidor (solo dueño, solo tienda demo)
- [ ] Subir logo, favicon y portada (almacenamiento) — pendiente del Módulo 3
- [ ] Inicio y carritos desde la API con eventos deduplicados — Módulo 17
