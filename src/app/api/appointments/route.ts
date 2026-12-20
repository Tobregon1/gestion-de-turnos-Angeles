import { metric } from '@vercel/functions';
import { NextResponse } from 'next/server';
import { createAppointmentRecord, fetchStudioSnapshot } from '@/db/queries';
import { ensureDatabaseResponse, handleApiError } from '@/lib/api-helpers';
import { appointmentInputSchema } from '@/lib/validators';

export async function GET() {
  const guard = ensureDatabaseResponse();
  if (guard) return guard;

  try {
    const snapshot = await fetchStudioSnapshot();
    return NextResponse.json({ data: snapshot.appointments });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  const guard = ensureDatabaseResponse();
  if (guard) return guard;

  const startedAt = performance.now();
  try {
    const body = await request.json();
    const parsed = appointmentInputSchema.parse(body);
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
