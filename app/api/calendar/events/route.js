import { NextResponse } from 'next/server';
import Groq from 'groq-sdk';
import { adminDB as db, isFirebaseAdminConfigured } from '@/lib/firebase/admin';
import * as devAdapter from '@/lib/dev/adapter';
import { isDevMode } from '@/lib/dev/isDevMode';
import { verifyAuthToken, AuthError } from '@/lib/utils/auth';
import {
  buildGroqPrompt,
  parseGroqString,
  formatCanonicalGroqString,
  matchAssociations,
} from '@/lib/groq/facetParser';
import {
  computeBidirectionalCalendarPlan,
  listGoogleCalendarEvents,
  upsertSingleTaskInGoogleCalendar,
  deleteSingleTaskFromGoogleCalendar,
  parseIcsEvents,
  DEFAULT_ACTIVATION_URL,
} from '@/lib/calendar/twoWaySync';
import { validateExternalIcalUrl } from '@/lib/calendar/icsAuth';
import {
  recordUserDomainMutation,
  syncUserCollectionDelta,
  syncUserSingleDocCached,
} from '@/lib/cache/userDeltaCache';
import {
  getUserGoogleCalendarAccessToken,
  saveUserGoogleCalendarTokens,
} from '@/lib/calendar/googleOAuthStore';
import { markEvaluatedTaskCalendarSynced } from '@/lib/campus/storage';

export const dynamic = 'force-dynamic';

const GCAL_EVENTS_BASE = 'https://www.googleapis.com/calendar/v3/calendars/primary/events';

async function resolveCalendarUid(request, body = {}) {
  const authHeader =
    request.headers.get('Authorization') || request.headers.get('authorization');

  if (authHeader?.startsWith('Bearer ')) {
    const decoded = await verifyAuthToken(request);
    return decoded.uid;
  }
  if (isDevMode() && !isFirebaseAdminConfigured()) {
    return body?.uid || new URL(request.url).searchParams.get('uid') || 'dev-user1-static-id-12345';
  }
  throw new AuthError('Autenticación requerida para acceder al calendario.', 401);
}

