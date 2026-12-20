import { metric } from '@vercel/functions';
import { NextResponse } from 'next/server';
import { fetchStudioSnapshot, fetchUserById } from '@/db/queries';
import { resetAndSeedDatabase } from '@/db/seed';
import {
  ensureDatabaseResponse,
  handleApiError,
  requireAdminUser,
} from '@/lib/api-helpers';
import { createSessionCookie } from '@/lib/auth-server';

export async function POST() {
  const guard = ensureDatabaseResponse();
  if (guard) return guard;

  const auth = await requireAdminUser();
  if (auth.response) return auth.response;

  const startedAt = performance.now();
  try {
    await resetAndSeedDatabase();
    const adminUser = await fetchUserById('usr_admin');
    if (adminUser) {
      await createSessionCookie(adminUser);
    }
    const data = await fetchStudioSnapshot(adminUser ?? auth.user);
    metric('studio.demo.reset', 1, { outcome: 'success' });
    return NextResponse.json({ data, user: adminUser ?? auth.user });
  } catch (error) {
    metric('studio.demo.reset', 1, { outcome: 'error' });
    return handleApiError(error);
  } finally {
    metric('studio.demo.reset_duration_ms', performance.now() - startedAt);
  }
}
