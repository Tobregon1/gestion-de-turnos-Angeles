import { metric } from '@vercel/functions';
import { NextResponse } from 'next/server';
import { checkoutAppointmentRecord } from '@/db/queries';
import { ensureDatabaseResponse, handleApiError } from '@/lib/api-helpers';
import { checkoutInputSchema } from '@/lib/validators';

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: RouteContext) {
  const guard = ensureDatabaseResponse();
  if (guard) return guard;

  const startedAt = performance.now();
  try {
    const { id } = await context.params;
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
