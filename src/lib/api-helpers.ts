import { NextResponse } from 'next/server';
import { ZodError } from 'zod';
import { isDatabaseConfigured } from '@/db';
import { DomainError, fetchUserById } from '@/db/queries';
import { clearSessionCookie, readSessionPayload } from '@/lib/auth-server';
import { isAdmin } from '@/lib/permissions';
import type { StudioUser } from '@/types/studio';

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

export async function getSessionUser(): Promise<StudioUser | null> {
  if (!isDatabaseConfigured()) return null;
  const payload = await readSessionPayload();
  if (!payload) return null;

  try {
    const user = await fetchUserById(payload.uid);
    if (!user || !user.active) {
      return null;
    }
    return user;
  } catch {
    return null;
  }
}

export async function requireAuthUser(): Promise<
  { user: StudioUser; response: null } | { user: null; response: NextResponse }
> {
  const user = await getSessionUser();
  if (!user) {
    await clearSessionCookie().catch(() => {});
    return {
      user: null,
      response: NextResponse.json(
        { error: 'Necesitás iniciar sesión para continuar', code: 'UNAUTHORIZED' },
        { status: 401 }
      ),
    };
  }
  return { user, response: null };
}

export async function requireAdminUser(): Promise<
  { user: StudioUser; response: null } | { user: null; response: NextResponse }
> {
  const auth = await requireAuthUser();
  if (auth.response) return auth;

  if (!isAdmin(auth.user)) {
    return {
      user: null,
      response: forbiddenResponse(
        'Solo las administradoras pueden realizar esta acción'
      ),
    };
  }

  return auth;
}

export function forbiddenResponse(
  message = 'No tenés permisos para operar en este rubro o sección'
): NextResponse {
  return NextResponse.json(
    { error: message, code: 'FORBIDDEN' },
    { status: 403 }
  );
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

  if (error instanceof DomainError) {
    return NextResponse.json(
      { error: error.message },
      { status: error.status }
    );
  }

  console.error('[Angeles API Error]', error);
  return NextResponse.json(
    { error: 'Ocurrió un error interno en el servidor' },
    { status: 500 }
  );
}
