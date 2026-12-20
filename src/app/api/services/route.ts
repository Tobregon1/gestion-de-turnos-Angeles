import { metric } from '@vercel/functions';
import { NextResponse } from 'next/server';
import { createServiceRecord, fetchStudioSnapshot } from '@/db/queries';
import {
  ensureDatabaseResponse,
  forbiddenResponse,
  handleApiError,
  requireAuthUser,
} from '@/lib/api-helpers';
import { canAccessRubro } from '@/lib/permissions';
import { serviceInputSchema } from '@/lib/validators';

export async function GET() {
  const guard = ensureDatabaseResponse();
  if (guard) return guard;

  const auth = await requireAuthUser();
  if (auth.response) return auth.response;

  try {
    const snapshot = await fetchStudioSnapshot(auth.user);
    return NextResponse.json({ data: snapshot.services });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  const guard = ensureDatabaseResponse();
  if (guard) return guard;

  const auth = await requireAuthUser();
  if (auth.response) return auth.response;

  try {
    const body = await request.json();
    const parsed = serviceInputSchema.parse(body);

    if (!canAccessRubro(auth.user, parsed.category)) {
      return forbiddenResponse(
        `No tenés permisos para crear servicios en el rubro ${parsed.category}`
      );
    }

    const created = await createServiceRecord(parsed);
    metric('studio.service.created', 1, {
      outcome: 'success',
      category: parsed.category,
    });
    return NextResponse.json({ data: created }, { status: 201 });
  } catch (error) {
    metric('studio.service.created', 1, { outcome: 'error' });
    return handleApiError(error);
  }
}
