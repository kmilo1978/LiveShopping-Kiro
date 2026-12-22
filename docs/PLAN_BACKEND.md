# Plan de Implementación del Backend · Live Shopping («Mi tienda»)

Documento maestro para conectar el backend **sin conflictos** con el frontend ya aprobado (`http://localhost:5180`, repo `https://github.com/kmilo1978/liveshopping`, último commit frontend `301f9f8`).

## 1. Orden exacto de implementación (sin conflictos)

| Orden | Bloque | Qué se conecta (reemplaza `localStorage`) | Dependencia |
|---|---|---|---|
| **1** | **Base de datos (PostgreSQL / Supabase)** | Migraciones para `stores`, `store_theme_settings`, `store_tracking_settings`, `users`, `products`, `product_variants`, `broadcasts`, `broadcast_events`, `broadcast_banners`, `chat_messages`, `offers`, `coupons`, `carts`, `orders`, `order_lines`, `payment_attempts`, `analytics_events`, `integrations`. | Credencial `DATABASE_URL` (o URL + anon/service key de Supabase). |
| **2** | **Storage de archivos (imágenes y video)** | Subida real de **logos, favicons, fotos por color, carrusel (máx. 5), banners PNG y videos MP4** en Supabase Storage / S3 / disco local persistente (elimina el límite de ~5 MB de `localStorage`). | Bloque 1. |
| **3** | **Autenticación y roles** | Login del vendedor (`HttpOnly` cookie / JWT) y protección de todas las rutas admin (`/api/products`, `/api/broadcasts`, `/api/orders`, `/api/offers`, `/api/settings`). | Bloque 1. |
| **4** | **Tienda, Tema, Tracking y Dominio** | Endpoints reales para `mi_tienda_extra_settings_v1` (razón social, NIT, WhatsApp, correo, redes, verificación DNS `CNAME`), `mi_tienda_live_prefs_v1` (colores, tipografía, botones, horario, `Promo en vivo` min/seg) y `mi_tienda_tracking_v1`. | Bloques 1, 2 y 3. |
| **5** | **Catálogo, Carrusel, Inventario y Ofertas** | CRUD productos + variantes (color/talla/stock/carrusel máx. 5) + importación CSV con `upsert` por SKU (preservando stock `0`) + cálculo autoritativo en servidor de `upsell`, `order bump`, `bundle`, `upsell poscompra` y `cupones`. | Bloques 1, 2 y 3. |
| **6** | **Emisiones, Video, Banners y SSE en vivo** | Reproducción `<video>` real sincronizada (normal, bucle 24 h, desde `0:00`), línea de tiempo `00:00–01:30`, banners texto/PNG temporizados (CTA + enlace + `dismissible`), `Promo en vivo` programado, `pin.changed` y `chat.message` por **SSE**. | Bloques 1–5. |
| **7** | **Checkout, Reservas y Pagos (Wompi)** | Transacción de reserva de stock (15 min), idempotencia, firma de integridad de **Wompi Sandbox**, validación de webhook y conciliación de estados (`aprobado`, `pendiente`, `rechazado`, `vencido`). | Bloques 1 y 5. |
| **8** | **Pedidos, Carritos abandonados y Analítica** | `/api/orders` real (reemplaza `mi_tienda_orders_v1`, solo pagos aprobados cuentan como ventas), marcado de entrega, exportación CSV, recuperación de carritos y métricas reales de `/inicio`. | Bloques 6 y 7. |
| **9** | **Agentes de IA, Lety.ai y MCP** | Adaptadores reemplazables (`OpenRouter`, `OpenAI`, `Gemini`, `Claude`, plantillas locales), **Agente 1** (sala en vivo con FAQ) + **Agente 2** (WhatsApp Lety.ai) + servidor **MCP local** (`stdio`). | Bloques 1–8 estables. |

## 2. Qué se necesita del propietario antes de conectar servicios externos

| Servicio | Variable / Dato requerido | Obligatorio para empezar |
|---|---|---|
| Base de datos | `DATABASE_URL` (PostgreSQL o Supabase) | Sí (Bloque 1) — o iniciar con SQLite local si aún no hay Postgres |
| Storage de archivos | Bucket Supabase Storage / S3 o carpeta persistente | Opcional al inicio (local primero) |
| Wompi (Sandbox) | `WOMPI_PUBLIC_KEY`, `WOMPI_PRIVATE_KEY`, `WOMPI_EVENTS_SECRET`, `WOMPI_INTEGRITY_SECRET` | Solo en Bloque 7 |
| Streaming directo (opcional) | Servidor **MediaMTX** o credenciales RTMP | Solo si se activa Directo |
| IA (opcional) | `OPENROUTER_API_KEY` (u `OPENAI_API_KEY` / `GEMINI_API_KEY` / `ANTHROPIC_API_KEY`) | Solo en Bloque 9 |
| Lety.ai (opcional) | Endpoint + API Key verificada | Solo en Bloque 9 |

## 3. Contrato de endpoints mínimos (Base API `http://localhost:3001`)

| Método | Ruta | Uso | Auth |
|---|---|---|---|
| `POST` | `/api/auth/login` | Iniciar sesión del vendedor | Pública |
| `GET` / `PATCH` | `/api/settings` | Datos de tienda, NIT, redes, tema, `Promo en vivo`, tracking | Admin (GET público reducido para sala) |
| `GET` / `POST` / `PATCH` / `DELETE` | `/api/products` | CRUD catálogo, variantes, colorImages, carrusel máx. 5 | Admin (GET público por emisión) |
| `POST` | `/api/products/import-csv` | Importar CSV preservando stock `0` | Admin |
| `GET` / `PUT` | `/api/offers` | Reglas `upsell`, `bump`, `bundle`, `post` y cupones | Admin (GET público activo) |
| `GET` / `POST` / `PATCH` / `DELETE` | `/api/banners` | Banners texto/PNG, CTA + URL, `dismissible`, `startSec`, `durationSec` | Admin (GET público activos) |
| `GET` / `POST` / `PATCH` | `/api/broadcasts` | Emisiones, duración, bucle 24 h, desde `0:00`, eventos | Admin (GET público por slug) |
| `GET` | `/api/broadcasts/:slug/stream` | Canal **SSE** en vivo (`pin.changed`, `chat.message`, `banner.show`) | Pública |
| `POST` | `/api/checkout` | Validar stock, ofertas, cupón, crear reserva y pedido | Pública (idempotente) |
| `POST` | `/api/webhooks/wompi` | Confirmación verificada de pago | Firma webhook |
| `GET` / `PATCH` | `/api/orders` | Listado, detalle, marcar entregado, exportar CSV | Admin |
| `GET` | `/api/analytics/summary` | KPIs, embudo, top productos y UTMs de `/inicio` | Admin |
| `POST` | `/api/ai/reply` | Respuesta **Agente 1** (sala en vivo) con respaldo local | Pública (rate-limited) |
