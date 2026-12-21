import { metric } from '@vercel/functions';
import { NextResponse } from 'next/server';
import {
  fetchScheduleSettingsRecord,
  upsertScheduleSettingsRecord,
} from '@/db/queries';
import {
  ensureDatabaseResponse,
  handleApiError,
  requireAdminUser,
  requireAuthUser,
} from '@/lib/api-helpers';
import { weeklyScheduleSchema } from '@/lib/validators';

export const dynamic = 'force-dynamic';

export async function GET() {
  const guard = ensureDatabaseResponse();
  if (guard) return guard;

  const auth = await requireAuthUser();
  if (auth.response) return auth.response;

  try {
    const data = await fetchScheduleSettingsRecord();
    metric('studio.schedule.fetch', 1, { outcome: 'success' });
    return NextResponse.json({ data });
  } catch (error) {
    metric('studio.schedule.fetch', 1, { outcome: 'error' });
    return handleApiError(error);
  }
}

export async function PATCH(request: Request) {
  const guard = ensureDatabaseResponse();
  if (guard) return guard;

  const auth = await requireAdminUser();
  if (auth.response) return auth.response;

  const startedAt = performance.now();
  try {
    const body = await request.json();
    const parsed = weeklyScheduleSchema.parse(body);
    const data = await upsertScheduleSettingsRecord(parsed);

    metric('studio.schedule.update', 1, { outcome: 'success' });
    return NextResponse.json({ data });
  } catch (error) {
    metric('studio.schedule.update', 1, { outcome: 'error' });
    return handleApiError(error);
  } finally {
    metric('studio.schedule.duration_ms', performance.now() - startedAt);
  }
}
