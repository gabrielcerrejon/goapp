import { NextResponse } from 'next/server';
import { verifyAuthToken, AuthError } from '@/lib/utils/auth';
import { isFirebaseAdminConfigured } from '@/lib/firebase/admin';
import { isDevMode } from '@/lib/dev/isDevMode';
import * as devAdapter from '@/lib/dev/adapter';
import { syncUserCollectionDelta } from '@/lib/cache/userDeltaCache';
import { getDateStrInMadrid } from '@/lib/notifications/webPush';
import { ensureMorningDailyReportForUser, readDailyReport } from '@/lib/notifications/dailyReport';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const PRIVATE_HEADERS = {
  'Cache-Control': 'no-store, private',
};

async function resolveUid(request) {
  const authHeader =
    request.headers.get('Authorization') || request.headers.get('authorization');
  if (authHeader?.startsWith('Bearer ')) {
    const decoded = await verifyAuthToken(request);
    return decoded.uid;
  }
  if (isDevMode() && !isFirebaseAdminConfigured()) {
    return 'dev-user1-static-id-12345';
  }
  throw new AuthError('Autenticación requerida para ver el informe diario.', 401);
}

async function readTasks(uid) {
  if (isDevMode() || !isFirebaseAdminConfigured()) {
    return devAdapter.getCollectionArray(`tasks_${uid}`);
  }
  return syncUserCollectionDelta(uid, 'tasks', {
    collectionName: 'tasks',
    idKey: 'id',
    limitCount: 150,
    deltaField: 'updatedAtMs',
    clientWritable: true,
  });
}

export async function GET(request) {
  try {
    const uid = await resolveUid(request);
    const url = new URL(request.url);
    const todayStr = getDateStrInMadrid(new Date());
    const reqDate = String(url.searchParams.get('date') || todayStr).slice(0, 10);
    const dateStr = /^\d{4}-\d{2}-\d{2}$/.test(reqDate) ? reqDate : todayStr;

    let report = await readDailyReport(uid, dateStr);
    if (!report && dateStr === todayStr) {
      const tasks = await readTasks(uid);
      report = await ensureMorningDailyReportForUser(uid, {
        dateStr,
        tasks,
      });
    }

    return NextResponse.json(
      { ok: true, date: dateStr, report: report || null },
      { headers: PRIVATE_HEADERS }
    );
  } catch (error) {
    const status = error instanceof AuthError ? error.status : 500;
    return NextResponse.json(
      { ok: false, error: error.message || 'No se pudo cargar el informe diario.' },
      { status, headers: PRIVATE_HEADERS }
    );
  }
}
