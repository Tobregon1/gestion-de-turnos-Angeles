-- ============================================================================
-- Angeles — Esquema PostgreSQL / Supabase
-- Podés pegar este script directamente en el SQL Editor de Supabase
-- o usar `npm run db:push` con Drizzle Kit.
-- ============================================================================

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL,
  display_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'manicurista'
    CHECK (role IN ('admin', 'manicurista', 'peluquera', 'ambos')),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS users_username_unique_idx ON users (username);
CREATE INDEX IF NOT EXISTS users_role_idx ON users (role);
CREATE INDEX IF NOT EXISTS users_active_idx ON users (active);

CREATE TABLE IF NOT EXISTS services (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('Manicura', 'Peluquería')),
  price INTEGER NOT NULL CHECK (price >= 0),
  duration INTEGER NOT NULL CHECK (duration >= 15),
  description TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS services_category_idx ON services (category);

CREATE TABLE IF NOT EXISTS clients (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  instagram TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  visits INTEGER NOT NULL DEFAULT 0 CHECK (visits >= 0),
  total_spent INTEGER NOT NULL DEFAULT 0 CHECK (total_spent >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS clients_name_idx ON clients (name);

CREATE TABLE IF NOT EXISTS appointments (
  id TEXT PRIMARY KEY,
  client_id TEXT REFERENCES clients(id) ON DELETE SET NULL,
  service_id TEXT REFERENCES services(id) ON DELETE SET NULL,
  price INTEGER NOT NULL CHECK (price >= 0),
  deposit INTEGER NOT NULL DEFAULT 0 CHECK (deposit >= 0),
  deposit_method TEXT
    CHECK (deposit_method IS NULL OR deposit_method IN ('Efectivo', 'Transferencia', 'Tarjeta / Mercado Pago')),
  duration INTEGER NOT NULL CHECK (duration >= 15),
  date TEXT NOT NULL,
  time TEXT NOT NULL,
  professional TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Confirmado'
    CHECK (status IN ('Confirmado', 'En Atención', 'Completado', 'Cancelado', 'No asistió')),
  notes TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL DEFAULT 'salon'
    CHECK (source IN ('salon', 'web')),
  booking_code TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS appointments_date_time_idx ON appointments (date, time);
CREATE INDEX IF NOT EXISTS appointments_status_idx ON appointments (status);
CREATE INDEX IF NOT EXISTS appointments_client_id_idx ON appointments (client_id);
CREATE INDEX IF NOT EXISTS appointments_service_id_idx ON appointments (service_id);
CREATE UNIQUE INDEX IF NOT EXISTS appointments_booking_code_unique_idx
  ON appointments (booking_code)
  WHERE booking_code IS NOT NULL;

CREATE TABLE IF NOT EXISTS transactions (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL CHECK (type IN ('Ingreso', 'Egreso')),
  concept TEXT NOT NULL,
  amount INTEGER NOT NULL CHECK (amount >= 0),
  date TEXT NOT NULL,
  method TEXT NOT NULL CHECK (method IN ('Efectivo', 'Transferencia', 'Tarjeta / Mercado Pago')),
  category TEXT NOT NULL DEFAULT 'Otros',
  appointment_id TEXT REFERENCES appointments(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS transactions_date_idx ON transactions (date);
CREATE INDEX IF NOT EXISTS transactions_type_idx ON transactions (type);
CREATE INDEX IF NOT EXISTS transactions_appointment_id_idx ON transactions (appointment_id);

CREATE TABLE IF NOT EXISTS schedule_settings (
  id TEXT PRIMARY KEY,
  min_slot_minutes INTEGER NOT NULL DEFAULT 45
    CHECK (min_slot_minutes >= 15 AND min_slot_minutes <= 180),
  days JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS blocked_dates (
  id TEXT PRIMARY KEY,
  date TEXT NOT NULL CHECK (date ~ '^\d{4}-\d{2}-\d{2}$'),
  professional TEXT,
  reason TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS blocked_dates_date_idx ON blocked_dates (date);
CREATE INDEX IF NOT EXISTS blocked_dates_date_professional_idx ON blocked_dates (date, professional);
CREATE UNIQUE INDEX IF NOT EXISTS blocked_dates_unique_scope_idx
  ON blocked_dates (date, COALESCE(LOWER(TRIM(professional)), '__salon__'));

INSERT INTO schedule_settings (id, min_slot_minutes, days)
VALUES (
  'salon',
  45,
  '{
    "0": {"enabled": false, "start": "09:00", "end": "15:00"},
    "1": {"enabled": true, "start": "09:00", "end": "19:00"},
    "2": {"enabled": true, "start": "09:00", "end": "19:00"},
    "3": {"enabled": true, "start": "09:00", "end": "19:00"},
    "4": {"enabled": true, "start": "09:00", "end": "19:00"},
    "5": {"enabled": true, "start": "09:00", "end": "19:00"},
    "6": {"enabled": true, "start": "09:00", "end": "19:00"}
  }'::jsonb
)
ON CONFLICT (id) DO NOTHING;

-- Seguridad: RLS habilitado y acceso revocado a roles públicos del Data API
-- (la aplicación consulta PostgreSQL exclusivamente desde el servidor Next.js)
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.services ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.appointments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.schedule_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.blocked_dates ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE
  public.users,
  public.services,
  public.clients,
  public.appointments,
  public.transactions,
  public.schedule_settings,
  public.blocked_dates
FROM anon, authenticated;
