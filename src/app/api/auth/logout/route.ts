import { metric } from '@vercel/functions';
import { NextResponse } from 'next/server';
import { clearSessionCookie } from '@/lib/auth-server';

export async function POST() {
  await clearSessionCookie();
  metric('studio.auth.logout', 1, { outcome: 'success' });
  return NextResponse.json({ ok: true });
}
