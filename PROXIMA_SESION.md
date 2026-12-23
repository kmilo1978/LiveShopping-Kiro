# PROXIMA_SESION.md — Instrucciones Exactas para Retomar

## 1. Lectura inicial obligatoria
1. `AGENTS.md`
2. `ESTADO_ACTUAL.md`
3. `PLAN_MAESTRO_BACKEND.md`
4. `PROXIMA_SESION.md`

## 2. Verificación rápida al iniciar
```powershell
Set-Location "C:\Users\Usuario\Documents\Live Shoping DEMO"
git status
git log --oneline -n 10
```

## 3. Último estado completado
- Frontend demo auditado, pulido y subido en `main` (`d58f668` + commit de actualización documental).
- Incluye **Bundles** con `%` y precio tachado en Ofertas, **personalización completa de banners de producto y CTA** (`Cuadrado/Redondeado/Píldora`), **Conector a Composio** en `Configuración → IA y MCP`, **Teleprompter `16:9`**, **Pop-up Promo QR** real con simulador en vivo, **pantalla completa** ajustada a `max-w-[min(560px,68vh)]` y **feedback visual + toast** en botones de Comentarios y Sonido.
- Build `pnpm run build` verificado en `app/` sin errores.

## 4. Próxima tarea exacta (inicio de Backend)
Iniciar el **Módulo 1 — Base de datos y arquitectura** de `PLAN_MAESTRO_BACKEND.md`:
1. Confirmar con el usuario si prefiere **Supabase PostgreSQL** o **PostgreSQL local / Docker**.
2. Crear archivo `.env` local (a partir de `.env.example`, nunca subirlo a GitHub).
3. Escribir la primera migración SQL con las tablas base (`stores`, `users`, `store_members`, `sessions`, `audit_logs`, `store_settings`, `store_domains`, `store_policies`).
4. Crear el seed idempotente para la tienda demo `Essentials Store` (`is_demo = true`).
5. Exponer `GET /api/health` verificando conexión a la base de datos.
6. Avanzar al **Módulo 2 — Autenticación, usuarios y permisos** solo cuando el Módulo 1 pase sus criterios de aceptación.
