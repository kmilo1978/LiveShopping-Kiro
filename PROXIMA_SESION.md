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
- Frontend demo auditado, pulido y subido en `main` (`f150778` + commit de cierre final).
- Incluye **Teleprompter** estilo OneStream Live en monitor `16:9` con pantalla grande, **Pop-up Promo QR** real (`qrcode`) totalmente personalizable (colores, imagen JPG/PNG, tiempo, lugar, `×` y **simulador en vivo** en `Configuración → Banners`), **switch de comentarios** en `Configuración → En vivo`, **subida de imagen en `+ Nueva oferta`**, **Línea de tiempo** con borrar `×` y responsive, **pantalla completa nativa** centrada en los márgenes del video, y botón **`×`** en `PROMO EN VIVO`.
- Build `pnpm run build` verificado en `app/` sin errores.

## 4. Próxima tarea exacta (inicio de Backend)
Iniciar el **Módulo 1 — Base de datos y arquitectura** de `PLAN_MAESTRO_BACKEND.md`:
1. Confirmar con el usuario si prefiere **Supabase PostgreSQL** o **PostgreSQL local / Docker**.
2. Crear archivo `.env` local (a partir de `.env.example`, nunca subirlo a GitHub).
3. Escribir la primera migración SQL con las tablas base (`stores`, `users`, `store_members`, `sessions`, `audit_logs`, `store_settings`, `store_domains`, `store_policies`).
4. Crear el seed idempotente para la tienda demo `Essentials Store` (`is_demo = true`).
5. Exponer `GET /api/health` verificando conexión a la base de datos.
6. Avanzar al **Módulo 2 — Autenticación, usuarios y permisos** solo cuando el Módulo 1 pase sus criterios de aceptación.
