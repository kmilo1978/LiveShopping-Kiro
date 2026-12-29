# Resumen para el siguiente agente: LiveShopping («Mi tienda»)

> **Este es el documento vivo del proyecto. Léelo primero, antes que cualquier otro.**
> **Actualizado: 2026-12-29.** Al cerrar cada sesión hay que actualizarlo (ver sección 11, Registro de sesiones).
> Orden de lectura: este archivo → `AGENTS.md` → `ANALISIS_ANALITICA_AGENTES.md` → `PLAN_MAESTRO_BACKEND.md`.
> `PROXIMA_SESION.md` y `ESTADO_ACTUAL.md` quedan como historial: donde contradigan a este documento, manda este.

---

## 1. Reglas que no se rompen

- No subir `.env`, claves ni contraseñas. No escribirlas en el chat ni en documentos.
- No hacer commit ni push directo a `main`. Cada cambio en su rama y en Pull Request. El dueño aprueba el merge.
- Antes de commitear: `pnpm test` y `pnpm run build` dentro de `app/`. Restaurar `app/tsconfig.tsbuildinfo` con `git checkout` si el build lo cambia.
- Agregar solo los archivos del cambio (nada de `git add -A`).
- No dejar variables de prueba (`$env:NOMBRE`) en la sesión de PowerShell: tienen prioridad sobre el `.env`. Si ya se usaron, `Remove-Item Env:NOMBRE`.
- En PowerShell no existe `grep` ni `&&`. Usar `Select-String` y `;`.
- Actualizar `main` local sin cambiar de rama: `git fetch origin main:main`.
- **Editar documentos con las herramientas de archivos, no con PowerShell.** Los archivos usan saltos de línea CRLF: las ediciones multilínea por fragmentos fallan, y PowerShell 5.1 daña las letras con acento dentro del propio comando. Los comandos largos con funciones a veces no se ejecutan: usar scripts cortos.
- **Si un documento está abierto en el editor del dueño, la herramienta de archivos puede no poder guardarlo.** Escribir el contenido en un archivo temporal y reemplazarlo después.
- No confiar en `git diff` dentro de PowerShell para buscar texto: devuelve una lista y `.Contains()` compara elementos completos, no subcadenas. Unir las líneas primero y luego usar `-match`.
- Comunicarse en español claro, sin jerga.

---

## 2. Estado del repositorio

**Todo está mezclado en `main` (`ddf8655`). No hay ramas pendientes ni trabajo sin subir.**

| Pull Request | Qué trajo | Estado |
|---|---|---|
| #7 | Logo, favicon y portada en Supabase | Mezclado |
| #8 | Checkout: departamento y municipio de Colombia, autorización Ley 1581 | Mezclado |
| #9 | Documento `ANALISIS_ANALITICA_AGENTES.md` | Mezclado |
| #10 | Eventos de la sala en el servidor (`POST /api/public/events`, migración `0005`) | Mezclado |
| #11 | Agentes IA: modelo por agente, límites de tokens, consumo (migración `0006`) | Mezclado |
| #12 | Catálogo de modelos por proveedor (`ModelPicker`) | Mezclado |
| #14 | Arreglos del selector, `.gitignore` blindado, alias `~latest` | Mezclado |

---

## 3. Lo que funciona y cómo se verificó

- **Aplicación:** `http://localhost:47915`, `/api/health` responde `ok`. **Es la única URL válida.** El puerto `5180` lo ocupa el Vite de la copia vieja `Live Shoping DEMO`, que no tiene estas funciones.
- **Base de datos:** PostgreSQL en Docker (`127.0.0.1:5433`), 6 migraciones aplicadas (hasta `0006_ai_agents_usage`), 17 tablas.
- **Pruebas:** `pnpm test` = **287 pasando**. `pnpm run build` correcto.
- **Probado con datos reales:** listas públicas de OpenRouter (491 modelos) y NVIDIA (33); eventos de analítica contra la base real; selección de modelos en navegador real (Edge).
- **Probado solo con respuestas simuladas:** las listas de modelos de Anthropic, Gemini, OpenAI y Meta. La lectura sigue su documentación y puede necesitar ajustes al primer uso con una clave real.

---

## 4. AUDITORÍA DEL SISTEMA (2026-12-29) — leer antes de decidir qué sigue

Se midieron endpoints, pruebas, tablas y líneas de código. Resultados:

### 4.1 Hallazgo crítico: un pedido real nunca llega al vendedor

El comprador guarda el pedido en el `localStorage` de **su** navegador (`app/src/pages/BuyerRoomPage.tsx:798`). El panel de Pedidos lo lee del `localStorage` del navegador **del vendedor** (`app/src/pages/AdminSimplePages.tsx`). Son dos navegadores distintos.

