import { metric } from '@vercel/functions';
import { NextResponse } from 'next/server';
import {
  createBlockedDateRecord,
  fetchBlockedDatesRecords,
} from '@/db/queries';
import {
  ensureDatabaseResponse,
  forbiddenResponse,
  handleApiError,
  requireAuthUser,
} from '@/lib/api-helpers';
import { isAdmin } from '@/lib/permissions';
import { blockedDateInputSchema } from '@/lib/validators';

export const dynamic = 'force-dynamic';

export async function GET() {
  const guard = ensureDatabaseResponse();
  if (guard) return guard;

  const auth = await requireAuthUser();
  if (auth.response) return auth.response;

  try {
    const all = await fetchBlockedDatesRecords();
    const data = isAdmin(auth.user)
      ? all
      : all.filter(
          (b) =>
            !b.professional ||
            b.professional.trim().toLowerCase() ===
              auth.user.displayName.trim().toLowerCase()
        );
    metric('studio.blocked_dates.list', 1, { outcome: 'success' });
    return NextResponse.json({ data });
  } catch (error) {
    metric('studio.blocked_dates.list', 1, { outcome: 'error' });
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  const guard = ensureDatabaseResponse();
  if (guard) return guard;

  const auth = await requireAuthUser();
  if (auth.response) return auth.response;

  const startedAt = performance.now();
  try {
    const body = await request.json();
    const parsed = blockedDateInputSchema.parse(body);

    let targetProfessional = parsed.professional;
    if (!isAdmin(auth.user)) {
      if (
        !targetProfessional ||
        targetProfessional.trim().toLowerCase() !==
          auth.user.displayName.trim().toLowerCase()
      ) {
        return forbiddenResponse(
          'Solo las administradoras pueden bloquear todo el salón o días de otras profesionales.'
        );
      }
      targetProfessional = auth.user.displayName;
    }

    const data = await createBlockedDateRecord({
      date: parsed.date,
      professional: targetProfessional,
      reason: parsed.reason,
    });

    metric('studio.blocked_dates.create', 1, {
      outcome: 'success',
      scope: data.professional ? 'professional' : 'salon',
    });
    return NextResponse.json({ data }, { status: 201 });
  } catch (error) {
    metric('studio.blocked_dates.create', 1, { outcome: 'error' });
    return handleApiError(error);
  } finally {
    metric('studio.blocked_dates.duration_ms', performance.now() - startedAt);
  }
}
