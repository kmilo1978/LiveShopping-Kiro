# Segunda auditoría integral + Benchmark GoJiraf Academy (referencia)

- **Fecha:** 22 de diciembre de 2026
- **Commit auditado:** `301f9f827a779cf41add12c2f1668574bbb9c4d4`
- **Valoración general frontend auditada:** 8,5/10 (meta de refinamiento: 9,5/10)

## Prioridades P0 (cierre obligatorio de frontend antes de backend)
1. **Navegación inferior móvil (`AdminLayout.tsx`):** pasar de 5 ítems en `grid-cols-4` (que corta *Pedidos*) a 4 ítems (`Inicio`, `Transmisiones`, `Pedidos`, `Más`).
2. **Sala pública (`BuyerRoomPage.tsx`):**
   - Contraste automático en botones CTA (`getContrastTextColor`) para colores claros y oscuros.
   - Carrusel claro por producto (sin mezclar fotos de otros productos cuando el seleccionado tiene galería propia) y etiqueta/indicador claro de qué producto está seleccionado.
   - Video de muestra reproducible localmente (sin depender solo de imagen fija) y chat con buen contraste.
   - QR local sin depender de servidor externo cuando falle.
3. **Checkout 4 pasos:**
   - Cambiar título `4. Resultado` → `4. Confirmación del pedido`.
   - Selector de escenarios de prueba en Paso 3 (`Aprobado`, `Pendiente`, `Rechazado`, `Vencido`), sin descontar stock ni sumar ventas si es rechazado/pendiente/vencido.
   - No prometer envío/retiro gratis antes de elegir la modalidad.
4. **Inicio (`/inicio`):** unificar dataset demo para que KPIs, gráfica y embudo concuerden (no mostrar 19 pedidos vs 79 compras a la vez).
5. **Pedidos (`/pedidos`):** pestañas `Pedidos`, `Carritos abandonados` e `Informes` (botón `Generar informe` + `Programar envío automático` simulado, filtros de fechas y exportación CSV real).
6. **Sala de control (`/transmisiones/:id`):** compactar vista escritorio para que controles esenciales y producto destacado quepan sin >2.200 px de scroll.
7. **Ofertas (`/ofertas`):** botón `Nueva oferta` reutilizable, además de editar las 4 predeterminadas.

## Candidatos P1 (después de aprobar P0)
- Demo guiado de 6 etapas **«Tu primera venta»**.
- **Clips comprables** (reutilizando reproductor + carrito + pedido).
- **Página pública de video commerce** (plantilla fija).
- **Asistente operativo administrativo** (borradores deterministas locales).
- **Modo de integración embebida** (preview + código de muestra).

## P2 (posponer)
- Coanfitrión, múltiples moderadores, sesiones privadas 1:1 y monetización SaaS.
