# Estado y Roadmap con puertas de aceptación · Live Shopping («Mi tienda»)

- **Repositorio:** https://github.com/kmilo1978/liveshopping
- **Rama:** `main` (último commit de frontend verificado: `301f9f8`)
- **URL local frontend:** `http://localhost:5180`
- **URL API base:** `http://localhost:3001`
- **Estado del frontend:** Cerrado y compilando sin errores (`tsc -b && vite build`, `dist/assets/index-Bitgztv6.js` ~465 kB).

---

## Funcionalidades de Frontend implementadas (todas listas para conectar al Backend)

- **Identidad de demo:** logotipo monocromático predeterminado (`/images/demo-logo.svg`) visible en panel, sala pública y recibo de compra (reemplazable desde **Configuración → General**). Fotos de catálogo corregidas (`product-premium.png` = camiseta premium, `product-cap.png` = gorra negra).
- **Inicio (`/inicio`):** selector `Hoy / 7 días / 30 días`, KPIs (ventas aprobadas, pedidos, conversión, ticket promedio, visualizaciones, tiempo promedio visto), gráfica de barras, embudo ilustrativo (`1.240 → 560 → 280 → 160 → 79 / 6,37%`), carritos abandonados, pedidos por despachar, pagos pendientes, top productos, métodos de pago (+ upsell/bundle) y top fuentes UTM. Sin botón duplicado de sala pública.
- **Transmisiones (`/transmisiones`):** pestañas, buscador en vivo, estados diferenciados (`En vivo` siempre en rojo `#DC2626`) y **Reutilizar / Duplicar** post-transmisión.
- **Asistente 4 pasos (`/transmisiones/nueva`):** subida real de MP4, detección de duración, **bucle 24 h**, **inicio desde `0:00` por visitante**, intervalos sin solapamiento, `+ Agregar producto rápido` y modos diferenciados de chat (`Manual`, `Automático`, `Híbrido`) con carga CSV/Excel de mensajes (`tiempo,texto`).
- **Sala de control (`/transmisiones/:id`):** monitor, destacar/retirar productos, **Línea de tiempo comercial (`00:00–01:30`)**, **2 agentes IA separados** (Agente 1 comentarios en sala personalizable con nombre/tono/prompt/FAQ + Agente 2 WhatsApp Lety.ai) y **Teleprompter interno** (switch, subir `.txt`/`.md`, `A−`/`A+`).
- **Productos (`/productos`):** CRUD completo, categorías (`Hombre`, `Mujer`, `Niño`, `Niña`, `Unisex`), tallas, colores con **foto por color**, bloque **`Agregar carrusel (X/5)`** (subir hasta 5 imágenes o elegir productos del catálogo + intervalo en segundos), buscador e **Importar CSV** preservando stock `0`.
- **Ofertas y cupones (`/ofertas`):** edición real de **Upsell**, **Order bump**, **Bundle** y **Upsell poscompra** (nombre, descripción, precio, producto vinculado, imagen opcional, switch activa/inactiva) persistida en `mi_tienda_offers_v1` y conectada a la sala pública + CRUD de cupones.
- **Pedidos (`/pedidos`):** filtros por estado de pago, detalle lateral, **`Marcar como entregado`** persistente, **Exportar CSV** y **Carritos abandonados** con recuperación por WhatsApp. **Ahora recibe pedidos reales creados desde el checkout demo (`mi_tienda_orders_v1`).**
- **Configuración (`/configuracion`):** 9 pestañas en una sola fila desplazable (**General**, **En vivo**, **Banners**, **Pagos**, **Envíos**, **Políticas**, **Tracking**, **IA y MCP**, **Avanzada**).
  - **General:** logo, nombre, dirección de retiro, **Razón social, NIT/RUT, WhatsApp comercial, Correo comercial, Dominio propio** (`CNAME live.mitienda.co`) e **Instagram/TikTok/Facebook/YouTube**, persistidos en `mi_tienda_extra_settings_v1`.
  - **En vivo:** texto del botón, minutos de reserva, mensaje de bienvenida, horarios, botón flotante de WhatsApp, favicon, selector de colores (`primario`, `secundario`, `fondo`, `botón de compra`), tipografía, estilo de bordes, vista previa, restablecer diseño y **`Promo en vivo` programable por minuto y segundo de aparición + duración**.
  - **Banners:** selector **`Banner de texto`** / **`Banner de imagen (PNG)`**, ancho/alto, minuto de aparición, duración en segundos, **`Texto del botón (CTA)`**, **`Enlace del botón (URL o #carrito)`** y casilla **`Permitir que el usuario cierre el banner (×)`**.
  - **Pagos / Envíos / Políticas / Tracking / IA y MCP (OpenRouter + Lety.ai + MCP) / Avanzada (con `Restaurar valores por defecto`).**
