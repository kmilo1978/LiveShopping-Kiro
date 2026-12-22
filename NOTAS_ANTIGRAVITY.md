# Constancia de cierre de fase · Live Shopping («Mi tienda»)

## Validación y cierre del Frontend
- **Fecha:** 2026-12-22
- **Repositorio:** https://github.com/kmilo1978/liveshopping
- **Rama:** `main`
- **Commit de frontend verificado:** `301f9f8`
- **Commit de documentación actualizada:** `904ed5c`
- **Build de producción:** `tsc -b && vite build` aprobado sin errores (`dist/assets/index-Bitgztv6.js`, `465.00 kB`).
- **Estado de servidores locales:**
  - Frontend (Vite): `http://localhost:5180`
  - API base preparada: `http://localhost:3001`

### Decisiones clave registradas
1. **Separación de mundos:** panel administrativo (`/inicio`, `/transmisiones`, `/productos`, `/ofertas`, `/pedidos`, `/configuracion`) totalmente separado de la sala pública (`/v/:slug`).
2. **Escritorio en 3 columnas:** marca + código QR (`Míralo en tu celular`) a la izquierda (`xl:`), video vertical activo en el centro y panel dinámico de checkout a la derecha sin tapar la transmisión.
3. **Móvil adaptable (360–430 px):** pantalla completa sin franjas laterales, cabecera compacta, banner en zona baja segura y hoja inferior de compra.
4. **Identidad y conversión:** logo monocromático de demo, indicador `• LIVE` siempre en rojo (`#DC2626`), contraste explícito en todos los botones CTA, `Agregar carrusel (X/5)`, ofertas y pedidos conectados localmente, simulación realista de chat + respuestas IA + corazones flotantes curvos, banners **texto/PNG + CTA con enlace + cerrable**, `Promo en vivo` programable por minuto/segundo, y confirmación con logo, NIT, contacto, horario, redes sociales y botón **Compartir**.
5. **Transparencia del modo demo:** los datos actuales se persisten en `localStorage` del navegador (sin cobros, pagos ni base de datos real todavía).

### Pendientes para iniciar la fase de Backend
- Elegir motor de base de datos (**PostgreSQL / Supabase** o **SQLite local** inicial).
- Ejecutar los 9 bloques documentados en `docs/PLAN_BACKEND.md`, reemplazando las 8 claves de `localStorage` mapeadas en `docs/ESTADO.md`.
- Conectar almacenamiento real de archivos (imágenes, PNG y videos MP4), autenticación, Wompi Sandbox, SSE en vivo, agentes IA (OpenRouter + Lety.ai) y MCP propio.
