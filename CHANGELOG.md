# CHANGELOG.md — Historial de Cambios y Decisiones

## 2026-12-22 — Cierre de frontend demo y preparación de backend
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
