import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { adminDB, isFirebaseAdminConfigured } from '@/lib/firebase/admin';
import { renewOutlookSubscriptionIfNeeded } from '@/lib/outlook/connection';
import { processOutlookSignalForUser } from '@/lib/outlook/syncEngine';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function isAuthorized(req: NextRequest): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return false;
  const candidate = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '').trim();
  const a = Buffer.from(secret, 'utf8');
  const b = Buffer.from(candidate, 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/**
 * Mantenimiento diario: renueva las suscripciones de Microsoft Graph que caducan y
 * drena señales pendientes (solo si existe señal; sin señal → 0 IA).
 */
export async function GET(req: NextRequest) {
  if (!isAuthorized(req)) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  if (!isFirebaseAdminConfigured() || !adminDB) {
    return NextResponse.json({ ok: true, skipped: 'admin_not_configured' });
  }

  const snap = await adminDB.collection('outlookSubscriptions').limit(300).get();
  const uids = Array.from(new Set(snap.docs.map((d) => String(d.data()?.uid || '')).filter(Boolean)));
  let renewed = 0;
  let drained = 0;
  const errors: string[] = [];

  for (const uid of uids) {
    try {
      const r = await renewOutlookSubscriptionIfNeeded(uid);
      if (!r.skipped) renewed += 1;
      const p = await processOutlookSignalForUser(uid, { trigger: 'cron' });
      if (!p.skipped) drained += 1;
    } catch (err) {
      errors.push(err instanceof Error ? err.message : 'error');
    }
  }

  return NextResponse.json({ ok: true, users: uids.length, renewed, drained, errors: errors.slice(0, 10) });
}
