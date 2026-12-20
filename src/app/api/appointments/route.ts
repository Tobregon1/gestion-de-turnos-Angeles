import { metric } from '@vercel/functions';
import { NextResponse } from 'next/server';
import {
  createAppointmentRecord,
  fetchServiceById,
  fetchStudioSnapshot,
} from '@/db/queries';
import {
  ensureDatabaseResponse,
  forbiddenResponse,
  handleApiError,
  requireAuthUser,
} from '@/lib/api-helpers';
import { canAccessRubro, isAdmin } from '@/lib/permissions';
import { appointmentInputSchema } from '@/lib/validators';

export async function GET() {
  const guard = ensureDatabaseResponse();
  if (guard) return guard;

  const auth = await requireAuthUser();
  if (auth.response) return auth.response;

  try {
    const snapshot = await fetchStudioSnapshot(auth.user);
    return NextResponse.json({ data: snapshot.appointments });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  const guard = ensureDatabaseResponse();
  if (guard) return guard;

  const auth = await requireAuthUser();
  if (auth.response) return auth.response;

  const startedAt = performance.now();
  try {
    const body = await request.json();
    const parsed = appointmentInputSchema.parse(body);

    const service = await fetchServiceById(parsed.serviceId);
    if (!service) {
      return NextResponse.json(
        { error: 'El servicio seleccionado no existe' },
        { status: 400 }
      );
    }

    if (!isAdmin(auth.user) && !canAccessRubro(auth.user, service.category)) {
      return forbiddenResponse(
        `No tenés permisos para agendar turnos de ${service.category}`
      );
    }

    const created = await createAppointmentRecord(parsed);
    metric('studio.appointment.created', 1, { outcome: 'success' });
    return NextResponse.json({ data: created }, { status: 201 });
  } catch (error) {
    metric('studio.appointment.created', 1, { outcome: 'error' });
    return handleApiError(error);
  } finally {
    metric('studio.appointment.duration_ms', performance.now() - startedAt);
  }
}
