# ESTADO_ACTUAL.md — Auditoría del Estado Actual

- **Fecha de corte:** 2026-12-22
- **Último commit verificado:** `93b73b5` (`main`)
- **Repositorio:** `https://github.com/kmilo1978/liveshopping`
- **Directorio de la app:** `C:\Users\Usuario\Documents\Live Shoping DEMO\app`
- **Estado del build (`tsc -b && vite build`):** Aprobado (0 errores, bundle JS ~516 kB / gzip 137 kB).

## 1. Resumen ejecutivo
El **frontend** de LiveShopping está completo y funcional en **modo demostración** (persistencia local en `localStorage` y un servidor SSE básico en `app/server/index.mjs`). Todas las vistas principales, flujos de compra, personalización, calendario de rangos, carrusel de banners, i18n inicial y pestañas de Configuración fueron auditados y aprobados visualmente.

El siguiente gran hito es implementar el **backend real y persistente** siguiendo los 20 módulos de `PLAN_MAESTRO_BACKEND.md`.

## 2. Tecnologías y dependencias actuales
- **Frontend:** React 19, TypeScript 5.7, Vite 6.4, React Router DOM 7.1, Tailwind CSS 4.0, Lucide React 0.469.
- **Servidor prototipo actual:** Node.js ESM (`app/server/index.mjs`) en puerto `3001` (API básica + SSE).
- **Gestor de paquetes:** `pnpm`.
- **Persistencia actual (demo):** `localStorage` (`mi_tienda_orders_v1`, `mi_tienda_offers_v1`, `mi_tienda_extra_settings_v1`, `mi_tienda_reports_v1`, idioma seleccionado).

## 3. Clasificación de funcionalidades

| Área | Estado actual | Detalle |
| --- | --- | --- |
| Navegación y layout responsivo | **Completa (UI)** | Sidebar desktop, barra móvil de 4 accesos (`Inicio`, `Transmisiones`, `Pedidos`, `Más`), enlace dinámico a sala activa. |
| Internacionalización (`es / en / pt`) | **Parcial (Frontend)** | Cambio en tiempo real en menú lateral, header, barra móvil y pestañas de Configuración (`app/src/data/i18n.ts`). Pendiente extender al resto de páginas y sala pública. |
| Panel `/inicio` | **Simulada** | 4 KPIs, gráfica y embudo coherentes con los pedidos demo; pendiente datos reales desde BD. |
| `/transmisiones` | **Simulada** | 7 estados, pestaña `Borradores`, filtros, búsqueda, ventas demo, menú de 3 puntos con QR. Pendiente CRUD persistente. |
| `/transmisiones/nueva` (4 pasos) | **Simulada** | Video, Productos, Interacciones, Revisión/Publicación, `Guardar borrador` desde cualquier paso, nombre interno y descripción. |
| Sala de control | **Simulada** | Layout compacto de 3 áreas con pestañas (`Chat`, `IA`, `Teleprompter`, `Promociones`). Pendiente WebSocket/SSE persistente y moderación real. |
| Sala pública `/v/:slug` | **Simulada** | Video, pantalla completa CSS (`Esc`), corazones orgánicos clicables, carrusel de banners retráctil (3 productos + Pack `-15%`), lista de productos con buscador, chat con IA simulada, QR en escritorio (`xl:`). |
| Checkout de 4 pasos | **Simulada (localStorage)** | Carrito, datos + `Usar datos de prueba`, pago con 4 escenarios (`Aprobado / Pendiente / Rechazado / Vencido`), confirmación con NIT, redes sociales, `Copiar` referencia y `Compartir`. |
| `/productos` | **Simulada** | CRUD local, variantes, duplicar producto, `Agregar carrusel (X/5)`, campos opcionales de tipo/estado. Pendiente subida real de imágenes e importación CSV en servidor. |
| `/ofertas` | **Simulada** | Selector de tipo (Upsell, Order bump, Bundle, Cupón, Upsell poscompra), duplicar, vista previa en carrito, switches ON/OFF. |
| `/pedidos` | **Simulada (localStorage)** | Pestañas `Pedidos`, `Carritos abandonados`, `Informes`, `DateRangePicker` con rangos y presets, buscador por nombre/celular/referencia, exportación CSV real. Envío programado simulado. |
| `/configuracion` (10 pestañas) | **Simulada (localStorage)** | `General`, `En vivo`, `Banners`, `Pagos`, `Envíos`, `Políticas`, `Tracking`, `IA y MCP`, `Dominio`, `Avanzada`. Pendiente persistencia en BD y verificación DNS real. |
| Autenticación y roles | **Pendiente (Backend)** | Aún no hay login ni protección de rutas administrativas. |
| Pasarelas de pago reales | **Pendiente (Backend)** | Solo simulación de escenarios en Paso 3. |
| Shoppable Videos / Landing | **Pendiente (Backend + UI adicional)** | Previstos como módulos 9 y 10 del plan maestro. |
| MCP propio y webhooks firmados | **Pendiente (Backend)** | Solo vista de configuración en `IA y MCP`. |

## 4. Errores conocidos y mejoras pendientes
1. **i18n parcial:** solo navegación y Configuración cambian de idioma; faltan el resto de vistas internas y la sala pública.
2. **Sin autenticación:** cualquier usuario que abra `/inicio` en local puede ver el panel admin.
3. **Chunk JS > 500 kB:** advertencia no bloqueante de Vite (`516.78 kB`); resolver con lazy loading / `manualChunks` en etapa de optimización.
4. **Sin base de datos persistente:** limpiar el navegador borra pedidos, ofertas y configuraciones creadas en demo.
5. **Envío de correos/WhatsApp e integraciones (Shopify, MercadoLibre, Lety.ai, GHL, n8n, OpenRouter):** solo UI y estado `Pendiente backend`.

## 5. Documentos previos conservados
En `docs/` siguen disponibles: `OBJETIVO.md`, `DECISIONES.md`, `DISENO_FINAL.md`, `ESTADO.md`, `PLAN_BACKEND.md`, `AUDITORIA_EXTERNA.md`, `AUDITORIA_V2_GOJIRAF.md` y `NOTAS_ANTIGRAVITY.md`.
