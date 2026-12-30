# CHANGELOG.md — Historial de Cambios y Decisiones
## 2026-12-30 — El botón + pide la talla antes de agregar
- **Problema:** el botón `+` de la lista agregaba la prenda con la primera talla que tuviera stock, sin preguntar. El comprador recibía una talla que no eligió, y eso genera devoluciones.
- **Ahora:** al pulsar `+` en una prenda con varias tallas se abre un selector con las tallas que tienen stock. Las agotadas no aparecen. Si la prenda tiene una sola talla, se agrega directo. Un pack abre un selector con una fila por cada prenda.
- **Pedido:** la talla elegida viaja al servidor y queda guardada en el pedido. El servidor no la cambia.
- **Líneas anteriores:** las que ya estaban en el carrito antes de este cambio siguen con la primera talla disponible, como antes.
- **Verificado en navegador real:** 10 comprobaciones para una prenda (elegir talla, ver que no aparecen las agotadas, pedido con la talla en la base de datos) y 7 para el pack. Pruebas automáticas: 350, todas pasando.
- **Rama:** `fix/talla-en-boton-mas`, desde `main`, pendiente de Pull Request.

## 2026-12-30 — El pago de la mejora se cobra aparte, también dentro de un pack
- **Decisión del dueño:** dentro de un pack, el monto de la mejora se suma aparte. El pack cobra su precio fijo y la mejora se cobra encima.
- **Cómo funciona:** cada línea mejorada guarda su pago adicional. El pack calcula su descuento con el precio base de cada producto, sin ese pago, así que el pago nunca se descuenta.
- **Verificado:** 350 pruebas (una nueva para este caso). En la aplicación local, pack + mejora cobra $208.245 = $178.245 del pack + $30.000 de la mejora.
- **Hallazgo sin resolver:** la sala aplica un descuento de combinación premium + gorra que el servidor no aplica cuando la básica se reemplaza. Queda como prioridad alta en el traspaso.
- **Rama:** `feat/upsell-fuera-de-pack`, desde `main`, pendiente de Pull Request.

## 2026-12-30 — Upsell configurable: lo que se muestra y lo que se cobra son lo mismo
- **Problema:** el botón de mejora mostraba el monto que configuraba la tienda (`+$30.000`), pero el carrito cobraba el precio completo de la prenda premium (`$99.900`). Si la tienda cambiaba el monto, el botón cambiaba y el cobro no. Además, la prenda a la que se mejora estaba fija en la segunda posición del catálogo, y el servidor no conocía la mejora.
- **Ahora, en Ofertas (tipo Upsell):** se elige la prenda base que cambia, la prenda a la que mejora y **cuánto paga de más** el comprador sobre la base. La mejora se muestra solo cuando el comprador tiene la prenda base elegida.
- **Cobro:** el servidor cobra el precio de la prenda base más el monto de la mejora, solo si esa mejora está activa para esa base y esa prenda. Si no lo está, el pedido se rechaza con un mensaje claro.
- **Compatibilidad:** la mejora de fábrica (básica → premium, `+$30.000`) cobra lo mismo que antes. Una mejora sin prenda base configurada aplica desde cualquier prenda.
- **Verificado:** 349 pruebas (5 nuevas de mejora). En navegador real, la mejora se activa y el total muestra `$99.900`.
- **Rama:** `feat/upsell-configurable`, desde `main`, pendiente de Pull Request.

## 2026-12-30 — Pack por conjunto y el inventario solo se descuenta en el servidor
- **Pack comprado dos veces:** antes, un carrito con dos juegos completos (camiseta básica, premium y gorra, dos de cada una) cobraba el pack una sola vez y el resto a precio de lista. Ahora cada juego completo cobra el pack. El número de juegos lo marca el producto con menos unidades, así que un carrito con dos camisetas básicas y una premium solo cobra un juego. Ejemplo verificado en la aplicación local: dos juegos dan `356.490`.
- **Inventario:** la sala ya no descuenta unidades en su copia del catálogo cuando la simulación de pago da «Aprobado». Ese descuento lo hace solo el servidor al confirmar el pago en el panel, así que no se cuenta dos veces ni se descuenta lo que el servidor después rechaza.
- **Pruebas:** 2 nuevas, 52 en pedidos y 342 en total, todas pasando. Comprobado en la aplicación local que crear un pedido no cambia el inventario.
- **Rama:** `fix/pack-por-conjunto-y-stock`, desde `main`, pendiente de Pull Request.

## 2026-12-30 — En la lista de productos se puede quitar cualquier prenda
- **Problema reportado:** solo algunas prendas tenían el botón `−`. Las agregadas con `+` o con el pack sí, pero la prenda elegida con talla y color (botón «Elegir») no: el `−` solo miraba las líneas de `+` y pack.
- **Arreglo:** el `−` cuenta las unidades de **todo** el carrito (`+`, pack, línea elegida con talla y color, y la gorra del order bump). Al quitar, busca primero en `+` y pack, luego en la línea elegida y por último en la gorra. Si se quita la última prenda de la línea elegida, la gorra que dependía de ella también sale.
- **Verificado en navegador real:** 8 comprobaciones. Con `+`, con «Elegir» y con el pack aparece el `−`, la cantidad es correcta y quitar la última unidad lo hace desaparecer. Sin errores de JavaScript.
- **Pruebas automáticas:** 340, todas pasando.
- **Rama:** `fix/quitar-cualquier-prenda`, desde `main`.

