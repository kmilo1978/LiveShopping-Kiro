# BASE_DE_DATOS.md — Esquema, Tablas y Relaciones (Propuesto)

Base de datos objetivo: **PostgreSQL / Supabase**. Todas las entidades de negocio incluyen `store_id` (UUID) y marcas de tiempo (`created_at`, `updated_at`).

## 0. Estado de implementación
- **Módulo 1 (implementado):** `stores`, `store_settings`, `store_domains`, `store_policies`, `users`, `store_members`, `sessions`, `audit_logs` y `migrations_meta`. Migración: `app/server/db/migrations/0001_base.up.sql` (y su `.down.sql`).
- **Detalles de la implementación:** `store_policies.type` admite `terms|privacy|returns|shipping|warranty` (único por tienda). `users.email` es único sin distinguir mayúsculas. `audit_logs` conserva sus filas si se borra la tienda o el usuario. `store_id` en `audit_logs` puede ser nulo (eventos globales).
- **`analytics_events` (implementada, migración `0005`):** solo inserción. Campos: `store_id`, `event_id` (UUID del navegador; único por tienda, evita duplicados), `session_id`, `type` (`view|product_click|add_to_cart|begin_checkout|checkout_data|purchase`), `broadcast`, `product_id`, `product_sku`, `utm`, `value_cop`, `items`, `order_ref`, `outcome`, `is_demo` (lo decide la tienda, no el navegador), `occurred_at`, `received_at`. No guarda nombre, teléfono ni correo. Son señales de comportamiento no confiables: las ventas y el dinero salen de los pedidos. Se borran junto con la tienda. `daily_metrics` sigue pendiente.
- **`store_ai_agents` y `ai_usage_log` (implementadas, migración `0006`):** `store_ai_agents` guarda por tienda y agente (`productor|vendedor|optimizacion|editor|analista|seguimiento`) el interruptor, el proveedor y modelo propios (opcionales; un modelo exige proveedor) y los límites diario y mensual en tokens (opcionales; diario ≤ mensual). Sin fila, el agente usa el proveedor activo y no tiene límites. `ai_usage_log` registra cada llamada (`ok|error|limit|disabled`) con tokens, si fueron estimados, duración y usuario. No tiene columnas para prompts ni respuestas. Ambas se borran con la tienda.
- **`orders` y `order_items` (implementadas, migración `0007`):** el pedido real. `orders` guarda el comprador (nombre, teléfono y correo), la entrega (`envio|recogida` con departamento, ciudad, dirección y notas), el dinero en pesos enteros (`subtotal_cop`, `discount_cop`, `shipping_cop`, `total_cop`, cupón y porcentaje), los estados (`payment_status`: `Pendiente|Aprobado|Rechazado`; `pickup_status`: `Por entregar|Entregado|Cancelado`), `paid_at`, `stock_consumed`, la atribución (`utm`, `session_id`, `broadcast`) y la autorización de la Ley 1581 (`consent_accepted`, `consent_version`, `consent_text`, `consent_at`, `consent_ip`). `reference_number` es consecutivo y único por tienda (el panel lo muestra como `#1043`); `client_ref` evita que un doble clic cree dos pedidos. Restricciones que hace cumplir la base: el total debe cuadrar (`subtotal - descuento + envío`), el descuento no puede superar el subtotal, un envío exige departamento, ciudad y dirección, `paid_at` existe si y solo si el pago está aprobado, y **sin autorización de datos no se puede insertar el pedido**. `order_items` guarda copia de `sku`, `name`, `size`, `color`, precio unitario y cantidad, **sin llave foránea a `products`**: borrar un producto no cambia lo que la persona compró ni lo que pagó. Ambas se borran con la tienda. Los nombres de estado van en español para que el panel los muestre tal cual.
- **Ofertas y cupones (sin tabla propia todavía):** viven dentro de `store_settings.commercial_json`, en `offers` y `coupons`. El servidor los usa para cobrar un pedido exactamente lo que la sala le mostró al comprador: si el carrito trae todos los productos de un pack activo, les aplica el precio del pack; los cupones admiten porcentaje o importe fijo. La sala pública recibe las ofertas pero **nunca** la lista de cupones. La tarifa de envío no está aquí: el panel la guarda en `switches_json` (`shippingBaseCOP`, `freeShippingFromCOP`) y el servidor la lee de ahí.
- **Pendiente:** las demás tablas se crean en sus módulos. De esta sección siguen sin existir `customers`, `carts`, `order_status_history`, `payment_attempts` y `shipping_*`: por ahora los datos del comprador viven en el propio pedido, y las ofertas y los cupones dentro de la configuración.
- **Comandos (desde `app/`):** `pnpm db:up`, `pnpm db:migrate`, `pnpm db:status`, `pnpm db:rollback`, `pnpm db:seed`, `pnpm test:db`.

