import { NextResponse } from 'next/server';
import { verifyAuthToken, AuthError } from '@/lib/utils/auth';
import { adminDB, isFirebaseAdminConfigured } from '@/lib/firebase/admin';
import * as devAdapter from '@/lib/dev/adapter';
import { isDevMode } from '@/lib/dev/isDevMode';
import { createCalendarFeedSignature, validateExternalIcalUrl } from '@/lib/calendar/icsAuth';
import {
  recordUserDomainMutation,
  syncUserSingleDocCached,
} from '@/lib/cache/userDeltaCache';

export const dynamic = 'force-dynamic';

async function authenticateCalendarConfigRequest(request) {
  const authHeader =
    request.headers.get('Authorization') || request.headers.get('authorization');

  if (authHeader?.startsWith('Bearer ')) {
    const decoded = await verifyAuthToken(request);
    return decoded.uid;
  }
  if (isDevMode() && !isFirebaseAdminConfigured()) {
    return 'dev-user1-static-id-12345';
  }
  throw new AuthError('Autenticación requerida.', 401);
}

function buildFeedUrl(request, uid) {
  const origin = new URL(request.url).origin;
  const sig = createCalendarFeedSignature(uid);
  return `${origin}/api/calendar/feed?uid=${encodeURIComponent(uid)}&sig=${encodeURIComponent(sig)}`;
}

async function readCalendarConfig(uid) {
  if (isDevMode() || !isFirebaseAdminConfigured()) {
    return devAdapter.getDoc(`campusSync_${uid}`, 'calendarConfig') || { privateIcalUrl: '' };
  }
  const cached = await syncUserSingleDocCached(uid, 'calendarConfig', 'campus', async () => {
    const snap = await adminDB
      .collection('users')
      .doc(uid)
      .collection('campusSync')
      .doc('calendarConfig')
      .get();
    return snap.exists ? snap.data() || { privateIcalUrl: '' } : { privateIcalUrl: '' };
  });
  return cached || { privateIcalUrl: '' };
}

export async function GET(request) {
  try {
    const uid = await authenticateCalendarConfigRequest(request);
    const cfg = await readCalendarConfig(uid);
    return NextResponse.json({
      ok: true,
      privateIcalUrl: cfg.privateIcalUrl || '',
      updatedAt: cfg.updatedAt || null,
      feedUrl: buildFeedUrl(request, uid),
    });
  } catch (err) {
    const status = err instanceof AuthError ? err.status : 500;
    return NextResponse.json({ ok: false, error: err.message }, { status });
  }
}

export async function POST(request) {
  try {
    const uid = await authenticateCalendarConfigRequest(request);
    const body = await request.json().catch(() => ({}));
    const validatedUrl =
      body?.privateIcalUrl === ''
        ? ''
        : validateExternalIcalUrl(body?.privateIcalUrl || '');

    const docData = {
      privateIcalUrl: validatedUrl || '',
      updatedAt: new Date().toISOString(),
      updatedAtMs: Date.now(),
    };

    if (isDevMode() || !isFirebaseAdminConfigured()) {
      devAdapter.setDoc(`campusSync_${uid}`, 'calendarConfig', docData);
    } else {
      await adminDB
        .collection('users')
        .doc(uid)
        .collection('campusSync')
        .doc('calendarConfig')
        .set(docData, { merge: true });
      await recordUserDomainMutation(uid, 'campus', {
        docPatches: { calendarConfig: docData },
      });
    }

    return NextResponse.json({
      ok: true,
      ...docData,
      feedUrl: buildFeedUrl(request, uid),
    });
  } catch (err) {
    const status = err instanceof AuthError ? err.status : 400;
    return NextResponse.json({ ok: false, error: err.message }, { status });
  }
}
