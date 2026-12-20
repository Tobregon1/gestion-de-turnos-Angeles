import { metric } from '@vercel/functions';
import { NextResponse } from 'next/server';
import { createTransactionRecord, fetchStudioSnapshot } from '@/db/queries';
import { ensureDatabaseResponse, handleApiError } from '@/lib/api-helpers';
import { transactionInputSchema } from '@/lib/validators';

export async function GET() {
  const guard = ensureDatabaseResponse();
  if (guard) return guard;

  try {
    const snapshot = await fetchStudioSnapshot();
    return NextResponse.json({ data: snapshot.transactions });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  const guard = ensureDatabaseResponse();
  if (guard) return guard;

  try {
    const body = await request.json();
    const parsed = transactionInputSchema.parse(body);
    const created = await createTransactionRecord(parsed);
    metric('studio.transaction.created', 1, {
      outcome: 'success',
      type: parsed.type,
      method: parsed.method,
    });
    return NextResponse.json({ data: created }, { status: 201 });
  } catch (error) {
    metric('studio.transaction.created', 1, { outcome: 'error' });
    return handleApiError(error);
  }
}
