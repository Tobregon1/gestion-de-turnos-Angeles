import { metric } from '@vercel/functions';
import { NextResponse } from 'next/server';
import { lookupPublicBookingsRecord } from '@/db/queries';
import { ensureDatabaseResponse, handleApiError } from '@/lib/api-helpers';
import { publicBookingLookupSchema } from '@/lib/validators';

export async function POST(request: Request) {
  const guard = ensureDatabaseResponse();
  if (guard) return guard;

  try {
    const body = await request.json();
    const parsed = publicBookingLookupSchema.parse(body);
    const bookings = await lookupPublicBookingsRecord(parsed);
    metric('studio.public_booking.lookup', 1, { outcome: 'success' });
    return NextResponse.json({ data: bookings[0], bookings });
  } catch (error) {
    metric('studio.public_booking.lookup', 1, { outcome: 'error' });
    return handleApiError(error);
  }
}
