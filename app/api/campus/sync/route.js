import { NextResponse } from 'next/server';
import { AuthError } from '@/lib/utils/auth';
import {
  normalizeExtensionPayload,
  diffAgainstEvaluatedRegistry,
  synthesizeTaskWithGroq,
} from '@/lib/groq/campusSynthesizer';
import {
  saveCampusSnapshot,
  getEvaluatedTasksMap,
  getUserFacetsForCampus,
  getCampusSyncSettings,
  upsertEvaluatedTasks,
  markEvaluatedTaskCalendarSynced,
} from '@/lib/campus/storage';
import { pushEvaluatedTasksToGoogleCalendar } from '@/lib/campus/googleCalendarPush';
import { buildCampusCorsHeaders, authenticateCampusRequest } from '@/lib/campus/http';

export const dynamic = 'force-dynamic';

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

export async function POST(request) {
  const corsHeaders = buildCampusCorsHeaders(request);
  try {
    const body = await request.json().catch(() => ({}));
    const { uid } = await authenticateCampusRequest(request, body);

    if (!body || typeof body !== 'object' || (!body.courses && !body.notifications && !body.courseTasks)) {
      return NextResponse.json(
        { ok: false, error: 'Payload de Campus Sync inválido o vacío.' },
        { status: 400, headers: corsHeaders }
      );
    }

    // 1. Normalize extension payload and overwrite live snapshot across devices
    const normalized = normalizeExtensionPayload(body);
    const syncStatus = await saveCampusSnapshot(uid, normalized, {
      syncedAt: body.syncedAt,
    });

    // 2. Compare against persistent evaluatedTasks registry (zero duplicates across PCs)
    const [evaluatedMap, userFacets, settings] = await Promise.all([
      getEvaluatedTasksMap(uid),
      getUserFacetsForCampus(uid),
      getCampusSyncSettings(uid),
    ]);

    const { toCreate, toUpdate, unchanged } = diffAgainstEvaluatedRegistry(
      normalized.tasks,
      evaluatedMap
    );

    const candidates = [
      ...toCreate,
      ...toUpdate.map((u) => u.task),
    ].slice(0, 40);

    // 3. Synthesize only NEW or UPDATED tasks/notifications with Groq AI (>50% deliverable rule)
    const synthesized = await mapWithConcurrency(candidates, 2, (task) =>
      synthesizeTaskWithGroq(task, userFacets)
    );

    const savedEntries = await upsertEvaluatedTasks(uid, synthesized, evaluatedMap);

    // 4. Optional immediate Google Calendar push if enabled & caller supplied an OAuth token
    let calendarResult = null;
    const autoAddEnabled = settings?.autoAddToGoogleCalendar !== false;
    if (autoAddEnabled && body.googleAccessToken && savedEntries.length > 0) {
      calendarResult = await pushEvaluatedTasksToGoogleCalendar({
        accessToken: body.googleAccessToken,
        evaluatedTasks: savedEntries,
        markSyncedFn: (taskKey, calInfo) => markEvaluatedTaskCalendarSynced(uid, taskKey, calInfo),
      });
    }

    const latestByKey = { ...evaluatedMap };
    for (const s of savedEntries) {
      latestByKey[s.taskKey] = s;
    }
    const allCurrent = normalized.tasks.map((t) => latestByKey[t.taskKey] || t);
    const pendingCount = allCurrent.filter((t) => {
      const isDeliverable =
        typeof t.isDeliverable === 'boolean'
          ? t.isDeliverable
          : typeof t.deliverableProbability === 'number'
          ? t.deliverableProbability > 50
          : true;
      const isSubmitted = t.status === 'entregada' || t.isSubmitted === true;
      const isPast = Boolean(t.isPastDue || t.status === 'vencida');
      return isDeliverable && !isSubmitted && !isPast;
    }).length;

    return NextResponse.json(
      {
        ok: true,
        syncStatus,
        summary: {
          total_courses: normalized.courses.length,
          total_tasks: normalized.tasks.length,
          pending_tasks: pendingCount,
          total_notifications: normalized.notifications.length,
          newly_evaluated: toCreate.length,
          updated_evaluated: toUpdate.length,
          skipped_duplicates: unchanged.length,
          calendar_pushed: calendarResult
            ? (calendarResult.created || 0) + (calendarResult.updated || 0)
            : 0,
        },
      },
      { headers: corsHeaders }
    );
  } catch (err) {
    const status = err instanceof AuthError ? err.status : 500;
    return NextResponse.json({ ok: false, error: err.message }, { status, headers: corsHeaders });
  }
}
