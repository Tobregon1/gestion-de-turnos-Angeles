import { metric } from '@vercel/functions';
import { NextResponse } from 'next/server';
import { isDatabaseConfigured } from '@/db';
import { fetchStudioSnapshot } from '@/db/queries';
import { ensureDatabaseResponse, handleApiError } from '@/lib/api-helpers';

export const dynamic = 'force-dynamic';

export async function GET() {
  const guard = ensureDatabaseResponse();
  if (guard) return guard;

  const startedAt = performance.now();
  try {
    const data = await fetchStudioSnapshot();
    metric('studio.snapshot.fetch', 1, { outcome: 'success' });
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