- **Sala pública (`/v/coleccion-esenciales`):**
  - **Adaptable de 360 px móvil a escritorio ancho:**
    - En **escritorio ancho (`xl:`)**: 3 columnas — izquierda (**marca + `• LIVE` rojo + tarjeta QR `Míralo en tu celular` + Copiar enlace**), centro (**video vertical + chat + corazones + banner + producto**), derecha (**panel dinámico con el paso activo del checkout, sin tapar el video**).
    - En **móvil (`360–430 px`)**: pantalla completa con hoja inferior para el checkout y WhatsApp flotante compacto sin tapar controles.
  - **Simulación realista:** nuevos mensajes automáticos cada ~5 s, indicador **`Asistente escribiendo...`**, respuestas IA por palabras clave al escribir en el chat, **corazones flotantes curvos en rojo/coral/rosado** automáticos y manuales, **carrusel automático en miniatura** (respaldo demo con catálogo hasta 5 si el producto no tiene fotos propias).
  - **Indicador `• LIVE` siempre en rojo `#DC2626` con pulso.**
  - **Banner temporizado en zona baja segura** (no tapa la cara), con botón **CTA + enlace** y botón **`×`** de cierre definitivo en la sesión.
  - **`Promo en vivo` programable** por minuto/segundo de aparición.
  - **Checkout 4 pasos conectado:** `Usar datos de prueba` rellena todos los campos de envío; lee ofertas activas de `/ofertas`; aplica tema visual y contraste explícito en todos los botones CTA; guarda pedidos en `/pedidos`; pantalla **`4. Resultado`** con logo, resumen completo, botón **`Compartir`**, **razón social, NIT, dirección, correo, WhatsApp, horario e íconos de redes sociales**.

---

## Mapa de `localStorage` actual → Tablas de Backend

| Clave actual (`localStorage`) | Contenido | Tabla(s) objetivo en PostgreSQL / Supabase |
|---|---|---|
| `mi_tienda_live_state_v1` | `storeInfo`, `products`, `broadcasts`, `coupons` | `stores`, `products`, `product_variants`, `broadcasts`, `coupons` |
| `mi_tienda_extra_settings_v1` | Razón social, NIT, WhatsApp, correo, dominio propio, redes | `stores` (columnas fiscales, contacto y dominio) |
| `mi_tienda_live_prefs_v1` | Tema visual, CTA, `Promo en vivo` (inicio min/seg + duración), horario, WhatsApp flotante, favicon | `store_theme_settings` |
| `mi_tienda_banners_v1` | Banners texto/PNG, CTA + URL, `dismissible`, `startSec`, `durationSec` | `broadcast_banners` |
| `mi_tienda_offers_v1` | Reglas `upsell`, `bump`, `bundle`, `post` | `offers` |
| `mi_tienda_tracking_v1` | Meta Pixel, TikTok Pixel, GA4, Clarity, UTMs | `store_tracking_settings` |
| `mi_tienda_cart_v1` | Carrito persistente del comprador | `carts` / `cart_items` |
| `mi_tienda_orders_v1` | Pedidos demo creados en el checkout | `orders`, `order_lines`, `payment_attempts` |

