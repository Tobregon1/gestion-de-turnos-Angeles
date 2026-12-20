import { NextResponse } from 'next/server';
import { deleteClientRecord, updateClientRecord } from '@/db/queries';
import {
  ensureDatabaseResponse,
  handleApiError,
  requireAdminUser,
  requireAuthUser,
} from '@/lib/api-helpers';
import { clientInputSchema } from '@/lib/validators';

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  const guard = ensureDatabaseResponse();
  if (guard) return guard;

  const auth = await requireAuthUser();
  if (auth.response) return auth.response;

  try {
    const { id } = await context.params;
    const body = await request.json();
    const parsed = clientInputSchema.parse(body);
    const updated = await updateClientRecord(id, parsed);
    if (!updated) {
      return NextResponse.json(
        { error: 'Clienta no encontrada' },
        { status: 404 }
      );
    }
    return NextResponse.json({ data: updated });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  const guard = ensureDatabaseResponse();
  if (guard) return guard;

  const auth = await requireAdminUser();
  if (auth.response) return auth.response;

  try {
    const { id } = await context.params;
    const deleted = await deleteClientRecord(id);
    if (!deleted) {
      return NextResponse.json(
        { error: 'Clienta no encontrada' },
        { status: 404 }
      );
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
