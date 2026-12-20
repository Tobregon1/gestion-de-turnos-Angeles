import { NextResponse } from 'next/server';
import { ensureDatabaseResponse, getSessionUser } from '@/lib/api-helpers';

export const dynamic = 'force-dynamic';

export async function GET() {
  const guard = ensureDatabaseResponse();
  if (guard) return guard;

  const user = await getSessionUser();
  return NextResponse.json({ data: user });
}
