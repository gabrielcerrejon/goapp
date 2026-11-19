import { NextResponse } from 'next/server';
import { AuthError } from '@/lib/utils/auth';
import {
  getCampusStatusAndEvaluatedTasks,
  saveCampusSyncFailure,
} from '@/lib/campus/storage';
import { buildCampusCorsHeaders, authenticateCampusRequest } from '@/lib/campus/http';

export const dynamic = 'force-dynamic';

export async function OPTIONS(request) {
  return new NextResponse(null, { status: 204, headers: buildCampusCorsHeaders(request) });
}

export async function GET(request) {
  const corsHeaders = buildCampusCorsHeaders(request);
  try {
    const { uid } = await authenticateCampusRequest(request);
    const data = await getCampusStatusAndEvaluatedTasks(uid, 45);
    const evaluatedTasks = (data?.evaluatedTasks || []).sort((a, b) =>
      String(a.dueIso || '9999').localeCompare(String(b.dueIso || '9999'))
    );

    const pendingCount = evaluatedTasks.filter((t) => t.status === 'pendiente').length;
    const syncedCalendarCount = evaluatedTasks.filter((t) => Boolean(t.calendarEventId)).length;

    return NextResponse.json(
      {
        ok: true,
        syncStatus: data?.syncStatus,
        tokenMeta: data?.tokenMeta,
        snapshotMeta: data?.snapshotMeta,
        courses: data?.courses || [],
        notifications: data?.notifications || [],
        evaluatedTasks,
        summary: {
          totalTasks: evaluatedTasks.length,
          pendingTasks: pendingCount,
          syncedCalendarCount,
        },
      },
      { headers: corsHeaders }
    );
  } catch (err) {
    const status = err instanceof AuthError ? err.status : 500;
    return NextResponse.json({ ok: false, error: err.message }, { status, headers: corsHeaders });
  }
}

export async function POST(request) {
  const corsHeaders = buildCampusCorsHeaders(request);
  try {
    const body = await request.json().catch(() => ({}));
    const { uid } = await authenticateCampusRequest(request, body);
    const syncStatus = await saveCampusSyncFailure(uid, {
      status: body.status || 'AUTH_REQUIRED',
      is_stale: body.is_stale !== false,
      reason: body.reason || 'Sesión cerrada en Aula Virtual: resultados desactualizados.',
      attempted_at: body.attempted_at,
      universityId: body.universityId,
    });
    return NextResponse.json({ ok: true, syncStatus }, { headers: corsHeaders });
  } catch (err) {
    const status = err instanceof AuthError ? err.status : 500;
    return NextResponse.json({ ok: false, error: err.message }, { status, headers: corsHeaders });
  }
}
