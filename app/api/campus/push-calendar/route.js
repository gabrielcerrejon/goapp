import { NextResponse } from 'next/server';
import { AuthError } from '@/lib/utils/auth';
import {
  getEvaluatedTasksMap,
  markEvaluatedTaskCalendarSynced,
} from '@/lib/campus/storage';
import { pushEvaluatedTasksToGoogleCalendar } from '@/lib/campus/googleCalendarPush';
import { buildCampusCorsHeaders, authenticateCampusRequest } from '@/lib/campus/http';

export const dynamic = 'force-dynamic';

export async function OPTIONS(request) {
  return new NextResponse(null, { status: 204, headers: buildCampusCorsHeaders(request) });
}

export async function POST(request) {
  const corsHeaders = buildCampusCorsHeaders(request);
  try {
    const body = await request.json().catch(() => ({}));
    const { uid } = await authenticateCampusRequest(request, body);
    const accessToken =
      body.googleAccessToken ||
      body.accessToken ||
      request.headers.get('X-Google-Access-Token') ||
      '';

    if (!accessToken) {
      return NextResponse.json(
        {
          ok: false,
          requiresGoogleToken: true,
          error: 'Se requiere permiso de Google Calendar para añadir las entregas en rojo.',
        },
        { status: 400, headers: corsHeaders }
      );
    }

    const evaluatedMap = await getEvaluatedTasksMap(uid);
    const allTasks = Object.values(evaluatedMap);
    const targetTasks = Array.isArray(body.taskKeys) && body.taskKeys.length > 0
      ? allTasks.filter((t) => body.taskKeys.includes(t.taskKey))
      : allTasks;

    const result = await pushEvaluatedTasksToGoogleCalendar({
      accessToken,
      evaluatedTasks: targetTasks,
      markSyncedFn: (taskKey, calInfo) => markEvaluatedTaskCalendarSynced(uid, taskKey, calInfo),
    });

    if (result.tokenExpired) {
      return NextResponse.json(
        {
          ok: false,
          tokenExpired: true,
          error: 'El token de Google Calendar ha caducado o no tiene permiso de escritura.',
          created: result.created,
          updated: result.updated,
        },
        { status: 401, headers: corsHeaders }
      );
    }

    return NextResponse.json(
      {
        ok: true,
        created: result.created,
        updated: result.updated,
        skipped: result.skipped,
        failed: result.failed,
        events: result.events,
      },
      { headers: corsHeaders }
    );
  } catch (err) {
    const status = err instanceof AuthError ? err.status : 500;
    return NextResponse.json({ ok: false, error: err.message }, { status, headers: corsHeaders });
  }
}
