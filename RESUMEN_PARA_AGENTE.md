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

**Al cierre de la sesión 6 del 2026-12-30, `main` = `49a3c16`.** Hay **una rama abierta sin integrar:** `fix/talla-en-boton-mas`, con su Pull Request pendiente de aprobación. Hace que el botón **+** pida la talla antes de agregar, para cualquier producto y para los packs, y así evitar devoluciones. Enlace para abrir el Pull Request: https://github.com/kmilo1978/LiveShopping-Kiro/pull/new/fix/talla-en-boton-mas Lo que sigue es el punto 13 de P0b (prioridad alta), que sigue esperando la decisión A o B del dueño.

| Pull Request | Qué trajo | Estado |
|---|---|---|
| #7 | Logo, favicon y portada en Supabase | Mezclado |
| #8 | Checkout: departamento y municipio de Colombia, autorización Ley 1581 | Mezclado |
| #9 | Documento `ANALISIS_ANALITICA_AGENTES.md` | Mezclado |
| #10 | Eventos de la sala en el servidor (`POST /api/public/events`, migración `0005`) | Mezclado |
| #11 | Agentes IA: modelo por agente, límites de tokens, consumo (migración `0006`) | Mezclado |
| #12 | Catálogo de modelos por proveedor (`ModelPicker`) | Mezclado |
| #14 | Arreglos del selector, `.gitignore` blindado, alias `~latest` | Mezclado |
| #15 | Traspaso de sesión, auditoría y backlog evaluado (documentación) | Mezclado |
| #16 | Pedidos en base de datos, Entrega 1: migración `0007`, API y pruebas | Mezclado |
| #17 | Pedidos, Entrega 2: la sala manda el pedido al servidor; ofertas y cupones con precio en el servidor | Mezclado |
| #18 | Pedidos, Entrega 3: el panel y el Inicio leen los pedidos del servidor; confirmar pago y marcar entregado | Mezclado |
| #20 | Lista de productos: el `−` quita cualquier prenda | Mezclado |
| #21 | Pack por conjunto (cada juego completo cobra el pack) y la sala ya no descuenta inventario | Mezclado |
| #22 | Upsell configurable: la prenda base, la prenda a la que mejora y el pago adicional se eligen en Ofertas | Mezclado |
| #23 | Dejar de rastrear el archivo de compilación de TypeScript | Mezclado |
| — | El pago de la mejora se cobra aparte, también dentro de un pack | Rama `feat/upsell-fuera-de-pack`, **pendiente de PR** |

---

## 3. Lo que funciona y cómo se verificó

- **Aplicación:** `http://localhost:47915`, `/api/health` responde `ok`. **Es la única URL válida.** El puerto `5180` lo ocupa el Vite de la copia vieja `Live Shoping DEMO`, que no tiene estas funciones.
- **Base de datos:** PostgreSQL en Docker (`127.0.0.1:5433`), 7 migraciones aplicadas (hasta `0007_orders`), 19 tablas.
- **Pruebas:** `pnpm test` = **340 pasando**. `pnpm run build` correcto.
- **Prueba inestable conocida:** en una de cada cuatro corridas aproximadamente, `server/db/db.test.mjs` falla al correr en paralelo con los demás archivos (crea y borra bases de datos mientras trece archivos usan el mismo servidor). Suelto (`pnpm run test:db`) siempre pasa. Conviene aislarlo.
- **Probado con datos reales:** listas públicas de OpenRouter (491 modelos) y NVIDIA (33); eventos de analítica contra la base real; selección de modelos en navegador real (Edge); **creación de un pedido contra la aplicación que corre en `localhost:47915`**, comprobando que el servidor calcula el total, que repetir el envío no duplica el pedido y que un total enviado por el navegador se rechaza (el pedido de prueba se borró después).
- **Probado solo con respuestas simuladas:** las listas de modelos de Anthropic, Gemini, OpenAI y Meta. La lectura sigue su documentación y puede necesitar ajustes al primer uso con una clave real.

---

## 4. AUDITORÍA DEL SISTEMA (2026-12-29) — leer antes de decidir qué sigue

Se midieron endpoints, pruebas, tablas y líneas de código. Resultados:

### 4.1 Hallazgo crítico: un pedido real nunca llega al vendedor

