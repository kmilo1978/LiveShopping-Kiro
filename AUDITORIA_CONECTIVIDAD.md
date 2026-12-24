# AUDITORIA_CONECTIVIDAD.md — Qué está conectado y qué espera al backend

Fecha: 2026-12-24. Regla: ningún control puede ser decorativo. Cada uno está **Conectado** (hace algo real y verificable),
**Bloqueado** (visible pero desactivado, con aviso y número de módulo) o no existe.

## 1. Botones con CTA y su enlace (URL)
| Elemento | Dónde se configura | Qué admite | Estado |
| --- | --- | --- | --- |
| Pastilla de promo `Ver >` | Configuración → En vivo | Texto + URL `https://`, `#carrito` o vacío | Conectado |
| Banner `Ver oferta` | Transmisiones → Banners / Configuración → Banners | Texto + URL, editable después de crear | Conectado |
| Pack (Bundle) | `/ofertas` | Nombre, %, precio tachado, texto, color y URL del botón | Conectado |
| Botón del producto | Producto (campo `ctaUrl`) | URL `https://`; abre en otra pestaña | Conectado |
| Promo QR | Sala de control + Configuración | El QR lleva a una URL `https://` validada; se muestra en la sala pública con minuto, duración, posición y cierre configurables | Conectado |
| Pago con Lety | Configuración → Pagos / flujo de compra | URL `https://` de Lety (se agrega `ref` del pedido) | Conectado |

Reglas de URL (`app/src/data/links.ts`): solo `https://` (un dominio sin esquema se completa solo) y `#carrito`. Se rechazan `javascript:`, `data:`, `http:`, usuario:clave@ y espacios. La sala pública vuelve a validar lo guardado.

## 2. Configuración
| Pestaña | Conectado | Bloqueado (módulo) |
| --- | --- | --- |
| General | Nombre, WhatsApp, idioma | Guardado en BD (Módulo 3) |
| En vivo | Comentarios, banners, mensajes automáticos, cupón LIVE10, texto y URL de la promo, productos del evento | — |
| Banners | Crear, editar botón y URL, activar/ocultar, eliminar | — |
| Pagos | Qué métodos se ofrecen y sus instrucciones; flujo de compra (Bold / WhatsApp / Lety) | Credenciales de Bold/Nequi/etc. (Módulo 13): campos retirados, nunca se guardan claves en el navegador |
| Envíos | Cobertura, costo base, envío gratis desde, tiempo, retiro, transportadoras, entrega digital; se suman al total del comprador | Cálculo por ciudad/peso (Módulo 11) |
| Dominio | Alta del dominio | Verificación DNS real (Módulo 3): hoy es simulada |
| Políticas | Textos de envíos, devoluciones, privacidad y términos; los ve el comprador en un modal y en enlaces | — |
| Tracking | GA4, Meta Pixel, TikTok Pixel, Clarity: se cargan **solo** con un ID válido; eventos `add_to_cart` y `begin_checkout`. Las compras de demostración no se envían | Eventos de compra reales (Módulo 13) |
| Integraciones | — | Campos desactivados con aviso: IA / Lety / MCP / Shopify / MercadoLibre / Composio (Módulos 7 y 19) |
| Avanzada | Restablecer datos de demostración | — |

Enlace directo a una pestaña: `/configuracion?tab=<general|live|banners|pagos|envios|dominio|politicas|tracking|integraciones|avanzada>`.

## 3. Sala del comprador
- Paso 1 productos, "+" y packs → carrito real (`includeMain`, `extraCartItems`).
- Paso 2 datos y envío (el costo de envío entra al total pagadero).
- Paso 3 pago: **Bold** llama a `POST /api/payments/bold/simulate` (sin cobro real), **WhatsApp** abre `wa.me` con el resumen, **Lety** abre su URL.
- El pedido guarda `paymentMethod` y `shippingCOP`.

## 4. Pendientes que siguen simulados
| Qué | Módulo |
| --- | --- |
| Persistir Configuración, productos y transmisiones en BD | 3 y 4 |
| Línea de tiempo y eventos de la sala de control en tiempo real | 6 |
| Reserva de stock | 11 |
| Cobro real y webhooks de pago | 13 |
| Integraciones externas, IA y MCP | 7 y 19 |

## 5. Guía de inicio (`/onboarding`)
Siempre arranca desde la configuración real (`realSnapshot`); cada edición se guarda en la configuración real (`syncToReal`) y los datos del evento se copian a la transmisión en los pasos 3 y 5. El paso 1 muestra la cuenta y el rol reales, el paso 6 los pedidos reales y los enlaces de la sala y del control, y el paso 7 una lista de verificación (`GuideChecklist`) calculada con datos reales.

## 6. Inicio y Configuración en servidor (actualización 2026-12-24)
| Elemento | Estado |
| --- | --- |
| Inicio: KPIs, gráfica de ventas, embudo, por transmisión, productos, pagos, UTM, cupones, estado de pedidos, inventario, alertas | Conectado a pedidos y eventos reales (`analytics.ts`) |
| Inicio: margen estimado | Conectado; muestra `—` hasta que los productos tengan costo |
| Pedidos → Carritos abandonados | Conectado a eventos reales; antes eran datos fijos |
| Configuración: General, En vivo, Pagos, flujo de compra, Tracking, Políticas | Guardadas en PostgreSQL (`/api/store/settings`) |
| Configuración → Dominio: Verificar conexión DNS | Real; responde "falta CNAME_TARGET" mientras no esté definido |
| Configuración → Avanzada: Restaurar valores por defecto | Real en tienda demo (dueño); en tienda real no toca la configuración |
| Configuración: nombre y logo de la tienda | Local; pendiente de almacenamiento (Módulo 3) |
