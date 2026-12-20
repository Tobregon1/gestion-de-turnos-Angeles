import { NextResponse } from 'next/server';
import { ZodError } from 'zod';
import { isDatabaseConfigured } from '@/db';

export function ensureDatabaseResponse(): NextResponse | null {
  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      {
        error:
          'PostgreSQL no está configurado. Definí DATABASE_URL en .env.local para usar la API persistente.',
        code: 'DB_NOT_CONFIGURED',
      },
      { status: 503 }
    );
  }
  return null;
}

export function handleApiError(error: unknown): NextResponse {
  if (error instanceof ZodError) {
    return NextResponse.json(
      {
        error: error.issues[0]?.message ?? 'Datos inválidos',
        issues: error.issues,
      },
      { status: 400 }
    );
  }

  console.error('[Angeles API Error]', error);
  return NextResponse.json(
    { error: 'Ocurrió un error interno en el servidor' },
    { status: 500 }
  );
}