> **RESUELTO el 30 de diciembre** con las Entregas 1, 2 y 3. Un pedido hecho desde un celular aparece en el panel del vendedor abierto en otro equipo, comprobado en dos navegadores distintos. Lo que sigue abajo se conserva como registro de lo que estaba mal y cómo se arregló.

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

### P0 — Pedidos reales en base de datos (Módulo 14) · TERMINADO e integrado (PR #16, #17 y #18)

Se parte en tres entregas. **El criterio de aceptación de todo P0** sigue siendo: un pedido hecho desde un celular aparece en el panel del vendedor abierto en otro equipo.

**Entrega 1 — Base de datos y servidor · HECHA** (rama `feat/pedidos-base-datos`, pendiente de Pull Request)
- Migración `0007_orders`: tablas `orders` y `order_items`.
- `POST /api/public/stores/:slug/orders`: la sala crea el pedido. **El servidor calcula todo el dinero** leyendo `products`; del navegador solo se aceptan producto, talla, color y cantidad. Cualquier cifra de dinero en el cuerpo se rechaza.
- `GET /api/orders` (viewer, con resumen y filtros), `GET /api/orders/:id` (viewer), `PATCH /api/orders/:id` (operator, cambia estado de pago y de entrega).
- La autorización de la Ley 1581 se guarda con versión, texto, fecha e IP. **Sin ella la base de datos no acepta el pedido** (restricción `orders_consent_required`).
- Al aprobar un pedido se descuentan las unidades una sola vez; si ya no hay, no se aprueba y el inventario nunca queda negativo.
- Repetir el envío (doble clic, mala señal) no crea un segundo pedido: se deduplica por `client_ref`.
- Las líneas guardan copia del producto: borrar un producto del catálogo no cambia lo que la persona compró ni lo que pagó.
- Se añadió la sección **Envíos** a la configuración (`commercial_json.shipping`) para que el servidor pueda calcular el costo de envío. Antes solo existía en el navegador.
- Se retiró el prototipo en memoria `POST /api/checkout` y `GET /api/orders` de `app/server/index.mjs`: inventaba precios con un catálogo escrito a mano y nadie lo usaba.
- 41 pruebas nuevas (328 en total).

**Entrega 2 — Conectar al comprador · HECHA** (rama `feat/pedidos-sala-comprador`, pendiente de Pull Request)
- `app/src/pages/BuyerRoomPage.tsx` registra el pedido en el servidor **antes** de pagar, con `app/src/data/ordersApi.ts`. Si el servidor lo rechaza, el comprador ve el motivo y no avanza. Antes se le decía «confirmado» pasara lo que pasara.
- La referencia y el total que ve el comprador son los que devolvió el servidor, no los que calculó su navegador. Ya no se inventan referencias `DEMO-xxxx`.
- **Corregido un error de la Entrega 1:** el servidor buscaba la tarifa de envío en `commercial_json.shipping`, un sitio que nadie escribe. El panel la guarda en `switches_json` (`shippingBaseCOP`, `freeShippingFromCOP`), que es de donde lee la sala. Con el error, un pedido con envío de 12.000 se habría cobrado sin envío.
- **Ofertas y cupones pasan a tener precio en el servidor.** Era obligatorio: vivían solo en el navegador, así que un pack de 178.245 se habría cobrado a 209.700 de lista. Ahora se guardan en `commercial_json.offers` y `commercial_json.coupons`, los sube `settingsSync.ts` y el servidor aplica el precio del pack cuando el carrito trae todos sus productos.
- Cupones reconocidos por el servidor: los de la tienda (código → porcentaje) más `LIVE10` y `FIJO5000`, que la sala traía escritos en su código. Un cupón inventado descuenta cero.
- Si la tienda todavía no guardó sus ofertas, el servidor usa el mismo pack de fábrica que muestra la sala, para no cobrar de más mientras el dueño no abra el panel.
- **Puente temporal:** la sala sigue escribiendo una copia del pedido en `localStorage`, con las cifras del servidor, para que `/pedidos` muestre algo hasta la Entrega 3. Esa copia se retira en la Entrega 3.
- Conectar el resultado del pago (Bold sigue simulado) con el estado del pedido sigue pendiente. Todo pedido nace «Pendiente» a propósito: el navegador no decide si un pago está aprobado.
- **Verificado en navegador real** (Edge contra `localhost:47915`): 10 comprobaciones del recorrido completo de compra. El pedido llegó al servidor con 201, la sala mostró `#1043` y en la base quedó subtotal 69.900 + envío 12.000 = 81.900, con talla M, color Blanco, identificador de sesión e IP del consentimiento. Además, por API: pack cobrado a 178.245 (no 209.700), cupón sobre el precio del pack, `FIJO5000` restando 5.000 y un cupón inventado sin efecto. Los pedidos de prueba se borraron.