## 2026-12-30 — El vendedor por fin ve sus pedidos (Módulo 14, Entrega 3 de 3)
- **El hallazgo crítico de la auditoría queda resuelto.** Un pedido hecho desde un celular aparece en el panel del vendedor abierto en otro equipo. Comprobado de punta a punta en dos navegadores distintos, con sesiones separadas.
- **La pantalla de Pedidos y el Inicio leen de la tienda**, no del navegador. Se bajan al entrar y al volver a la pestaña; el Inicio además cada minuto.
- **Se retiró la copia del navegador** que dejaba la sala del comprador. El pedido existe una sola vez: en la tienda.
- **Hueco cerrado:** el panel no tenía cómo confirmar un pago. Como todo pedido nace «Pendiente» (el navegador del comprador no decide si el pago entró), el vendedor se habría quedado sin poder avanzar ninguno. Ahora hay **Confirmar pago** y **Rechazar pago**. Al confirmar, el servidor descuenta las unidades del inventario; si ya no quedan, no deja confirmar y lo dice.
- **Los pedidos viejos del navegador no se pierden ni se falsean.** Aparecen marcados «En este navegador», con un aviso que explica que no se ven desde otro equipo y que se pueden descargar con Exportar CSV. No se suben al servidor: inventar en la tienda un pedido del que no se conoce el precio real sería peor.
- **Los 4 pedidos de ejemplo solo se muestran si la tienda no responde.** Con el servidor conectado se ven los reales, aunque sean cero. Mostrar ejemplos como si fueran ventas es justo lo que criticó la auditoría.
- **Si la tienda no responde, se dice en pantalla** en vez de mostrar datos viejos como si fueran de hoy.
- **Arreglo pedido por el dueño:** en la lista de productos de la sala solo había `+` para sumar. Ahora, cuando hay unidades en el carrito, aparece `−` junto a la cantidad; al llegar a cero el producto sale del carrito. Probado en navegador real: 8 comprobaciones.
- **Verificación:** 12 comprobaciones de punta a punta (compra, visibilidad en el otro navegador, confirmar pago con descuento de inventario y marcar entregado, cada una contrastada contra la base de datos) y **340 pruebas** automáticas. Los pedidos de prueba y el usuario temporal se borraron.
- **Deudas nuevas:** el pago sigue siendo una simulación y el estado lo cambia el vendedor a mano; cuando haya pasarela real debe hacerlo ella. La sala todavía descuenta unidades en su propia copia del catálogo. `BroadcastControlPage.tsx` y `OnboardingPage.tsx` aún leen pedidos del navegador (no muestran dinero). No hay aviso en vivo de un pedido nuevo con la pantalla abierta.
## 2026-12-30 — La sala del comprador manda el pedido a la tienda (Módulo 14, Entrega 2 de 3)
- **Qué cambia para el comprador:** su pedido queda registrado en la tienda **antes** de pagar. La referencia que ve (`#1043`) y el total son los que confirmó el servidor, no los que calculó su navegador. Si la tienda rechaza el pedido (un producto se agotó, una talla ya no existe), lo ve y no avanza; antes se le decía «pedido confirmado» pasara lo que pasara.
- **Qué cambia para el vendedor:** nada todavía en pantalla. El panel sigue leyendo del `localStorage` de su navegador; eso es la Entrega 3. Lo que sí cambia es que los pedidos ya están guardados en la tienda, así que cuando se conecte el panel aparecerán todos.
- **Error corregido de la Entrega 1:** el servidor buscaba la tarifa de envío en un sitio que nadie escribe. El panel la guarda en `switches_json` (`shippingBaseCOP`, `freeShippingFromCOP`), que es de donde también lee la sala. Con el error, un pedido con envío de 12.000 se habría cobrado sin envío.
- **Ofertas y cupones ahora tienen precio en el servidor.** No era opcional: vivían solo en el navegador, así que un pack de 178.245 se habría cobrado a 209.700 de lista. Se guardan en la configuración de la tienda (`commercial_json.offers` y `commercial_json.coupons`), los sube la sincronización del panel y el servidor los valida.
- **El pack se reconoce solo:** si el carrito trae todos los productos de un pack activo, el servidor les aplica el precio del pack. Funciona igual si el comprador pulsa «Ver pack» o si arma el combo producto por producto. Un pack más caro que sus productos nunca sube el precio.
- **Cupones que reconoce el servidor:** los de la tienda (código → porcentaje) más `LIVE10` y `FIJO5000`, que la sala traía escritos en su código. Ahora admite porcentaje e importe fijo; un importe fijo nunca descuenta más de lo que se está pagando y un cupón inventado descuenta cero.
- **Si la tienda no ha guardado sus ofertas**, el servidor usa el mismo pack de fábrica que muestra la sala. Así no se cobra de más mientras el dueño no abra el panel.
- **El pedido se crea antes de pagar.** Si el pago falla o queda pendiente, el pedido existe igual y el vendedor lo verá, en vez de perderse.
- **Puente temporal:** la sala sigue guardando una copia del pedido en el navegador, con las cifras del servidor, para que `/pedidos` muestre algo hasta la Entrega 3. Esa copia se retira entonces.
- **Pruebas:** 12 nuevas, **340 en total**. Cubren el precio del pack, los cupones de porcentaje e importe fijo, el envío leído del sitio correcto, y que la configuración rechace ofertas y cupones mal formados. La sala pública recibe las ofertas pero **nunca** la lista de cupones.
- **Verificado en navegador real** (Edge contra `http://localhost:47915`): 10 comprobaciones del recorrido completo de compra. El pedido se envió con 201, la sala mostró `#1043` y en la base quedó subtotal 69.900 + envío 12.000 = 81.900, con talla M, color Blanco, identificador de sesión e IP del consentimiento. Por API se comprobaron además el pack a 178.245, el cupón sobre el precio del pack, `FIJO5000` restando 5.000 y un cupón inventado sin efecto. Los pedidos de prueba se borraron.
- **Prueba inestable conocida:** `server/db/db.test.mjs` falla aproximadamente una de cada cuatro corridas cuando se ejecuta en paralelo con los otros trece archivos de prueba (crea y borra bases de datos mientras los demás usan el mismo servidor). Suelto, con `pnpm run test:db`, siempre pasa. Conviene aislarlo.
- **Deudas nuevas:** un pack comprado dos veces en el mismo pedido solo recibe el descuento una vez; los productos agregados con el botón `+` no piden talla (el servidor toma la primera con unidades); el upsell «mejora a Premium» todavía no cambia el precio en el servidor; los cupones solo suben al servidor, no bajan.
## 2026-12-29 — Pedidos reales en base de datos (Módulo 14, Entrega 1 de 3)
- **El problema que resuelve:** hasta hoy el comprador llenaba el formulario, veía «pedido confirmado» y el pedido se guardaba en el `localStorage` de **su propio** navegador. El panel del vendedor leía del `localStorage` **del vendedor**. Son dos navegadores distintos: el vendedor nunca veía el pedido. Era el hallazgo crítico de la auditoría.
- **Migración `0007_orders`:** tablas `orders` y `order_items`. La base de datos hace cumplir las reglas, no solo el código: el total tiene que cuadrar con subtotal menos descuento más envío, el descuento no puede superar el subtotal, un envío necesita departamento, ciudad y dirección, y **sin la autorización de datos no se puede guardar un pedido** (Ley 1581 de 2012).
- **El dinero lo calcula el servidor.** Del navegador solo se aceptan producto, talla, color y cantidad; los precios salen de `products`. Si alguien edita la página y manda su propio `totalCOP`, el pedido se rechaza con un error de validación en vez de aceptarse.
- **Rutas nuevas:** `POST /api/public/stores/:slug/orders` (la sala crea el pedido, sin sesión, con límite por IP), `GET /api/orders` (lectura, con resumen y filtros por estado o búsqueda), `GET /api/orders/:id` y `PATCH /api/orders/:id` (cambiar estado de pago o de entrega, rol operador).
- **Autorización de datos:** se guarda la versión, el texto completo, la fecha y la IP desde la que se aceptó. Es la prueba de que la persona autorizó.
- **Inventario:** al aprobar un pedido se descuentan las unidades **una sola vez**. Si ya no quedan, el pedido no se aprueba y el inventario nunca queda en negativo.
- **Doble clic:** repetir el mismo envío no crea un segundo pedido. El navegador manda un identificador del intento (`clientRef`) y el segundo envío devuelve el pedido que ya existía.
- **Historia del pedido:** las líneas guardan copia del nombre, SKU y precio. Borrar un producto del catálogo no cambia lo que la persona compró ni lo que pagó.
- **Numeración:** consecutiva por tienda (`#1043`, `#1044`…), sin repetirse aunque lleguen diez compras a la vez.
- **Separación de tiendas:** una tienda no ve los pedidos de otra, y los pedidos de la tienda demo quedan marcados como demo.
- **Añadido fuera de lo planeado:** la sección **Envíos** de Configuración ahora se guarda en el servidor (`commercial_json.shipping`). Antes vivía solo en el navegador, así que el servidor no podía calcular el costo de envío y el total no habría sido de verdad autoritativo.
- **Retirado:** el prototipo en memoria `POST /api/checkout` y `GET /api/orders` de `app/server/index.mjs`. Inventaba precios con un catálogo escrito a mano, perdía todo al reiniciar y ninguna pantalla lo usaba.
- **Pruebas:** 41 nuevas, **328 en total**, ninguna falla. Cubren el cálculo del dinero, los cupones, el envío, la numeración, el doble clic, el inventario, los permisos por rol, la protección CSRF, la separación entre tiendas y las cuatro restricciones de la base de datos.
- **Verificado contra la aplicación local** (`http://localhost:47915`): pedido real creado (179.700 menos 17.970 de cupón = 161.730, calculado por el servidor), reenvío devuelto sin duplicar, total inventado por el navegador rechazado y panel sin sesión con 401. El pedido de prueba se borró.
- **Falta (Entregas 2 y 3):** la sala del comprador y el panel del vendedor **todavía** usan `localStorage`. Hasta conectarlos, el dueño sigue sin ver los pedidos en pantalla. Todo pedido nace «Pendiente» a propósito: el navegador no decide si un pago está aprobado.
- **Deudas anotadas:** el municipio se valida como texto (el departamento sí contra los 33 de la lista); los cupones son una constante en el servidor y no coinciden con todos los que ofrece la sala; las ofertas y packs todavía no existen en el servidor; `inventory_reservations` sigue sin usarse.
## 2026-12-29 — Traspaso de sesión y backlog evaluado (solo documentación)
- **Qué:** se reorganizó la documentación para que el siguiente agente no tenga que releer la conversación. No cambia nada del código ni de la base de datos.
- **`RESUMEN_PARA_AGENTE.md`:** reescrito como documento de traspaso único. Estado real (`main` = `ddf8655`, 287 pruebas, migración `0006`, 17 tablas), hallazgos de la auditoría, pendientes anotados y registro de la sesión.
- **`AGENTS.md`:** el traspaso pasa a ser la **primera** lectura obligatoria. Regla nueva: al cerrar cada sesión hay que actualizarlo. La sección 4 ya no dice «commit en la rama `main`»: ahora deja por escrito que cada cambio va en su rama y se integra con Pull Request.
- **`PROXIMA_SESION.md`:** la sección «Retomar aquí» mencionaba una rama (`feat/modulo-3-medios`) que ya se integró hace sesiones. Se reemplazó por un aviso que apunta al traspaso; el resto queda como historial de los módulos 1 a 4.
- **`ANALISIS_ANALITICA_AGENTES.md`:** las 15 ideas del backlog se evaluaron una por una (impacto, dependencias, complejidad, costo, riesgo y recomendación). Resultado: 1 se hace pronto (QR con atribución), 1 después de pedidos (ofertas flash), **3 se eliminan** (pruebas A/B, compras grupales, subastas), 1 queda bloqueada (recomendación de tallas) y 9 esperan. Se agregaron los 5 hallazgos medidos de la auditoría y las 3 tareas que el dueño dejó como pendientes anotados.
- **Hallazgo crítico que queda registrado:** el comprador escribe su pedido en el `localStorage` de **su** navegador y el panel lo lee del navegador **del vendedor**. El vendedor nunca ve los pedidos reales. Checkout, pedidos y pagos no tienen ningún endpoint, ninguna prueba ni ninguna tabla.
## 2026-12-29 — Agentes IA: ya se pueden elegir los modelos «latest» de OpenRouter
- **Problema reportado:** la lista de modelos aparecía pero no dejaba seleccionar.
- **Causa:** el servidor validaba el nombre del modelo con una expresión que exigía empezar por letra o número. **29 de los 491 modelos de OpenRouter empiezan por `~`** (sus alias «latest», como `~openai/gpt-astra-latest` o `~google/gemini-helium-latest`) y quedaban rechazados al guardar. Como la lista se ordena por «Más nuevos», esos alias salen arriba, así que era muy fácil topar con uno.
- **Arreglo:** `MODEL_RE` (`server/ai/agents.mjs`, usada en tres sitios) admite `~` como primer carácter. Sigue rechazando espacios, saltos de línea, `;`, `?`, `../`, `<script>` y nombres de más de 100 caracteres. La base de datos nunca restringió caracteres, solo que no esté vacío.
- **Arreglo relacionado:** si el servidor rechazaba el modelo, el campo Modelo se quedaba mostrándolo como si se hubiera guardado. Ahora vuelve al valor anterior y el aviso dice qué modelo falló y por qué.
- **Pruebas:** 287 pasando (3 nuevas: nombres reales de los seis proveedores incluidos los alias `~latest`, rechazo de nombres peligrosos, y guardar un alias `~latest` para un agente).
- **Verificación en navegador real:** 6 comprobaciones, eligiendo a propósito un alias `~latest` (`~google/gemini-helium-latest`) y un modelo normal, y confirmando que el servidor guarda ambos y que la consola no muestra errores.
## 2026-12-29 — `.gitignore`: ninguna copia del `.env` puede subirse
- **Qué:** `.gitignore` solo cubría el archivo `.env` exacto. Una copia como `.env.backup-...` o un `.env.local` quedaban visibles para Git, con todos los secretos dentro. Ahora se ignora cualquier `.env.*`, con una excepción para `.env.example`, que sí se sube porque no lleva valores.
- **Por qué:** al configurar `AI_KEYS_SECRET` se creó una copia de seguridad del `.env` y Git la vio de inmediato. La copia se borró en el momento (el `.env` quedó verificado: 47 variables, ninguna perdida) y se blindó la regla para que no vuelva a pasar.
- **Comprobado:** `.env.example` sigue versionado; una copia `.env.backup-prueba` y un `.env.local` quedan ignorados.
- **Aparte (fuera del repositorio):** el dueño pidió configurar `AI_KEYS_SECRET` en su `.env` local. Se generó una llave aleatoria de 64 caracteres, nunca se mostró en pantalla ni se escribió en ningún documento, y la aplicación se reinició. Verificado que el servidor cifra y descifra con ella. Esto cambia la práctica anterior de `AGENTS.md` («los agentes de desarrollo no escriben secretos en `.env`»): queda pendiente que el dueño decida si la regla se actualiza o si fue una excepción.
## 2026-12-28 — Agentes IA: la lista de modelos se abre sola y el modelo predeterminado se puede cambiar
- **Problema reportado:** al guardar la clave de OpenRouter no se desplegaba ningún modelo, y en Modelos y consumo el campo Modelo quedaba bloqueado si el agente usaba el proveedor activo.
- **Conexiones:** al guardar la clave, la lista de modelos del proveedor se abre sola. Elegir un modelo lo guarda de inmediato como el predeterminado de ese proveedor (sin otro clic). La lista muestra «Modelo predeterminado de {proveedor}». Si el proveedor aún no tiene clave, la tarjeta avisa que hay que guardarla para ver los modelos.
- **Modelos y consumo:** el campo Modelo muestra el predeterminado del proveedor, ya no está bloqueado, y «Ver modelos disponibles» funciona aunque el agente use el proveedor activo. Al elegir un modelo para un agente, ese agente queda fijado a ese proveedor con ese modelo; los demás agentes no cambian. La lista de proveedores nombra el activo («Proveedor activo de la tienda (OpenRouter)»).
- **Aviso de la parte superior:** «No tienes ningún proveedor de IA conectado» se quedaba pegado después de conectar uno; ahora se vuelve a consultar al guardar, activar o quitar un proveedor.
- **Verificación:** recorrido real con navegador (Edge) contra un servidor y una base temporales: 17 comprobaciones correctas, incluidas las de este reporte. Compila y las 284 pruebas del servidor siguen pasando. No hay cambios de servidor ni de base de datos.
- **Nota:** el contenedor sí llega a OpenRouter (491 modelos).
- **Causa real de «no se despliega nada» en el equipo del dueño:** `AI_KEYS_SECRET` no estaba definida en `.env` (ni en el contenedor), así que el servidor no deja guardar claves: Guardar quedaba bloqueado y por eso no había ninguna clave en la base de datos y tampoco lista de modelos. Los agentes de desarrollo no escriben secretos en `.env`; lo agrega el dueño.
- **Mejora del aviso:** sin `AI_KEYS_SECRET` ahora se muestra un recuadro claro («Todavía no se pueden guardar claves: falta una configuración del servidor») que nombra la variable y el archivo, y cada tarjeta explica por qué Guardar está bloqueado.
- **Lista abierta por defecto:** en los proveedores que ya tienen clave, la lista de modelos aparece abierta al entrar y al recargar, sin pulsar nada.
- **Verificación:** segunda prueba con navegador real (6 comprobaciones): sin `AI_KEYS_SECRET` (aviso visible, Guardar bloqueado) y con ella (se guarda, se abre la lista y sigue abierta al recargar).
- **Aviso sobre puertos:** el puerto 5180 lo ocupa el Vite de la copia vieja `Live Shoping DEMO`, que no tiene estas funciones. La aplicación actual es `http://localhost:47915`.
## 2026-12-28 — Agentes IA: catálogo de modelos de cada proveedor
- **Qué:** al conectar un proveedor aparece el botón **Ver modelos disponibles**. Abre la lista oficial de ese proveedor con buscador, orden y las características que él informa. Elegir un modelo rellena el campo. También se puede escribir a mano uno que no aparezca. El mismo selector está en **Conexiones** y en **Modelos y consumo** (para el modelo de cada agente).
- **Qué informa cada proveedor** (verificado con su API o su documentación oficial, no igual para todos): **OpenRouter** contexto, salida máxima, precios por millón de tokens (US$), modalidades, herramientas, salida estructurada y fecha (491 modelos en la prueba real). **Anthropic** contexto, salida máxima y capacidades. **Gemini** contexto y salida máxima. **OpenAI**, **NVIDIA** y **Meta** solo nombre, autor y a veces fecha. Lo que un proveedor no informa no se muestra ni se inventa; la pantalla dice qué informa cada uno.
- **Servidor:** `GET /api/ai/providers/:id/models` (admin o dueño), con caché de 10 minutos por tienda y proveedor y `?refresh=1` para renovarla. Usa la clave guardada desde el servidor: nunca viaja al navegador ni a OpenRouter (su lista es pública). Si el proveedor falla responde 502 con un mensaje claro y sin la clave. Cambiar o quitar la clave borra la caché.
- **Filtro de chat:** por defecto se ocultan embeddings, voz, imágenes y moderación. Es una regla aproximada por palabras del nombre; hay una casilla para incluirlos. Los modelos con retiro anunciado se marcan «Se retirará pronto».
- **Archivos:** `server/ai/models.mjs` (lectura y normalización), `server/ai/models.test.mjs` (24 pruebas), `src/components/ModelPicker.tsx`.
- **Pruebas:** las respuestas de los proveedores en las pruebas están simuladas con la forma de su API. OpenRouter y NVIDIA además se probaron con su lista real y pública. **Anthropic, Gemini, OpenAI y Meta no se probaron con una clave real**: la lectura sigue su documentación y puede necesitar ajustes al primer uso.
- **A revisar con el dueño:** la documentación actual de Meta publica la «Meta Model API» en `https://api.meta.ai/v1`, pero el proveedor Meta de este proyecto apunta a `https://api.llama.com/v1` (responde 401 sin clave, así que existe). Hay que confirmar con una clave real cuál es la correcta antes de depender de ella.
## 2026-12-28 — Agentes IA: modelo por agente, límites de tokens y registro de consumo
- **Qué:** nueva pestaña **Agentes IA → Modelos y consumo**. Cada agente puede usar un proveedor y un modelo distinto, tener un interruptor y un tope de tokens por día y por mes, y muestra cuánto ha consumido hoy y en el mes.
- **Agentes:** los 6 (productor, vendedor, optimización, editor, analista y seguimiento) aparecen en la lista. Solo **productor** (políticas) y **vendedor** (paquete de ventas) usan hoy un modelo y se pueden configurar. Los otros 4 muestran por qué todavía no, sin controles que no hagan nada. Teleprompter y Revisar informes siguen siendo por reglas y no consumen.
- **Cómo decide `POST /api/ai/generate`:** agente apagado → plantilla; sin proveedor → plantilla; límite agotado → plantilla; si no, llama al modelo. Siempre devuelve un texto útil y avisa el motivo. El proveedor propio del agente manda; si ya no está conectado, usa el proveedor activo de la tienda (nunca le manda el modelo de otro proveedor).
- **Consumo:** tabla `ai_usage_log` con agente, tarea, proveedor, modelo, estado (`ok`, `error`, `limit`, `disabled`), tokens, duración y usuario. **No guarda textos ni respuestas.** Los tokens salen de lo que informa el proveedor (OpenAI-compatibles, Claude y Gemini); si no los informa se estiman (≈4 caracteres por token) y se marcan con «~». El día y el mes se cuentan con la zona horaria de la tienda.
- **Endpoints:** `GET /api/ai/agents` (cualquier rol), `PUT /api/ai/agents/:id` (admin o dueño), `GET /api/ai/usage?days=30` (admin o dueño). Los cambios quedan en auditoría (`ai.agent_saved`).
- **Base de datos:** migración `0006_ai_agents_usage` (reversible): `store_ai_agents` y `ai_usage_log`.
- **Reglas:** un modelo exige su proveedor; cambiar de proveedor sin dar modelo limpia el modelo anterior; el límite diario no puede superar al mensual; no se puede elegir un proveedor sin conectar.
- **Pruebas:** 260 pasando (36 nuevas en `server/ai/agents.test.mjs`; se actualizaron las listas de migraciones de `db.test.mjs`, `store.test.mjs` y `analytics.test.mjs`).
- **Límites conocidos:** el tope se revisa **antes** de llamar al modelo, así que una llamada puede pasarse un poco del límite; dos llamadas simultáneas también. No se calcula costo en dinero porque los precios cambian por modelo (solo tokens). Las pruebas de conexión no se registran. Falta el modo manual/asistido/automático: no tiene sentido hasta que existan agentes que actúen solos.
## 2026-12-28 — Checkout: departamento, municipio y autorización de datos (Ley 1581)
- **Qué:** en el Paso 2 del checkout, Departamento y Municipio o ciudad son listas desplegables. Al elegir el departamento, el municipio solo muestra los de ese departamento (33 departamentos, incluido Bogotá D.C., y unos 1.100 municipios, según el DANE). Bogotá D.C. selecciona su único municipio automáticamente.
- **Autorización:** casilla obligatoria con el texto de tratamiento de datos (gestionar y entregar el pedido, contacto por WhatsApp y medición de anuncios con Meta, TikTok y Google, Ley 1581 de 2012). Sin marcarla no se puede pasar al pago. Aparece también con Recoger en tienda.
- **Registro:** cada pedido guarda `dataConsent` con aceptación, versión del texto (`2026-12-24`), el texto aceptado y la fecha y hora.
- **Archivos:** `app/src/data/colombia.ts` (datos), `app/src/pages/BuyerRoomPage.tsx` (checkout), `app/tests/colombia.test.mjs` (4 pruebas nuevas, incluidas en `pnpm test`).
- **Pendiente:** el pedido sigue en `localStorage` hasta el módulo de pedidos real. Cuando exista, `dataConsent` debe guardarse en la base de datos junto al pedido.
## 2026-12-28 — Analítica: eventos de la sala guardados en el servidor (Módulo 17, primera parte)
- **Qué:** cada evento de la sala pública (visita, clic en producto, carrito, checkout y compra) ahora se envía también al servidor. Antes quedaba solo en el `localStorage` del navegador del comprador y el panel no podía verlo desde otro dispositivo.
- **Servidor:** `POST /api/public/events` (sin sesión). Recibe lotes de hasta 25 eventos y 32 KB. La tienda se identifica por su `slug`. Límite de 120 envíos por minuto por IP (429 con `Retry-After`). Un evento con `id` repetido no se vuelve a guardar. Un lote con un evento inválido se rechaza completo con un mensaje claro. La hora del navegador solo se acepta entre 24 h atrás y 5 min adelante.
- **Base de datos:** migración `0005_analytics_events` (reversible). `is_demo` lo toma de la tienda: los eventos de `Essentials Store` quedan marcados como demo y el navegador no puede cambiarlo.
- **Privacidad:** no se envían ni guardan nombre, teléfono ni correo del comprador. Esos datos siguen solo en el navegador para los carritos abandonados. Recuperarlos desde el servidor necesita un diseño con consentimiento (Módulo 16).
- **Corrección:** `product_click` ahora registra qué producto se tocó (`productId`, `productSku`). Antes no lo guardaba.
- **Navegador:** `events.ts` envía en segundo plano cada 2,5 s y al cerrar o cambiar de pestaña. Si falla la red, reintenta. Un error de envío nunca afecta la compra.
- **Pruebas:** 220 pasando (18 nuevas en `server/analytics/analytics.test.mjs`; se actualizaron las listas de migraciones de `db.test.mjs` y `store.test.mjs`). Verificado también con la base real: envío, reenvío duplicado y 404 de tienda inexistente.
- **Pendiente:** el panel Inicio todavía lee los eventos del `localStorage`. Falta `GET /api/analytics/*` y cambiar el Inicio para leer del servidor. Mientras tanto los indicadores de audiencia no son reales entre dispositivos. Los eventos del navegador no sirven para calcular ventas: las ventas salen de los pedidos.

