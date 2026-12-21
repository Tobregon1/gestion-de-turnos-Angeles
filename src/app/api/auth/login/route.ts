import { metric } from '@vercel/functions';
import { NextResponse } from 'next/server';
import { authenticateUserRecord, fetchStudioSnapshot } from '@/db/queries';
import { ensureDatabaseResponse, handleApiError } from '@/lib/api-helpers';
import { createSessionCookie } from '@/lib/auth-server';
import { loginInputSchema } from '@/lib/validators';

export async function POST(request: Request) {
  const guard = ensureDatabaseResponse();
  if (guard) return guard;

  const startedAt = performance.now();
  try {
    const body = await request.json();
    const parsed = loginInputSchema.parse(body);
    const user = await authenticateUserRecord(parsed.username, parsed.password);
    const [, snapshot] = await Promise.all([
      createSessionCookie(user),
      fetchStudioSnapshot(user),
    ]);

    metric('studio.auth.login', 1, { outcome: 'success', role: user.role });
    return NextResponse.json({ data: user, snapshot });
  } catch (error) {
    metric('studio.auth.login', 1, { outcome: 'error' });
    return handleApiError(error);
  } finally {
    metric('studio.auth.login_duration_ms', performance.now() - startedAt);
  }
}
