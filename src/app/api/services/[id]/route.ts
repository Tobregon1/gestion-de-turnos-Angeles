import { NextResponse } from 'next/server';
import {
  deleteServiceRecord,
  fetchServiceById,
  updateServiceRecord,
} from '@/db/queries';
import {
  ensureDatabaseResponse,
  forbiddenResponse,
  handleApiError,
  requireAuthUser,
} from '@/lib/api-helpers';
import { canAccessRubro } from '@/lib/permissions';
import { serviceInputSchema } from '@/lib/validators';

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  const guard = ensureDatabaseResponse();
  if (guard) return guard;

  const auth = await requireAuthUser();
  if (auth.response) return auth.response;

  try {
    const { id } = await context.params;
    const existing = await fetchServiceById(id);
    if (!existing) {
      return NextResponse.json(
        { error: 'Servicio no encontrado' },
        { status: 404 }
      );
    }

    const body = await request.json();
    const parsed = serviceInputSchema.parse(body);

    if (
      !canAccessRubro(auth.user, existing.category) ||
      !canAccessRubro(auth.user, parsed.category)
    ) {
      return forbiddenResponse(
        'No tenés permisos para editar servicios fuera de tu rubro'
      );
    }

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

  const auth = await requireAuthUser();
  if (auth.response) return auth.response;

  try {
    const { id } = await context.params;
    const existing = await fetchServiceById(id);
    if (!existing) {
      return NextResponse.json(
        { error: 'Servicio no encontrado' },
        { status: 404 }
      );
    }

    if (!canAccessRubro(auth.user, existing.category)) {
      return forbiddenResponse(
        'No tenés permisos para eliminar servicios fuera de tu rubro'
      );
    }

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