## 2026-12-24 — Módulo 3 (parte 1): logo, favicon y portada
- **Qué:** Configuración → Tienda tiene tres campos de subida (logo, favicon y portada). Cada uno tiene el botón "Medidas" con el pop-up de medidas, formatos y pesos.
- **Servidor:** `POST /api/store/media/:kind` (solo admin o dueño; `kind` = `logo`, `favicon` o `cover`). Revisa el formato real del archivo por sus primeros bytes (PNG, JPEG o WebP), no la extensión. Rechaza SVG y archivos dañados.
- **Conversión:** con `sharp`. Logo y portada se guardan en WebP (512 px y 1600 px máximo). El favicon se guarda en PNG de 512 px. Si la imagen sigue pesando más del máximo después de bajar la calidad, se rechaza con un mensaje para reducirla.
- **Almacenamiento:** Supabase local (bucket `liveshopping`, público). La URL se guarda en `store_settings.branding_json` (`logoUrl`, `faviconUrl`, `coverUrl`) y se expone en la configuración pública.
- **Configuración:** `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`, `SUPABASE_BUCKET` y `SUPABASE_PUBLIC_URL`. Sin ellas, la subida responde 503 con mensaje claro. La clave de servicio va solo en el `.env` local.
- **Docker:** el servicio `app` entra a la red `supabase_default` (solo la aplicación; la base de datos no).
- **Pruebas:** 202 pasando (20 nuevas de medios). Probado en navegador: subida de logo grande (sale en WebP), favicon (PNG), portada (WebP) y rechazo de un SVG disfrazado de PNG.
- **Pendiente:** la sala del comprador todavía no muestra logo ni portada; la pantalla no vuelve a cargar las URLs guardadas al entrar; "Quitar" solo borra en pantalla.

