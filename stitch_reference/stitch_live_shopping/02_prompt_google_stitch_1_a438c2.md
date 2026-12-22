# Prompt para Google Stitch · Live Shopping en blanco y negro

**Cómo usarlo.** Pega desde «Encargo» hasta el final en un proyecto nuevo de [Google Stitch](https://stitch.withgoogle.com/). Si prefieres avanzar por grupos, pega primero el encargo, las reglas comunes y el bloque A. Añade B, C y D en el mismo proyecto, manteniendo el diseño elegido. El texto de continuidad al final sirve para corregir una pantalla sin rediseñar las demás.

## Encargo

Diseña una aplicación web adaptable de venta en video para una tienda de ropa colombiana. Quiero ver el producto funcionando en pantallas de alta fidelidad, con textos reales en español. Crea dos recorridos conectados con un solo lenguaje visual. El comerciante programa una emisión y el comprador ve una prenda, elige su talla y paga desde el celular.

Usa la claridad de Shopify Admin como referencia de jerarquía, navegación y formularios. Crea una identidad propia, completamente monocromática, sin reproducir logotipos ni plantillas de Shopify. La tienda se llama «Mi tienda» hasta que el usuario cambie el nombre. Entrega vistas de aplicación, sin portada comercial, marcos de dispositivos, presentaciones de marca o collage de pantallas.

La primera entrega debe mostrar dos pantallas separadas que definan el resto del diseño.

1. A1 — Transmisiones en escritorio, 1440 × 960.
2. B1 — Sala de compra en móvil, 390 × 844.

Después continúa con las demás vistas en este mismo proyecto. Mantén nombres, tamaños, estructura y componentes entre iteraciones. Si solo puedes crear una vista por vez, respeta el orden A1, B1, A2, A3, B2, B3, B4, C y D.

## Reglas comunes de diseño

- Lienzo del panel #F6F6F6, superficies #FFFFFF, acciones y texto principal #141414, texto secundario #565656, divisores #E3E3E3, selección #EBEBEB. El foco utiliza un contorno negro de 2 px con separación blanca. En el video usa controles blancos sobre fondo negro translúcido con contraste suficiente. Ningún color de acento. Fotografía editorial de prendas en escala de grises para la demo. Conserva el color original de los videos comerciales reales.
- Usa Inter o una sans serif equivalente. Título de página 26/32 semibold, subtítulo 18/24 semibold, texto 14/20 en escritorio y 16/24 en formularios móviles, metadatos 13/18. Precios con cifras tabulares. Evita mayúsculas sostenidas y tipografía ultrafina.
- Escala de espacios de 4, 8, 12, 16, 24 y 32 px. Botones de radio 8 px, contenedores de 12 px y paneles inferiores de 20 px solo en esquinas superiores. Bordes de 1 px. Sombra tenue solo en capas flotantes. Iconos lineales coherentes de 18–20 px acompañados por texto cuando la acción no sea obvia.
- Una acción negra dominante por contexto. Secundarias con borde o enlace. Usa texto e icono para cada estado, sin depender de colores. «En vivo» con ondas, «Programada» con reloj, «Finalizada» con verificación, «Error» con triángulo y explicación. Controles táctiles de al menos 44 × 44 px. Muestra foco visible, selección, espera y errores junto al campo.
- En escritorio, barra lateral de 224 px, cabecera de 60 px y contenido de hasta 1120 px, centrado con márgenes de 32 px. En el panel móvil, navegación inferior de cuatro accesos y cabecera compacta. La sala del comprador nunca muestra menús administrativos.
- Las únicas secciones del vendedor son Inicio, Transmisiones, Productos y Pedidos. «Configuración» se abre desde el perfil. Sin barras de herramientas permanentes, gráficas decorativas, múltiples tarjetas de métricas, etiquetas técnicas, terminales, burbujas flotantes de chatbot, transcripciones permanentes, efectos, avatares o probador virtual.
- Mantén todas las acciones importantes visibles sin depender de pasar el ratón. No uses menús de tres puntos para ocultar «Comprar» o «Programar». Los diálogos devuelven el foco al control que los abrió. Admite movimiento reducido.

## Contenido común y coherencia

Emisión «Colección Esenciales». Hoy, 7:00 p. m., hora de Colombia. Grabación de 01:30. Ruta pública /v/coleccion-esenciales. Usa los mismos productos y fotos en todas las vistas. Precios en COP con punto de miles.

| Intervalo | Producto y foto | Precio | Variantes |
|---|---|---:|---|
| 00:00–00:30 | Camiseta Básica, algodón blanco | $69.900 | S, M, L, XL |
| 00:30–01:00 | Camiseta Premium, algodón negro | $99.900 | S, M, L, XL agotada |
| 01:00–01:30 | Gorra Negra, visera curva | $39.900 | Única |

Las fotos del catálogo llevan fondo gris suave y encuadre consistente. En el video muestra a una persona adulta presentando la misma prenda en un estudio luminoso y sobrio. Las capturas de distintos estados corresponden a momentos diferentes del recorrido. No muestres dos estados incompatibles a la vez.

## Bloque A · Panel del vendedor

### A1 · Transmisiones · /transmisiones

Marca Transmisiones como sección activa. Arriba, título a la izquierda y botón negro «Nueva transmisión» con signo más a la derecha. Debajo, pestañas Todas, Programadas, En vivo y Finalizadas. Presenta una sola tabla blanca con encabezados legibles y filas de 72 px. Cada fila tiene miniatura, título, modalidad, fecha, estado y acción. Primera fila «Colección Esenciales», Pregrabada, Hoy 7:00 p. m., Programada, «Ver detalles». Segunda «Accesorios de temporada», Directo, Ayer 6:00 p. m., Finalizada, «Ver pedidos». Tercera «Nuevos básicos», Pregrabada, Sin fecha, Borrador, «Continuar». Sin gráficas. En móvil transforma las filas en una lista compacta sin desplazamiento horizontal.

### A2 · Nueva transmisión · /transmisiones/nueva

Usa un solo asistente de cuatro pasos con indicador fino, botón «Atrás» y acción principal fija en el pie. Mantén los datos al volver. Crea cuatro estados distintos. Conserva el orden Video → Productos → Chat inteligente → Revisar.

1. «Video». Campo de título, selector «Directo» o «Pregrabada». Al elegir Pregrabada, área para subir MP4 y después miniatura, nombre, duración y «Cambiar video». Al elegir Directo muestra vista previa, indicación «Conecta OBS» y estado «Esperando señal». Las credenciales solo se consultan en Configuración.
2. «Productos». Video vertical a la izquierda y lista ordenada a la derecha. Muestra los tres intervalos de ejemplo con miniaturas, campos Desde y Hasta y acción «Usar tiempo actual». Señala el intervalo activo con borde oscuro y texto «Ahora». Incluye variante de error «Este intervalo se cruza con el anterior». En directo sustituye tiempos por el orden de productos y su acción «Destacar».
3. «Chat inteligente». Usa el diseño A2.3 descrito debajo. Siempre ofrece «Continuar sin chat».
4. «Revisar». Resumen de modalidad, fecha, hora, duración, tres productos y enlace de la sala. Resume el chat con «3 aprobados · 0 pendientes» o «Chat desactivado». Si quedan borradores indica que solo se publicarán los aprobados. Añade «Editar chat». Para grabación presenta «Programar emisión». Para directo, «Iniciar directo» solo con señal. Confirma con «Emisión programada» y «Copiar enlace». Muestra «Pregrabada» de forma inequívoca.

#### A2.3 · Chat inteligente, dentro de Nueva transmisión

Esta vista es el tercer paso de A2. Conserva los cuatro ítems del menú general. Dibuja un estado principal y variantes separadas. Evita desplegar todos los ajustes al mismo tiempo.

**Estado principal.** Encabezado «Chat inteligente» con interruptor Activar. Descripción «Prepara mensajes para cada momento del video». Selector segmentado Manual, Automático e Híbrido. Híbrido seleccionado. Muestra un resumen «Moda femenina · Colombia · Tono cercano» y enlace «Editar». Acción negra «Generar mensajes con IA». Acciones secundarias «Escribir mensaje» e «Importar CSV». Si el proveedor no está disponible, ofrece «Usar plantillas locales». La programación manual permanece operativa.

**Configuración.** Panel lateral en escritorio y hoja inferior en móvil con nicho editable, país, tono, objetivo, duración tomada del video, cantidad, separación fija o variable, mínimo y máximo, productos e importación opcional de transcripción VTT o SRT. Para la demo de 90 s usa 3 mensajes con mínimo de 10 s. Muestra un aviso si no caben. Separa el interruptor «Responder preguntas con IA» del guion programado. Empieza apagado.

**Guion.** Coloca a la izquierda un reproductor pequeño con «Usar tiempo actual». A la derecha, tabla editable con Tiempo, Mensaje, Producto y Estado. En 390 px sustituye las columnas por filas apiladas editables. Usa esta secuencia manual de ejemplo

| Tiempo | Mensaje | Producto |
|---|---|---|
| 00:05 | ¡Bienvenidos! ¿Qué prenda quieren ver de cerca? | General |
| 00:35 | Elige tu talla en la ficha de la Camiseta Premium. | CAM-02 |
| 01:05 | Toca Comprar para agregar la gorra al carrito. | GOR-01 |

Al editar abre hora, tipo, producto, texto y contador de 240 caracteres. Distingue «Manual» y «Generado por IA». Muestra estados Borrador, Aprobado y Omitido con texto e icono. Permite bloquear los escritos a mano, seleccionar filas, regenerar selección y aprobar en bloque. En esta variante la acción principal es «Aprobar 3 mensajes». Incluye un estado de error «La camiseta ya no aparece en ese momento» y acceso a corregir la hora.

**Importar CSV.** Vista previa con columnas tiempo, tipo, sku y texto. Muestra filas válidas, repetidas y errores con número de fila. Distingue cancelar de importar. Todo lo importado inicia en borrador.

**Simulación privada.** Crea una vista separada, accesible solo para el vendedor desde «Ensayar conversación». Mantén una franja negra con «Solo vista previa · Nadie más ve esta conversación» y controles de pausa, avance y velocidad. Ejemplo en el segundo 40 para Camiseta Premium

- Visitante de prueba 1 — «¿La tienes en XL?»
- Asistente de la tienda · IA — «La XL está agotada. Puedes revisar S, M y L en la ficha».
- Visitante de prueba 2 — «¿Cuánto vale la Premium?»
- Asistente de la tienda · IA — «La Camiseta Premium cuesta $99.900».

Permite cambiar el nicho y ensayar dudas de talla, precio, disponibilidad o compra. Ofrece «Guardar como pregunta frecuente» para crear un borrador editorial sin identidad. Los perfiles de prueba nunca aparecen en la sala pública. Sin botón de publicar la simulación.

### A3 · Control de emisión · /transmisiones/:id

En dos columnas, video y tiempo transcurrido a la izquierda, productos a la derecha. En directo, una sola fila declara «Destacado» y ofrece «Retirar». Otras filas permiten «Destacar». En grabación, el reloj selecciona la fila activa. Muestra «Finalizar emisión» como acción secundaria con confirmación. Si falla el destino de transmisión externo, usa el aviso «La tienda sigue disponible. No se pudo conectar el destino externo» con «Reintentar». Mantén la vista de compra limpia de avisos internos.

Añade un panel plegable «Chat» con pestañas Conversación y Guion. Muestra «Próximo mensaje en 12 s», «Pausar agente» o «Reanudar», «Enviar ahora» para el operador y moderación de comentarios reales. Distingue «Agente en pausa» de «Emisión detenida». Al pausar conserva el chat manual. Muestra en privado «Consulta de compra» y «Requiere respuesta del vendedor». No tapes el reproductor ni los controles de producto.

## Bloque B · Comprador móvil

### B1 · Sala · /v/coleccion-esenciales

El video vertical ocupa la pantalla. Protege rostro y prenda manteniendo libre el centro. Arriba a la izquierda coloca en dos líneas «Mi tienda» y «Emisión programada · Pregrabada». Arriba a la derecha, controles accesibles de sonido y bolsa con cantidad real. A los 00:12 se ve la camiseta blanca.

En la parte inferior, a 16 px de los lados y respetando el área segura, coloca una tarjeta blanca compacta. Una foto cuadrada de 56 px, nombre «Camiseta Básica», precio en negrita «$69.900» y botón negro «Comprar». El precio y el botón quedan visibles sin desplegar nada. A 360 px permite una segunda línea para el botón si hace falta. Evita reacciones, contadores ficticios, marcas de otras plataformas y texto superpuesto sobre la ropa.

Genera variantes para antes de iniciar, reproducción bloqueada con «Reproducir», directo con señal, reconexión, producto agotado y emisión finalizada con «Ver mi carrito». En la versión de escritorio usa video y panel lateral de compra, con el mismo contenido que el móvil.

#### B1.1 · Conversación pública opcional

Si el chat está activo, muestra un control discreto «Chat» al lado de sonido. En móvil abre una hoja que conserve el video, la tarjeta de producto y el acceso a Comprar. El teclado no debe cubrir el campo de texto. Al comprar, repliega la conversación y conserva el borrador. En escritorio ubica el chat en una pestaña junto a Productos. Si está desactivado, conserva B1 sin espacios vacíos.

Diferencia con etiquetas monocromáticas «Tienda», «Asistente de la tienda · IA» y «Pregunta frecuente». Muestra la hora real del mensaje, sin avatares ficticios. En una variante de ejemplo, una pregunta del propio usuario se identifica como «Tú». Añade estados «Aún no hay preguntas», «Reconectando» y «Tu consulta quedó para el vendedor». No despliegues mensajes de prueba, compras inventadas ni contadores falsos. Permite ocultar el chat para ver solo el video y la oferta.

### B2 · Elegir talla

Al pulsar «Comprar» abre una hoja inferior blanca de altura proporcional al contenido. Mantén visible la parte superior del video. Incluye foto, nombre, precio, selector S, M, L, XL, cantidad y botón «Agregar al carrito · $69.900». Selecciona M con fondo negro y texto blanco. En la variante Premium muestra XL tachada con etiqueta accesible «Agotada». Si cambia el producto en el video, conserva la selección de la hoja hasta cerrarla.

### B3 · Carrito y mejora opcional

En la hoja de carrito muestra una Básica M, cantidad 1. Bajo la línea del producto inserta una sola opción compacta «Cambia a Premium por $30.000 más» con «Cambiar» y «Seguir con Básica». Sin selección automática. El comprador puede continuar sin aceptar. El pie muestra «Pagar $69.900». Tras aceptar muestra una sola Premium M, «Deshacer» y «Pagar $99.900». Evita sumar las dos camisetas. Crea un estado adicional de Premium M más Gorra Negra con total de $139.800.

### B4 · Pedido y pago

Muestra resumen, contacto mínimo, retiro en tienda y dirección configurada. Indica «Recoges en tienda sin costo adicional». Usa «Continuar a Wompi» con el total visible. Deja el formulario bancario al proveedor. Genera vistas separadas de «Estamos verificando tu pago», «Pago confirmado · Pedido #1042», «Pago rechazado» con «Volver a intentar» y «Reserva vencida» con «Revisar disponibilidad». La vista de confirmación depende del estado validado por el servidor.

## Bloque C · Vistas restantes

- Inicio — cifra de ventas confirmadas, pedidos y siguiente emisión, con acceso a la tarea más relevante. En tienda nueva, «Programa tu primera emisión». Sin datos ficticios de actividad.
- Productos — lista con miniatura, nombre, precio, existencias y disponibilidad. Edición lateral de tallas, inventario y producto superior opcional.
- Pedidos — tabla con referencia, emisión, fecha, total, pago y retiro. Detalle lateral con artículos, estado, contacto protegido y acciones válidas.
- Configuración — perfil, dirección de retiro, pagos y conexión de video. Credenciales siempre ocultas por defecto. Separa prueba de producción con texto. Ninguna opción técnica invade la navegación principal.

## Bloque D · Entrega y comprobación

Organiza las pantallas por código A1–B4 y nombres del bloque C. Incluye variantes a 390 y 1440 px y comprueba el ajuste desde 360 px. Crea una hoja de estilos con colores, tipografía, espaciado, botones, campos, tabla, estados, tarjeta de compra, editor de mensajes, chat público, simulación privada, selector de talla y hoja inferior. Reutiliza las mismas piezas. Si la herramienta permite enlazar vistas, conecta estos recorridos.

- Vendedor — Transmisiones → Nueva transmisión → Video → Productos → Chat inteligente → Revisar → Programar → Copiar enlace.
- Guion — Generar mensajes con IA → Editar → Ensayar conversación → Volver al guion → Aprobar → Revisar. Incluye la alternativa «Continuar sin chat».
- Comprador — Sala → Comprar → Talla M → Agregar → Cambiar a Premium → Continuar a Wompi → Pendiente → Confirmado.
- Alternativa — Seguir con Básica → Pagar $69.900. Verifica que el rechazo de la mejora no bloquee la compra.

La interfaz representa estados de diseño. No simules que una integración de pago o transmisión está conectada. Si hay opción de exportar, conserva componentes, nombres de pantallas y variables. No alteres la estructura del producto para acomodar una plantilla.

## Texto de continuidad para cambios puntuales

Edita únicamente la pantalla indicada en mi siguiente mensaje. Conserva las demás, la paleta monocromática, el menú de cuatro elementos, los productos, los precios y el recorrido de compra. Reutiliza los componentes del proyecto. Antes de terminar comprueba que no se pierda la acción principal en móvil ni se duplique la navegación. Si el cambio requiere un estado nuevo, añade una variante sin reemplazar la vista aprobada.
