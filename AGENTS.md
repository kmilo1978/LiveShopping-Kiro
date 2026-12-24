# AGENTS.md — Instrucciones Permanentes para Agentes Desarrolladores

> Este archivo contiene las reglas permanentes del repositorio **LiveShopping («Mi tienda»)**. Todo agente debe leerlo antes de modificar código.

## 1. Protocolo obligatorio al iniciar cada sesión
1. Leer en este orden:
   - `AGENTS.md`
   - `ESTADO_ACTUAL.md`
   - `PLAN_MAESTRO_BACKEND.md`
   - `PROXIMA_SESION.md`
2. Verificar el estado del repositorio con `git status` y `git log --oneline -n 10`.
3. Identificar el último módulo completado y continuar exactamente desde la siguiente tarea pendiente.
4. No repetir trabajo ya terminado ni revertir decisiones aprobadas.

## 2. Reglas de desarrollo
- **No reconstruir el frontend desde cero.** Reutilizar `app/src/` y reemplazar progresivamente los datos simulados (`localStorage` / mocks) por API y base de datos reales.
- **Respetar el diseño aprobado:** monocromático (`#F6F6F6`, `#FFFFFF`, `#141414`, `#565656`, `#EBEBEB`, `#E3E3E3`, tipografía `Inter`, `tabular-nums`). El único acento fijo de color es **`• LIVE` / `En vivo`** en rojo `#DC2626` y los corazones de reacción.
- **Una sola ubicación para Configuración:** abajo a la izquierda en el menú lateral de escritorio, y dentro de `Más` en móvil.
- **Botones blancos sobre fondo oscuro:** mantener la regla global en `app/src/index.css` (`button.text-white, a.text-white { color: #FFFFFF !important; }`).
- **No declarar una funcionalidad como terminada solo porque existe su interfaz.** Debe estar conectada al backend, validada y probada.
- **Sin botones decorativos ni acciones vacías.**
- **Todo elemento con CTA debe permitir configurar su URL** (solo `https://` o `#carrito`, validada con `app/src/data/links.ts`). Un campo que no hace nada se deja desactivado con el aviso del módulo que lo habilitará.
- **Guía de inicio al día:** cada vez que se agregue o cambie una función visible, actualizar la Guía paso a paso (`/onboarding`) con los nombres reales de la interfaz y datos reales, y registrar el control en `AUDITORIA_CONECTIVIDAD.md`.
- **Modo demo aislado:** mantener el modo demo (`Essentials Store`) completamente separado de producción (sin cobros reales, sin mensajería real a contactos ficticios y sin contaminar métricas reales).
- **Seguridad:** nunca subir credenciales reales, claves API ni archivos `.env` al repositorio. Usar `.env.example`.

## 3. Puertos locales exclusivos
- **Frontend (Vite + React 19):** `http://localhost:5180` (exclusivo; no usar `5173`).
- **API + SSE actual (prototipo):** `http://localhost:3001` (`node app/server/index.mjs`).
- **Referencia Stitch:** `http://localhost:4173`.
- **PostgreSQL local (Docker, solo `127.0.0.1`):** puerto `5433`. El `5432` lo ocupa el PostgreSQL 16 instalado en Windows; no usarlo ni modificarlo.

## 4. Calidad, commits y documentación
- Ejecutar `pnpm run build` dentro de `app/` antes de confirmar cambios.
- Registrar cada cambio con un commit descriptivo en la rama `main` de `https://github.com/kmilo1978/LiveShopping-Kiro` y hacer `git push`.
- **Nunca** hacer commit ni push al repositorio original `https://github.com/kmilo1978/liveshopping` (queda solo como referencia). Antes de cada `git push`, verificar con `git remote -v` que `origin` apunta a `LiveShopping-Kiro`.
- Actualizar `ESTADO_ACTUAL.md`, `CHECKLIST_FUNCIONAL.md` y `CHANGELOG.md` después de completar cada módulo.
- Comunicarse con el usuario en **español claro, sencillo y sin jerga técnica innecesaria**.