## 2026-12-24 — Pop-up de medidas en campos de imagen
- **Qué:** botón "Medidas" con pop-up (medida, formatos, mínimo, peso guardado, peso al subir y duración). Las reglas están en un solo archivo (`app/src/data/mediaSpecs.ts`).
- **Dónde:** foto principal y fotos extra del producto, y banner de transmisión.
- **Cambio:** el banner de transmisión acepta PNG, JPG y WebP.

## 2026-12-24 — Red de Supabase para la aplicación
- **Qué:** `docker-compose.yml` conecta el servicio `app` a la red `supabase_default`. La base de datos no entra a esa red.

## 2026-12-24 — Documentación de catálogo y Lety
- **Qué:** `ESPECIFICACION_CATALOGO_MEDIOS.md` (colores hasta 6, tallas hasta 10 por color, cantidad por color y talla, máximo 60 combinaciones, videos de 30 s y 2 min, 50 MB al subir y 20 MB guardado) y `LETY_EXPORTACION.md` (ficha del agente de ventas con campos `[PENDIENTE]`).

## 2026-12-25 — Módulo 4: productos en base de datos
- **Qué:** productos, variantes (tallas con stock), galería y reservas de inventario viven en PostgreSQL (migración 0004_products, reversible). Antes vivían en el navegador (localStorage).
- **API:** GET/POST /api/products, GET/PUT/DELETE /api/products/:id, POST /api/products/:id/duplicate, GET /api/products/export-csv, POST /api/products/import-csv, y lectura pública sin costo en /api/public/stores/:slug/products.
- **Reglas:** SKU único por tienda (sin distinguir mayúsculas). Precio y stock nunca negativos. El costo solo lo ve admin o dueño. Galería máxima de 5 imágenes. Máximo 30 tallas por producto. El stock nunca baja de cero, ni con compras simultáneas sobre la última unidad.
- **CSV:** columnas sku,nombre,categoria,precio,stock,tallas (tallas como S:4|M:9, tienen prioridad sobre stock). Cada fila se valida por separado: las buenas se importan y las malas se reportan con su línea. Exportar y reimportar no duplica nada.
- **Permisos:** lectura para cualquier miembro; escritura solo para admin y dueño.
- **Pantallas:** Productos y Configuración → Avanzada usan la API. Al entrar sin sesión, la sala pública carga los productos sin costo ni borradores.
- **Demo:** el seed agrega 3 productos de ejemplo (Camiseta Básica, Camiseta Premium, Gorra Negra).
- **Pendiente:** subida de fotos (Módulo 3, sin almacenamiento configurado), reserva de stock durante la compra (Módulo 11) y migración de productos guardados antes en el navegador.
- **Pruebas:** pnpm test = 182 pasando (29 nuevas de productos). pnpm run build correcto. Comprobado en navegador: crear, duplicar, quitar, importar CSV con una fila mala y sala pública sin costo (17 de 17).

