import { metric } from '@vercel/functions';
import { NextResponse } from 'next/server';
import { createUserRecord, fetchAllUsers } from '@/db/queries';
import {
  ensureDatabaseResponse,
  handleApiError,
  requireAdminUser,
} from '@/lib/api-helpers';
import { createUserInputSchema } from '@/lib/validators';

export async function GET() {
  const guard = ensureDatabaseResponse();
  if (guard) return guard;

  const auth = await requireAdminUser();
  if (auth.response) return auth.response;

  try {
    const users = await fetchAllUsers();
    return NextResponse.json({ data: users });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  const guard = ensureDatabaseResponse();
  if (guard) return guard;

  const auth = await requireAdminUser();
  if (auth.response) return auth.response;

  const startedAt = performance.now();
  try {
    const body = await request.json();
    const parsed = createUserInputSchema.parse(body);
    const created = await createUserRecord(parsed);
    metric('studio.user.created', 1, { outcome: 'success', role: parsed.role });
    return NextResponse.json({ data: created }, { status: 201 });
  } catch (error) {
    metric('studio.user.created', 1, { outcome: 'error' });
    return handleApiError(error);
  } finally {
    metric('studio.user.duration_ms', performance.now() - startedAt);
  }
}