async function readUserTasks(uid) {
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

async function readUserFacets(uid) {
  if (isDevMode() || !isFirebaseAdminConfigured()) {
    return devAdapter
      .getCollectionArray(`facetas_${uid}`)
      .filter((f) => f.id !== '__moments_gallery__' && f.kind !== 'moments');
  }
  const items = await syncUserCollectionDelta(uid, 'facets', {
    collectionName: 'facetas',
    idKey: 'id',
    limitCount: 50,
    deltaField: 'updatedAtMs',
    clientWritable: true,
  });
  return items.filter((f) => f.id !== '__moments_gallery__' && f.kind !== 'moments');
}

async function readCalendarIcalUrl(uid) {
  if (isDevMode() || !isFirebaseAdminConfigured()) {
    return devAdapter.getDoc(`campusSync_${uid}`, 'calendarConfig')?.privateIcalUrl || '';
  }
  const cfg = await syncUserSingleDocCached(uid, 'calendarConfig', 'campus', async () => {
    const snap = await db
      .collection('users')
      .doc(uid)
      .collection('campusSync')
      .doc('calendarConfig')
      .get();
    return snap.exists ? snap.data() || {} : {};
  });
  return cfg?.privateIcalUrl || '';
}

async function classifyTaskWithGroq(taskData, facets, groqClient) {
  if (!groqClient || !facets || facets.length === 0) return {};
  try {
    const { systemPrompt, userPrompt } = buildGroqPrompt(taskData, facets);
    const completion = await groqClient.chat.completions.create({
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      model: 'openai/gpt-oss-20b',
      reasoning_effort: 'low',
      temperature: 0.1,
      max_tokens: 300,
    });
    const rawOut = (completion.choices[0]?.message?.content || '').trim();
    const parsed = parseGroqString(rawOut);
    const canonicalOut = formatCanonicalGroqString(parsed) || rawOut.toLowerCase();
    const matched = matchAssociations(parsed, facets);
    const primary = matched[0] || null;

    return {
      groqStatus: 'analyzed',
      groqMessage: 'Asociación conceptual e interpretativa completada.',
      groqOutputRaw: canonicalOut,
      associations: matched,
      facetId: primary ? String(primary.facetId || '').slice(0, 100) : '',
      facetName: primary ? String(primary.facetName || '').slice(0, 150) : '',
      elementId: primary ? String(primary.elementId || '').slice(0, 100) : '',
      elementName: primary ? String(primary.elementName || '').slice(0, 150) : '',
    };
  } catch {
    return {};
  }
}

async function fetchIcsEventsIfConfigured(uid) {
  const rawUrl = await readCalendarIcalUrl(uid);
  if (!rawUrl) return [];
  const validUrl = validateExternalIcalUrl(rawUrl);
  if (!validUrl) return [];

  const res = await fetch(validUrl, { headers: { Accept: 'text/calendar, text/plain' } });
  if (!res.ok) {
    throw new Error(`No se pudo leer tu feed iCal de Google (${res.status}).`);
  }
  const icsText = await res.text();
  const windowStart = Date.now() - 30 * 86400000;
  const windowEnd = Date.now() + 180 * 86400000;
  return parseIcsEvents(icsText, windowStart, windowEnd);
}

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    let token =
      searchParams.get('accessToken') ||
      request.headers.get('X-Google-Access-Token') ||
      '';

    if (!token) {
      const authHeader =
        request.headers.get('Authorization') || request.headers.get('authorization');
      if (authHeader?.startsWith('Bearer ')) {
        const uid = await resolveCalendarUid(request).catch(() => '');
        if (uid) {
          token = await getUserGoogleCalendarAccessToken(uid).catch(() => '');
        }
      }
    }

    if (!token) {
      return NextResponse.json({
        success: true,
        events: [],
        requiresGoogleToken: !isDevMode(),
        source: 'no_token',
        count: 0,
        syncedAt: new Date().toISOString(),
      });
    }

    const gcal = await listGoogleCalendarEvents(token);
    if (!gcal.ok) {
      return NextResponse.json({
        success: false,
        events: [],
        tokenExpired: Boolean(gcal.tokenExpired),
        apiDisabled: Boolean(gcal.apiDisabled),
        insufficientScope: Boolean(gcal.insufficientScope),
        activationUrl: gcal.activationUrl || null,
        error: gcal.googleError || 'No se pudo consultar Google Calendar',
        syncedAt: new Date().toISOString(),
      });
    }

    return NextResponse.json({
      success: true,
      events: gcal.items,
      tokenExpired: false,
      apiDisabled: false,
      source: 'google_calendar_oauth_live',
      count: gcal.items.length,
      syncedAt: new Date().toISOString(),
    });
  } catch (error) {
    return NextResponse.json(
      { error: 'Error al recuperar eventos de Google Calendar', details: error.message },
      { status: 500 }
    );
  }
}