## 2026-12-24 — Imagen Docker de la aplicación
- **Qué:** `app/Dockerfile` (dos etapas, pnpm fijado a 10.33.2) y `app/.dockerignore`. El servidor sirve el panel compilado desde el mismo puerto (`server/static.mjs`, activo con `SERVE_STATIC=true`). Servicio `app` en `docker-compose.yml`.
- **Arranque:** `docker compose up -d app` → `http://localhost:47915`. Migraciones y tienda demo se aplican al arrancar.
- **Seguridad:** los secretos llegan por compose desde el `.env`; la imagen no los contiene. El contenedor escucha solo en 127.0.0.1.
- **Corregido:** `DATABASE_SSL` (y `DEMO_MODE`, `SERVE_STATIC`) usaban como valor por defecto el texto `"false"`, que es verdadero: si la variable no estaba definida, la aplicación pedía SSL. Ahora el valor por defecto se convierte como el resto.
- **Pruebas:** 9 nuevas (panel estático, incluida la protección contra `../`). `pnpm test` = 153 pasando. Imagen verificada: API, panel, sala, login y recarga de rutas.

## 2026-12-24 — Conexiones a proveedores de IA (OpenRouter, NVIDIA, ChatGPT, Claude, Gemini, Meta)
- **Pegar la clave en la pantalla:** Agentes IA → Conexiones. Cada proveedor tiene campo de clave oculto, modelo, "Probar conexión", "Usar este proveedor" y "Quitar".
- **Seguridad:** la clave se cifra en el servidor (AES-256-GCM, `AI_KEYS_SECRET` de 32 caracteres o más en el `.env`), se guarda en `store_ai_providers` (migración `0003_ai_providers`, reversible) y nunca vuelve a mostrarse; solo los últimos 4 caracteres. Los endpoints de cada proveedor son fijos y https.
- **Permisos:** admin o dueño conectan, prueban, activan y quitan; viewer solo ve la lista; operator genera.
- **Activo único por tienda:** activar uno desactiva el anterior en una transacción.
- **Agentes:** políticas y agente de ventas usan el proveedor activo; si falla, plantilla con aviso. Informes y teleprompter siguen siendo plantilla.
- **Cambio respecto a la entrega anterior:** se quitó la configuración con `AI_API_KEY` y `AI_MODEL` del `.env`. Ahora la clave se pega en la pantalla.
- **Pruebas:** `pnpm test` = 144 pruebas (39 de conexiones contra base de datos real, 19 de plantillas, y el resto de módulos). Navegador: pestaña Conexiones verificada sin secreto. `pnpm run build` sin errores.
- **Pendiente:** configurar `AI_KEYS_SECRET` en el `.env` del dueño; probar con claves reales; cuota por tienda; chat con compradores (Módulo 7).

## 2026-12-24 — Agentes IA: políticas, agente de ventas para Lety, análisis de informes y teleprompter
- **Asistente de políticas** (Configuración → Políticas): genera los 7 textos con los datos reales de la tienda (nombre, NIT, envíos, pagos) y las decisiones del dueño (ciudad, días de cambio, garantía). Cada borrador se puede editar, copiar o usar; "Usar" guarda el texto en Políticas y se sincroniza con el servidor. Cada texto avisa que debe revisarse con un asesor legal.
- **Agente de ventas para Lety** (`/agentes`): arma el prompt del agente con alcance limitado a la venta (productos, precios, tallas, envíos, pagos, políticas y proceso de compra), lista de temas prohibidos, reglas anti-invención (no inventa stock, precio ni descuentos; solo habla de escasez si el inventario controlado lo respalda; no pide datos de tarjeta), biblioteca de 12 objeciones con respuestas basadas en los datos reales, y el guion del live.
- **Teleprompter:** el guion se parte en líneas de máximo 12 palabras con pausa después de cada pregunta. Hay controles de tamaño de letra y se puede optimizar un guion propio pegándolo.
- **Revisar informes:** analiza las cifras del periodo (Hoy, 7 días, 30 días) y devuelve hallazgos con evidencia y una acción, más ideas para el próximo live. Solo recibe números y nombres de producto, nunca datos de compradores.
- **Modelo de IA (opcional):** el servidor usa `AI_API_KEY` y `AI_MODEL` solo si están en su `.env`. Con ellos, las políticas y el prompt de ventas se mejoran con el modelo; si el modelo falla, se muestra la plantilla con un aviso. Sin ellos, todo funciona con plantillas. La clave nunca llega al navegador.
- **Pendiente:** no hay integración directa con Lety. El prompt se pega en la configuración del agente de Lety a mano; si Lety ofrece API, va en el Módulo 7.
- **Pruebas:** 25 pruebas de plantillas y endpoint (incluido el camino del modelo con un servicio simulado) y 25 comprobaciones en navegador real. `pnpm test` tiene 111 pruebas y `pnpm run build` pasa sin errores.

