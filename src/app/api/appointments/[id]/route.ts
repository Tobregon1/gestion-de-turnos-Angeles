import { NextResponse } from 'next/server';
import {
  deleteAppointmentRecord,
  fetchAppointmentById,
  fetchServiceById,
  patchAppointmentStatusRecord,
  updateAppointmentRecord,
} from '@/db/queries';
import {
  ensureDatabaseResponse,
  forbiddenResponse,
  handleApiError,
  requireAuthUser,
} from '@/lib/api-helpers';
import { canAccessRubro, isAdmin } from '@/lib/permissions';
import {
  appointmentInputSchema,
  appointmentStatusPatchSchema,
} from '@/lib/validators';

type RouteContext = { params: Promise<{ id: string }> };

async function canModifyExistingAppointment(
  serviceId: string,
  user: Parameters<typeof canAccessRubro>[0]
): Promise<boolean> {
  if (isAdmin(user)) return true;
  if (!serviceId) return false;
  const service = await fetchServiceById(serviceId);
  if (!service) return false;
  return canAccessRubro(user, service.category);
}

export async function PATCH(request: Request, context: RouteContext) {
  const guard = ensureDatabaseResponse();
  if (guard) return guard;

  const auth = await requireAuthUser();
  if (auth.response) return auth.response;

  try {
    const { id } = await context.params;
    const existing = await fetchAppointmentById(id);
    if (!existing) {
      return NextResponse.json(
        { error: 'Turno no encontrado' },
        { status: 404 }
      );
    }

    if (!(await canModifyExistingAppointment(existing.serviceId, auth.user))) {
      return forbiddenResponse(
        'No tenés permisos para modificar turnos fuera de tu rubro'
      );
    }

    const body = await request.json();

    // Soporta tanto actualización parcial de estado como edición completa
    if (Object.keys(body).length === 1 && 'status' in body) {
      const { status } = appointmentStatusPatchSchema.parse(body);
      const updated = await patchAppointmentStatusRecord(id, status);
      if (!updated) {
        return NextResponse.json(
          { error: 'Turno no encontrado' },
          { status: 404 }
        );
      }
      return NextResponse.json({ data: updated });
    }

    const parsed = appointmentInputSchema.parse(body);
    if (!(await canModifyExistingAppointment(parsed.serviceId, auth.user))) {
      return forbiddenResponse(
        'No tenés permisos para asignar servicios fuera de tu rubro'
      );
    }

    const updated = await updateAppointmentRecord(id, parsed);
    if (!updated) {
      return NextResponse.json(
        { error: 'Turno no encontrado' },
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
    const existing = await fetchAppointmentById(id);
    if (!existing) {
      return NextResponse.json(
        { error: 'Turno no encontrado' },
        { status: 404 }
      );
    }

    if (!(await canModifyExistingAppointment(existing.serviceId, auth.user))) {
      return forbiddenResponse(
        'No tenés permisos para eliminar turnos fuera de tu rubro'
      );
    }

    const deleted = await deleteAppointmentRecord(id);
    if (!deleted) {
      return NextResponse.json(
        { error: 'Turno no encontrado' },
        { status: 404 }
      );
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
