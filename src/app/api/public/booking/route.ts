import { metric } from '@vercel/functions';
import { NextResponse } from 'next/server';
import {
  createPublicBookingBatchRecord,
  fetchPublicBookingCatalog,
} from '@/db/queries';
import { ensureDatabaseResponse, handleApiError } from '@/lib/api-helpers';
import { publicBookingRequestSchema } from '@/lib/validators';

export const dynamic = 'force-dynamic';

export async function GET() {
  const guard = ensureDatabaseResponse();
  if (guard) return guard;

  try {
    const data = await fetchPublicBookingCatalog();
    metric('studio.public_booking.catalog', 1, { outcome: 'success' });
    return NextResponse.json({ data });
  } catch (error) {
    metric('studio.public_booking.catalog', 1, { outcome: 'error' });
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  const guard = ensureDatabaseResponse();
  if (guard) return guard;

  const startedAt = performance.now();
  try {
    const body = await request.json();
    const parsed = publicBookingRequestSchema.parse(body);
    const result = await createPublicBookingBatchRecord(parsed);

    metric('studio.public_booking.created', 1, {
      outcome: 'success',
      mode: result.bookings.length > 1 ? 'combo' : 'single',
    });
    return NextResponse.json(
      {
        data: result.bookings[0],
        groupCode: result.groupCode,
        bookings: result.bookings,
      },
      { status: 201 }
    );
  } catch (error) {
    metric('studio.public_booking.created', 1, { outcome: 'error' });
    return handleApiError(error);
  } finally {
    metric(
      'studio.public_booking.duration_ms',
      performance.now() - startedAt
    );
  }
}
