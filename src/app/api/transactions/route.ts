import { metric } from '@vercel/functions';
import { NextResponse } from 'next/server';
import { createTransactionRecord, fetchStudioSnapshot } from '@/db/queries';
import {
  ensureDatabaseResponse,
  forbiddenResponse,
  handleApiError,
  requireAuthUser,
} from '@/lib/api-helpers';
import {
  getAllowedTransactionCategories,
  isAdmin,
} from '@/lib/permissions';
import { transactionInputSchema } from '@/lib/validators';

export async function GET() {
  const guard = ensureDatabaseResponse();
  if (guard) return guard;

  const auth = await requireAuthUser();
  if (auth.response) return auth.response;

  try {
    const snapshot = await fetchStudioSnapshot(auth.user);
    return NextResponse.json({ data: snapshot.transactions });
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
    const parsed = transactionInputSchema.parse(body);

    const allowedCategories = getAllowedTransactionCategories(auth.user);
    const resolvedCategory =
      parsed.category ??
      (isAdmin(auth.user)
        ? parsed.type === 'Ingreso'
          ? 'Otros'
          : 'Egreso'
        : allowedCategories[0]);

    if (!resolvedCategory || !allowedCategories.includes(resolvedCategory)) {
      return forbiddenResponse(
        'No tenés permisos para registrar movimientos en esa categoría'
      );
    }

    const created = await createTransactionRecord({
      ...parsed,
      category: resolvedCategory,
    });
    metric('studio.transaction.created', 1, {
      outcome: 'success',
      type: parsed.type,
      method: parsed.method,
    });
    return NextResponse.json({ data: created }, { status: 201 });
  } catch (error) {
    metric('studio.transaction.created', 1, { outcome: 'error' });
    return handleApiError(error);
  }
}
