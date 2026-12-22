# Diseño Final · Mi tienda — Live Shopping

Documento compilado del sistema de diseño, pantallas y lógica implementada en `C:\Users\Usuario\Documents\Live Shoping DEMO\app`.

## 1. Principios e identidad visual
- **Estilo:** Minimalista monocromático de alto contraste, inspirado en la claridad administrativa de Shopify Admin.
- **Paleta:**
  - Lienzo `#F6F6F6`
  - Superficies `#FFFFFF`
  - Texto y acción principal `#141414`
  - Texto secundario `#565656`
  - Selección `#EBEBEB`
  - Divisores y bordes `1 px` `#E3E3E3`
- **Tipografía:** `Inter`, precios y contadores en `tabular-nums`, sin mayúsculas sostenidas innecesarias.
- **Idioma y formato:** Español de Colombia (`es-CO`), moneda COP (`$69.900`, `$99.900`, `$39.900`), zona `America/Bogota`.

## 2. Arquitectura de dos mundos separados
1. **Panel del vendedor (privado):** `/inicio`, `/transmisiones`, `/transmisiones/nueva`, `/transmisiones/:id`, `/productos`, `/pedidos`, `/configuracion`.
   - Escritorio: barra lateral fija de `224 px` + cabecera de `60 px`.
   - Móvil: cabecera con botón hamburguesa (drawer) + barra inferior fija de 4 accesos.
2. **Sala pública del comprador (sin menús administrativos):** `/v/:slug` (ejemplo `/v/coleccion-esenciales`).
   - Móvil: video vertical a pantalla completa con comentarios flotantes y hojas inferiores.
   - Escritorio: lienzo claro `#F6F6F6`, video centrado `440 × 780 px` y panel lateral blanco `420 px` que se abre **únicamente** al escoger un producto o el carrito (con botón `×` para cerrar).

## 3. Pantallas y funciones implementadas

### Panel del vendedor
- **Inicio (`/inicio`):** selector `Hoy / 7 días / 30 días`, 6 KPIs (Ventas, Pedidos aprobados, Conversión, Ticket promedio, Visualizaciones, Tiempo promedio visto), gráfica de barras, embudo de conversión, Top productos, Métodos de pago (+ tasa de upsell/bundle) y Top fuentes UTM.
- **Transmisiones (`/transmisiones`):** pestañas `Todas`, `Programadas`, `En vivo`, `Finalizadas`, tabla responsive y acción principal `+ Nueva transmisión`.
- **Nueva transmisión (`/transmisiones/nueva`):** asistente de 4 pasos (**Video → Productos → Chat inteligente → Revisar**) con subida real de video MP4, detección de duración, validación de solapamientos de intervalos, mensajes programados (máx. 240 caracteres) y copia de enlace público.
- **Control de emisión (`/transmisiones/:id`):** monitor + lista de productos para destacar/retirar + **Teleprompter interno** (switch, subir `.txt`/`.md`, `A−`/`A+`, invisible para compradores).
- **Productos (`/productos`):** crear, editar y eliminar productos con **categoría** (`Hombre`, `Mujer`, `Niño`, `Niña`, `Unisex`), **tallas** y **colores** personalizables.
- **Pedidos (`/pedidos`):** filtros por estado de pago, tabla responsive y detalle lateral con artículos, contacto, cupón, total y acción «Marcar como entregado».
- **Configuración (`/configuracion`):**
  - Personalizar tienda (logo, nombre, dirección y mensaje de retiro).
  - Personalizar en vivo (texto del botón de compra, minutos de reserva, mensaje de bienvenida, switches de comentarios, reserva y **contador de oferta en vivo**).
  - Banners programables (texto/imagen, ancho, alto, minuto y duración).
  - Analítica (Meta Pixel, TikTok Pixel, GA4, Mapa de calor Clarity/Hotjar).
  - Generador UTM + Código QR + Compartir por WhatsApp.
  - Importación de base de datos de productos e inventario vía **CSV** (`sku,nombre,categoria,precio,stock`).
  - Gestión de cupones de descuento.

### Sala pública del comprador (`/v/coleccion-esenciales`)
- **Píldora superior izquierda:** logo circular + nombre + contador de `Me gusta` + insignia `• LIVE`.
- **Arriba derecha:** contador de espectadores, botón de comentarios, sonido y carrito.
- **Comentarios flotantes tipo TikTok:** avatares circulares (rostros en demo), insignias `Tienda` / `IA`, campo de comentario en vivo y **botón de corazón con animación flotante**.
- **Contador flotante de oferta en vivo:** personalizable desde Configuración, con botón `Ver >`.
- **B2 · Ficha de producto:** foto grande, etiqueta `Promo en live`, selector de **Color**, **Talla** (con agotadas tachadas) y **Cantidad**, más nota de política de datos.
- **Checkout de 4 pasos:**
  1. **Tu carrito:** reserva con contador, cantidad, mejora a Premium, upsell/Bundle (`Premium + Gorra · $119.900`), cupón plegado (`LIVE10`, `FIJO5000`, `VENCIDO`, `BIENVENIDO10`).
  2. **Tus datos:** compra sin cuenta, validación obligatoria, casilla «Recoger en tienda · Gratis» y dirección completa (**Departamento, Ciudad, Dirección, Apartamento/Casa, Barrio, Indicaciones de llegada**).
  3. **Método de pago:** Tarjeta (`•••• 4242`), Transferencia, Llave (`DEMO-TIENDA` con copiar) y Crédito Addi (ejemplo en 3 cuotas).
  4. **Resultado:** logo de tienda, mensaje de agradecimiento, **resumen detallado de compra** y oferta posterior a compra.
- **UX adicional:** avisos `toast` discretos, cierre de hojas con clic fuera o tecla `Escape`, y animación suave respetando `prefers-reduced-motion`.
