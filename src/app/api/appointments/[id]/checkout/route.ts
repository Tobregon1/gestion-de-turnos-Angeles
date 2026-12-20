import { metric } from '@vercel/functions';
import { NextResponse } from 'next/server';
import {
  checkoutAppointmentRecord,
  fetchAppointmentById,
  fetchServiceById,
} from '@/db/queries';
import {
  ensureDatabaseResponse,
  forbiddenResponse,
  handleApiError,
  requireAuthUser,
} from '@/lib/api-helpers';
import { canAccessRubro, isAdmin } from '@/lib/permissions';
import { checkoutInputSchema } from '@/lib/validators';

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: RouteContext) {
  const guard = ensureDatabaseResponse();
  if (guard) return guard;

  const auth = await requireAuthUser();
  if (auth.response) return auth.response;

  const startedAt = performance.now();
  try {
    const { id } = await context.params;
    const existing = await fetchAppointmentById(id);
    if (!existing) {
      metric('studio.appointment.checkout', 1, { outcome: 'not_found' });
      return NextResponse.json(
        { error: 'Turno no encontrado' },
        { status: 404 }
      );
    }

    if (!isAdmin(auth.user)) {
      const service = existing.serviceId
        ? await fetchServiceById(existing.serviceId)
        : null;
      if (!service || !canAccessRubro(auth.user, service.category)) {
        return forbiddenResponse(
          'No tenés permisos para cobrar turnos fuera de tu rubro'
        );
      }
    }

    const body = await request.json();
    const parsed = checkoutInputSchema.parse(body);
    const result = await checkoutAppointmentRecord(id, parsed);

    if (!result) {
      metric('studio.appointment.checkout', 1, { outcome: 'not_found' });
      return NextResponse.json(
        { error: 'Turno no encontrado' },
        { status: 404 }
      );
    }

    metric('studio.appointment.checkout', 1, {
      outcome: 'success',
      method: parsed.method,
    });
    return NextResponse.json({ data: result });
  } catch (error) {
    metric('studio.appointment.checkout', 1, { outcome: 'error' });
    return handleApiError(error);
  } finally {
    metric('studio.checkout.duration_ms', performance.now() - startedAt);
  }
}
