import { metric } from '@vercel/functions';
import { NextResponse } from 'next/server';
import { fetchStudioSnapshot } from '@/db/queries';
import { resetAndSeedDatabase } from '@/db/seed';
import { ensureDatabaseResponse, handleApiError } from '@/lib/api-helpers';

export async function POST() {
  const guard = ensureDatabaseResponse();
  if (guard) return guard;

  const startedAt = performance.now();
  try {
    await resetAndSeedDatabase();
    const data = await fetchStudioSnapshot();
    metric('studio.demo.reset', 1, { outcome: 'success' });
    return NextResponse.json({ data });
  } catch (error) {
    metric('studio.demo.reset', 1, { outcome: 'error' });
    return handleApiError(error);
  } finally {
    metric('studio.demo.reset_duration_ms', performance.now() - startedAt);
  }
}
