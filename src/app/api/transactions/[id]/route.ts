import { NextResponse } from 'next/server';
import { deleteTransactionRecord, fetchTransactionById } from '@/db/queries';
import {
  ensureDatabaseResponse,
  forbiddenResponse,
  handleApiError,
  requireAuthUser,
} from '@/lib/api-helpers';
import { canAccessTransaction } from '@/lib/permissions';

type RouteContext = { params: Promise<{ id: string }> };

export async function DELETE(_request: Request, context: RouteContext) {
  const guard = ensureDatabaseResponse();
  if (guard) return guard;

  const auth = await requireAuthUser();
  if (auth.response) return auth.response;

  try {
    const { id } = await context.params;
    const existing = await fetchTransactionById(id);
    if (!existing) {
      return NextResponse.json(
        { error: 'Movimiento no encontrado' },
        { status: 404 }
      );
    }

    if (!canAccessTransaction(auth.user, existing)) {
      return forbiddenResponse(
        'No tenés permisos para eliminar movimientos fuera de tu rubro'
      );
    }

    const deleted = await deleteTransactionRecord(id);
    if (!deleted) {
      return NextResponse.json(
        { error: 'Movimiento no encontrado' },
        { status: 404 }
      );
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
