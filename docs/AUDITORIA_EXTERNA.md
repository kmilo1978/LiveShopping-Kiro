# Auditoría externa — LiveShopping (guardada como hoja de ruta)

- **Repositorio:** https://github.com/kmilo1978/liveshopping
- **Commit auditado:** `92e8e0d`
- **Estado:** Revisada y clasificada en Frontend (inmediato) vs Backend (Etapa 1).

## 1. Cambios de Frontend recomendados (sin tocar backend)
- **Menú principal ampliado:** botón permanente `Nueva transmisión`, `Inicio`, `Transmisiones`, `Productos`, `Ofertas y cupones`, `Pedidos`, `Clientes`, `Analítica`, `Configuración`.
- **Configuración organizada en subsecciones (pestañas locales):** General, Apariencia, Transmisiones, IA, Pagos, Checkout, Envíos, Integraciones y MCP, Seguimiento, Usuarios y seguridad, Avanzada.
- **CSV dentro de Productos:** mover importación CSV desde Configuración a `/productos`, preservar stock `0` (no convertirlo en `10`).
- **Sala móvil más limpia (360 / 390 / 430 px):** evitar que chat/temporizadores tapen el producto principal y garantizar que `QR` y avatares tengan fallback local si falla la red.

## 2. Hallazgos de Backend (Etapa 1 — P0)
- **F01:** Reproducción de `<video>` real sincronizada en lugar de imagen estática.
- **F02–F03:** Persistencia real (PostgreSQL / Supabase) compartida entre dispositivos para emisiones, productos y pedidos.
- **F04:** Autenticación y autorización por roles en rutas administrativas.
- **F05–F07:** Idempotencia, reservas transaccionales, fuente única de verdad para precios/cupones y cálculo de ingresos solo con pagos aprobados.
- **F08:** Variantes e inventario por combinación de talla/color.
- **F11–F14:** Expiración de reservas en servidor, identificadores únicos y separación real de pagos (Wompi / sandbox) vs demo.
