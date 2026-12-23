# PROXIMA_SESION.md — Instrucciones Exactas para Retomar

## 1. Lectura inicial obligatoria
1. `AGENTS.md`
2. `ESTADO_ACTUAL.md`
3. `PLAN_MAESTRO_BACKEND.md`
4. `PROXIMA_SESION.md`

## 2. Verificación rápida al iniciar
```powershell
Set-Location "C:\Users\Usuario\Documents\LiveShopping-Kiro"
git status
git log --oneline -n 10
git remote -v   # origin debe ser https://github.com/kmilo1978/LiveShopping-Kiro.git
Set-Location app
pnpm db:up      # levanta PostgreSQL (Docker Desktop debe estar abierto)
pnpm db:status  # debe mostrar 0001_base como aplicada
```
Si es una instalación nueva: copiar `.env.example` a `.env`, poner una clave real en `POSTGRES_PASSWORD` (la misma dentro de `DATABASE_URL`), luego `pnpm install`, `pnpm db:up`, `pnpm db:migrate` y `pnpm db:seed`.

## 3. Último estado completado
- **Frontend demo** completo y auditado (carrito multi-producto, mockup móvil, Bold Sandbox simulado, onboarding, bundles, teleprompter, promo QR, etc.), todavía sobre `localStorage`.
- **Módulo 1 — Base de datos y arquitectura: COMPLETADO.**
  - PostgreSQL 16 en Docker (`127.0.0.1:5433`), migración `0001_base` reversible, seed idempotente de `Essentials Store` (`is_demo = true`).
  - `GET /api/health` responde `200` con la base arriba y `503` si cae (verificado).
  - `pnpm test:db`: 14 pruebas aprobadas. `pnpm run build`: sin errores.
- El repositorio de trabajo es **`LiveShopping-Kiro`**. El original `liveshopping` no se toca.

## 4. Próxima tarea exacta: Módulo 2 — Autenticación, usuarios y permisos
Según `PLAN_MAESTRO_BACKEND.md`:
1. Hash de contraseñas (`scrypt` de Node, sin dependencias nuevas, o `argon2`) y sesiones con cookie `HttpOnly` + `SameSite=Lax`. Guardar solo el hash del token en `sessions`.
2. Endpoints `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me` y CRUD `/api/members`, con roles `owner`, `admin`, `operator`, `viewer`.
3. Límite de intentos en el login y registro en `audit_logs`.
4. Proteger todas las rutas administrativas (sin sesión `401`, rol insuficiente `403`). Rutas públicas de la sala y del checkout siguen abiertas.
5. Pantalla de inicio de sesión en el frontend y usuario inicial del dueño creado por script (nunca con contraseña escrita en el repositorio). Variables `AUTH_SECRET` y `SESSION_TTL_HOURS` ya están en `.env.example`.
6. Preguntar al usuario antes de empezar: correo y nombre del dueño inicial.
7. Avanzar al **Módulo 3** solo cuando el Módulo 2 pase sus criterios de aceptación.

## 5. Notas útiles
- El PostgreSQL instalado en Windows ocupa el puerto `5432`; el de este proyecto usa `5433`.
- El prototipo `app/server/index.mjs` sigue sirviendo el API y SSE en `3001`; se irá reemplazando módulo a módulo.
- Antes de cada commit: `pnpm run build` y `pnpm test:db` dentro de `app/`. No subir `.env` ni `app/tsconfig.tsbuildinfo`.
