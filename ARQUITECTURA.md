# ARQUITECTURA.md — Tecnologías, Servicios y Estructura

## 1. Stack vigente (a reutilizar)
- **Frontend:** React 19 + TypeScript 5.7 + Vite 6.4 + React Router DOM 7.1 + Tailwind CSS 4.0 + Lucide React.
- **API / SSE prototipo:** Node.js ESM (`app/server/index.mjs`) en puerto `3001`.
- **Autenticación (Módulo 2):** `app/server/auth/` (`index.mjs` con `createAuth`, `members.mjs`, `sessions.mjs`, `passwords.mjs`, `rateLimit.mjs`, `roles.mjs`, `audit.mjs`, `create-owner.mjs`). Las rutas protegidas usan `auth.requireRole(req, res, rol)`. En el frontend: `AuthContext`, `RequireAuth` y `LoginPage`.
- **Base de datos (Módulo 1):** PostgreSQL 16 en Docker (`docker-compose.yml`, puerto `5433` solo local). Código en `app/server/db/` (`pool.mjs`, `migrate.mjs`, `seed.mjs`, `migrations/`) y configuración validada con `zod` en `app/server/config.mjs`.
- **Gestor de paquetes:** `pnpm`.
- **Base de datos recomendada (Fase Backend):** PostgreSQL (o Supabase PostgreSQL) con migraciones reproducibles y pool de conexiones.

## 2. Estructura de carpetas
```text
Live Shoping DEMO/
├── app/
│   ├── public/images/          # Imágenes de productos y demo-logo.svg
│   ├── server/index.mjs        # Servidor prototipo actual (API + SSE)
│   ├── src/
│   │   ├── components/         # AdminLayout, DateRangePicker, Switch, etc.
│   │   ├── data/               # store.ts, i18n.ts, datos demo
│   │   ├── pages/              # Inicio, Transmisiones, Nueva, Control, Productos, Ofertas, Pedidos, Configuracion, BuyerRoom
│   │   ├── App.tsx
│   │   └── index.css
│   └── package.json
├── docs/                       # Documentos históricos y auditorías
├── AGENTS.md                   # Reglas permanentes para agentes
├── ESTADO_ACTUAL.md
├── PLAN_MAESTRO_BACKEND.md
├── ARQUITECTURA.md
├── BASE_DE_DATOS.md
├── INTEGRACIONES.md
├── CHECKLIST_FUNCIONAL.md
├── CHANGELOG.md
├── PROXIMA_SESION.md
└── .env.example
```

## 3. Patrones de arquitectura para el backend
- **Adaptadores reemplazables** para proveedores externos:
  - `VideoProvider` (Mux, Cloudflare Stream, S3/local).
  - `AIProvider` (OpenRouter, OpenAI).
  - `PaymentProvider` (Sandbox, Wompi, MercadoPago, Stripe, Addi).
  - `NotificationProvider` (Email/SMTP/Resend, WhatsApp).
- **Aislamiento multi-tienda y demo:** cada entidad de negocio lleva `store_id` y la tienda de demostración usa `is_demo = true` sin contaminar métricas ni cobros reales.
- **Cálculo autoritativo en servidor:** precios, cupones, envíos, impuestos e inventario se validan siempre en el backend.
- **Secretos:** únicamente por variables de entorno; nunca expuestos al navegador ni subidos a GitHub.
