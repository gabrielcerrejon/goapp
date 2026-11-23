import { NextResponse } from 'next/server';
import { AuthError } from '@/lib/utils/auth';
import {
  DEFAULT_CAMPUS_STALE_MINUTES,
  computeLiveStaleness,
  getCampusStatusAndEvaluatedTasks,
  getEvaluatedTasksMap,
  getUserFacetsForCampus,
  upsertEvaluatedTasks,
  cleanupStaleCampusTasksMirror,
  hydrateLiveTaskFlags,
  saveCampusSyncFailure,
} from '@/lib/campus/storage';
import {
  synthesizeTaskWithGroq,
  buildDeterministicCalendarEvent,
  isNegativeSubmissionStatus,
} from '@/lib/groq/campusSynthesizer';
import { buildCampusCorsHeaders, authenticateCampusRequest } from '@/lib/campus/http';

export const dynamic = 'force-dynamic';

function buildStatusResponsePayload(data, extra = {}) {
  const evaluatedTasks = [...(data?.evaluatedTasks || [])]
    .filter((t) => !t?.isFacultyInternal && t?.audience !== 'faculty_internal')
    .sort((a, b) => String(a.dueIso || '9999').localeCompare(String(b.dueIso || '9999')));

  const pendingDeliverables = evaluatedTasks.filter(
    (t) => t.isDeliverable && !t.isSubmitted && !t.isPastDue
  );
  const submittedDeliverables = evaluatedTasks.filter(
    (t) => t.isDeliverable && t.isSubmitted
  );
  const filteredInfoCount = evaluatedTasks.filter((t) => !t.isDeliverable).length;
  const filteredPastCount = evaluatedTasks.filter(
    (t) => t.isDeliverable && !t.isSubmitted && t.isPastDue
  ).length;
  const syncedCalendarCount = evaluatedTasks.filter(
    (t) => t.isDeliverable && Boolean(t.calendarEventId || t.googleEventId)
  ).length;

  return {
    ok: true,
    cacheVersion: Number(data?.cacheVersion) || 0,
    ...(data?.devMirror ? { devMirror: data.devMirror } : {}),
    syncStatus: data?.syncStatus,
    settings: data?.settings,
    tokenMeta: data?.tokenMeta,
    snapshotMeta: data?.snapshotMeta,
    courses: data?.courses || [],
    notifications: data?.notifications || [],
    evaluatedTasks,
    summary: {
      totalTasks: evaluatedTasks.length,
      pendingTasks: pendingDeliverables.length,
      submittedTasks: submittedDeliverables.length,
      filteredInfoCount,
      filteredPastCount,
      syncedCalendarCount,
    },
    ...extra,
  };
}

async function mapWithConcurrency(items, concurrency, fn) {
  const results = new Array(items.length);
  let idx = 0;
  async function worker() {
    while (idx < items.length) {
      const i = idx++;
      results[i] = await fn(items[i], i);
    }
  }
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, () => worker());
  await Promise.all(workers);
  return results;
}

export async function OPTIONS(request) {
  return new NextResponse(null, { status: 204, headers: buildCampusCorsHeaders(request) });
}

export async function GET(request) {
  const corsHeaders = buildCampusCorsHeaders(request);
  try {
    const { uid } = await authenticateCampusRequest(request);
    const url = new URL(request.url);
    const knownVersion =
      url.searchParams.get('knownVersion') ??
      request.headers.get('X-Campus-Known-Version') ??
      null;
    const force = url.searchParams.get('force') === '1';

    const data = await getCampusStatusAndEvaluatedTasks(uid, DEFAULT_CAMPUS_STALE_MINUTES, {
      knownVersion: force ? null : knownVersion,
      forceManifestCheck: force,
    });

    if (data?.notModified) {
      return NextResponse.json(
        { ok: true, notModified: true, cacheVersion: data.cacheVersion },
        { headers: corsHeaders }
      );
    }

    return NextResponse.json(buildStatusResponsePayload(data), { headers: corsHeaders });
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

    if (body?.action === 'reevaluate') {
      const [evaluatedMap, userFacets] = await Promise.all([
        getEvaluatedTasksMap(uid),
        getUserFacetsForCampus(uid),
      ]);

      const nowMs = Date.now();
      const allExisting = Object.values(evaluatedMap);
      const deterministicFacultyUpdates = [];
      const groqTargets = [];

      for (const rawTask of allExisting) {
        const hydrated = hydrateLiveTaskFlags(rawTask, nowMs);
        if (hydrated.isFacultyInternal) {
          if (
            rawTask.isFacultyInternal !== true ||
            rawTask.audience !== 'faculty_internal' ||
            rawTask.deliverableProbability !== 0 ||
            !rawTask.facultyReason
          ) {
            deterministicFacultyUpdates.push({
              ...hydrated,
              audience: 'faculty_internal',
              isFacultyInternal: true,
              facultyReason:
                hydrated.facultyReason ||
                rawTask.classificationReason ||
                'Tarea interna docente reservada al Área Confidencial.',
              itemKind: 'faculty_internal',
              deliverableProbability: 0,
              isDeliverable: false,
              shouldAddToCalendar: false,
            });
          }
          continue;
        }

        const hadFalseSubmitted =
          rawTask.status === 'entregada' && isNegativeSubmissionStatus(rawTask.submissionStatus);
        const preparedTask = hadFalseSubmitted
          ? {
              ...rawTask,
              status: hydrated.status,
              isSubmitted: false,
              calendarEvent: buildDeterministicCalendarEvent({
                ...rawTask,
                status: hydrated.status,
                isSubmitted: false,
              }),
            }
          : rawTask;

        const needsGroq =
          Boolean(body.forceAll) ||
          typeof rawTask.deliverableProbability !== 'number' ||
          !rawTask.audience ||
          hadFalseSubmitted;

        if (needsGroq) {
          groqTargets.push(preparedTask);
        }
      }


      const MAX_LIVE_GROQ_CALLS = 12;
      const reevaluated =
        groqTargets.length > 0
          ? await mapWithConcurrency(groqTargets, 4, (task, idx) =>
              synthesizeTaskWithGroq(
                task,
                userFacets,
                idx >= MAX_LIVE_GROQ_CALLS ? { apiKey: '' } : {}
              )
            )
          : [];

      const combinedUpdated = [...deterministicFacultyUpdates, ...reevaluated];
      if (combinedUpdated.length > 0) {
        await upsertEvaluatedTasks(uid, combinedUpdated, evaluatedMap, userFacets);
      }
      await cleanupStaleCampusTasksMirror(uid);

      const fresh = await getCampusStatusAndEvaluatedTasks(uid, DEFAULT_CAMPUS_STALE_MINUTES);
      return NextResponse.json(
        buildStatusResponsePayload(fresh, { reevaluatedCount: combinedUpdated.length }),
        { headers: corsHeaders }
      );
    }

    const rawSyncStatus = await saveCampusSyncFailure(uid, {
      status: body.status || 'AUTH_REQUIRED',
      is_stale: body.is_stale !== false,
      reason: body.reason || 'Sesión cerrada en Aula Virtual: resultados desactualizados.',
      attempted_at: body.attempted_at,
      universityId: body.universityId,
    });
    const syncStatus = computeLiveStaleness(rawSyncStatus, DEFAULT_CAMPUS_STALE_MINUTES);
    return NextResponse.json({ ok: true, syncStatus }, { headers: corsHeaders });
  } catch (err) {
    const status = err instanceof AuthError ? err.status : 500;
    return NextResponse.json({ ok: false, error: err.message }, { status, headers: corsHeaders });
  }
}
