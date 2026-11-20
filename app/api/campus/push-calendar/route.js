import { NextResponse } from 'next/server';
import { AuthError } from '@/lib/utils/auth';
import {
  getEvaluatedTasksMap,
  markEvaluatedTaskCalendarSynced,
} from '@/lib/campus/storage';
import {
  pushEvaluatedTasksToGoogleCalendar,
  verifyGoogleCalendarToken,
} from '@/lib/campus/googleCalendarPush';
import { buildCampusCorsHeaders, authenticateCampusRequest } from '@/lib/campus/http';
import { getUserGoogleCalendarAccessToken } from '@/lib/calendar/googleOAuthStore';

export const dynamic = 'force-dynamic';

export async function OPTIONS(request) {
  return new NextResponse(null, { status: 204, headers: buildCampusCorsHeaders(request) });
}

export async function POST(request) {
  const corsHeaders = buildCampusCorsHeaders(request);
  try {
    const body = await request.json().catch(() => ({}));
    const { uid } = await authenticateCampusRequest(request, body);
    const rawAccessToken =
      body.googleAccessToken ||
      body.accessToken ||
      request.headers.get('X-Google-Access-Token') ||
      '';
    const accessToken = await getUserGoogleCalendarAccessToken(uid, {
      clientAccessToken: rawAccessToken,
    });

    if (!accessToken) {
      return NextResponse.json(
        {
          ok: false,
          requiresGoogleToken: true,
          error: 'Se requiere permiso de Google Calendar para añadir las entregas.',
        },
        { status: 400, headers: corsHeaders }
      );
    }

    const tokenCheck = await verifyGoogleCalendarToken(accessToken);
    if (!tokenCheck.valid) {
      return NextResponse.json(
        {
          ok: false,
          tokenExpired: true,
          insufficientScope: Boolean(tokenCheck.insufficientScope),
          reasonCode: tokenCheck.reasonCode || 'expired_token',
          error: tokenCheck.insufficientScope
            ? 'Tu sesión actual de Google no incluye permiso de escritura en Calendar. Autoriza el acceso en la ventana de Google.'
            : 'El token de Google Calendar ha caducado. Autoriza de nuevo con Google.',
        },
        { status: 401, headers: corsHeaders }
      );
    }

    const [evaluatedMap, facets] = await Promise.all([
      getEvaluatedTasksMap(uid),
      import('@/lib/cache/userDeltaCache').then(({ syncUserCollectionDelta }) =>
        syncUserCollectionDelta(uid, 'facets', {
          collectionName: 'facetas',
          idKey: 'id',
          limitCount: 50,
          deltaField: 'updatedAtMs',
          clientWritable: true,
        }).catch(() => [])
      ),
    ]);
    const allTasks = Object.values(evaluatedMap);
    const targetTasks = Array.isArray(body.taskKeys) && body.taskKeys.length > 0
      ? allTasks.filter((t) => body.taskKeys.includes(t.taskKey))
      : allTasks;

    const result = await pushEvaluatedTasksToGoogleCalendar({
      accessToken,
      evaluatedTasks: targetTasks,
      facets,
      markSyncedFn: (taskKey, calInfo) => markEvaluatedTaskCalendarSynced(uid, taskKey, calInfo),
    });

    if (result.apiDisabled) {
      return NextResponse.json(
        {
          ok: false,
          apiDisabled: true,
          reasonCode: result.reasonCode || 'accessNotConfigured',
          details: result.googleError || '',
          error: 'Google Calendar API no está activada en el proyecto de Firebase / Google Cloud.',
        },
        { status: 403, headers: corsHeaders }
      );
    }

    if (result.tokenExpired) {
      return NextResponse.json(
        {
          ok: false,
          tokenExpired: true,
          insufficientScope: Boolean(result.insufficientScope),
          reasonCode: result.reasonCode || '',
          details: result.googleError || '',
          error: result.insufficientScope
            ? 'Falta permiso de escritura en Google Calendar. Marca la casilla de Google Calendar al autorizar tu cuenta.'
            : 'El token de Google Calendar ha caducado o no tiene permiso de escritura.',
          created: result.created,
          updated: result.updated,
        },
        { status: 401, headers: corsHeaders }
      );
    }

    return NextResponse.json(
      {
        ok: true,
        fallbackMode: result.fallbackMode || null,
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
