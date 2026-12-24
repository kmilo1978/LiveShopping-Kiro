# PROXIMA_SESION.md — Instrucciones Exactas para Retomar

## Retomar aquí (actualizado 2026-12-24)

Lee primero `RESUMEN_PARA_AGENTE.md`. Después sigue esta lista en orden.

1. **Merge del Pull Request `feat/modulo-3-medios`** (lo aprueba el dueño).
2. **Sala del comprador:** mostrar logo y portada desde la configuración pública (`branding.logoUrl`, `branding.coverUrl`).
3. **Configuración:** al entrar, cargar las URLs guardadas en el servidor (hoy solo usa datos del navegador). "Quitar" debe borrar la URL en el servidor.
4. **Catálogo (Módulo 4 completo):** migración nueva para colores (hasta 6 por producto) y cantidad por color y talla (máximo 60 combinaciones). Ver `ESPECIFICACION_CATALOGO_MEDIOS.md`, sección 5.
5. **Fotos y videos del producto:** subir a Supabase con las mismas reglas de medios. Videos: MP4 o WebM, 30 s producto, 2 min transmisión, 50 MB al subir, 20 MB guardado. FFmpeg para comprimir videos.
6. **Pop-up de medidas** en la foto de color y en el banner de pack, cuando existan esos campos.
7. **Exportar la ficha de Lety** solo cuando todos los datos obligatorios estén completos.
8. **Lety con Composio (Módulo 7):** falta decidir la aplicación de destino.
9. **Dueño:** cambiar la contraseña de Supabase y revisar la de la base; revocar la clave de Composio que se escribió en el chat.