## 2026-12-24 — Inventario por talla en el formulario de producto
- **Antes:** al guardar, cada talla se creaba con 10 unidades fijas y al editar se perdían las cantidades reales.
- **Ahora:** el formulario de producto tiene la sección **Inventario** con las unidades de cada talla, el total, avisos de "Agotada" (0) y "Stock bajo" (1 a 3). Las tallas nuevas empiezan con 10 y se pueden cambiar. Al editar se cargan las unidades actuales.
- **Tarjeta del producto:** muestra el total de unidades, cada talla con su cantidad y "Agotado" o "Stock bajo" cuando corresponde.
- **Sala del comprador:** las tallas con 0 unidades aparecen deshabilitadas (ya existía; ahora se verificó en navegador). Cada compra aprobada descuenta sus unidades.
- **Pruebas:** 16 comprobaciones en navegador real (crear, editar, agotar y el estado guardado). `pnpm run build` sin errores.
- **Controlar inventario:** interruptor en el formulario. Apagado = producto sin límite: el formulario oculta las unidades, la tarjeta dice "sin límite", la sala no oculta tallas y no descuenta, y el Inicio no lo cuenta como agotado. Copiar un producto conserva la opción.
- **Pruebas:** 9 comprobaciones más en navegador real (interruptor, tarjeta y edición). Una prueba de analítica nueva (13 en total).

## 2026-12-24 — Inicio con datos reales y Módulo 3 del backend (Configuración en base de datos)
### Inicio (dashboard)
- **Antes:** ventas, embudo, productos, métodos de pago, fuentes y carritos abandonados eran cifras escritas a mano; solo "por despachar" y "pendientes" eran reales.
- **Ahora todo se calcula** de los pedidos y de los eventos de la sala pública (`app/src/data/analytics.ts`, 12 pruebas). Periodos Hoy / 7 días / 30 días, comparados con el periodo anterior.
- **Cubre:** atención ahora (pagos pendientes, pedidos por entregar, agotados, stock bajo, carritos abandonados, transmisión activa, tracking sin configurar), ventas, pedidos, ticket promedio, conversión, espectadores únicos, tasa de aprobación, descuentos, margen estimado (solo con costo cargado), embudo, ventas por transmisión, productos más vendidos, métodos de pago, fuentes UTM, cupones, estado de pedidos e inventario.
- **Sin datos no se inventa nada:** aparece `—` o un aviso que explica qué hacer. Si hay pedidos de demostración en el periodo, se avisa.
- **Eventos de la sala (`mi_tienda_events_v1`):** visita, clic en producto, carrito, checkout (con nombre y teléfono si llegó al paso de datos) y compra. Los pedidos guardan ahora hora exacta, fuente UTM (`?utm_source=...&utm_medium=...`) y cantidades. La fecha del pedido usa la hora local (antes usaba UTC y a las 7 p. m. ya marcaba el día siguiente).
- **Carritos abandonados reales** en `/pedidos` → Carritos abandonados (antes eran dos personas fijas). Cuenta a quien lleva más de 30 minutos sin comprar; con teléfono se abre WhatsApp. El Inicio los enlaza con `/pedidos?tab=carritos`.
- El Inicio se actualiza solo (otra pestaña, volver a la pestaña o cada minuto).
### Módulo 3 — Configuración en base de datos
- **Migración `0002_policy_types`:** la tabla de políticas ahora admite los 7 textos de la pantalla (antes 5). Reversible.
- **API:** `GET/PUT /api/store/settings` (lector lee, administrador guarda), `POST /api/store/domains/verify` (administrador), `POST /api/store/demo/reset` (solo dueño, solo tiendas demo, pide escribir RESTABLECER) y `GET /api/public/stores/:slug/settings` (sin sesión, sin NIT, razón social ni correo).
- **Validaciones:** correo, NIT, WhatsApp, redes (@usuario o https), IDs de GA4/Meta/TikTok/Clarity, dominio (formato, único entre tiendas), políticas conocidas, claves y tamaños de las preferencias. Guardar es transaccional y bloquea la fila: dos guardados a la vez no se mezclan.
- **Dominio propio:** se guarda normalizado (sin https ni mayúsculas) y `Verificar conexión DNS` consulta el CNAME de verdad. El destino lo define `CNAME_TARGET` en `.env`; sin él responde que falta configurarlo (ya no hay verificación simulada ni el destino inventado `live.mitienda.co`). Cambiar el dominio reinicia la verificación.
- **Panel:** al iniciar sesión baja la configuración del servidor; si el servidor está vacío, sube la que ya había en el navegador. Cada cambio se guarda solo 0,8 s después, por secciones (un correo mal escrito no impide guardar lo demás). Aviso visible: "Guardado en el servidor", "No se guardó: …", "Sin conexión…" o "Tu rol no permite guardar".
- **Sala pública:** antes de dibujarse baja la configuración publicada (pagos, envíos, políticas, tracking, WhatsApp); si el servidor tarda más de 2,5 s se muestra con lo local.
- **Restablecer demo:** en la tienda demo restablece también el servidor (solo el dueño); en una tienda real nunca toca la configuración.
- **Guía de inicio:** el paso 7 suma Dominio propio, Copia en el servidor y Visitas medidas en Inicio.
- **Pruebas:** 85 de servidor (analítica 12, base de datos 14, autenticación 34, configuración 25) y 60 comprobaciones en navegador real (Inicio 37, Configuración 23). `pnpm run build` sin errores.
- **Pendiente del Módulo 3:** subir logo, favicon y portada (`POST /api/store/assets` y almacenamiento); nombre y logo de la tienda siguen locales.

## 2026-12-24 — Auditoría de conectividad: ningún control decorativo
- **Revisión:** se auditó cada campo y botón (análisis estático + recorrido en navegador real). Resultado completo en `AUDITORIA_CONECTIVIDAD.md`.
- **CTA con enlace:** además de la promo y los banners, ahora el **pack** y el **producto** aceptan URL `https://`, y el **Promo QR** se muestra en la sala pública (minuto, duración, posición y cierre configurables; el QR lleva a una URL validada).
- **Configuración ahora conectada:** Pagos (métodos e instrucciones), flujo de compra (Bold / WhatsApp / Lety), Envíos (se suman al total), Políticas (el comprador las lee en un modal), Tracking (GA4, Meta, TikTok y Clarity solo cargan con un ID válido; no se envían compras de demostración) y los interruptores de En vivo (comentarios, banners, mensajes automáticos, cupón LIVE10, productos del evento).
- **Bloqueado a propósito:** credenciales de pago y la pestaña Integraciones. No se guardan claves en el navegador; los campos quedan desactivados con el módulo que los habilitará (13, 7 y 19).
- **Guía de inicio:** parte de la configuración real, guarda lo que se edita, copia los datos del evento a la transmisión, muestra cuenta, rol y pedidos reales, corrige el enlace del control (`/transmisiones/<id>`) y añade una lista de verificación final. Cada pestaña de Configuración se abre con `?tab=`.
- **Sala de control:** el campo del QR se valida y aparece el último pedido de prueba.
- **Pruebas:** 42 de 43 comprobaciones en navegador real (la restante es un defecto de la prueba; el comportamiento se verificó aparte), 48 pruebas de backend y `pnpm run build` sin errores.

## 2026-12-24 — Enlaces (URL) en los botones de la promo en vivo y de los banners
- **Promo en vivo (`Ver >`):** en `Configuración → En vivo` se puede definir el texto del botón y su enlace. Con `https://...` (o un dominio sin `https://`, que se completa solo) abre en otra pestaña; con `#carrito` abre el carrito; vacío mantiene el comportamiento anterior (elección de talla).
- **Banners (`Ver oferta`):** el enlace ya se pedía al crear el banner; ahora se valida y además se puede **editar el texto y el enlace del botón de un banner ya creado** (`Editar botón`) sin borrarlo. La lista muestra a dónde lleva cada banner.
- **Seguridad:** solo se aceptan enlaces `https://` y `#carrito`. Se rechazan `javascript:`, `data:`, `http://` y enlaces con usuario y contraseña. La sala pública vuelve a validar lo guardado, así que un dato dañado nunca se convierte en enlace.
- **Código:** `app/src/data/links.ts` (validación) y `CtaUrlField` (campo reutilizable con mensaje de error y vista de a dónde irá).
- **Pruebas:** 20 verificaciones en un navegador real sobre la sala y los formularios. `pnpm run build` sin errores.