En la demo funciona porque se prueba todo en la misma máquina. **En la realidad, si un comprador compra desde su celular, el vendedor no ve ese pedido en ninguna parte.** Es el mismo problema que ya se corrigió con los eventos de analítica, pero aquí afecta al dinero.

Hay **20 claves de `localStorage` con datos de negocio**: pedidos, carrito, ofertas, banners, pagos, promociones, informes, políticas. Todo eso se borra al limpiar el navegador.

### 4.2 Dónde se fue el esfuerzo

| Área | Endpoints | Pruebas | ¿En base de datos? |
|---|---|---|---|
| Agentes IA | 10 de 26 | 118 de 287 | Sí (migraciones `0003` y `0006`) |
| Productos | 8 | 29 | Sí |
| Configuración y medios | 5 | 45 | Sí |
| Sesiones y roles | — | 34 | Sí |
| Analítica | 1 | 31 | Parcial (solo eventos) |
| **Transmisiones** | **0** | **0** | **No** |
| **Carrito y checkout** | **0** | **0** | **No** |
| **Pedidos** | **0** | **0** | **No** |
| **Pagos** | **0** | **0** | **No** |

**El 42% de las pruebas y el 38% de los endpoints son de Agentes IA.** Hoy esa función hace una sola cosa: mejorar la redacción de las políticas y del guion de ventas. Los otros 4 agentes muestran un cartel de «todavía no».

Las dos cosas que definen el producto, transmitir y vender, no tienen servidor. La transmisión vive en una variable en memoria de `app/server/index.mjs` con **una sola emisión escrita a mano**, y se pierde al reiniciar. El `/api/checkout` del prototipo calcula con productos y cupones escritos a mano.

Del plan de 20 módulos: **3 cerrados y 1 parcial.** Los módulos 5, 11, 13 y 14 (transmisiones, carrito, pagos, pedidos) son el esqueleto del negocio y están intactos.

### 4.3 Recomendación de la auditoría

**Conservar (está bien hecho y se reutiliza):** sesiones, roles y auditoría; productos con inventario y CSV; configuración y medios en servidor; eventos de analítica; las 14.000 líneas de interfaz ya aprobada (se conectan, no se rehacen).

**Congelar, no borrar:** Agentes IA. El código está probado y no estorba, pero conviene **dejar de invertir ahí hasta que se pueda vender**, porque el analista necesita datos reales, el vendedor necesita chat real, y optimización, editor y seguimiento dependen de módulos que no existen.

**Sacar del backlog hasta la Fase 1:** subastas, compras grupales, marca blanca, cuenta de agencia, fidelización, referidos, pruebas A/B y recomendación de tallas. Todas necesitan vender de verdad primero. Que sigan anotadas, sin tocarse.

**Orden propuesto para dejar el sistema muy avanzado:**
1. Pedidos en base de datos (Módulo 14) — **lo más urgente: hoy se pierden ventas**
2. Checkout con precios calculados en el servidor (Módulo 11)
3. Transmisiones reales (Módulo 5)
4. Inicio leyendo del servidor (Módulo 17)
5. Pagos (Módulo 13), cuando el dueño elija proveedor

Con los puntos 1 a 4 el sistema sirve a un negocio real: transmitir, vender, cobrar en simulación y medir. Ahí los agentes IA tendrían de qué alimentarse.

---

## 5. Decisiones del dueño (no cambiar sin preguntar)

1. Almacenamiento de fotos y videos: Supabase local (la nube se evalúa después).
2. Puerto fijo: `http://localhost:47915`.
3. Inventario de catálogo por color y talla: hasta 6 colores por producto, máximo 60 combinaciones.
4. Sin peso ni medidas de la prenda.
5. Límites de video: MP4 o WebM, 30 s producto, 2 min transmisión, 50 MB al subir, 20 MB guardado.
6. La analítica mantiene siempre los datos demo separados de los reales.
7. El gasto en anuncios (para ROAS y costo de adquisición) se ingresa a mano al inicio.
8. Orden aprobado de analítica y agentes: secciones 1.4 y 2.4 de `ANALISIS_ANALITICA_AGENTES.md`.
9. La recomendación de tallas queda fuera del backlog hasta nueva decisión.
10. P1, P2 y P3 (ver sección 6) quedan como pendientes anotadas, por indicación del dueño.

---

## 6. PENDIENTES, en orden

### P0 — Pedidos reales en base de datos (Módulo 14) · NO INICIADO · maxima prioridad
Hoy el vendedor no ve los pedidos de sus compradores (hallazgo 4.1).
- Tablas `orders` y `order_items`; el pedido se crea en el servidor, no en el navegador.
- Guardar ahí la autorización de la Ley 1581 (`dataConsent`), que hoy vive en `localStorage`.
- **Criterio de aceptación:** un pedido hecho desde un celular aparece en el panel del vendedor abierto en otro equipo.

