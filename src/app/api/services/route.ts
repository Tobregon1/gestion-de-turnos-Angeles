import { metric } from '@vercel/functions';
import { NextResponse } from 'next/server';
import { createServiceRecord, fetchStudioSnapshot } from '@/db/queries';
import { ensureDatabaseResponse, handleApiError } from '@/lib/api-helpers';
import { serviceInputSchema } from '@/lib/validators';

export async function GET() {
  const guard = ensureDatabaseResponse();
  if (guard) return guard;

  try {
    const snapshot = await fetchStudioSnapshot();
    return NextResponse.json({ data: snapshot.services });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  const guard = ensureDatabaseResponse();
  if (guard) return guard;

  try {
    const body = await request.json();
    const parsed = serviceInputSchema.parse(body);
    const created = await createServiceRecord(parsed);
    metric('studio.service.created', 1, {
      outcome: 'success',
      category: parsed.category,
    });
    return NextResponse.json({ data: created }, { status: 201 });
  } catch (error) {
    metric('studio.service.created', 1, { outcome: 'error' });
    return handleApiError(error);
  }
}
