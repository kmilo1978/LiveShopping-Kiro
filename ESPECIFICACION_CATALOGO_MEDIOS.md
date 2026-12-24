# Especificación: catálogo y medios (imágenes, videos y enlaces)

Estado: **confirmado en los límites de video.** Pendiente la decisión de almacenamiento.

---

## 1. Producto

| Campo | Obligatorio | Regla |
|---|---|---|
| Nombre | Sí | Texto. |
| Código SKU | Sí | Único por tienda. |
| Precio (COP) | Sí | Mayor o igual a 0. |
| Descripción | Sí | Texto corto. |
| Categoría | No | Texto. |
| Tipo | No | Físico, digital, servicio o curso. |
| Costo | No | Solo visible para admin y dueño. |
| Controlar inventario | No | Sí o no. |
| Colores | Si aplica | Hasta 6 colores. Nombre libre. |
| Tallas | Si aplica | Hasta 10 tallas por color. |
| Cantidad | Si controla inventario | Por combinación de color y talla. Máximo 60 combinaciones por producto. |
| Foto principal | Sí | Ver sección 2. |
| Fotos extra | No | Hasta 4 más (máximo 5 en total). |
| Video | No | Subir archivo o pegar enlace (ver sección 3). |

**Colores:** cada color tiene cantidad, pero no foto propia. Usa la foto principal.

**Peso y medidas de la prenda:** no se piden.

---

## 2. Fotos

| Uso | Formato | Medida recomendada | Mínimo | Peso guardado | Peso al subir |
|---|---|---|---|---|---|
| Logo | PNG, WebP o JPG | 512 × 512 px | 200 × 200 px | 150 KB | 2 MB |
| Favicon | PNG | 512 × 512 px | 512 × 512 px | 50 KB | 1 MB |
| Portada de la tienda | JPG o WebP | 1600 × 500 px | 1200 × 375 px | 300 KB | 4 MB |
| Foto de producto | JPG, PNG o WebP | 1000 × 1000 px | 600 × 600 px | 250 KB | 5 MB |
| Banner de pack | JPG o WebP | 1200 × 600 px | 800 × 400 px | 300 KB | 4 MB |
| Banner de transmisión | JPG o WebP | 1200 × 400 px | 800 × 267 px | 300 KB | 4 MB |

**Reglas para todas las fotos:**
- Se revisa el contenido real del archivo, no solo la extensión.
- Si la foto es más grande de lo recomendado, se reduce y se convierte a WebP.
- Se borran datos ocultos como la ubicación GPS.
- No se aceptan SVG en fotos de producto ni en logo.

---

## 3. Video

| Uso | Formato | Duración máxima | Peso al subir | Peso guardado | Resolución recomendada |
|---|---|---|---|---|---|
| Video de producto | MP4 o WebM | 30 segundos | 50 MB | 20 MB | 1080 × 1920 px (vertical) |
| Video de transmisión | MP4 o WebM | 2 minutos | 50 MB | 20 MB | 1080 × 1920 px (vertical) |

**Reglas:**
- Se revisa el contenido real del archivo.
- Si pesa más de 20 MB guardado, se comprime. Para eso se necesita FFmpeg dentro de la imagen de Docker.
- Se rechaza cualquier video que supere la duración o el peso al subir, con un mensaje en español.

**Enlace de video (alternativa):**
- Se acepta un enlace https (YouTube, Vimeo u otro).
- No se guarda el archivo; solo se muestra el video desde esa plataforma.

---

## 4. Pendiente de decisión

**Dónde se guardan las fotos y los videos:**
- **Opción A:** en tu PC, dentro de Docker. Gratis y simple. Los videos ocupan mucho espacio.
- **Opción B:** Supabase local que ya corre en tu PC (`supabase-storage`). Mismo equipo, con un servicio pensado para archivos.
- **Opción C:** servicio en la nube (Cloudflare R2 o Supabase en la nube). Tiene costo mensual pequeño y permite que otras personas vean la tienda.

Hasta que se decida, no se suben archivos a la tienda.

---

## 5. Decisión: inventario por color y talla

Cada combinación de color y talla tiene su propia cantidad. Motivo, pensando en la compra desde el celular:

- El comprador elige primero el color y después la talla. Si no ve la disponibilidad de esa talla, puede comprar algo agotado.
- Las tallas se muestran como botones de al menos 44 px. Una talla agotada aparece tachada y no se puede tocar.
- Con 3 o menos unidades aparece "Quedan N" junto a la talla.
- El máximo de 60 combinaciones (6 colores × 10 tallas) cabe en una lista vertical sin desplazamiento horizontal.

Cantidad solo por color se descarta porque permite vender tallas que no existen.