### P1 — Resolver la tienda por URL o dominio · NO INICIADO · el dueño pidió dejarlo para después
- Hoy `PUBLIC_SLUG = "essentials-store"` está fijo en `app/src/data/productsApi.ts` (lo usa también `app/src/data/events.ts`); `app/server/static.mjs` entrega el mismo panel para cualquier host; `store_domains` existe (migración `0001`, con verificación CNAME) pero no se usa para resolver tiendas.
- `store_members` ya permite varias tiendas por usuario y `/api/auth/me` devuelve todas con `activeStoreId`, pero `AuthContext.tsx` solo usa una y no hay selector ni rol de agencia.
- Bloquea: marca blanca, agencia, páginas de aterrizaje y QR por tienda.
- **Criterio de aceptación:** abrir la sala de otra tienda y ver sus datos, con dos tiendas en la base.

### P2 — QR con atribución · PENDIENTE para implementar
- Enlaces con UTM por origen en el Pop-up Promo QR, y ventas por fuente en el Inicio.
- Depende de eventos en servidor (ya hecho). Conviene hacerlo después de P4.
- **Criterio de aceptación:** el evento guarda la fuente. Demo: escanear el QR y ver la visita atribuida.

### P3 — Fechas de vigencia en ofertas · PENDIENTE
- Inicio y fin en `app/src/data/offers.ts` y validación en el servidor. Es la base de las ofertas flash.
- Depende de la Fase 1 (precios validados en servidor).
- Nota legal: las condiciones de la promoción deben quedar claras al comprador (Estatuto del Consumidor, Ley 1480). Verificar con asesor.

### P4 — Analítica: leer desde el servidor · NO INICIADO
`GET /api/analytics/*` y que el Inicio lea del servidor. Hoy el Inicio sigue leyendo `localStorage`, por eso no se ven las visitas de otros dispositivos. Además quedaron 8 deudas de la primera parte:
1. Inicio leyendo del servidor.
2. Tabla `daily_metrics` (no existe).
3. El límite de envío usa la IP de la conexión: detrás de Docker o un proxy, todos los compradores pueden compartir IP y bloquearse entre sí.
4. Falta política de limpieza de `analytics_events` (crece sin límite).
5. `add_to_cart`, `begin_checkout` y `purchase` no guardan identificador de producto (solo `product_click` lo hace).
6. La vista previa del administrador cuenta como visita real.
7. El envío desde el navegador (`app/src/data/events.ts`) no se probó en un navegador real.
8. Los eventos se envían antes de la casilla de consentimiento del checkout. Son anónimos, pero conviene revisión legal.

### P5 — Agentes IA · CONGELADO (pendiente de confirmar, ver sección 8)
Analista con modelo (depende de P4), productor completo, vendedor con chat real. Los modos manual, asistido y automático solo tienen sentido cuando haya agentes que actúen solos.

### P6 — Fase 1, resto
Checkout con precios en servidor y reserva de stock (Módulo 11); transmisiones reales (Módulo 5); pagos reales (Módulo 13, sin proveedor elegido, Bold sigue simulado); catálogo por color y talla (Módulo 4 completo); sala del comprador con logo y portada; Configuración cargando las URLs guardadas; fotos y videos del catálogo con FFmpeg; ficha de Lety; Lety con Composio (falta decidir la aplicación de destino).

---

## 7. Archivos clave por función

| Función | Archivos |
|---|---|
| Agentes IA (catálogo, límites, consumo) | `app/server/ai/agents.mjs`, `app/server/ai/index.mjs`, `app/server/ai/store.mjs` |
| Proveedores de IA y cifrado de claves | `app/server/ai/providers.mjs`, `app/server/ai/vault.mjs` |
| Catálogo de modelos por proveedor | `app/server/ai/models.mjs`, `app/src/components/ModelPicker.tsx` |
| Pantallas de agentes | `app/src/pages/AgentesPage.tsx`, `app/src/components/AgentSettings.tsx`, `app/src/components/AiConnections.tsx` |
| Eventos de la sala | `app/server/analytics/index.mjs`, `app/server/analytics/events.mjs`, `app/src/data/events.ts` |
| Cálculos de analítica (puros, con pruebas) | `app/src/data/analytics.ts` |
| Sala del comprador y checkout | `app/src/pages/BuyerRoomPage.tsx` (2.575 líneas) |
| Panel de administración | `app/src/pages/AdminSimplePages.tsx` (2.844 líneas) |
| Ofertas y packs | `app/src/data/offers.ts` |
| Prototipo en memoria (transmisión y checkout de demo) | `app/server/index.mjs` |

