import { metric } from '@vercel/functions';
import { NextResponse } from 'next/server';
import {
  deleteBlockedDateRecord,
  fetchBlockedDateById,
} from '@/db/queries';
import {
  ensureDatabaseResponse,
  forbiddenResponse,
  handleApiError,
  requireAuthUser,
} from '@/lib/api-helpers';
import { canManageBlockedDate } from '@/lib/permissions';

export const dynamic = 'force-dynamic';

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = ensureDatabaseResponse();
  if (guard) return guard;

  const auth = await requireAuthUser();
  if (auth.response) return auth.response;

  try {
    const { id } = await context.params;
    const existing = await fetchBlockedDateById(id);
    if (!existing) {
      return NextResponse.json(
        { error: 'Bloqueo de fecha no encontrado' },
        { status: 404 }
      );
    }

    if (!canManageBlockedDate(auth.user, existing)) {
      return forbiddenResponse(
        'No tenés permisos para eliminar este bloqueo de fecha.'
      );
    }

    await deleteBlockedDateRecord(id);
    metric('studio.blocked_dates.delete', 1, { outcome: 'success' });
    return NextResponse.json({ ok: true });
  } catch (error) {
    metric('studio.blocked_dates.delete', 1, { outcome: 'error' });
    return handleApiError(error);
  }
}
