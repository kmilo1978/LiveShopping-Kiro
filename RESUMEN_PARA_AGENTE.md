# Resumen para el siguiente agente: LiveShopping («Mi tienda»)

Actualizado: 2026-12-24. Lee primero `AGENTS.md`, `ESTADO_ACTUAL.md`, `PLAN_MAESTRO_BACKEND.md` y `PROXIMA_SESION.md`.

## Reglas que no se rompen
- No subir `.env`, claves ni contraseñas. No escribirlas en el chat ni en documentos.
- No hacer commit ni push directo a `main`. Cada cambio en su rama y en Pull Request. El dueño aprueba el merge.
- Antes de commitear: `pnpm test` y `pnpm run build` dentro de `app/`. Restaurar `app/tsconfig.tsbuildinfo` con `git checkout` si el build lo cambia.
- Agregar solo los archivos del cambio (nada de `git add -A`).
- No dejar variables de prueba (`$env:NOMBRE`) en la sesión de PowerShell: tienen prioridad sobre el `.env`. Si ya se usaron, `Remove-Item Env:NOMBRE`.
- En PowerShell no existe `grep` ni `&&`. Usar `Select-String` y `;`.
- Al cambiar a `main` local, Git puede borrar archivos de módulos que `main` local no tiene. Actualizar `main` sin cambiar de rama: `git fetch origin main:main`.

## Repositorio

| Rama | Contenido | Estado |
|---|---|---|
| `main` | Módulos 1 a 4, Docker, red de Supabase, pop-up de medidas, documentos de Lety | Actualizada en GitHub |
| `feat/modulo-3-medios` | Logo, favicon y portada: backend, pantalla de Configuración, conversión con sharp, documentación | Subida. Pendiente de Pull Request |

Pull Request a revisar: https://github.com/kmilo1978/LiveShopping-Kiro/pull/new/feat/modulo-3-medios

## Lo que funciona (comprobado)
- Aplicación en `http://localhost:47915`. `/api/health` responde `ok`.
- Base de datos PostgreSQL sana. Migraciones hasta `0004_products`.
- Pruebas: `pnpm test` = 202 pasando. Compilación correcta.
- Supabase local: bucket `liveshopping` público. Subida, lectura pública y borrado verificados.
- Configuración → Tienda: subir logo (sale en WebP), favicon (PNG) y portada (WebP). Probado en el navegador. Un SVG disfrazado de PNG se rechaza con mensaje claro.
- Pop-up "Medidas" en foto principal, fotos extra del producto y banner de transmisión.

## Variables y dónde viven

| Variable | Dónde | Notas |
|---|---|---|
| `POSTGRES_PASSWORD`, `DATABASE_URL`, `AUTH_SECRET` | `LiveShopping-Kiro\.env` | Ya configuradas. |
| `SUPABASE_SERVICE_KEY` | `LiveShopping-Kiro\.env` | Clave `service_role` válida. **No mostrar ni pegar en el chat.** |
| `SUPABASE_URL`, `SUPABASE_BUCKET`, `SUPABASE_PUBLIC_URL` | `docker-compose.yml` | Sin secretos. |
| `JWT_SECRET`, `ANON_KEY`, `SERVICE_ROLE_KEY` | `C:\Users\Usuario\Projects\supabase\.env` | Fuente de verdad de Supabase local. |

Panel de Supabase local: `http://localhost:8700` (autenticación básica). Credenciales en `Projects\supabase\.env`. No pedirlas por el chat.

**Diagnóstico ya resuelto:** si el almacenamiento responde `signature verification failed`, las claves no coinciden con el `JWT_SECRET` actual. Regenerar las claves con ese mismo secreto y reiniciar la instalación de Supabase.

**Pruebas de navegador:** la cookie de sesión es `__Host-ls_session` con `Secure`. PowerShell no la reenvía por `http`. Usar Puppeteer con Edge, que sí funciona en `localhost`.

## Lo que falta, en orden
1. **Merge del Pull Request** de `feat/modulo-3-medios` (lo aprueba el dueño).
2. **Sala del comprador:** mostrar logo y portada desde la configuración pública (`branding.logoUrl`, `branding.coverUrl`).
3. **Configuración:** cargar las URLs guardadas al entrar (hoy usa solo el navegador). "Quitar" debe borrar la URL en el servidor.
4. **Catálogo:** migración para colores (hasta 6 por producto) y cantidad por color y talla (máximo 60 combinaciones). Ver `ESPECIFICACION_CATALOGO_MEDIOS.md`, sección 5.
5. **Fotos y videos del producto** en Supabase con las reglas de medios. Videos: MP4 o WebM, 30 s producto, 2 min transmisión, 50 MB al subir, 20 MB guardado. FFmpeg para comprimir.
6. **Pop-up de medidas** en la foto de color y en el banner de pack, cuando existan esos campos.
7. **Exportar la ficha de Lety** solo cuando todos los datos obligatorios estén completos.
8. **Lety con Composio (Módulo 7):** falta decidir la aplicación de destino.
9. **Dueño:** cambiar la contraseña de Supabase y revisar la de la base; revocar la clave de Composio que se escribió en el chat.

## Decisiones del dueño (no cambiar sin preguntar)
- Almacenamiento de fotos y videos: Supabase local (después se evalúa la nube).
- Puerto fijo: `http://localhost:47915`.
- Inventario de catálogo por color y talla (decidido por la compra desde el celular).
- Colores personalizados, máximo 6 por producto. Sin peso ni medidas de la prenda.
- Límites de video: 50 MB al subir, 20 MB guardado, 30 s producto, 2 min transmisión.
- Logo, favicon y portada: límites de `ESPECIFICACION_CATALOGO_MEDIOS.md`.

## Incidentes ya corregidos
- Git pidió confirmar el borrado de `app/server/products` al cambiar a `main` local. Se restauró desde el historial.
- Un comando de depuración mostró claves en pantalla. Las claves de Supabase se reemplazaron.
- `DATABASE_URL` en `.env` tenía otra contraseña que `POSTGRES_PASSWORD`. Corregido.
