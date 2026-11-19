import { NextResponse } from 'next/server';
import { AuthError } from '@/lib/utils/auth';
import {
  getCampusStatusAndEvaluatedTasks,
  getEvaluatedTasksMap,
  getUserFacetsForCampus,
  upsertEvaluatedTasks,
  saveCampusSyncFailure,
} from '@/lib/campus/storage';
import { synthesizeTaskWithGroq } from '@/lib/groq/campusSynthesizer';
import { buildCampusCorsHeaders, authenticateCampusRequest } from '@/lib/campus/http';

export const dynamic = 'force-dynamic';

function buildStatusResponsePayload(data, extra = {}) {
  const evaluatedTasks = [...(data?.evaluatedTasks || [])].sort((a, b) =>
    String(a.dueIso || '9999').localeCompare(String(b.dueIso || '9999'))
  );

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
    (t) => t.isDeliverable && Boolean(t.calendarEventId)
  ).length;

  return {
    ok: true,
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
    const data = await getCampusStatusAndEvaluatedTasks(uid, 45);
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

      const allExisting = Object.values(evaluatedMap);
      const targets = (
        body.forceAll
          ? allExisting
          : allExisting.filter((t) => typeof t.deliverableProbability !== 'number')
      ).slice(0, 25);

      if (targets.length > 0) {
        const reevaluated = await mapWithConcurrency(targets, 2, (task) =>
          synthesizeTaskWithGroq(task, userFacets)
        );
        await upsertEvaluatedTasks(uid, reevaluated, evaluatedMap);
      }

      const fresh = await getCampusStatusAndEvaluatedTasks(uid, 45);
      return NextResponse.json(
        buildStatusResponsePayload(fresh, { reevaluatedCount: targets.length }),
        { headers: corsHeaders }
      );
    }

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
