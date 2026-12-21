import { metric } from '@vercel/functions';
import { NextResponse } from 'next/server';
import { cancelPublicBookingRecord } from '@/db/queries';
import { ensureDatabaseResponse, handleApiError } from '@/lib/api-helpers';
import { publicBookingCancelSchema } from '@/lib/validators';

export async function POST(request: Request) {
  const guard = ensureDatabaseResponse();
  if (guard) return guard;

  try {
    const body = await request.json();
    const parsed = publicBookingCancelSchema.parse(body);
    const record = await cancelPublicBookingRecord(parsed);
    metric('studio.public_booking.cancelled', 1, { outcome: 'success' });
    return NextResponse.json({ data: record });
  } catch (error) {
    metric('studio.public_booking.cancelled', 1, { outcome: 'error' });
    return handleApiError(error);
  }
}