export async function POST(request) {
  try {
    const body = await request.json().catch(() => ({}));
    const uid = await resolveCalendarUid(request, body);
    const rawClientToken = body.accessToken || body.googleAccessToken || '';
    const refreshToken = body.refreshToken || '';
    if (refreshToken || body.providerEmail) {
      await saveUserGoogleCalendarTokens(uid, {
        accessToken: rawClientToken,
        refreshToken,
        email: body.providerEmail || '',
        hasWriteScope: true,
      }).catch(() => {});
    }
    let accessToken = await getUserGoogleCalendarAccessToken(uid, {
      clientAccessToken: rawClientToken,
    });
    const action = body.action || 'two_way_sync';

    // ── Single-task real-time push (Create / Toggle Status / Update -> Google Calendar) ──
    if (action === 'upsert_event') {
      const task = body.task;
      if (!task?.id) {
        return NextResponse.json({ success: true, skipped: true });
      }
      if (!accessToken) {
        return NextResponse.json({ success: true, skipped: true, requiresGoogleToken: true });
      }

      const bodyFacets = Array.isArray(body.facets) ? body.facets : [];
      const facets =
        bodyFacets.length > 0
          ? bodyFacets
          : task.facetId && !task.colorId
          ? await readUserFacets(uid).catch(() => [])
          : [];

      const res = await upsertSingleTaskInGoogleCalendar({ accessToken, task, facets });
      if (!res.ok) {
        return NextResponse.json(
          {
            success: false,
            apiDisabled: Boolean(res.apiDisabled),
            tokenExpired: Boolean(res.tokenExpired),
            insufficientScope: Boolean(res.insufficientScope),
            activationUrl: res.activationUrl || null,
            error: res.googleError || 'No se pudo reflejar el evento en Google Calendar.',
          },
          { status: res.apiDisabled ? 403 : res.tokenExpired ? 401 : 500 }
        );
      }

      if (res.googleEventId) {
        const nowMs = Date.now();
        const patch = {
          googleEventId: res.googleEventId,
          googleHtmlLink: res.googleHtmlLink || null,
          ...(res.colorId ? { googleColorId: String(res.colorId) } : {}),
          googleSyncedAt: new Date(nowMs).toISOString(),
          updatedAtMs: nowMs,
        };
        if (isDevMode() || !isFirebaseAdminConfigured()) {
          const existing = devAdapter.getDoc(`tasks_${uid}`, task.id);
          if (existing) devAdapter.setDoc(`tasks_${uid}`, task.id, { ...existing, ...patch });
        } else {
          await db.collection('users').doc(uid).collection('tasks').doc(task.id).set(patch, { merge: true });
          await recordUserDomainMutation(uid, 'tasks', {
            upsertedDocs: [{ ...task, ...patch, id: task.id }],
            idKey: 'id',
          });
        }
        const campusKey =
          task.campusTaskKey ||
          (String(task.id || '').startsWith('campus_') ? String(task.id).replace(/^campus_/, '') : '');
        if (campusKey) {
          await markEvaluatedTaskCalendarSynced(uid, campusKey, {
            calendarEventId: res.googleEventId,
            calendarHtmlLink: res.googleHtmlLink || null,
          }).catch(() => {});
        }
      }

      return NextResponse.json({
        success: true,
        googleEventId: res.googleEventId,
        googleHtmlLink: res.googleHtmlLink || null,
        colorId: res.colorId || null,
      });
    }

    // ── Single-task real-time delete (Delete in app -> Delete in Google Calendar) ──
    if (action === 'delete_event') {
      if (!accessToken || !body.googleEventId) {
        return NextResponse.json({ success: true, skipped: true });
      }
      const res = await deleteSingleTaskFromGoogleCalendar({
        accessToken,
        googleEventId: body.googleEventId,
      });
      if (!res.ok) {
        return NextResponse.json(
          {
            success: false,
            apiDisabled: Boolean(res.apiDisabled),
            tokenExpired: Boolean(res.tokenExpired),
            activationUrl: res.activationUrl || null,
            error: res.googleError || 'No se pudo eliminar el evento de Google Calendar.',
          },
          { status: res.apiDisabled ? 403 : res.tokenExpired ? 401 : 500 }
        );
      }
      return NextResponse.json({ success: true });
    }

    // ── Full Two-Way Auto-Sync (Google Calendar <-> goapp) ──
    let remoteEvents = [];
    let source = 'none';
    let restApiDisabled = false;
    let activationUrl = null;

    if (accessToken) {
      let gcal = await listGoogleCalendarEvents(accessToken);
      if (!gcal.ok && gcal.tokenExpired) {
        const refreshed = await getUserGoogleCalendarAccessToken(uid, { forceRefresh: true }).catch(() => '');
        if (refreshed && refreshed !== accessToken) {
          accessToken = refreshed;
          gcal = await listGoogleCalendarEvents(accessToken);
        }
      }

      if (gcal.ok) {
        remoteEvents = gcal.items;
        source = 'google_calendar_oauth_live';
      } else if (gcal.apiDisabled) {
        restApiDisabled = true;
        activationUrl = gcal.activationUrl || DEFAULT_ACTIVATION_URL;
      } else if (gcal.tokenExpired) {
        return NextResponse.json(
          {
            success: false,
            tokenExpired: true,
            insufficientScope: Boolean(gcal.insufficientScope),
            error: gcal.insufficientScope
              ? 'Falta permiso de Google Calendar en tu cuenta.'
              : 'La sesión OAuth de Google Calendar caducó.',
          },
          { status: 401 }
        );
      }
    }

    if (restApiDisabled && source === 'none') {
      return NextResponse.json(
        {
          success: false,
          apiDisabled: true,
          activationUrl,
          error:
            'Google Calendar API no está habilitada en tu proyecto Google Cloud (326938899964). Actívala con 1 clic en Google Cloud.',
        },
        { status: 403 }
      );
    }

    if (source === 'none') {
      return NextResponse.json({
        success: true,
        source: 'none',
        apiDisabled: false,
        activationUrl: null,
        importedCount: 0,
        updatedCount: 0,
        deletedCount: 0,
        exportedCount: 0,
        totalEvents: 0,
        syncedAt: new Date().toISOString(),
      });
    }

    const [localTasks, bodyFacets] = await Promise.all([
      readUserTasks(uid),
      Promise.resolve(Array.isArray(body.facets) ? body.facets : []),
    ]);
    const facets = bodyFacets.length > 0 ? bodyFacets : await readUserFacets(uid);

    const plan = computeBidirectionalCalendarPlan(remoteEvents, localTasks, facets);
    const groqApiKey = (process.env.GROQ_API_KEY || '').trim();
    const groqClient = groqApiKey ? new Groq({ apiKey: groqApiKey }) : null;
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();

    let importedCount = 0;
    let updatedCount = 0;
    let deletedCount = 0;
    let exportedCount = 0;

    // 1) Apply INBOUND changes (Google Calendar -> goapp Firestore tasks)
    const tasksToWrite = [];
    for (let i = 0; i < plan.toImportCreate.length; i++) {
      const ev = plan.toImportCreate[i];
      const aiMeta = i < 12 ? await classifyTaskWithGroq(ev, facets, groqClient) : {};
      tasksToWrite.push({
        type: 'create',
        data: {
          title: ev.title,
          description: ev.description,
          location: ev.location || '',
          status: 'pending',
          source: 'google_calendar',
          date: ev.date,
          startIso: ev.startIso || ev.date,
          endIso: ev.endIso || ev.date,
          dueDate: ev.dueDate,
          googleEventId: ev.googleEventId,
          googleHtmlLink: ev.googleHtmlLink || null,
          googleColorId: ev.googleColorId || '',
          googleSyncedAt: nowIso,
          facetId: aiMeta.facetId || '',
          facetName: aiMeta.facetName || '',
          elementId: aiMeta.elementId || '',
          elementName: aiMeta.elementName || '',
          groqStatus: aiMeta.groqStatus || (groqClient ? 'pending' : 'not_connected'),
          groqMessage: aiMeta.groqMessage || '',
          groqOutputRaw: aiMeta.groqOutputRaw || '',
          associations: aiMeta.associations || [],
          appliedDelta: 0,
          userId: uid,
          createdAt: nowIso,
          updatedAt: nowIso,
          updatedAtMs: nowMs,
        },
      });
    }

    // 2) Apply OUTBOUND changes (goapp -> Google Calendar) when REST API is active
    const linkUpdates = [];
    if (source === 'google_calendar_oauth_live' && accessToken) {
      for (const item of plan.toExportCreate.slice(0, 25)) {
        const res = await fetch(GCAL_EVENTS_BASE, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify(item.payload),
        });
        if (res.ok) {
          const createdEv = await res.json().catch(() => ({}));
          if (createdEv.id) {
            exportedCount++;
            linkUpdates.push({
              taskId: item.task.id,
              patch: {
                googleEventId: createdEv.id,
                googleHtmlLink: createdEv.htmlLink || null,
                googleSyncedAt: nowIso,
                updatedAtMs: nowMs,
              },
            });
          }
        }
      }

      for (const item of plan.toExportPatch.slice(0, 25)) {
        let htmlLink = item.remoteHtmlLink || null;
        if (item.needsRemotePatch && item.remoteEventId) {
          const res = await fetch(
            `${GCAL_EVENTS_BASE}/${encodeURIComponent(item.remoteEventId)}`,
            {
              method: 'PATCH',
              headers: {
                Authorization: `Bearer ${accessToken}`,
                'Content-Type': 'application/json',
                Accept: 'application/json',
              },
              body: JSON.stringify(item.payload),
            }
          );
          if (res.ok) {
            const patched = await res.json().catch(() => ({}));
            htmlLink = patched.htmlLink || htmlLink;
            exportedCount++;
          }
        }
        linkUpdates.push({
          taskId: item.task.id,
          patch: {
            googleEventId: item.remoteEventId,
            googleHtmlLink: htmlLink,
            googleSyncedAt: nowIso,
            updatedAtMs: nowMs,
          },
        });
      }
    }

    // Persist all local Firestore / devAdapter mutations cleanly
    if (isDevMode() || !isFirebaseAdminConfigured()) {
      const col = `tasks_${uid}`;
      for (const w of tasksToWrite) {
        const id = `gcal_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        devAdapter.setDoc(col, id, { id, ...w.data });
        importedCount++;
      }
      for (const upd of plan.toImportUpdate) {
        const cur = devAdapter.getDoc(col, upd.taskId);
        if (cur) {
          devAdapter.setDoc(col, upd.taskId, { ...cur, ...upd.patch, updatedAt: nowIso, updatedAtMs: nowMs });
          updatedCount++;
        }
      }
      if (source === 'google_calendar_oauth_live') {
        for (const delId of plan.toDeleteLocal) {
          devAdapter.deleteDoc(col, delId);
          deletedCount++;
        }
      }
      for (const lu of linkUpdates) {
        const cur = devAdapter.getDoc(col, lu.taskId);
        if (cur) devAdapter.setDoc(col, lu.taskId, { ...cur, ...lu.patch });
      }
    } else {
      const tasksCol = db.collection('users').doc(uid).collection('tasks');
      const localTasksById = new Map(localTasks.map((t) => [t.id, t]));
      const upsertedDocsMap = new Map();
      const deletedIds = [];

      let batch = db.batch();
      let ops = 0;
      let totalOps = 0;

      const commitIfFull = async () => {
        if (ops >= 400) {
          await batch.commit();
          batch = db.batch();
          ops = 0;
        }
      };

      for (const w of tasksToWrite) {
        const ref = tasksCol.doc();
        const docPayload = { id: ref.id, ...w.data, updatedAtMs: nowMs };
        batch.set(ref, docPayload);
        upsertedDocsMap.set(ref.id, docPayload);
        importedCount++;
        ops++;
        totalOps++;
        await commitIfFull();
      }
      for (const upd of plan.toImportUpdate) {
        const patch = { ...upd.patch, updatedAt: nowIso, updatedAtMs: nowMs };
        batch.set(tasksCol.doc(upd.taskId), patch, { merge: true });
        const base = upsertedDocsMap.get(upd.taskId) || localTasksById.get(upd.taskId) || { id: upd.taskId };
        upsertedDocsMap.set(upd.taskId, { ...base, ...patch, id: upd.taskId });
        updatedCount++;
        ops++;
        totalOps++;
        await commitIfFull();
      }
      if (source === 'google_calendar_oauth_live') {
        for (const delId of plan.toDeleteLocal) {
          batch.delete(tasksCol.doc(delId));
          deletedIds.push(delId);
          upsertedDocsMap.delete(delId);
          deletedCount++;
          ops++;
          totalOps++;
          await commitIfFull();
        }
      }
      for (const lu of linkUpdates) {
        const patch = { ...lu.patch, updatedAtMs: nowMs };
        batch.set(tasksCol.doc(lu.taskId), patch, { merge: true });
        const base = upsertedDocsMap.get(lu.taskId) || localTasksById.get(lu.taskId) || { id: lu.taskId };
        upsertedDocsMap.set(lu.taskId, { ...base, ...patch, id: lu.taskId });
        ops++;
        totalOps++;
        await commitIfFull();
      }

      if (ops > 0) await batch.commit();

      if (totalOps > 0) {
        await recordUserDomainMutation(uid, 'tasks', {
          upsertedDocs: Array.from(upsertedDocsMap.values()),
          deletedIds,
          idKey: 'id',
        });
      }
    }

    // Mirror Google Calendar event links back into campusEvaluatedTasks so VAXUR triage counts stay exact
    if (linkUpdates.length > 0) {
      const localTasksByIdMap = new Map(localTasks.map((t) => [t.id, t]));
      for (const lu of linkUpdates) {
        const googleEventId = lu.patch?.googleEventId;
        if (!googleEventId) continue;
        const localTask = localTasksByIdMap.get(lu.taskId);
        const campusKey =
          localTask?.campusTaskKey ||
          (String(lu.taskId || '').startsWith('campus_')
            ? String(lu.taskId).replace(/^campus_/, '')
            : '');
        if (campusKey) {
          await markEvaluatedTaskCalendarSynced(uid, campusKey, {
            calendarEventId: googleEventId,
            calendarHtmlLink: lu.patch?.googleHtmlLink || null,
          }).catch(() => {});
        }
      }
    }

    return NextResponse.json({
      success: true,
      source,
      apiDisabled: restApiDisabled,
      activationUrl,
      importedCount,
      updatedCount,
      deletedCount,
      exportedCount,
      totalEvents: remoteEvents.length,
      syncedAt: nowIso,
    });
  } catch (error) {
    const status = error instanceof AuthError ? error.status : 500;
    return NextResponse.json(
      { success: false, error: error.message || 'Error sincronizando Google Calendar' },
      { status }
    );
  }
}