## 2026-12-24 — Packs (Bundle) personalizables y carrito coherente
- **`/ofertas`:** al crear o editar un pack se pueden fijar el nombre que ve el comprador, el `%` de descuento, el **precio tachado** (por defecto la suma de los productos, con botón para volver a ella), la etiqueta del banner (el porcentaje se agrega solo), el texto del botón y su color, y los productos incluidos. El precio final se calcula con el tachado y el porcentaje. Incluye vista previa del banner. Un pack con menos de 2 productos se rechaza con mensaje.
- **Sala pública:** cada pack activo de `/ofertas` genera su banner en el carrusel (antes era un único pack fijo de 3 productos con `-15%`). El pack por defecto conserva sus valores: `Pack completo (3 productos)`, `$178.245` y `$209.700`. Apagar el interruptor de un pack lo quita de la sala.
- **Carrito:** el pack se compra a su precio real, sin sumar por error la camiseta ni la gorra. El `+` y los botones del pack ya no duplican productos. El contador del carrito se calcula con lo que realmente hay. Con el carrito vacío aparece un aviso y `Continuar` queda desactivado.
- **Pasos siguientes:** los pasos 2 y 3 muestran `Tu pedido`; la confirmación y `/pedidos` guardan todos los renglones. La lista de productos tiene un botón `Ver carrito (N)` para avanzar.
- **Código:** nuevo `app/src/data/offers.ts` (tipos, carga y cálculo de precios compartidos) y `PackBannerPreview`. El bundle viejo `Premium + Gorra` guardado en el navegador se migra solo al pack por defecto.
- **Pruebas:** 28 verificaciones en un navegador real (Edge sin ventana) sobre crear, editar, apagar y comprar packs, y sobre el `+`. `pnpm run build` sin errores.
- **Atajos locales:** `scripts/iniciar-liveshopping.ps1` y `scripts/detener-liveshopping.ps1` encienden o apagan base de datos, API y panel.

## 2026-12-23 — Módulo 2 del backend: autenticación, usuarios y permisos
- **Sesiones:** `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`. Cookie `HttpOnly` + `SameSite=Lax` (`Secure` y prefijo `__Host-` con HTTPS). En `sessions` solo se guarda el HMAC-SHA256 del token (firmado con `AUTH_SECRET`), nunca el token.
- **Contraseñas:** `scrypt` de Node (N=65536, r=8, p=1, sal única), mínimo 10 y máximo 128 caracteres. Mismo mensaje y tiempo de respuesta si el correo no existe.
- **Límite de intentos:** 5 fallos por cuenta e IP y 30 por IP cada 15 minutos (`429` con `Retry-After`). Está en memoria: se reinicia con el servidor.
- **Roles:** `owner > admin > operator > viewer`. Los permisos se leen de `store_members` en cada petición, así que quitar a alguien corta su acceso al instante. Rutas admin del prototipo protegidas: `GET /api/orders` (viewer) y `POST .../pin` (operator). Sin `AUTH_SECRET` válido todo responde `503` (falla cerrado).
- **Equipo:** `GET/POST /api/members` y `PATCH/DELETE /api/members/:userId`. El owner gestiona cualquier rol; el admin solo operator y viewer. Nadie cambia su propio rol ni se quita a sí mismo, y la tienda siempre conserva un dueño (bloqueo de filas contra carreras).
- **Seguridad extra:** validación de `Origin` en peticiones que modifican datos (CSRF), `Content-Type: application/json` obligatorio, límite de 64 KB, no se confía en `X-Forwarded-For`. Acciones registradas en `audit_logs` sin contraseñas.
- **Frontend:** pantalla `/login` (monocromática, accesible), guardia `RequireAuth` en todo el panel, botón `Cerrar sesión` y nombre del usuario en el encabezado. La sala pública `/v/:slug` sigue abierta y no consulta la sesión.
- **Dueño inicial:** `pnpm auth:create-owner` (pide correo, nombre y contraseña oculta; `--reset-password` restablece y cierra sesiones). La contraseña nunca se guarda en archivos.
- **Pruebas:** `pnpm test` (48 en total: 14 de base de datos y 34 de autenticación). Corrección: se reparó la codificación de acentos de `.env.example` que quedó dañada en el commit anterior.

## 2026-12-23 — Módulo 1 del backend: base de datos y arquitectura
- **Repositorio:** el trabajo continúa en `https://github.com/kmilo1978/LiveShopping-Kiro` (clon de `liveshopping` en `f81d031`). El original no se modifica.
- **PostgreSQL local:** `docker-compose.yml` con `postgres:16-alpine` en `127.0.0.1:5433` (el `5432` ya lo usa el PostgreSQL instalado en Windows).
- **Migraciones:** `app/server/db/migrate.mjs` (`up`, `down [n]`, `status`) con bloqueo contra ejecuciones simultáneas, transacción por migración, tabla `migrations_meta` y checksum que rechaza editar migraciones ya aplicadas.
- **Esquema `0001_base`:** `stores`, `store_settings`, `store_domains`, `store_policies`, `users`, `store_members`, `sessions`, `audit_logs`, con restricciones, índices y `updated_at` automático. Reversible con `0001_base.down.sql`.
- **Seed demo:** `pnpm db:seed` crea `Essentials Store` (`is_demo = true`), sin duplicar ni pisar ediciones; se niega a tratar como demo una tienda real con el mismo slug.
- **API:** `GET /api/health` ahora responde `200` solo si la base responde; si no, `503` sin exponer detalles. El puerto del API sale de `API_PORT`.
- **Configuración:** `app/server/config.mjs` valida `.env` con `zod`. Se agregaron `pg` y `zod`. `.env.example` incluye `POSTGRES_*`, `DATABASE_URL` y `DATABASE_SSL`.
- **Pruebas:** `pnpm test:db` (14 pruebas, base temporal que se borra sola). `pnpm run build` sin errores.
- **Reglas:** `AGENTS.md` ahora indica que los commits y pushes van solo a `LiveShopping-Kiro`.

## 2026-12-23 — Pulido final de Bundles, Banners, Composio y Sala pública
- **`c1a2399`** — `Carrito`: mostrar y sumar productos reales agregados con **`+`** desde `Lista de productos` (con botón quitar `×`).
- **`b6c2059`** — `docs`: actualizado estado al commit `7e9fa08`.
- **`7e9fa08`** — `Sala pública`: texto y cursor blanco forzado en barra **`Añade un comentario...`**.
- **`7d45aa5`** — `docs`: guardado estado final con mockup móvil limpio y botón `+` multi-producto.
- **`2f011ee`** — `Mockup móvil`: abrir checkout como hoja inferior **dentro del marco del teléfono**.
- **`50b3f54`** — `Mockup móvil`: ocultar columna izquierda QR y burbuja flotante WhatsApp para vista limpia de celular.
- **`1b717b4` / `98ba211`** — `Mockup móvil`: ocultar botón ampliar (`⤢`), `pt-9` bajo isla superior y sin salto de línea en `Lista de productos` y contador.
- **`ee3e87d`** — `Sala pública`: selector **`Escritorio` / `Móvil (mockup)`** con marco tipo iPhone 100% funcional.
- **`485979f`** — `Lista de productos`: botón **`+`** para sumar varios productos sin salir al carrito.
- **`80e1792`** — `docs`: actualización de continuidad previa.
- **`74f1583`** — `Checkout Paso 3`: agregado **`Bold Sandbox (Prueba)`** y cuadrícula `2×2` sin recortes para escenarios de pago.
- **`752bc3e`** — `chore`: asegurado `.env` en `.gitignore` (llaves de prueba de Bold guardadas solo en local).
- **`0566466`** — `Configuración → Pagos`: selector **`Flujo de cierre de pedido`** (Bold, WhatsApp o Lety.ai IA).
- **`3d12b38`** — `Pagos`: endpoint `POST /api/payments/bold/simulate` (Bold Sandbox) y variables en `.env.example`.
- **`c8cd37a` / `0ebe31c`** — `Sala pública`: reproductor `<video>` real en bucle (`/videos/demo-live.mp4`) conectado al botón de **Sonido**, con `preload="auto"`.
- **`3e9899d`** — `docs`: cierre actualizado con `Guía de inicio`.
- **`fffd9a0`** — `Navegación`: acceso permanente **`Guía de inicio`** (`/onboarding`) arriba de `Configuración` y en menú móvil `Más`.
- **`7d9c1b5`** — `docs`: actualización de continuidad con Asistente de Onboarding de 7 pasos y Simulador en vivo.
- **`853d259`** — `Onboarding`: validación obligatoria por paso (tienda, pagos, envíos, evento, productos y compra de prueba).
- **`8d7449c`** — `Onboarding`: simulador en vivo fiel a la sala real (likes, corazón interactivo, iconos topbar, `PROMO 2:50`, chat, barra de comentario y lista de productos).
- **`e717c26`** — `Onboarding`: simulación con prenda propia subida, logo, fondo de tarjeta, color y texto del CTA.
- **`2eb5b8a`** — `Onboarding`: agregado **Simulador en vivo** interactivo a la derecha del asistente.
- **`567f842`** — `Onboarding`: asistente guiado de **7 pasos** (`/onboarding`, modos `Demo guiado` / `Configuración real`) con QR real y tarjeta **`Completa la configuración de tu tienda`** en `/inicio`.
- **`d34d716`** — `docs`: cierre intermedio de cambios del día.
- **`d58f668`** — `Sala pública`: estado visual activo y aviso toast en botones de **Comentarios** y **Sonido**.
- **`8e77259`** — `Configuración → Banners` y `Sala pública`: personalizar color, letra, texto y estilo (`Cuadrado / Redondeado / Píldora`) del botón **CTA** de las tarjetas de producto.
- **`b15278c`** — `Configuración → IA y MCP`: nuevo **Conector a Composio** (`API Key`, `Entity ID`, toolkits) y `COMPOSIO_API_KEY` en `.env.example`.
- **`4b4f5ef`** — `Configuración → Banners` y `Sala pública`: personalizar **fondo y letras** de las tarjetas de producto del carrusel con botón **`Restablecer por defecto`**.
- **`c630f22` / `d1bfe24` / `3155a82` / `0a3c1f4`** — `Sala pública` y `Checkout Paso 1`: quitar botón redundante de Bundle, dejar texto **`Agregar`** en Order bump y mantener burbuja de WhatsApp en esquina inferior derecha.
- **`e16814f` / `97fabcc` / `41f40ca`** — `Sala pública`: marco de pantalla completa ajustado a **`max-w-[min(560px,68vh)]`** con `object-cover object-top` alineado con controles.
- **`e9652ac`** — `Ofertas`: creador completo de **Bundles** (múltiples productos, `% de descuento`, precio anterior tachado e insignia `-X%`).

