import { NextResponse } from 'next/server';
import {
  deleteAppointmentRecord,
  patchAppointmentStatusRecord,
  updateAppointmentRecord,
} from '@/db/queries';
import { ensureDatabaseResponse, handleApiError } from '@/lib/api-helpers';
import {
  appointmentInputSchema,
  appointmentStatusPatchSchema,
} from '@/lib/validators';

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  const guard = ensureDatabaseResponse();
  if (guard) return guard;

  try {
    const { id } = await context.params;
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

  try {
    const { id } = await context.params;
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