---

## Roadmap de Backend con puertas de aceptación

No iniciar la siguiente etapa sin pasar los criterios de la actual.

### Etapa 0 — Diagnóstico y contrato de desarrollo
- [x] Revisar HEAD, documentación y estado actual del repositorio.
- [x] Inventariar pantallas, claves `localStorage` y componentes del frontend.
- [x] Build base verificado (`tsc -b && vite build`).
- [ ] Definir migraciones SQL PostgreSQL / Supabase y `.env.example`.
**Salida:** plan acotado sin reescritura innecesaria y lista de pruebas base.

### Etapa 1 — Núcleo funcional (P0)
- [ ] Autenticación, autorización por roles y protección de rutas administrativas.
- [ ] Persistencia real PostgreSQL / Supabase y migraciones reproducibles.
- [ ] CRUD real de productos, variantes (color/talla/stock/carrusel), emisiones y biblioteca de video/imágenes (reemplazando base64 en `localStorage`).
- [ ] Reproducción `<video>` real sincronizada (normal, bucle 24 h, desde `0:00` por visitante).
- [ ] Checkout/pedidos en backend, cálculo autoritativo de precios/cupones/ofertas, reservas e idempotencia.
**Salida:** crear emisión, abrirla en otro navegador, reproducir, comprar en sandbox y ver el pedido en admin; ningún endpoint administrativo público.

### Etapa 2 — Conversión (P0/P1)
- [ ] Ofertas (`upsell`, `bump`, `bundle`, `post`), cupones, banners (texto/PNG + CTA + cerrable) y reglas de envío persistidas y calculadas en servidor.
- [ ] Estados de pago completos (`aprobado`, `pendiente`, `rechazado`, `vencido`) y formularios condicionales.
- [ ] Recuperación de carrito abandonado persistente en servidor.
**Salida:** totales verificables en todos los pasos, stock cero respetado, cupones inválidos/expirados rechazados, prueba a 360, 390, 430 px y escritorio.

### Etapa 3 — Automatización (P1)
- [ ] Línea de tiempo, banners temporizados, `Promo en vivo` por minuto/segundo y mensajes persistentes sincronizados con el reloj del video.
- [ ] **Agente 1 (comentarios en vivo)** con OpenRouter/OpenAI/Gemini/Claude/plantillas locales, archivo FAQ, aprobación humana y límites.
- [ ] Moderación, pausa del agente sin bloquear video ni compra, y reutilización/recurrencia.
**Salida:** video y eventos sobreviven recarga, no se duplican y fallos de IA no impiden comprar.

### Etapa 4 — Integraciones y analítica
- [ ] Pasarelas reales (Wompi Sandbox → producción controlada) con webhooks verificados.
- [ ] **Agente 2 (WhatsApp / Lety.ai)** y webhooks hacia GHL / n8n.
- [ ] Servidor **MCP propio** (lectura y borradores con permisos y confirmación).
- [ ] Eventos analíticos reales (`live_join`, `view_item`, `add_to_cart`, `begin_checkout`, `purchase`, `upsell_accepted`, `coupon_applied`) con deduplicación y atribución UTM.
**Salida:** reconciliación real entre eventos, pagos y pedidos; permisos MCP validados.

### Etapa 5 — Preparación comercial
- [ ] Roles, auditoría, verificación DNS de dominio propio, aislamiento multi-tienda si procede y modo demo aislado.
- [ ] Pruebas de concurrencia (última unidad), accesibilidad, seguridad y recuperación.
- [ ] Documentación operativa y checklist de lanzamiento firmado.
**Salida:** recorrido de demo completo sin fallos críticos y pendientes explícitos.
