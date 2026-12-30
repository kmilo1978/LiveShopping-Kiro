# ESTADO_ACTUAL.md — Auditoría del Estado Actual

## Estado al cierre de la sesión (2026-12-24)

> **Lo de abajo quedó desactualizado.** El estado vigente está en `RESUMEN_PARA_AGENTE.md`, que se actualiza al cerrar cada sesión. Esta sección se conserva como historial del 24 de diciembre, con el estado real añadido arriba.

**Repositorio (al 2026-12-30)**
- `main` = `e1a124d`. Módulos 1 a 4, Docker con URL fija, agentes IA, eventos de analítica en el servidor y la documentación de la auditoría.
- `feat/pedidos-base-datos`: pedidos reales en base de datos, Entrega 1 de 3. Pendiente de Pull Request.
- `feat/pedidos-sala-comprador`: la sala manda el pedido al servidor, Entrega 2 de 3.
- `feat/pedidos-panel-vendedor`: el panel lee los pedidos de la tienda, Entrega 3 de 3. Las tres ramas van una encima de otra: hay que integrarlas en orden.

**Aplicación**
- Panel y API en `http://localhost:47915`, con `/api/health` en `ok`.
- Base de datos PostgreSQL sana. Migraciones hasta `0007_orders` (19 tablas).
- Almacenamiento: Supabase local, bucket `liveshopping` público, con subida verificada.

**Módulos**
- Módulo 1 (base de datos), Módulo 2 (sesiones y roles): cerrados.
- Módulo 3 (tienda): logo, favicon y portada subidos y convertidos; la sección Envíos ya se guarda en el servidor. Pendiente: sala del comprador con logo y portada, y carga de URLs guardadas al entrar a Configuración.
- Módulo 4 (productos): base de datos, API, CSV y sala pública sin costo. Pendiente: colores, tallas por color, fotos y videos del catálogo (requiere migración nueva).
- Módulo 14 (pedidos): **completo en sus tres entregas.** Tablas `orders` y `order_items` (migración `0007`); el servidor crea el pedido y calcula todo el dinero (pack, cupones y envío incluidos); guarda la autorización de la Ley 1581; la sala del comprador manda el pedido a la tienda; y el panel y el Inicio lo leen de ahí, con confirmar o rechazar pago y marcar entregado. Pendiente: pasarela de pago real (hoy el estado lo cambia el vendedor a mano) y reserva de unidades mientras la persona paga.
- Agentes IA, base común (migración `0006`): modelo, interruptor y límites de tokens por agente, y registro de consumo (`/agentes → Modelos y consumo`). Pendiente: que Revisar informes use un modelo (analista), y los agentes de optimización, editor y seguimiento.
- Módulo 17 (analítica), primera parte: los eventos de la sala se guardan en el servidor (`POST /api/public/events`, tabla `analytics_events`, migración `0005`). Pendiente: `GET /api/analytics/*` y que el Inicio lea del servidor.

**Pruebas**
- `pnpm test`: 340 pasando. `server/db/db.test.mjs` es inestable en paralelo (ver traspaso).
- `pnpm run build`: correcto.

**Secretos (no están en el repositorio)**
- `.env` del proyecto: `POSTGRES_PASSWORD`, `DATABASE_URL`, `AUTH_SECRET`, `SUPABASE_SERVICE_KEY`.
- `Projects\supabase\.env`: claves de Supabase local (`JWT_SECRET`, `ANON_KEY`, `SERVICE_ROLE_KEY`).
- Contraseñas que el dueño escribió en el chat y que deben cambiarse: cuenta de Supabase y contraseña de la base.


