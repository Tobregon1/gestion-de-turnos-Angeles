import { metric } from '@vercel/functions';
import { NextResponse } from 'next/server';
import { createClientRecord, fetchStudioSnapshot } from '@/db/queries';
import { ensureDatabaseResponse, handleApiError } from '@/lib/api-helpers';
import { clientInputSchema } from '@/lib/validators';

export async function GET() {
  const guard = ensureDatabaseResponse();
  if (guard) return guard;

  try {
    const snapshot = await fetchStudioSnapshot();
    return NextResponse.json({ data: snapshot.clients });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  const guard = ensureDatabaseResponse();
  if (guard) return guard;

  try {
    const body = await request.json();
    const parsed = clientInputSchema.parse(body);
    const created = await createClientRecord(parsed);
    metric('studio.client.created', 1, { outcome: 'success' });
    return NextResponse.json({ data: created }, { status: 201 });
  } catch (error) {
    metric('studio.client.created', 1, { outcome: 'error' });
    return handleApiError(error);
  }
}