## 2026-12-22 — Cierre de frontend demo y preparación de backend
- **`f150778`** — `Configuración → Banners`: simulador en vivo del **Pop-up Promo QR** con QR real, colores, imagen JPG/PNG y botón `×`.
- **`b1ce53a`** — `fix(Configuración)`: agregados imports faltantes `useEffect` y `Upload` en `AdminSimplePages.tsx`.
- **`520fc47`** — `Configuración → Banners`: generador de QR real con vista previa y descarga PNG en **Pop-up Promo QR**.
- **`79e77fa`** — `Configuración → Banners`: subida de imagen JPG o PNG en **Pop-up Promo QR**.
- **`80e39f2`** — `Configuración → Banners`: selectores de color de fondo, letras y QR en **Pop-up Promo QR**.
- **`cb373ac`** — `Configuración`: switch de **Comentarios en la sala pública** movido a la pestaña **En vivo**.
- **`734bdc8`** — `Configuración → Banners`: controles del **Pop-up Promo QR** (switch, tiempo, posición y cerrable `×`).
- **`2b5874f`** — `Ofertas`: subida de imagen opcional con vista previa en **`+ Nueva oferta`**.
- **`f91eaa0`** — `docs`: cierre de sesión previo con estado de pantalla completa nativa.
- **`077cbee` / `84384cb`** — `Sala pública`: barra superior, comentarios y banner centrados dentro de los márgenes del video (`max-w-[520px]`) en pantalla completa.
- **`4a87421`** — `Sala pública`: `object-contain` en pantalla completa para que el video vertical no se desborde ni recorte.
- **`d1a57e5`** — `Sala pública`: pantalla completa nativa del navegador (`requestFullscreen`) con salida por `Esc`.
- **`4f32e0a`** — `Sala pública`: botón ampliar pantalla (`⤢`) movido junto a `Compartir` y visible solo en escritorio.
- **`fbe050b`** — `Sala pública`: eliminado contador duplicado de espectadores para mostrar completo el nombre de la tienda.
- **`e2b0a6e`** — `Sala pública`: botón cerrar (`×`) en la esquina superior derecha de la píldora **`PROMO EN VIVO`**.
- **`17b3af9`** — `Promo QR`: personalización completa de fondo, texto, etiqueta, porcentaje, imagen propia/producto, texto QR y color del QR.
- **`3fbbb15`** — `Promo QR`: generador de código QR **real y escaneable** en local (`qrcode`) con descarga PNG.
- **`8967aa6`** — `Línea de tiempo comercial`: botón eliminar (`×`) por evento, contador y diseño responsive.
- **`2a2bc72`** — `UX Sala de control`: monitor panorámico `16:9` amplio con teleprompter legible y controles ordenados debajo.
- **`cfc7317`** — `Teleprompter`: controles rápidos (`Leer/Parar`, `A−/A+`, `−Vel/+Vel`) y vista en **pantalla grande**.
- **`94ea4a8`** — `Sala de control`: pop-up **Promo QR** con switch ON/OFF, producto y vista previa sobre el video.
- **`417ea37`** — `Sala de control`: **Teleprompter** sobre video tipo OneStream Live con switch, formato `B/I/U/S` y scroll.
- **`08ae878`** — `docs`: registro de referencia visual de Teleprompter tipo OneStream Live.
- **`3ebfa53`** — `docs`: cierre de sesión frontend y plan maestro de backend (20 módulos + continuidad).
- **`93b73b5`** — `i18n`: cambio real de idioma (`Español`, `English`, `Português`) en navegación y Configuración (`app/src/data/i18n.ts`).
- **`03bf02c`** — `Configuración`: nueva pestaña **Dominio** con subdominio gratuito, dominio propio y tabla DNS `CNAME`.
- **`ceb67e5`** — `Configuración`: ancho ampliado para mostrar las pestañas completas sin recortarse.
- **`6f0148e`** — `Lista de productos`: alineación uniforme del Pack 3 prendas (`56×56` y botón `Elegir`).
- **`086ea0e`** — `App`: favicon SVG limpio monocromático.
- **`0924245`** — `Configuración`: selector de idioma (`es / en / pt`).
- **`9613ad1`** — `UX`: componente reusable `Switch` ON/OFF aplicado en Configuración y Ofertas.
- **`46d1591`** — `Checkout Paso 4`: botón `Copiar` junto a la referencia del pedido.
- **`8639f2e`** — `Pedidos`: buscador por nombre, celular o referencia junto al calendario de rangos.
- **`78b897b`** — `Ofertas`: selector de tipo, duplicar oferta y vista previa realista en carrito.
- **`1bb3428`** — `Productos`: duplicar producto, tipos y estados opcionales.
- **`f0e5f4c`** — `Asistente y Sala de control`: `Guardar borrador` desde cualquier paso y panel compacto de 3 áreas.
- **`4d21364`** — `Transmisiones`: 7 estados, pestaña `Borradores`, filtro por tipo, ventas demo y menú de 3 puntos con QR.
- **`7d1dcdf`** — `Sala pública`: alternar corazón `Me gusta` entre rojo y normal al hacer clic.
- **`1a2596a`** — `Navegación`: enlace dinámico a sala activa y estado activo en menú móvil `Más`.
- **`b0753d1` / `746f1ee` / `830f035`** — Coherencia de KPIs en `/inicio`, 4 escenarios de pago, `Informes` CSV y `DateRangePicker` de rangos.
- **`9d50b0b`** — Corrección global CSS para botones blancos sobre fondo oscuro (`button.text-white, a.text-white`).

## Decisiones aprobadas que no deben cambiarse
1. Mantener estética monocromática (`#F6F6F6`, `#FFFFFF`, `#141414`, `Inter`).
2. `• LIVE` / `En vivo` siempre rojo (`#DC2626`).
3. `Configuración` únicamente abajo a la izquierda en escritorio y dentro de `Más` en móvil.
4. No reconstruir el frontend; conectar progresivamente al backend real.
5. Mantener modo demo (`Essentials Store`) aislado de producción.
6. **Referencia de Teleprompter (tipo OneStream Live):** switch ON/OFF visible solo para el presentador, franja semitransparente oscura sobre el video del estudio, flechas laterales marcando la línea activa, degradado superior/inferior y editor de guion con formato básico (`B`, `I`, `U`, `S`).
