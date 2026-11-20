import { NextResponse } from 'next/server';
import { verifyInternalUid } from '@/lib/outlook/signing';
import { processOutlookSignalForUser } from '@/lib/outlook/syncEngine';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 60;

/** Procesador interno (solo invocable con firma HMAC emitida por el webhook). */
export async function POST(request) {
  const uid = verifyInternalUid(request.headers.get('x-outlook-internal'));
  if (!uid) return NextResponse.json({ ok: false }, { status: 401 });
  const result = await processOutlookSignalForUser(uid, { trigger: 'webhook' });
  return NextResponse.json({ ok: result.ok, skipped: result.skipped || null, stats: result.stats });
}
