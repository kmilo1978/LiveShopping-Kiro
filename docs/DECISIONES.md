# Decisiones · Live Shopping web

1. **Referencia visual oficial:** Se usa exclusivamente el ZIP `stitch_live_shopping.zip` (12 pantallas) y `mi_tienda_sistema_de_dise_o.md` extraídos en `stitch_reference/`.
2. **Ubicación del proyecto:** Todo se guarda en `C:\Users\Usuario\Documents\Live Shoping DEMO`.
3. **Nombre editable:** «Mi tienda», idioma `es-CO`, moneda COP (`tabular-nums`), zona horaria `America/Bogota`.
4. **Identidad monocromática estricta:** Sin colores de acento, estados siempre con icono + texto, una sola acción negra dominante por contexto.
5. **Seguridad y aislamiento:** Sin cobros reales ni transmisiones públicas durante el desarrollo; cualquier integración externa sin credenciales se representa con un doble local claramente identificado.

## Integraciones planificadas (próximas etapas)
- **Múltiples modelos de IA:** arquitectura mediante adaptador configurable (`ContentProvider` y `ReplyProvider`) para alternar entre proveedores (OpenAI, Gemini, Claude o plantillas locales) desde Configuración.
- **Lety.ai:** adaptador opcional para generación de guion y respuestas del chat inteligente en vivo, manteniendo la venta manual operativa si no está disponible.
- **Servidor MCP:** herramientas locales y seguras por `stdio` (`list_products`, `get_broadcast`, `get_order_status`, `preview_schedule`, `schedule_recorded`, `preview_chat_plan`, `generate_chat_draft`, `pause_chat`), sin acceso directo a base de datos ni credenciales expuestas.

## Arquitectura de dos agentes de IA
- **Agente 1 · Comentarios en vivo:** atiende preguntas dentro de la sala pública (`/v/:slug`) usando catálogo y FAQ verificados, con aprobación humana.
- **Agente 2 · Ventas por WhatsApp (Lety.ai):** atiende seguimiento comercial, cierre de ventas y recuperación de carritos abandonados por WhatsApp.
