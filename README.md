# Angeles — Sistema de Gestión

Aplicación modular de gestión para salón de manicura y peluquería reestructurada desde un archivo HTML único hacia una arquitectura moderna full-stack.

## Stack Tecnológico

- **Framework:** Next.js (App Router) + React 19 + TypeScript estricto
- **Estilos:** Tailwind CSS v4 con tokens de diseño cálidos (`Playfair Display` + `Plus Jakarta Sans` vía `next/font/google`)
- **Estado y validación:** Zustand + Zod (validación compartida entre UI y API)
- **Visualización y UX:** Recharts, Lucide React y Sonner (notificaciones)
- **Base de datos (lista para nube):** Drizzle ORM + PostgreSQL (`pg`), preparado para **Supabase**, **Neon** o **PostgreSQL** estándar, con fallback automático a `LocalStorage` si todavía no configuraste `DATABASE_URL`.

## Estructura del Proyecto

```text
src/
├── app/
│   ├── layout.tsx               # Fuentes, Shell, detección automática DB/Local y Toaster
│   ├── page.tsx                 # Panel Principal (/)
│   ├── agenda/page.tsx          # Agenda y Turnos (/agenda)
│   ├── servicios/page.tsx       # Servicios y Precios (/servicios)
│   ├── clientas/page.tsx        # CRM de Clientas (/clientas)
│   ├── finanzas/page.tsx        # Caja y Finanzas (/finanzas)
│   └── api/                     # Endpoints REST validados con Zod + Drizzle ORM
├── components/
│   ├── layout/                  # Sidebar, Header y StudioShell
│   ├── features/                # Vistas de cada módulo + gráficos Recharts
│   ├── modals/                  # Modales de Turnos, Cobro, Servicios, Clientas y Caja
│   └── ui/                      # Primitivas reutilizables (Button, Modal, Badges, ConfirmDialog)
├── db/
│   ├── schema.ts                # Esquema Drizzle ORM para PostgreSQL
│   ├── index.ts                 # Pool lazy compatible con serverless/Vercel
│   ├── queries.ts               # Consultas y transacciones atómicas (ej. Cobro de turno)
│   └── seed.ts                  # Script de carga de datos iniciales
├── lib/
│   ├── repositories/            # Capa desacoplada (ApiRepository vs LocalStorageRepository)
│   ├── validators.ts            # Esquemas Zod compartidos
│   ├── formatters.ts            # Moneda ARS, fechas es-AR y links de WhatsApp
│   └── seed-data.ts             # Datos demo realistas de Argentina
└── store/
    └── studio-store.ts          # Estado global reactivo con Zustand
supabase/
└── schema.sql                   # Script SQL equivalente listo para pegar en Supabase SQL Editor
```

## Inicio Rápido (Modo Local sin configuración)

```bash
npm install
npm run dev
```

Abrí `http://localhost:3000`. Sin variables de entorno, el sistema detecta automáticamente que no hay `DATABASE_URL` y funciona en **Modo Local** guardando los cambios en `LocalStorage`.

## Conectar PostgreSQL / Supabase

1. Copiá `.env.example` a `.env.local` y pegá tu `DATABASE_URL` (desde Supabase → *Settings → Database → Connection string*, o Neon).
2. Creá las tablas usando Drizzle o el SQL Editor de Supabase:
   ```bash
   npm run db:push
   ```
   *(Alternativa: pegá el contenido de `supabase/schema.sql` en el SQL Editor de Supabase).*
3. Cargá los datos de ejemplo iniciales:
   ```bash
   npm run db:seed
   ```
4. Reiniciá el servidor (`npm run dev`). El indicador en el menú lateral cambiará automáticamente a **PostgreSQL conectado** y todas las operaciones usarán la API REST + transacciones atómicas en PostgreSQL.
