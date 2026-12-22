# Estado del proyecto · Live Shopping («Mi tienda»)

- **Repositorio:** https://github.com/kmilo1978/liveshopping
- **URL local activa:** `http://localhost:5180`
- **Build de producción:** `tsc -b && vite build` sin errores.

## Completado (Frontend + API base)
| Módulo | Ruta | Estado |
|---|---|---|
| Inicio / Dashboard analítico | `/inicio` | Listo (`Hoy / 7 días / 30 días`, 6 KPIs, embudo `1.240 → 79 / 6,37%`, carritos abandonados, por despachar, pagos pendientes, top productos, métodos de pago, top UTM) |
| Transmisiones | `/transmisiones` | Listo (pestañas, buscador, reutilizar/duplicar) |
| Nueva transmisión (4 pasos) | `/transmisiones/nueva` | Listo (MP4 real, bucle 24 h, desde `0:00`, intervalos sin solapamiento, mensajes programados) |
| Control de emisión | `/transmisiones/:id` | Listo (timeline `00:00–01:30`, 2 agentes IA separados, espacio personalizable Agente 1, teleprompter interno) |
| Productos | `/productos` | Listo (CRUD, categorías, tallas, colores, buscador, importar CSV preservando stock `0`) |
| Ofertas y cupones | `/ofertas` | Listo (upsell, order bump, bundle, upsell poscompra opcional, cupones) |
| Pedidos | `/pedidos` | Listo (filtros, detalle lateral, marcar entregado, exportar CSV, carritos abandonados + WhatsApp) |
| Configuración | `/configuracion` | Listo (6 pestañas limpias: General, En vivo, Banners, Seguimiento y QR, IA/Lety.ai/MCP, Avanzada) |
| Sala pública | `/v/coleccion-esenciales` | Listo (desktop editorial 2 col + panel lateral bajo demanda; móvil fullscreen, comentarios tipo TikTok con rostros + fallback, corazones flotantes, píldora LIVE, contador de oferta, carrusel de miniatura, ficha B2 color/talla/cantidad, checkout 4 pasos persistente con bundle/cupón/dirección completa/Addi/resumen con logo) |

## Pendiente (Siguiente fase: Backend real)
1. Persistencia compartida en PostgreSQL / Supabase (productos, emisiones, pedidos, eventos).
2. Autenticación y roles del panel del vendedor.
3. Reproducción `<video>` real sincronizada con servidor.
4. Reservas transaccionales, idempotencia y pasarela Wompi Sandbox + webhooks.
5. Conexión real a proveedores de IA, Lety.ai (WhatsApp) y servidor MCP local.
