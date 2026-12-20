import { NextResponse } from 'next/server';
import { deleteServiceRecord, updateServiceRecord } from '@/db/queries';
import { ensureDatabaseResponse, handleApiError } from '@/lib/api-helpers';
import { serviceInputSchema } from '@/lib/validators';

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  const guard = ensureDatabaseResponse();
  if (guard) return guard;

  try {
    const { id } = await context.params;
    const body = await request.json();
    const parsed = serviceInputSchema.parse(body);
    const updated = await updateServiceRecord(id, parsed);
    if (!updated) {
      return NextResponse.json(
        { error: 'Servicio no encontrado' },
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

  try {
    const { id } = await context.params;
    const deleted = await deleteServiceRecord(id);
    if (!deleted) {
      return NextResponse.json(
        { error: 'Servicio no encontrado' },
        { status: 404 }
      );
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
