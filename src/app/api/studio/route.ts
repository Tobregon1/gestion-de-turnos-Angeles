import { metric } from '@vercel/functions';
import { NextResponse } from 'next/server';
import { isDatabaseConfigured } from '@/db';
import { fetchStudioSnapshot } from '@/db/queries';
import {
  ensureDatabaseResponse,
  handleApiError,
  requireAuthUser,
} from '@/lib/api-helpers';

export const dynamic = 'force-dynamic';

export async function GET() {
  const guard = ensureDatabaseResponse();
  if (guard) return guard;

  const auth = await requireAuthUser();
  if (auth.response) return auth.response;

  const startedAt = performance.now();
  try {
    const data = await fetchStudioSnapshot(auth.user);
    metric('studio.snapshot.fetch', 1, {
      outcome: 'success',
      role: auth.user.role,
    });
    return NextResponse.json({
      mode: isDatabaseConfigured() ? 'postgres' : 'local',
      data,
    });
  } catch (error) {
    metric('studio.snapshot.fetch', 1, { outcome: 'error' });
    return handleApiError(error);
  } finally {
    metric('studio.snapshot.duration_ms', performance.now() - startedAt);
  }
}
