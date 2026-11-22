import { NextResponse } from 'next/server';
import { AuthError } from '@/lib/utils/auth';
import {
  normalizeExtensionPayload,
  diffAgainstEvaluatedRegistry,
  applyDeterministicTaskStateUpdate,
  synthesizeTaskWithGroq,
} from '@/lib/groq/campusSynthesizer';
import {
  saveCampusSnapshot,
  saveCampusDeltaHeartbeat,
  saveCampusDiffStats,
  getEvaluatedTasksMap,
  getUserFacetsForCampus,
  getCampusSyncSettings,
  upsertEvaluatedTasks,
  cleanupStaleCampusTasksMirror,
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

    // 0. Fast zero-change delta heartbeat from extension -> 0 AI calls, 0 snapshot overwrite
    if (body?.deltaHeartbeat === true) {
      const unchangedCount = Number(body?.unchangedCount || 0);
      const lastDiff = {
        added: 0,
        updatedSemantic: 0,
        updatedStateOnly: 0,
        unchanged: unchangedCount,
        removed: 0,
        aiCallsMade: 0,
        aiCallsSaved: unchangedCount,
        syncedAt: body.syncedAt || new Date().toISOString(),
      };
      const syncStatus = await saveCampusDeltaHeartbeat(uid, {
        syncedAt: body.syncedAt,
        universityId: body.university?.id,
        unchangedCount,
        lastDiff,
      });

      if (!syncStatus) {
        return NextResponse.json(
          { ok: false, requiresFullSnapshot: true, error: 'Se requiere sincronización completa inicial.' },
          { status: 409, headers: corsHeaders }
        );
      }

      // 0 lecturas a `campusEvaluatedTasks` en heartbeat sin cambios: usar resumen cacheado en syncStatus
      const cachedSummary = syncStatus.cachedSummary || {};
      const totalTasks = Number(cachedSummary.total_tasks ?? unchangedCount) || 0;
      const pendingCount = Number(cachedSummary.pending_tasks ?? 0) || 0;

      return NextResponse.json(
        {
          ok: true,
          deltaHeartbeat: true,
          syncStatus,
          summary: {
            total_tasks: totalTasks,
            pending_tasks: pendingCount,
            newly_evaluated: 0,
            updated_evaluated: 0,
            updated_state_only: 0,
            skipped_duplicates: unchangedCount,
            ai_calls_made: 0,
            ai_calls_saved: unchangedCount,
            calendar_pushed: 0,
          },
        },
        { headers: corsHeaders }
      );
    }

    if (!body || typeof body !== 'object' || (!body.courses && !body.notifications && !body.courseTasks)) {
      return NextResponse.json(
        { ok: false, error: 'Payload de Campus Sync inválido o vacío.' },
        { status: 400, headers: corsHeaders }
      );
    }

    // 1. Normalize extension payload and overwrite live snapshot across devices
    const normalized = normalizeExtensionPayload(body);
    const scrapedCourseIds = new Set(
      (normalized.courses || []).map((c) => Number(c.id)).filter(Boolean)
    );

    const [evaluatedMap, userFacets, settings] = await Promise.all([
      getEvaluatedTasksMap(uid),
      getUserFacetsForCampus(uid),
      getCampusSyncSettings(uid),
    ]);

    // 2. Compare new state vs stored evaluatedTasks registry (set subtraction A - B)
    const {
      toCreate,
      toUpdateSemantic,
      toUpdateStateOnly,
      unchanged,
      removedKeys,
      diffStats,
    } = diffAgainstEvaluatedRegistry(normalized.tasks, evaluatedMap, {
      scrapedCourseIds,
    });

    // Only call Groq AI for brand-new or semantically altered items (cap live LLM calls to avoid rate-limit hangs; evaluate remainder deterministically)
    const aiTargets = [
      ...toCreate,
      ...toUpdateSemantic.map((u) => u.task),
    ];

    const MAX_LIVE_GROQ_CALLS = 12;
    const synthesized =
      aiTargets.length > 0
        ? await mapWithConcurrency(aiTargets, 3, (task, idx) =>
            synthesizeTaskWithGroq(
              task,
              userFacets,
              idx >= MAX_LIVE_GROQ_CALLS ? { apiKey: '' } : {}
            )
          )
        : [];

    // Items whose only change was status (e.g. pendiente -> entregada) or deadline update deterministically at 0 AI cost
    const deterministicStateUpdates = toUpdateStateOnly.map(({ existing, task }) =>
      applyDeterministicTaskStateUpdate(existing, task)
    );

    const missingAssociation = unchanged.filter(t => t.isDeliverable && (t.courseMappingVersion !== 1 || !t.facetAssociation?.elementId));
    const allUpserts = [...synthesized, ...deterministicStateUpdates, ...missingAssociation];
    const savedEntries = await upsertEvaluatedTasks(uid, allUpserts, evaluatedMap, userFacets);

    const latestByKey = { ...evaluatedMap };
    for (const s of savedEntries) {
      latestByKey[s.taskKey] = s;
    }

    if (allUpserts.length > 0 || removedKeys.length > 0) {
      await cleanupStaleCampusTasksMirror(uid, latestByKey);
    }

    const lastDiff = {
      added: diffStats.added,
      updatedSemantic: diffStats.updatedSemantic,
      updatedStateOnly: diffStats.updatedStateOnly,
      unchanged: diffStats.unchanged,
      removed: diffStats.removed,
      aiCallsMade: synthesized.length,
      aiCallsSaved: diffStats.aiCallsSaved,
      syncedAt: body.syncedAt || new Date().toISOString(),
    };

    const allCurrent = normalized.tasks.map((t) => latestByKey[t.taskKey] || t);
    const pendingCount = allCurrent.filter((t) => {
      if (t.isFacultyInternal || t.audience === 'faculty_internal') return false;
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

    const cachedSummary = {
      total_tasks: normalized.tasks.length,
      pending_tasks: pendingCount,
    };

    const syncStatus = await saveCampusSnapshot(uid, normalized, {
      syncedAt: body.syncedAt,
      lastDiff,
      summary: cachedSummary,
    });
    await saveCampusDiffStats(uid, lastDiff, cachedSummary);

    // 4. Optional immediate Google Calendar push if enabled & caller supplied an OAuth token
    let calendarResult = null;
    const autoAddEnabled = settings?.autoAddToGoogleCalendar !== false;
    const studentSavedEntries = savedEntries.filter(
      (s) => !s.isFacultyInternal && s.audience !== 'faculty_internal'
    );
    if (autoAddEnabled && body.googleAccessToken && studentSavedEntries.length > 0) {
      calendarResult = await pushEvaluatedTasksToGoogleCalendar({
        accessToken: body.googleAccessToken,
        evaluatedTasks: studentSavedEntries,
        markSyncedFn: (taskKey, calInfo) => markEvaluatedTaskCalendarSynced(uid, taskKey, calInfo),
      });
    }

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
          updated_evaluated: toUpdateSemantic.length,
          updated_state_only: toUpdateStateOnly.length,
          removed_count: removedKeys.length,
          skipped_duplicates: unchanged.length,
          ai_calls_made: synthesized.length,
          ai_calls_saved: diffStats.aiCallsSaved,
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
