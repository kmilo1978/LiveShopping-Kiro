# ESTADO_ACTUAL.md — Auditoría del Estado Actual

- **Fecha de corte:** 2026-12-24
- **Último hito:** Inicio con datos reales (analítica y control del negocio) y Módulo 3 (Configuración en base de datos) implementados y probados, sobre los Módulos 1 y 2. Ver `CHANGELOG.md`.
- **Repositorio de trabajo:** `https://github.com/kmilo1978/LiveShopping-Kiro` (rama `main`). El repositorio original `kmilo1978/liveshopping` es solo referencia y no se modifica.
- **Directorio de la app:** `C:\Users\Usuario\Documents\LiveShopping-Kiro\app`
- **Estado del build (`tsc -b && vite build`):** Aprobado (0 errores, bundle JS ~557 kB / gzip 151 kB).

## 1. Resumen ejecutivo
El **frontend** de LiveShopping está completo y funcional en **modo demostración** (persistencia local en `localStorage` y un servidor SSE básico en `app/server/index.mjs`). Todas las vistas principales, flujos de compra, personalización, calendario de rangos, carrusel de banners, i18n inicial y pestañas de Configuración fueron auditados y aprobados visualmente.

El siguiente gran hito es implementar el **backend real y persistente** siguiendo los 20 módulos de `PLAN_MAESTRO_BACKEND.md`.

## 2. Tecnologías y dependencias actuales
- **Frontend:** React 19, TypeScript 5.7, Vite 6.4, React Router DOM 7.1, Tailwind CSS 4.0, Lucide React 0.469, `qrcode` 1.5.4 (`@types/qrcode`).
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
| Sala de control | **Simulada** | Monitor panorámico `16:9` amplio, **Teleprompter** estilo OneStream Live (`B/I/U/S`, `Leer/Parar`, `A−/A+`, `−Vel/+Vel`, pantalla grande), **Pop-up Promo QR** real escaneable con personalización completa (fondo, texto, etiqueta, porcentaje, imagen, color y descarga PNG), **Línea de tiempo** con botón eliminar `×` y diseño responsive, panel de 4 pestañas (`Chat`, `IA`, `Guion`, `Promos`). |
| Sala pública `/v/:slug` | **Simulada** | Video, pantalla completa CSS (`Esc`), corazones orgánicos clicables, carrusel de banners retráctil (3 productos + Pack `-15%`), lista de productos con buscador, chat con IA simulada, píldora **`PROMO EN VIVO`** con botón **`×`** para cerrar, QR en escritorio (`xl:`). |
| Checkout de 4 pasos | **Simulada (localStorage)** | Carrito, datos + `Usar datos de prueba`, pago con 4 escenarios (`Aprobado / Pendiente / Rechazado / Vencido`), confirmación con NIT, redes sociales, `Copiar` referencia y `Compartir`. |
| `/productos` | **Simulada** | CRUD local, variantes, duplicar producto, `Agregar carrusel (X/5)`, campos opcionales de tipo/estado. Pendiente subida real de imágenes e importación CSV en servidor. |
| `/ofertas` | **Simulada** | Selector de tipo (Upsell, Order bump, Bundle, Cupón, Upsell poscompra), duplicar, vista previa en carrito, switches ON/OFF. **Packs (Bundle):** nombre del pack, `% de descuento`, precio tachado editable, precio final calculado, etiqueta del banner, texto y color del botón, productos incluidos y vista previa. Cada pack activo aparece en el carrusel de la sala con esos datos y se compra a su precio real. |
| `/pedidos` | **Simulada (localStorage)** | Pestañas `Pedidos`, `Carritos abandonados`, `Informes`, `DateRangePicker` con rangos y presets, buscador por nombre/celular/referencia, exportación CSV real. Envío programado simulado. |
| `/configuracion` (10 pestañas) | **Simulada (localStorage)** | `General`, `En vivo`, `Banners`, `Pagos`, `Envíos`, `Políticas`, `Tracking`, `IA y MCP`, `Dominio`, `Avanzada`. Pendiente persistencia en BD y verificación DNS real. |
| Base de datos y migraciones (Módulo 1) | **Real (Backend)** | PostgreSQL 16 en Docker (`127.0.0.1:5433`), migración `0001_base` reversible, seed idempotente de `Essentials Store` (`is_demo = true`) y `GET /api/health` que verifica la conexión (200 si responde, 503 si no). 14 pruebas automáticas (`pnpm test:db`). El frontend aún no la usa: sigue en `localStorage` hasta los módulos 2 a 4. |
| Autenticación y roles (Módulo 2) | **Real (Backend + pantalla de login)** | Login/logout/`me`, sesiones con cookie `HttpOnly` + `SameSite=Lax` (en la base solo se guarda el HMAC del token), contraseñas con `scrypt`, límite de intentos (5 por cuenta e IP y 30 por IP cada 15 min), protección CSRF por `Origin`, roles `owner/admin/operator/viewer` y API de equipo `/api/members`. Todo el panel exige sesión. Las rutas admin del prototipo (`/api/orders`, `pin`) también. Auditoría en `audit_logs`. El dueño se crea con `pnpm auth:create-owner`. Pendiente: pantalla para gestionar el equipo y cambiar la propia contraseña. |
| Pasarelas de pago reales | **Pendiente (Backend)** | Solo simulación de escenarios en Paso 3. |
| Shoppable Videos / Landing | **Pendiente (Backend + UI adicional)** | Previstos como módulos 9 y 10 del plan maestro. |
| MCP propio y webhooks firmados | **Pendiente (Backend)** | Solo vista de configuración en `IA y MCP`. |