**Entrega 3 — Conectar el panel · HECHA** (rama `feat/pedidos-panel-vendedor`, pendiente de Pull Request)
- `app/src/data/orders.ts` baja los pedidos de la tienda con `refreshOrdersFromServer()` y los deja en memoria; `loadAllOrders()` devuelve esos. La pantalla de Pedidos y el Inicio los leen de ahí.
- La pantalla de Pedidos los baja al entrar y al volver a la pestaña. El Inicio además cada minuto.
- **Se retiró la copia del navegador en la sala del comprador** (el puente de la Entrega 2). El pedido existe una sola vez: en la tienda.
- **Hueco cerrado:** el panel no tenía cómo confirmar un pago. Como todo pedido nace «Pendiente» (el navegador del comprador no decide si el pago entró), sin esto el vendedor nunca podía avanzar un pedido. Ahora hay **Confirmar pago** y **Rechazar pago**; al confirmar, el servidor descuenta las unidades, y si ya no quedan no deja confirmar y lo dice.
- Los pedidos viejos que queden en el navegador del dueño **no se tocan ni se inventan en el servidor**: se muestran marcados «En este navegador», con un aviso que explica que no se ven desde otro equipo y que se pueden descargar con Exportar CSV.
- Los 4 pedidos de ejemplo solo aparecen si el servidor no responde. Con la tienda conectada se ven los reales, aunque sean cero.
- Si la tienda no responde, se dice con claridad en pantalla en vez de mostrar datos viejos como si fueran de hoy.
- **Verificado de punta a punta en dos navegadores distintos** (Edge, contextos y sesiones separadas): 12 comprobaciones. El comprador compró en uno, el vendedor lo vio en el otro, confirmó el pago (el inventario se descontó) y lo marcó como entregado; cada cambio quedó guardado en la base de datos. Los pedidos de prueba y el usuario temporal se borraron.

**Deudas anotadas de las Entregas 1 y 2**
1. El municipio se valida como texto. El departamento sí se valida contra los 33 de la lista, pero la pareja departamento/municipio no se comprueba en el servidor: la lista de más de 1.100 municipios vive solo en `app/src/data/colombia.ts`. Para validarla habría que compartir esos datos entre la sala y el servidor.
2. **Resuelto en la Entrega 2:** cupones y ofertas ya tienen precio en el servidor. Queda que vivan en tablas propias en vez de dentro de `commercial_json`, y que el panel tenga una pantalla para administrarlos.
3. Un pack comprado dos veces en el mismo pedido solo recibe el descuento una vez. El segundo se cobra a precio de lista.
4. Los productos agregados con el botón `+` del carrusel no piden talla: el servidor toma la primera talla con unidades. Debería preguntarla.
5. ~~El upsell «mejora a Premium» todavía no cambia el precio en el servidor~~ **HECHO** en la rama `feat/upsell-configurable`: la mejora se configura en Ofertas (prenda base, prenda a la que mejora y lo que paga de más) y el servidor cobra la base más ese monto.
6. La bajada de cupones desde el servidor no se hace (comparten clave con productos y transmisiones en el navegador, y bajarlos pisaría ese estado). Solo suben.
7. El límite de pedidos por IP usa la IP de la conexión: detrás de Docker o un proxy, varios compradores pueden compartir IP. Es la misma deuda que la analítica.
8. `inventory_reservations` (migración `0004`) sigue sin usarse: no hay reserva de unidades mientras la persona paga.
9. La sala sigue descontando unidades en su propia copia del catálogo cuando el pago «se aprueba» en la simulación. El descuento de verdad lo hace el servidor al confirmar el pago desde el panel; hay que quitar el del navegador.
10. El pago sigue siendo una simulación (Bold Sandbox). El estado del pedido lo decide el vendedor a mano desde el panel. Cuando haya pasarela real, debe ser ella quien lo cambie, no una persona.
11. `BroadcastControlPage.tsx` y `OnboardingPage.tsx` todavía leen pedidos del `localStorage`. No muestran cifras de dinero, pero conviene unificarlos.
12. La pantalla de Pedidos baja la lista al entrar y al volver a la pestaña; no hay aviso en vivo de un pedido nuevo mientras está abierta.

