# Estado y Roadmap con puertas de aceptación · Live Shopping («Mi tienda»)

- **Repositorio:** https://github.com/kmilo1978/liveshopping
- **URL local frontend:** `http://localhost:5180`
- **URL API base:** `http://localhost:3001`
- **Último estado de build:** `tsc -b && vite build` sin errores (`0` fallos).

## Funcionalidades de Frontend ya implementadas (obligatorias en Backend)
- **Inicio (`/inicio`):** selector `Hoy / 7 días / 30 días`, KPIs (ventas aprobadas, pedidos, conversión, ticket promedio, visualizaciones, tiempo promedio visto), gráfica de barras, embudo ilustrativo (`1.240 → 560 → 280 → 160 → 79 / 6,37%`), carritos abandonados, pedidos por despachar, pagos pendientes, top productos, métodos de pago (+ upsell/bundle) y top fuentes UTM.
- **Transmisiones (`/transmisiones`):** pestañas, buscador en vivo, estados diferenciados y **Reutilizar / Duplicar** post-transmisión.
- **Asistente 4 pasos (`/transmisiones/nueva`):** subida real de MP4, detección de duración, **bucle 24 h**, **inicio desde `0:00` por visitante**, intervalos sin solapamiento y mensajes programados.
- **Sala de control (`/transmisiones/:id`):** monitor, destacar/retirar productos, **Línea de tiempo comercial (`00:00–01:30`)**, **2 agentes IA separados** (Agente 1 comentarios en sala personalizable con nombre/tono/prompt/FAQ + Agente 2 WhatsApp Lety.ai) y **Teleprompter interno** (switch, subir `.txt`/`.md`, `A−`/`A+`).
- **Productos (`/productos`):** CRUD completo, categorías (`Hombre`, `Mujer`, `Niño`, `Niña`, `Unisex`), tallas, colores, buscador e **Importar CSV** preservando stock `0`.
- **Ofertas y cupones (`/ofertas`):** Upsell, Order bump, Bundle (`$119.900`), Upsell poscompra opcional y cupones (`LIVE10`, `BIENVENIDO10`, `LIVE15`, `FIJO5000`).
- **Pedidos (`/pedidos`):** filtros, detalle lateral, marcar entregado, **Exportar CSV** y **Carritos abandonados** con recuperación por WhatsApp.
- **Configuración (`/configuracion`):** 6 pestañas limpias (**General**, **En vivo y apariencia**, **Banners**, **Seguimiento y QR**, **IA, Lety.ai y MCP** con **OpenRouter**, **Avanzada**).
- **Sala pública (`/v/coleccion-esenciales`):** desktop editorial 2 col con panel lateral bajo demanda; móvil fullscreen, píldora de tienda `LIVE`, contador de espectadores, **contador de oferta en vivo personalizable**, comentarios tipo TikTok con rostros + fallback, corazones flotantes, **carrusel automático en miniatura**, ficha `B2` (color, talla, cantidad), checkout 4 pasos persistente (dirección completa + casilla de retiro, bundle, cupón, Addi 3 cuotas, resumen con logo y oferta poscompra).

## Roadmap de Backend con puertas de aceptación

No iniciar la siguiente etapa sin pasar los criterios de la actual.

### Etapa 0 — Diagnóstico y contrato de desarrollo
- [x] Revisar HEAD, documentación y estado actual del repositorio.
- [x] Inventariar pantallas y endpoints implementados.
- [x] Build base verificado (`tsc -b && vite build`).
- [ ] Definir esquema final de migraciones PostgreSQL / Supabase y variables `.env.example`.
**Salida:** plan acotado sin reescritura innecesaria y lista de pruebas base.

### Etapa 1 — Núcleo funcional (P0)
- [ ] Autenticación, autorización por roles y protección de rutas administrativas.
- [ ] Persistencia real PostgreSQL / Supabase y migraciones reproducibles.
- [ ] CRUD real de productos, variantes (color/talla/stock), emisiones y biblioteca de video.
- [ ] Reproducción `<video>` real sincronizada (normal, bucle 24 h, desde `0:00` por visitante).
- [ ] Checkout/pedidos en backend, cálculo autoritativo de precios/cupones, reservas e idempotencia.
**Salida:** crear emisión, abrirla en otro navegador, reproducir, comprar en sandbox y ver el pedido en admin; ningún endpoint administrativo público.

### Etapa 2 — Conversión (P0/P1)
- [ ] Ofertas, upsells, bundles, cupones y reglas de envío calculados en servidor.
- [ ] Estados de pago completos (aprobado, pendiente, rechazado, vencido) y formularios condicionales.
- [ ] Recuperación de carrito abandonado persistente en servidor.
**Salida:** totales verificables en todos los pasos, stock cero respetado, cupones inválidos/expirados rechazados, prueba a 360 y 390 px.

### Etapa 3 — Automatización (P1)
- [ ] Línea de tiempo y mensajes persistentes sincronizados con el reloj del video.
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
- [ ] Roles, auditoría, aislamiento multi-tienda si procede y modo demo aislado.
- [ ] Pruebas de concurrencia (última unidad), accesibilidad, seguridad y recuperación.
- [ ] Documentación operativa y checklist de lanzamiento firmado.
**Salida:** recorrido de demo completo sin fallos críticos y pendientes explícitos.