- **Fecha de corte:** 2026-12-24
- **Último hito:** Imagen Docker de la aplicación (API y panel desde http://localhost:47915) con `docker compose up -d app`. Ver `AGENTS.md` (apartado Docker).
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
| `/productos` | **Real (base de datos)** | Productos, tallas con stock, duplicar y quitar guardan en PostgreSQL. Importación CSV en Productos y en Configuración → Avanzada, con errores por fila. Sala pública lee productos sin costo. Pendiente: subir fotos (Módulo 3) y reservar stock al comprar (Módulo 11).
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

## Agentes IA (2026-12-24)
**Qué está hecho**
- **Asistente de políticas** (Configuración → Políticas): genera los 7 textos con datos reales de la tienda. Editable. "Usar" guarda en Políticas y se sincroniza con el servidor.
- **Agente de ventas** (`/agentes` → Agente de ventas): prompt del agente de Lety con alcance limitado a la venta, reglas anti-invención, 12 objeciones con datos reales, guion del live y teleprompter (máx. 12 palabras por línea, pausa tras cada pregunta).
- **Revisar informes** (`/agentes` → Revisar informes): hallazgos con evidencia y acción, e ideas para el próximo live. Solo cifras.
- **Conexiones** (`/agentes` → Conexiones): pegar la clave de **OpenRouter, NVIDIA, ChatGPT (OpenAI), Claude (Anthropic), Gemini (Google) y Meta (Llama API)**, elegir modelo, probar conexión, usar uno y quitarlo. La clave se cifra y no vuelve a mostrarse.
- Migración `0003_ai_providers` (reversible).

**Dónde está el código**
| Pieza | Archivo |
| --- | --- |
| Plantillas y reglas (puras, sin red) | `app/server/ai/templates.mjs` |
| Proveedores, formas de petición y lectura | `app/server/ai/providers.mjs` |
| Cifrado de claves | `app/server/ai/vault.mjs` |
| Acceso a base de datos | `app/server/ai/store.mjs` |
| Endpoints `/api/ai/*` | `app/server/ai/index.mjs` |
| Pruebas de plantillas | `app/server/ai/ai.test.mjs` |
| Pruebas de conexiones (base de datos real) | `app/server/ai/providers.test.mjs` |
| Panel de conexiones | `app/src/components/AiConnections.tsx` |
| Paneles de agentes y políticas | `app/src/components/AgentAssistants.tsx` |
| Datos que se envían (sin compradores) | `app/src/data/agentData.ts` |
| Página | `app/src/pages/AgentesPage.tsx` |

**Cómo funciona**
1. Admin pega la clave de un proveedor → `PUT /api/ai/providers/:id` la cifra y la guarda.
2. "Probar conexión" → `POST /api/ai/providers/:id/test` envía una petición mínima al proveedor.
3. "Usar este proveedor" → `POST .../activate` (solo uno activo por tienda, en transacción).
4. Políticas y agente de ventas → `POST /api/ai/generate`: si hay proveedor activo, lo mejora; si no, plantilla con aviso. Informes y teleprompter siempre son plantilla.

**Estado de las pruebas (2026-12-24):** `pnpm test` = 153 pruebas (incluye 58 de IA: 39 de conexiones contra base de datos real y 19 de plantillas). Navegador: la pestaña Conexiones se verificó sin `AI_KEYS_SECRET` (aviso y bloqueo). El guardado completo se verificó en la prueba de base de datos, con su propio secreto.

**Pendiente en esta sección**
- Configurar `AI_KEYS_SECRET` en el `.env` local del dueño (sin él no se puede guardar ninguna clave).
- Probar con claves reales de cada proveedor (hasta ahora solo con simuladores). Los nombres de modelo por defecto son sugerencias: confirmar en la documentación de cada proveedor, sobre todo Meta (`api.llama.com`) y NVIDIA.
- Chat en vivo con el comprador (Módulo 7); hoy el agente genera el prompt, no conversa.
- Integración directa con Lety si ofrece API (Módulo 7/19). Hoy el prompt se pega a mano.
- Límite de uso y costo por tienda (no existe todavía).

## Estado de la sección Agentes IA (actualizado 2026-12-24)
**Commits de la sección:** `95ad617` (agentes de políticas, ventas e informes), `37596c0` y `f32f318` (conexiones a proveedores, migración `0003`), `0f4a0f6` (pantalla explicada).

**Pantalla `/agentes`**
- Estado arriba: muestra el proveedor activo y el modelo, o avisa que no hay ninguno y ofrece conectarlo. Si la consulta falla, lo dice.
- **Conexiones:** pegar clave, modelo, probar, usar, quitar. La clave no vuelve a mostrarse.
- **Agente de ventas:** qué obtienes, una lista de datos listos y pendientes (productos, WhatsApp, envíos, pagos, packs, política de cambios) con enlace a cada pantalla.
- **Revisar informes:** qué revisa, cifras del periodo antes de analizar y aviso si no hay visitas ni pedidos.
- Políticas: asistente dentro de Configuración → Políticas.

**Datos de la tienda demo:** el servidor tenía valores de una prueba de Configuración ("Migrada SAS", WhatsApp 3001112222, envío de 12000). Se restablecieron con la función de restablecer demo. Si tu navegador todavía los muestra, recarga la página.

**Pruebas:** `pnpm test` = 153 pasando (58 de IA: 39 de conexiones contra base de datos real y 19 de plantillas). Navegador: 11 comprobaciones de la pantalla pasando, sin `AI_KEYS_SECRET` configurado.

**Bloqueado por configuración:** guardar cualquier clave requiere `AI_KEYS_SECRET` en el `.env` del dueño. Sin él, el botón Guardar queda desactivado y la pantalla lo explica.

**Aún sin probar:** claves reales de los seis proveedores. Los nombres de modelo por defecto y el endpoint de Meta son sugerencias sin verificar.

**Pendiente de decisión:** el dueño pidió "un enlace único para cargar". Falta saber qué se carga, quién lo carga y qué pasa después (ver `PROXIMA_SESION.md`).

## Imagen Docker (2026-12-24)
- **Estado:** funciona. El contenedor `liveshopping-kiro-app` aparece en Docker Desktop, queda `healthy`, migra la base, asegura la tienda demo y sirve el panel y la API en `http://localhost:47915`.
- **Verificado:** API (`/api/health` = ok), panel en `/inicio` y `/agentes`, sala pública, login con sesión y recarga de rutas. Rutas que intentan salir de la carpeta: 404.
- **Pruebas:** `pnpm test` = 153 pasando (incluye 9 del panel estático). `pnpm run build` sin errores.
- **Pendiente:** definir `AUTH_SECRET` y `AI_KEYS_SECRET` en el `.env` del dueño (compose no arranca sin `AUTH_SECRET`). Probar desde otro equipo; hoy solo funciona en este.