## 4. Errores conocidos y mejoras pendientes
1. **i18n parcial:** solo navegación y Configuración cambian de idioma; faltan el resto de vistas internas y la sala pública.
2. **Sin pantalla de equipo ni cambio de contraseña:** el panel ya exige sesión, pero el equipo solo se gestiona por API (`/api/members`) y las contraseñas se restablecen por terminal (`pnpm auth:create-owner -- --email ... --reset-password`). El panel visible sigue guardando sus datos en `localStorage`, por lo que el login solo controla el acceso, no separa datos por tienda hasta los módulos 3 a 14.
3. **Chunk JS > 500 kB:** advertencia no bloqueante de Vite (`516.78 kB`); resolver con lazy loading / `manualChunks` en etapa de optimización.
4. **Frontend aún sin conectar a la base de datos:** la base existe (Módulo 1), pero pedidos, ofertas y configuraciones demo siguen en `localStorage`; limpiar el navegador los borra hasta que se conecten en los módulos 3 a 14.
5. **Envío de correos/WhatsApp e integraciones (Shopify, MercadoLibre, Lety.ai, GHL, n8n, OpenRouter):** solo UI y estado `Pendiente backend`.

## 5. Documentos previos conservados
En `docs/` siguen disponibles: `OBJETIVO.md`, `DECISIONES.md`, `DISENO_FINAL.md`, `ESTADO.md`, `PLAN_BACKEND.md`, `AUDITORIA_EXTERNA.md`, `AUDITORIA_V2_GOJIRAF.md` y `NOTAS_ANTIGRAVITY.md`.

## Auditoría de conectividad (2026-12-24)
- Todos los botones con CTA (promo `Ver >`, banners, packs, productos, Promo QR, Lety) aceptan una URL `https://` validada.
- Configuración: Pagos, Envíos, Políticas, Tracking, flujo de compra y En vivo están conectados al comprador (siguen guardándose en `localStorage` hasta el Módulo 3).
- Bloqueado a propósito: credenciales de pago e Integraciones (Módulos 13, 7 y 19).
- La Guía de inicio parte de la configuración real y se mantiene al día con cada función nueva.
- Detalle por control: `AUDITORIA_CONECTIVIDAD.md`.

## Inicio y Módulo 3 (2026-12-24)
- **Inicio (`/inicio`):** todo sale de pedidos y eventos reales (`analytics.ts`). Sigue guardándose en `localStorage` hasta los Módulos 14 y 17, que lo moverán a `/api/analytics/*` sin cambiar los cálculos.
- **Configuración en servidor:** secciones General, En vivo, Pagos, flujo de compra, Tracking y Políticas se guardan en PostgreSQL y se ven igual desde otro navegador. La sala pública lee la versión pública.
- **Dominio propio:** verificación CNAME real; necesita `CNAME_TARGET` en `.env` (hoy vacío).
- **Aún local:** nombre y logo de la tienda, banners, cupones, productos, pedidos, eventos y la promo QR.
- **Migración aplicada a la base local:** `0002_policy_types` (`pnpm db:status`).
