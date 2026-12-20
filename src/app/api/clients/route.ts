import { metric } from '@vercel/functions';
import { NextResponse } from 'next/server';
import { createClientRecord, fetchStudioSnapshot } from '@/db/queries';
import {
  ensureDatabaseResponse,
  handleApiError,
  requireAuthUser,
} from '@/lib/api-helpers';
import { clientInputSchema } from '@/lib/validators';

export async function GET() {
  const guard = ensureDatabaseResponse();
  if (guard) return guard;

  const auth = await requireAuthUser();
  if (auth.response) return auth.response;

  try {
    const snapshot = await fetchStudioSnapshot(auth.user);
    return NextResponse.json({ data: snapshot.clients });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  const guard = ensureDatabaseResponse();
  if (guard) return guard;

  const auth = await requireAuthUser();
  if (auth.response) return auth.response;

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
