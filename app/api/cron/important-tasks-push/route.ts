import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { adminDB, isFirebaseAdminConfigured } from '@/lib/firebase/admin';
import { dispatchImportantTasksPushForUser } from '@/lib/notifications/pushServerStore';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function verifyCronSecret(req: NextRequest): { authorized: boolean; error?: string; status?: number } {
  const configuredSecret = process.env.CRON_SECRET?.trim();
  if (!configuredSecret) {
    return {
      authorized: false,
      error: "Falta la clave 'CRON_SECRET' en las variables de entorno del servidor.",
      status: 500,
    };
  }
  const authHeader = req.headers.get('authorization') || '';
  const bearerMatch = authHeader.match(/^Bearer\s+(.+)$/i);
  const candidate = (bearerMatch?.[1] || '').trim();
  if (!candidate) {
    return { authorized: false, error: 'Unauthorized', status: 401 };
  }
  const expectedBuf = Buffer.from(configuredSecret, 'utf8');
  const candidateBuf = Buffer.from(candidate, 'utf8');
  if (
    expectedBuf.length !== candidateBuf.length ||
    !crypto.timingSafeEqual(expectedBuf, candidateBuf)
  ) {
    return { authorized: false, error: 'Unauthorized', status: 401 };
  }
  return { authorized: true };
}

export async function GET(req: NextRequest) {
  const auth = verifyCronSecret(req);
  if (!auth.authorized) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status || 401 });
  }

  if (!isFirebaseAdminConfigured() || !adminDB) {
    return NextResponse.json({ ok: true, skipped: 'admin_not_configured', processedUsers: 0 });
  }

  try {
    const snap = await adminDB
      .collectionGroup('pushSettings')
      .where('enabled', '==', true)
      .limit(200)
      .get();

    const uids = new Set<string>();
    for (const docSnap of snap.docs) {
      const parentUserRef = docSnap.ref.parent.parent;
      const uid = docSnap.data()?.uid || parentUserRef?.id;
      if (uid) uids.add(String(uid));
    }

    let sentUsers = 0;
    let totalSentDevices = 0;

    for (const uid of uids) {
      const res = await dispatchImportantTasksPushForUser(uid, {
        isTest: false,
        respectDailyDedupe: true,
        morningReport: true,
      }).catch(() => null);
      if (res && typeof res.sentCount === 'number' && res.sentCount > 0) {
        sentUsers += 1;
        totalSentDevices += res.sentCount;
      }
    }

    return NextResponse.json({
      ok: true,
      subscribedUsersChecked: uids.size,
      sentUsers,
      totalSentDevices,
      ranAt: new Date().toISOString(),
    });
  } catch (err: any) {
    return NextResponse.json(
      { ok: false, error: err?.message || 'Cron push execution failed' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  return GET(req);
}
