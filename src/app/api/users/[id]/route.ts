import { metric } from '@vercel/functions';
import { NextResponse } from 'next/server';
import { deleteUserRecord, updateUserRecord } from '@/db/queries';
import {
  ensureDatabaseResponse,
  handleApiError,
  requireAdminUser,
} from '@/lib/api-helpers';
import { updateUserInputSchema } from '@/lib/validators';

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  const guard = ensureDatabaseResponse();
  if (guard) return guard;

  const auth = await requireAdminUser();
  if (auth.response) return auth.response;

  const startedAt = performance.now();
  try {
    const { id } = await context.params;
    const body = await request.json();
    const parsed = updateUserInputSchema.parse(body);
    const updated = await updateUserRecord(id, parsed, auth.user.id);
    if (!updated) {
      metric('studio.user.updated', 1, { outcome: 'not_found' });
      return NextResponse.json(
        { error: 'Usuario no encontrado' },
        { status: 404 }
      );
    }
    metric('studio.user.updated', 1, { outcome: 'success', role: parsed.role });
    return NextResponse.json({ data: updated });
  } catch (error) {
    metric('studio.user.updated', 1, { outcome: 'error' });
    return handleApiError(error);
  } finally {
    metric('studio.user.duration_ms', performance.now() - startedAt);
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  const guard = ensureDatabaseResponse();
  if (guard) return guard;

  const auth = await requireAdminUser();
  if (auth.response) return auth.response;

  try {
    const { id } = await context.params;
    const deleted = await deleteUserRecord(id, auth.user.id);
    if (!deleted) {
      metric('studio.user.deleted', 1, { outcome: 'not_found' });
      return NextResponse.json(
        { error: 'Usuario no encontrado' },
        { status: 404 }
      );
    }
    metric('studio.user.deleted', 1, { outcome: 'success' });
    return NextResponse.json({ ok: true });
  } catch (error) {
    metric('studio.user.deleted', 1, { outcome: 'error' });
    return handleApiError(error);
  }
}