**Antes de cualquier cambio:** `pnpm test` y `pnpm run build` dentro de `app/`. No subir `.env`. Cada cambio en su rama y Pull Request; nada directo a `main`.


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
pnpm test       # 153 pruebas (base de datos, autenticación, configuración, analítica e IA)
```
Si es una instalación nueva: copiar `.env.example` a `.env`, poner una clave en `POSTGRES_PASSWORD` (la misma dentro de `DATABASE_URL`) y un `AUTH_SECRET` aleatorio de 32+ caracteres; luego `pnpm install`, `pnpm db:up`, `pnpm db:migrate`, `pnpm db:seed` y `pnpm auth:create-owner`.

Arranque local: `pnpm api` (puerto `3001`) y `pnpm dev` (puerto `5180`) dentro de `app/`.

## 3. Último estado completado
- **Frontend demo** completo y auditado, todavía con sus datos en `localStorage`.
- **Módulo 1 — Base de datos y arquitectura: COMPLETADO.** PostgreSQL 16 en Docker (`127.0.0.1:5433`), migración `0001_base` reversible, seed idempotente de `Essentials Store`, `GET /api/health` con verificación de la base.
- **Módulo 2 — Autenticación, usuarios y permisos: IMPLEMENTADO Y PROBADO.**
  - Login/logout/`me` con cookie `HttpOnly` + `SameSite=Lax`, `scrypt`, límite de intentos, protección CSRF, roles y `/api/members`.
  - Pantalla `/login`, panel protegido y botón `Cerrar sesión`.
  - 34 pruebas automáticas y prueba real a través del proxy de Vite. `pnpm run build` sin errores.
- **Pendiente para dar el Módulo 2 por cerrado en la práctica:** crear el dueño real con `pnpm auth:create-owner` (correo, nombre y contraseña los pone el usuario) y confirmar el ingreso en el navegador.
- El repositorio de trabajo es **`LiveShopping-Kiro`**. El original `liveshopping` no se toca.

## 4. Próxima tarea exacta: Módulo 3 — Configuración y personalización de tiendas
Según `PLAN_MAESTRO_BACKEND.md`:
1. Persistir las 10 pestañas de `/configuracion` en `store_settings`, `store_domains` y `store_policies` (ya existen las tablas). Endpoints `GET/PUT /api/store/settings`, protegidos con `requireRole` (lectura `viewer`, escritura `admin`).
2. Subida de logo, favicon y portada (`POST /api/store/assets`) con validación de tipo y tamaño; almacenamiento local primero (`STORAGE_PROVIDER=local`).
3. Dominio propio: `POST /api/store/domains/verify` (verificación DNS `CNAME`).
4. `POST /api/store/demo/reset` con confirmación explícita, solo sobre la tienda `is_demo = true`.
5. Validaciones: colores hex, dominio único, idioma `es/en/pt`.
6. Reemplazar `localStorage` en la pestaña de Configuración por llamadas al API, sin rehacer el diseño. Al cerrar el módulo: recargar en otro navegador debe mantener logo, idioma, colores, políticas y dominio.
7. Aprovechar para sumar la pantalla de **Equipo** (usa `/api/members`) y el cambio de contraseña propio, que quedaron pendientes del Módulo 2.

## 5. Notas útiles
- El PostgreSQL instalado en Windows ocupa el puerto `5432`; el de este proyecto usa `5433`.
- El prototipo `app/server/index.mjs` sigue sirviendo el resto del API y SSE; se reemplaza módulo a módulo. Las rutas de administración nuevas deben pasar por `auth.requireRole(req, res, "<rol>")`.
- Antes de cada commit: `pnpm run build` y `pnpm test` dentro de `app/`. No subir `.env` ni `app/tsconfig.tsbuildinfo`.
- En scripts de PowerShell 5.1 evitar letras con acento dentro del propio comando (se dañan); usar `[regex]::Unescape` o editar con las herramientas de archivos.

## Pendiente tras la auditoría de conectividad (2026-12-24)
1. **Módulo 3:** guardar Configuración, productos y transmisiones en la base de datos; pantalla de equipo (`/api/members`) y cambio de contraseña.
2. Al añadir o cambiar cualquier función visible: actualizar la Guía de inicio (`/onboarding`) con los nombres reales de la interfaz y mantener sus CTA con campo de URL.
3. Los controles bloqueados (credenciales de pago, Integraciones) se activan en los Módulos 13, 7 y 19: quitar el aviso y el `disabled` solo cuando exista el backend.
4. Pendiente de ofrecer: enlace público a internet (requiere hosting o túnel).

## Pendiente tras Inicio y Módulo 3 (2026-12-24)
1. **Cerrar el Módulo 3:** `POST /api/store/assets` (logo, favicon, portada) con almacenamiento (`STORAGE_*` o carpeta local en desarrollo) y guardar nombre y logo de la tienda en `branding_json`.
2. **Módulo 4 (productos):** completado. Pendiente de otros módulos: fotos (Módulo 3) y reserva de stock al comprar (Módulo 11).
3. Definir `CNAME_TARGET` en `.env` cuando exista hosting; hasta entonces "Verificar conexión DNS" responde que falta configurarlo.
4. Al aplicar la migración en otra máquina: `pnpm db:migrate` (`0002_policy_types`). La primera vez que el dueño abre el panel, la configuración que ya tenía en su navegador se sube al servidor.
5. Pendiente de ofrecer: enlace público por internet (requiere hosting o túnel).

## Continuar la sección Agentes IA (actualizado 2026-12-24)
Estado: funciona con plantillas y con conexiones a proveedores. Falta probar con claves reales. Detalle en `ESTADO_ACTUAL.md` ("Estado de la sección Agentes IA") y reglas en `AGENTS.md` §5.

**Antes de empezar**
1. El dueño confirma que `.env` tiene `AI_KEYS_SECRET` con 32 caracteres o más. Sin él, "Guardar" queda desactivado (es lo esperado). El agente no lo escribe.
2. `cd app && pnpm db:status` debe mostrar `0003_ai_providers` aplicada. Si no: `pnpm db:migrate`.
3. `pnpm test` debe dar 153 pasando. `pnpm run build` sin errores.
4. Recargar el navegador (Ctrl+F5) si la pantalla de Agentes no muestra la pestaña Conexiones.

**Pendiente de decisión con el dueño (primero)**
- **"Enlace único para cargar":** falta saber qué se carga (catálogo, fotos, comprobantes u otro), quién lo carga (dueño, proveedor o comprador) y qué pasa después. No se empieza sin esa respuesta.

**Siguientes pasos de la sección, en orden**
1. **Probar con una clave real** (empezar por OpenRouter o Claude): Conexiones → Probar conexión → Usar este proveedor → generar una política. Anotar el nombre exacto del modelo que funcionó.
2. **Verificar los nombres de modelo por defecto** en `app/server/ai/providers.mjs` (`defaultModel`) y el endpoint de Meta (`baseUrl`), con la documentación oficial de cada proveedor.
3. **Cuota y costo por tienda:** contar `ai.generate` en `audit_logs` y limitar por día. Agregar prueba.
4. **Chat con compradores (Módulo 7):** reutilizar `callProvider` y el alcance de `salesAgentPackage`. Nunca enviar nombres, teléfonos ni correos al modelo. Responder solo sobre la compra.
5. **Lety:** si ofrece API o webhook, conectarlo en Módulo 7/19. Hasta entonces el prompt se pega a mano.
6. **Limpieza:** quitar de `.env.example` las líneas `OPENAI_API_KEY` y `AI_DEFAULT_MODEL` (no las usa el servidor). Confirmar con el dueño antes.

**No hacer**
- No guardar claves en `localStorage`, cookies ni en el repositorio.
- No aceptar URLs de proveedor escritas por el usuario.
- No enviar datos personales de compradores a ningún modelo.
- No escribir secretos en `.env`.

## Docker (actualizado 2026-12-24)
1. Para usar la aplicación sin abrir terminales: en Docker Desktop, proyecto `liveshopping-kiro`, pulsar Start en `liveshopping-kiro-app` y abrir `http://localhost:47915`. Si no existe, ejecutar `docker compose up -d app`.
2. Si el dueño cambia código, reconstruir con `docker compose build app` y luego `docker compose up -d --force-recreate app`.
3. Pendiente de ofrecer: acceso desde otros equipos o desde internet (requiere un host con dominio y HTTPS; ahí `APP_URL` pasa a ser ese dominio).
4. Pendiente de decisión: el enlace único para cargar (ver sección de Agentes IA).
