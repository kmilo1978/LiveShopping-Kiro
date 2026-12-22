# Plan de Implementación del Backend · Live Shopping («Mi tienda»)

Documento maestro para conectar el backend **sin conflictos** con el frontend ya aprobado (`http://localhost:5180`, repo `https://github.com/kmilo1978/liveshopping`).

## 1. Orden exacto de implementación (sin conflictos)

| Orden | Bloque | Qué se conecta | Dependencia |
|---|---|---|---|
| **1** | **Base de datos (PostgreSQL / Supabase)** | Migraciones para `stores`, `users`, `products`, `variants`, `broadcasts`, `broadcast_events`, `chat_messages`, `offers`, `coupons`, `carts`, `orders`, `order_lines`, `payment_attempts`, `analytics_events`, `integrations`. | Credencial `DATABASE_URL` (o URL + anon/service key de Supabase). |
| **2** | **Autenticación y roles** | Login del vendedor (`HttpOnly` cookie / JWT) y protección de todas las rutas admin (`/api/products`, `/api/broadcasts`, `/api/orders`, `/api/settings`). | Bloque 1. |
| **3** | **Catálogo, Inventario y Ofertas** | Endpoints reales CRUD + importación CSV con `upsert` por SKU (preservando stock `0`) + cálculo autoritativo en servidor de `upsell`, `order bump`, `bundle` y `cupones`. | Bloques 1 y 2. |
| **4** | **Emisiones, Video y SSE en vivo** | Carga persistente de MP4, reproducción `<video>` real sincronizada (normal, bucle 24 h, desde `0:00`), línea de tiempo `00:00–01:30`, `pin.changed` y `chat.message` por **SSE**. | Bloques 1, 2 y 3. |
| **5** | **Checkout, Reservas y Pagos (Wompi)** | Transacción de reserva de stock (15 min), idempotencia, firma de integridad de **Wompi Sandbox**, validación de webhook y conciliación. | Bloques 1 y 3. |
| **6** | **Pedidos, Carritos abandonados y Analítica** | `/api/orders` real (solo pagos aprobados cuentan como ventas), exportación CSV, recuperación de carritos y métricas reales de `/inicio`. | Bloques 4 y 5. |
| **7** | **Agentes de IA, Lety.ai y MCP** | Adaptadores reemplazables (`OpenRouter`, `OpenAI`, `Gemini`, `Claude`, plantillas locales), **Agente 1** (sala en vivo con FAQ) + **Agente 2** (WhatsApp Lety.ai) + servidor **MCP local** (`stdio`). | Bloques 1–6 estables. |

## 2. Qué se necesita del propietario antes de conectar servicios externos

| Servicio | Variable / Dato requerido | Obligatorio para empezar |
|---|---|---|
| Base de datos | `DATABASE_URL` (PostgreSQL o Supabase) | Sí (Bloque 1) |
| Wompi (Sandbox) | `WOMPI_PUBLIC_KEY`, `WOMPI_PRIVATE_KEY`, `WOMPI_EVENTS_SECRET`, `WOMPI_INTEGRITY_SECRET` | Solo en Bloque 5 |
| Streaming directo (opcional) | Servidor **MediaMTX** o credenciales RTMP | Solo si se activa Directo |
| IA (opcional) | `OPENROUTER_API_KEY` (u `OPENAI_API_KEY` / `GEMINI_API_KEY` / `ANTHROPIC_API_KEY`) | Solo en Bloque 7 |
| Lety.ai (opcional) | Endpoint + API Key verificada | Solo en Bloque 7 |
