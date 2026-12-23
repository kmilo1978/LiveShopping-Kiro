# INTEGRACIONES.md — APIs, Proveedores, Webhooks y MCP

Todas las integraciones externas se implementan mediante **adaptadores reemplazables** en el backend. Ninguna clave secreta se envía al navegador ni se guarda en el repositorio.

## 1. Proveedores previstos
| Categoría | Proveedores | Estado actual |
| --- | --- | --- |
| Inteligencia Artificial | **OpenRouter**, **OpenAI** | Simulado en UI (`Configuración → IA y MCP`) |
| Video / Streaming | **Mux**, **Cloudflare Stream**, S3/local | Simulado / archivo local en demo |
| Pagos | **Sandbox**, Wompi, MercadoPago, Stripe, Addi | Escenarios simulados en Checkout Paso 3 |
| E-commerce externo | **Shopify**, **MercadoLibre** | UI lista (`Pendiente backend`) |
| Automatización / CRM | **Lety.ai**, **GoHighLevel**, **n8n** | Previsto en Módulo 19 |
| Analítica / Pixels | **GA4**, **GTM**, **Meta Pixel/CAPI**, **TikTok**, **Clarity**, **Hotjar** | UI lista en `Configuración → Tracking` |
| Correo / Notificaciones | SMTP / Resend / WhatsApp Business API | Envío programado simulado en `Informes` |

## 2. Webhooks firmados
- Cabecera de firma HMAC-SHA256 (`X-LiveShopping-Signature`).
- Reintentos con backoff exponencial (máximo 5 intentos) y registro en `webhook_deliveries`.
- Eventos clave: `order.created`, `payment.approved`, `payment.rejected`, `cart.abandoned`, `broadcast.started`, `broadcast.ended`.

## 3. MCP propio (fase posterior a API estable)
Comenzar con **lectura y borradores**. Acciones sensibles (publicar, cambiar precios, cancelar pedidos, reembolsar) requieren rol y confirmación explícita.

Herramientas iniciales:
- Lectura: `list_products`, `get_inventory`, `list_broadcasts`, `get_broadcast`, `list_orders`, `get_sales_summary`, `get_conversion_funnel`, `list_abandoned_carts`.
- Borradores: `create_broadcast_draft`, `duplicate_broadcast`, `schedule_message`, `propose_offer`.

Contratos con validación `zod`, scopes por token, rate limiting, logs de auditoría e idempotencia.