## 1. Núcleo y seguridad
- `stores`: `id`, `slug`, `name`, `is_demo`, `currency`, `default_lang`, `timezone`.
- `store_settings`: `store_id`, `branding_json`, `contact_json`, `socials_json`, `tax_info_json`, `commercial_json`, `switches_json`.
- `store_domains`: `id`, `store_id`, `domain`, `type` (`subdomain|custom`), `verified`, `ssl_status`.
- `store_policies`: `id`, `store_id`, `type`, `content_md`, `updated_at`.
- `users`: `id`, `email`, `password_hash`, `full_name`, `is_active`.
- `store_members`: `store_id`, `user_id`, `role` (`owner|admin|operator|viewer`).
- `sessions`: `id`, `user_id`, `token_hash`, `expires_at`.
- `audit_logs`: `id`, `store_id`, `user_id`, `action`, `entity_type`, `entity_id`, `payload_json`.

## 2. Catálogo e inventario
- `products`: `id`, `store_id`, `title`, `description`, `product_type` (`physical|digital|service|course`), `status` (`active|draft|archived`), `price_cents`, `compare_at_cents`, `cost_cents`, `brand`, `tags_json`.
- `product_variants`: `id`, `product_id`, `sku`, `options_json`, `price_override_cents`, `stock_qty`.
- `product_images`: `id`, `product_id`, `variant_id` (nullable), `url`, `position`.
- `inventory_reservations`: `id`, `store_id`, `cart_id`, `variant_id`, `qty`, `expires_at`, `status`.

## 3. Transmisiones, video e interacciones
- `videos`: `id`, `store_id`, `provider`, `external_id`, `url`, `thumbnail_url`, `duration_sec`, `status`.
- `broadcasts`: `id`, `store_id`, `video_id`, `slug`, `internal_name`, `title`, `short_desc`, `mode` (`live|scheduled|loop_247|individual`), `status` (`draft|scheduled|live|prerecorded_active|paused|ended|cancelled`), `scheduled_at`.
- `broadcast_products`: `broadcast_id`, `product_id`, `position`, `highlight_sec`.
- `broadcast_events`: `id`, `broadcast_id`, `type` (`product|banner|promo|message`), `trigger_sec`, `duration_sec`, `payload_json`.
- `banners`: `id`, `store_id`, `broadcast_id` (nullable), `kind` (`text|image`), `content`, `cta_label`, `cta_url`, `dismissible`, `start_sec`, `duration_sec`.
- `messages`: `id`, `broadcast_id`, `sender_type` (`buyer|host|ai|system`), `author_name`, `body`, `status` (`visible|hidden|pinned`).
- `faq_entries`: `id`, `store_id`, `question`, `answer`, `keywords`.
- `ai_configs` y `ai_usage_logs`.
- `shoppable_videos`, `shoppable_video_tags`, `landing_pages`, `landing_blocks`.

## 4. Comercio, pagos y envíos
- `offers`: `id`, `store_id`, `type` (`upsell|order_bump|bundle|post_purchase`), `trigger_product_id`, `offered_product_id`, `discount_type`, `discount_value`, `active`.
- `coupons`: `id`, `store_id`, `code`, `type` (`percent|fixed|free_shipping`), `value`, `max_uses`, `used_count`, `expires_at`, `active`.
- `carts` y `cart_items`.
- `customers`: `id`, `store_id`, `name`, `phone`, `email`, `consent_marketing`.
- `orders` y `order_items`: **ya implementadas** (migración `0007`, ver sección 0). Se apartaron del diseño original en tres puntos: el dinero se guarda en pesos enteros (`*_cop`, no `*_cents`), los datos del comprador viven en el propio pedido mientras no exista `customers`, y los estados van en español.
- `order_status_history`: pendiente. Hoy el cambio de estado queda en `audit_logs` (`order.status_changed`).
- `payment_methods` y `payment_attempts`.
- `shipping_zones`, `shipping_methods`, `shipments`.

## 5. Recuperación, analítica e integraciones
- `abandoned_cart_events`, `notification_logs`.
- `analytics_events`, `daily_metrics`.
- `report_schedules`, `report_runs`.
- `integrations`, `webhook_endpoints`, `webhook_deliveries`, `mcp_tokens`.

## Índices y restricciones clave
- Único: `(store_id, slug)` en `broadcasts`; `(store_id, code)` en `coupons`; `(store_id, reference)` en `orders`; `(store_id, sku)` en `product_variants`.
- Índice por `(store_id, created_at)` en `orders` y `analytics_events`.