### P0b — Deudas que quedaron de los pedidos (en orden sugerido)
1. **Pago real (Módulo 13).** Hoy el pago es una simulación (Bold Sandbox) y el vendedor confirma el pago a mano. Cuando haya pasarela, debe ser ella quien marque el pedido como pagado. Sin proveedor elegido todavía: pedir al dueño que decida.
2. ~~**Quitar el descuento de unidades del navegador**~~ **HECHO** en la rama `fix/pack-por-conjunto-y-stock`: la sala ya no descuenta; solo lo hace el servidor al confirmar el pago.
3. ~~**Pack comprado dos veces**~~ **HECHO** en la rama `fix/pack-por-conjunto-y-stock`: cada conjunto completo cobra el pack; el número de conjuntos lo marca el producto con menos unidades. Verificado: dos conjuntos dan 356.490 en la aplicación local.
4. ~~**Productos sumados con `+` no piden talla.**~~ **HECHO** en la rama `fix/talla-en-boton-mas`: al pulsar `+` se abre un selector con las tallas que tienen stock (una fila por prenda en un pack). Si una prenda tiene una sola talla, se agrega directo. La talla elegida viaja al servidor y queda guardada en el pedido. Las líneas que ya estaban en el carrito antes del cambio siguen con la primera talla disponible.
5. ~~**Upsell «mejora a Premium»**~~ **HECHO** (PR #22). El botón y el cobro usan la misma configuración. Dentro de un pack, el pago de la mejora se cobra aparte (rama `feat/upsell-fuera-de-pack`).
6. **Ofertas y cupones viven dentro de `commercial_json`**, no en tablas propias. Falta una pantalla para administrarlos desde `/ofertas` que sea la fuente única.
7. **`BroadcastControlPage.tsx` y `OnboardingPage.tsx`** todavía leen pedidos del `localStorage`. No muestran cifras de dinero, pero conviene unificarlos con `loadAllOrders()`.
8. **Sin aviso en vivo:** si entra un pedido con la pantalla de Pedidos abierta, hay que recargar o volver a la pestaña. El Inicio se actualiza cada minuto.
9. **Reserva de unidades** (`inventory_reservations`, migración `0004`) sigue sin usarse: dos personas pueden pagar la última unidad.
10. **Límite de pedidos por IP:** detrás de Docker o un proxy, varios compradores comparten IP. Es la misma deuda que la analítica.
11. **Prueba inestable:** `server/db/db.test.mjs` falla aproximadamente una de cada cuatro corridas cuando todas las pruebas van en paralelo (crea y borra bases mientras otros archivos usan el mismo servidor). Suelta siempre pasa. Hay que aislarla.
12. ~~**Ramas viejas en GitHub**~~ **HECHO por el dueño (sesión 5):** se borraron las ramas de los pedidos y de los arreglos de hoy. Quedan solo ramas de sesiones anteriores, ya integradas en `main` (`docs-lety-exportacion`, `docs/analisis-analitica-agentes`, `docs/traspaso-auditoria`, `feat/agentes-modelos-consumo`, `feat/checkout-colombia-consentimiento`, `feat/eventos-servidor`, `feat/medidas-popup`, `feat/modulo-3-medios`, `feat/selector-modelos`, `fix/selector-modelos-visible`, `fix/supabase-network`, `modulo-4-productos`). Borrarlas es opcional y no afecta al proyecto.
13. **Prioridad alta: la combinación premium + gorra no coincide entre la sala y el servidor.** Cuando el comprador cambia la básica por la premium y agrega la gorra, la sala aplica un descuento de combinación (`bundleSavings` en `BuyerRoomPage.tsx`) que solo calcula ella. El servidor aplica el pack solo si el carrito trae la básica, y en esa mezcla no la trae. Resultado: la sala puede mostrar un total y el servidor cobrar otro. **Decisión pendiente del dueño:** (A) llevar esa combinación al servidor como oferta de pack, o (B) quitar el descuento de la sala. Recomendación: A, porque el servidor es la fuente del precio. Ver «Cómo continuar» más abajo.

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
| Pedidos (base de datos, API, dinero) | `app/server/orders/index.mjs`, `app/server/orders/service.mjs`, `app/server/orders/schema.mjs`, `app/server/db/migrations/0007_orders.up.sql` |
| Pedidos (sala del comprador) | `app/src/data/ordersApi.ts`, `app/src/pages/BuyerRoomPage.tsx` (`buildOrderItems`, `completeCheckout`) |
| Ofertas y cupones con precio en el servidor | `app/server/store/settings.mjs` (secciones `offers` y `coupons`), `app/src/data/settingsSync.ts` |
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

1. ~~¿Se empieza por P0 (pedidos reales)?~~ **Resuelto el 2026-12-30:** sí. Entregas 1 a 3 integradas en `main`.
2. **¿Se congelan los Agentes IA** hasta tener ventas reales? Recomendación: sí.
3. **¿Se sacan del backlog las 8 funciones** que dependen de vender? Recomendación: sí, anotadas y sin tocar.
4. **`AGENTS.md` dice que los agentes no escriben secretos en `.env`.** El 2026-12-29 el dueño pidió configurar `AI_KEYS_SECRET` y se hizo. ¿Se actualiza la regla o fue una excepción?
5. ~~¿Se integra el PR de `fix/quitar-cualquier-prenda`?~~ **Integrado** (PR #20).
6. ~~¿Se borran las ramas ya integradas en GitHub?~~ **Pendiente del dueño:** el sistema bloqueó el borrado desde aquí. Hay que hacerlo desde GitHub (ver P0b, punto 12).
8. ~~¿El pago de la mejora se suma al precio de la prenda base?~~ **Confirmado 2026-12-30:** sí. El cliente paga la prenda base más el monto que configura la tienda en Ofertas.
9. ~~¿Dentro de un pack, el monto de la mejora se suma aparte o lo absorbe el pack?~~ **Confirmado 2026-12-30:** se suma aparte. El pack cobra su precio fijo y la mejora se cobra encima.
10. **Siguiente bloque de trabajo:** pago real (Módulo 13), transmisiones de verdad (Módulo 5) o que el Inicio lea la analítica del servidor (P4). Recomendación: pago real, porque ya hay pedidos que cobrar.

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
pnpm db:status         # debe llegar hasta 0007_orders
pnpm test              # 350 pruebas
pnpm run build
```

Estado de la rama al cierre: `main` (`49a3c16`). Rama abierta: `fix/talla-en-boton-mas` (pendiente de PR). Prioridad: P0b punto 13, que espera la decisión A o B del dueño.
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
| 2026-12-30 | **Pedidos reales completos (Módulo 14):** la tienda guarda cada pedido, calcula el dinero en el servidor (pack, cupón, envío), registra la autorización Ley 1581 y descuenta inventario al confirmar el pago. La sala lo envía al servidor y el panel lo lee de ahí, con confirmar o rechazar pago y marcar entregado (PR #16, #17 y #18). Arreglado: el `−` de la lista de productos quita cualquier prenda (rama `fix/quitar-cualquier-prenda`, pendiente de PR). Verificado en navegador real de punta a punta y 340 pruebas. | Ver P0b. Decidir pago real, integrar el PR pendiente y borrar ramas viejas. |
| 2026-12-30 (sesión 2) | Integrado el arreglo del `−` (PR #20). Pack por conjunto: cada juego completo de un pack cobra el pack, y el número de juegos lo marca el producto con menos unidades. La sala dejó de descontar inventario en su copia; solo lo hace el servidor al confirmar el pago. Verificado con pruebas (52 de pedidos, 342 en total) y con un pedido real en la aplicación local. | Pendiente: aprobar el PR de `fix/pack-por-conjunto-y-stock`. Ver P0b puntos 1, 4, 5 y 6. |
| 2026-12-30 (sesión 3) | Integrados PR #19 (quitar prendas), #20 y #21 (pack por conjunto y sin descuento de inventario en la sala). Upsell configurable: en Ofertas se elige la prenda base, la prenda a la que mejora y cuánto paga de más. La sala y el servidor usan la misma configuración: el botón y el cobro ya no pueden diferir. Verificado con 349 pruebas y en navegador real (la mejora muestra $99.900). | Pendiente: aprobar el PR de `feat/upsell-configurable`. Limpieza de ramas y del archivo de compilación (ver registro). |
| 2026-12-30 (sesión 4) | Integrados PR #22 (upsell configurable) y #23 (limpieza). Implementado: el pago de la mejora se cobra aparte también dentro de un pack (decisión del dueño). Verificado: 350 pruebas y un pedido real en la aplicación local (pack + mejora = $208.245). Se detectó una discrepancia entre la sala y el servidor cuando hay mejora con gorra (P0b punto 13). | Pendiente: aprobar el PR de `feat/upsell-fuera-de-pack`; borrar ramas en GitHub; resolver P0b punto 13 (prioridad alta). |
| 2026-12-30 (sesión 5) | Integrado PR #24 (pago de la mejora cobrado aparte también dentro de un pack; confirmado por el dueño). Borradas en GitHub las ramas de la sesión. Verificado en la aplicación local: pack + mejora = $208.245. Documentación de cierre. | Pendiente: decidir A o B del punto 13 (prioridad alta); pago real (proveedor a elegir); talla en productos sumados con `+` (punto 4). |
| 2026-12-30 (sesión 6) | Botón + con selector de talla para cualquier producto y para packs (una fila por prenda). Solo se ofrecen tallas con stock. Verificado en navegador real (10 y 7 comprobaciones) y en la base de datos: el pedido llega con la talla elegida. 350 pruebas. | Pendiente: aprobar el PR de `fix/talla-en-boton-mas`; decidir A o B del punto 13 (prioridad alta); pago real; elegir proveedor. |

### 2026-12-29 (tarde) — Pedidos en base de datos, Entrega 1
- **Qué se hizo:** migración `0007_orders`, módulo `app/server/orders/` (validación, cálculo del dinero y rutas), sección Envíos en la configuración, retiro del prototipo de pedidos en memoria. 41 pruebas nuevas: 328 en total, ninguna falla.
- **Por qué:** es el hallazgo crítico de la auditoría. Sin pedidos reales, la tienda no puede vender.
- **Decisión de diseño:** el navegador nunca envía dinero. Manda qué producto, talla, color y cuántas unidades; el servidor pone los precios desde la base de datos. Por eso el esquema rechaza `totalCOP` y compañía en lugar de ignorarlos: así un intento de manipular el precio se ve, no se traga en silencio.
- **Decisión de diseño:** todo pedido nace «Pendiente». El navegador no decide si un pago está aprobado.
- **Fuera de lo planeado:** hubo que añadir la configuración de Envíos al servidor. Sin ella el servidor no podía calcular el costo de envío y el total no habría sido de verdad autoritativo.
- **Verificado en local:** pedido real creado contra `http://localhost:47915`, total calculado por el servidor (179.700 − 17.970 de cupón = 161.730), reenvío del mismo pedido devuelto sin duplicar, total inventado por el navegador rechazado, panel sin sesión con 401. El pedido de prueba se borró.
- **Siguiente paso:** Entrega 2 (conectar la sala del comprador).

### 2026-12-30 — Pedidos, Entrega 2: la sala del comprador manda el pedido al servidor
- **Qué se hizo:** `app/src/data/ordersApi.ts` y el nuevo `completeCheckout` de `BuyerRoomPage.tsx`: el pedido se registra en la tienda antes de pagar y la referencia y el total los decide el servidor. Ofertas y cupones pasaron a tener precio en el servidor. 12 pruebas nuevas: 340 en total.
- **Dos cosas que aparecieron al conectar y cambiaron el plan:**
  1. La tarifa de envío que lee el servidor estaba en el sitio equivocado (error mío de la Entrega 1). El panel la guarda en `switches_json`, no en `commercial_json`.
  2. Las ofertas y los cupones solo existían en el navegador. Sin subirlos al servidor, un pack de 178.245 se habría cobrado a 209.700. Por eso la Entrega 2 creció: no era opcional.
- **Decisión de diseño:** el servidor detecta el pack solo. Si el carrito trae todos los productos de un pack activo, les aplica el precio del pack. Así funciona igual si el comprador pulsa «Ver pack» o si arma el combo producto por producto.
- **Decisión de diseño:** el pedido se crea **antes** de pagar. Si el pago falla, el pedido queda «Pendiente» y el vendedor lo ve igual, en vez de perderse.
- **Verificado en navegador real:** 10 comprobaciones del recorrido completo, y cuatro escenarios de precio por API (pack, pack con cupón, cupón de importe fijo y cupón inventado). Los pedidos de prueba se borraron.
- **Siguiente paso:** Entrega 3 (el panel lee del servidor y se retira la copia del navegador).

### 2026-12-30 (tarde) — Pedidos, Entrega 3: el panel del vendedor lee de la tienda
- **Qué se hizo:** `app/src/data/orders.ts` baja los pedidos del servidor y los sirve a la pantalla de Pedidos y al Inicio; se retiró la copia del navegador que dejaba la sala; y se añadieron **Confirmar pago** y **Rechazar pago** al panel.
- **Hueco que apareció al conectar:** el panel no tenía cómo confirmar un pago. Como todo pedido nace «Pendiente», el vendedor se habría quedado sin poder avanzar ninguno. Había que cerrarlo en esta entrega.
- **Decisión:** los pedidos viejos del navegador no se suben al servidor. Inventar en la tienda un pedido del que no se conoce el precio real sería peor que dejarlo marcado y descargable.
- **Decisión:** los pedidos de ejemplo solo se muestran si el servidor no responde. Con la tienda conectada se ven los reales aunque sean cero: mostrar ejemplos como si fueran ventas es justo lo que criticó la auditoría.
- **Verificado:** 12 comprobaciones de punta a punta en dos navegadores con sesiones separadas, más 340 pruebas automáticas.
- **Corregido aparte, a pedido del dueño:** en la lista de productos de la sala solo había `+` para sumar. Ahora, cuando hay unidades en el carrito, aparece `−` y la cantidad; al llegar a cero el producto sale del carrito. Probado en navegador real (8 comprobaciones).
- **Siguiente paso:** decidir con el dueño si sigue el pago real (Módulo 13), las transmisiones de verdad (Módulo 5) o la analítica leyendo del servidor (P4).

### 2026-12-30 (noche) — Arreglo: se puede quitar cualquier prenda de la lista
- **Qué pasó:** el botón − de la lista de productos solo funcionaba con las prendas agregadas con + o con el pack. La prenda elegida con talla y color no tenía −.
- **Arreglo:** el − cuenta el carrito completo y sabe quitar de cada fuente. Rama ix/quitar-cualquier-prenda (desde main), pendiente de Pull Request.
- **Verificado:** 8 comprobaciones en navegador real (+, Elegir y pack) y 340 pruebas.
- **Pendiente para decidir con el dueño:** si las ramas ya integradas se borran de GitHub.

## Cómo continuar (para el siguiente agente)

Lee esto antes de tocar código. Pasos en orden:

1. Ejecuta `git checkout main && git pull` y `git status`. Debe estar limpio y en `main`.
2. Lee `CHECKLIST_FUNCIONAL.md` y `CHANGELOG.md` (entrada más reciente).
3. **Pregunta al dueño la decisión A o B del punto 13** si no la ha dado. Si la da, sigue con su opción.
4. **Opción A (recomendada):** en `app/server/orders/service.mjs`, agregar la combinación premium + gorra como oferta de pack o descuento de combinación, de modo que el servidor calcule el mismo descuento que la sala. Después, en `BuyerRoomPage.tsx`, mostrar el total que confirma el servidor (ya existe `serverOrder`). Pruebas: un pedido con mejora + gorra debe cobrar lo mismo en la sala y en el servidor. Verifica también en navegador real.
5. **Opción B:** quitar `bundleSavings` de `BuyerRoomPage.tsx` y dejar que el servidor sea el único que descuenta.
6. Corre `pnpm test` y `pnpm run build` en `app/` (350 pruebas hoy).
7. Crea rama nueva desde `main` (ej. `fix/combinacion-premium-gorra`), haz commit, sube y entrega el enlace de Pull Request al dueño.
8. Al cerrar, actualiza `RESUMEN_PARA_AGENTE.md` (estado, pendientes y registro de sesión) y `CHANGELOG.md`.

**Reglas que no se rompen:** nunca commit directo a `main`; los secretos no van al repositorio; el archivo `RESUMEN_PARA_AGENTE.md` puede estar bloqueado por el editor del dueño: si pasa, escribe en `_traspaso_nuevo.md` y reemplázalo con `Move-Item -Force`.