---

## 8. Esperando decisión del dueño

1. **¿Se empieza por P0 (pedidos reales)?** Recomendación de la auditoría: sí, es donde hoy se pierden ventas.
2. **¿Se congelan los Agentes IA** hasta tener ventas reales? Recomendación: sí.
3. **¿Se sacan del backlog las 8 funciones** que dependen de vender? Recomendación: sí, anotadas y sin tocar.
4. **`AGENTS.md` dice que los agentes no escriben secretos en `.env`.** El 2026-12-29 el dueño pidió configurar `AI_KEYS_SECRET` y se hizo. ¿Se actualiza la regla o fue una excepción?

---

## 9. Pendientes del dueño (seguridad)

- **Guardar la llave `AI_KEYS_SECRET`** (está en el `.env` local) en un gestor de contraseñas. Si se pierde o cambia, las claves de IA guardadas dejan de poder leerse y hay que pegarlas otra vez.
- Cambiar la contraseña de Supabase y revisar la de la base de datos.
- Revocar la clave de Composio que se escribió en el chat.
- Confirmar con una clave real la dirección correcta de la API de Meta: su documentación publica `https://api.meta.ai/v1` y el proyecto usa `https://api.llama.com/v1`. Ambas existen y responden 401 sin clave. No se cambió nada.

---

## 10. Cómo retomar

```powershell
Set-Location "C:\Users\Usuario\Documents\LiveShopping-Kiro"
git status
git log --oneline -n 10
git remote -v          # origin debe ser LiveShopping-Kiro, NO liveshopping
git fetch origin
Set-Location app
pnpm db:up             # Docker Desktop debe estar abierto
pnpm db:status         # debe llegar hasta 0006_ai_agents_usage
pnpm test              # 287 pruebas
pnpm run build
```

Reconstruir la aplicación tras un cambio: `docker compose up -d --build app` desde la raíz. Abrir `http://localhost:47915`.

Instalación nueva: copiar `.env.example` a `.env`, completar `POSTGRES_PASSWORD`, `DATABASE_URL`, `AUTH_SECRET` y `AI_KEYS_SECRET`; luego `pnpm install`, `pnpm db:migrate`, `pnpm db:seed`, `pnpm auth:create-owner`.

**Variables y dónde viven (sin valores):**

| Variable | Dónde |
|---|---|
| `POSTGRES_PASSWORD`, `DATABASE_URL`, `AUTH_SECRET`, `AI_KEYS_SECRET`, `SUPABASE_SERVICE_KEY` | `.env` del proyecto (ignorado por Git) |
| `JWT_SECRET`, `ANON_KEY`, `SERVICE_ROLE_KEY` de Supabase local | `C:\Users\Usuario\Projects\supabase\.env` |
| `SUPABASE_URL`, `SUPABASE_BUCKET`, `SUPABASE_PUBLIC_URL` | `docker-compose.yml` (sin secretos) |

Panel de Supabase local: `http://localhost:8700`.

**Pruebas en navegador:** la cookie de sesión es `__Host-ls_session` con `Secure`; PowerShell no la reenvía por `http`. Usar Puppeteer con Edge (`C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe`); hay un `puppeteer-core` disponible en `C:\Users\Usuario\.ai-video-editor\motion\node_modules`. Levantar un servidor y una base temporales para no tocar los datos del dueño, y borrar el script al terminar.

---

## 11. Registro de sesiones

| Fecha | Qué se hizo | Qué quedó pendiente |
|---|---|---|
| 2026-12-28 | Checkout con departamento y municipio de Colombia y autorización Ley 1581 (PR #8). Documento de análisis de analítica y agentes (PR #9). Eventos de la sala guardados en el servidor, migración `0005`, `product_click` con producto (PR #10). Agentes IA con modelo por agente, límites de tokens y registro de consumo, migración `0006` (PR #11). Catálogo de modelos por proveedor (PR #12). | Leer analítica desde el servidor; traspaso sin escribir. |
| 2026-12-29 | **Auditoría del sistema** (sección 4). Configurado `AI_KEYS_SECRET` en el `.env` local a pedido del dueño. `.gitignore` blindado: ninguna copia del `.env` puede subirse. Arreglado el selector de modelos: la lista se abre al guardar la clave, el modelo predeterminado se puede cambiar en «Modelos y consumo», y se aceptan los 29 alias `~latest` de OpenRouter que antes el servidor rechazaba (PR #14). Traspaso escrito. | Las 4 decisiones de la sección 8. Empezar por P0 (pedidos reales) si el dueño aprueba. |
