import { attachDatabasePool } from '@vercel/functions';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema';

type StudioDb = NodePgDatabase<typeof schema>;

let poolInstance: Pool | null = null;
let dbInstance: StudioDb | null = null;

function resolveConnectionString(): string | undefined {
  const pooled = process.env.DATABASE_URL_POOLED?.trim();
  const direct = process.env.DATABASE_URL?.trim();
  return pooled || direct || undefined;
}

export function isDatabaseConfigured(): boolean {
  return Boolean(resolveConnectionString());
}

function shouldUseSsl(connectionString: string): boolean {
  const lower = connectionString.toLowerCase();
  if (lower.includes('sslmode=disable')) return false;
  if (lower.includes('localhost') || lower.includes('127.0.0.1')) return false;
  return true;
}

/**
 * Inicialización lazy del cliente Drizzle + Pool de PostgreSQL.
 * Seguro en build-time (no falla si DATABASE_URL todavía no está configurada)
 * y compatible con Supabase, Neon, Prisma Postgres y Postgres estándar.
 */
export function getDb(): StudioDb {
  if (dbInstance) return dbInstance;

  const connectionString = resolveConnectionString();
  if (!connectionString) {
    throw new Error(
      'DATABASE_URL no está configurada. Definí DATABASE_URL en .env.local para habilitar PostgreSQL/Supabase.'
    );
  }

  poolInstance = new Pool({
    connectionString,
    max: 10,
    idleTimeoutMillis: 20_000,
    connectionTimeoutMillis: 8_000,
    allowExitOnIdle: true,
    ssl: shouldUseSsl(connectionString)
      ? { rejectUnauthorized: false }
      : undefined,
  });

  attachDatabasePool(poolInstance);
  dbInstance = drizzle(poolInstance, { schema });

  return dbInstance;
}
