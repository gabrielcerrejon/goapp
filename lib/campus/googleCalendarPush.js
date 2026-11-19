const GCAL_EVENTS_BASE = 'https://www.googleapis.com/calendar/v3/calendars/primary/events';

/**
 * Look up an existing Google Calendar event by privateExtendedProperty campusTaskKey to guarantee zero duplicates.
 */
async function findExistingEventByTaskKey(accessToken, taskKey, fetchImpl) {
  const url = `${GCAL_EVENTS_BASE}?privateExtendedProperty=${encodeURIComponent(
    `campusTaskKey=${taskKey}`
  )}&maxResults=5`;

  const res = await fetchImpl(url, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: 'application/json',
    },
  });

  if (res.status === 401 || res.status === 403) {
    return { tokenExpired: true, event: null };
  }
  if (!res.ok) return { tokenExpired: false, event: null };
  const data = await res.json();
  const item = Array.isArray(data?.items) ? data.items.find((ev) => ev.status !== 'cancelled') : null;
  return { tokenExpired: false, event: item || null };
}

/**
 * Push unsynced or updated evaluated university tasks into Google Calendar using the user's chosen calendar color.
 */
export async function pushEvaluatedTasksToGoogleCalendar({
  accessToken,
  evaluatedTasks = [],
  markSyncedFn = null,
  fetchImpl = fetch,
  now = new Date(),
}) {
  if (!accessToken) {
    throw new Error('Se requiere accessToken de Google Calendar con permiso de escritura.');
  }

  const nowMs = now instanceof Date ? now.getTime() : Date.now();
  let created = 0;
  let updated = 0;
  let skipped = 0;
  let failed = 0;
  const events = [];

  for (const task of evaluatedTasks) {
    const cal = task.calendarEvent;
    if (!cal?.startIso || !cal?.endIso) {
      skipped++;
      continue;
    }

    const prob =
      typeof task.deliverableProbability === 'number'
        ? task.deliverableProbability
        : task.shouldAddToCalendar
        ? 100
        : 0;
    const isDeliverable = prob > 50 && task.itemKind !== 'info_notification';
    if (!isDeliverable) {
      skipped++;
      continue;
    }

    const isSubmitted = task.status === 'entregada' || task.isSubmitted === true;
    const endMs = new Date(cal.endIso).getTime();
    const isPastDue = Number.isFinite(endMs) && endMs < nowMs;

    // Already submitted: only PATCH if a calendar event already exists (to mark [ENTREGADA]); never POST new
    if (isSubmitted && !task.calendarEventId) {
      skipped++;
      continue;
    }

    // Never add past-due unsubmitted deliverables to Google Calendar
    if (!isSubmitted && isPastDue) {
      skipped++;
      continue;
    }

    // Already synced with exact same contentHash -> skip cleanly
    if (task.calendarEventId && task.calendarSyncedHash === task.contentHash) {
      skipped++;
      continue;
    }

    let targetEventId = task.calendarEventId || null;

    // Anti-duplicate fallback check directly against Google Calendar before creating
    if (!targetEventId) {
      const lookup = await findExistingEventByTaskKey(accessToken, task.taskKey, fetchImpl);
      if (lookup.tokenExpired) {
        return { ok: false, tokenExpired: true, created, updated, skipped, failed, events };
      }
      if (lookup.event?.id) {
        targetEventId = lookup.event.id;
      }
    }

    const eventBody = {
      summary: cal.summary,
      description: cal.description,
      ...(cal.colorId ? { colorId: String(cal.colorId) } : {}),
      start: {
        dateTime: cal.startIso,
        timeZone: cal.timeZone || 'Europe/Madrid',
      },
      end: {
        dateTime: cal.endIso,
        timeZone: cal.timeZone || 'Europe/Madrid',
      },
      extendedProperties: {
        private: {
          campusTaskKey: task.taskKey,
          source: 'goapp_campus_sync',
        },
      },
      reminders: {
        useDefault: false,
        overrides: [
          { method: 'popup', minutes: 1440 }, // 24 hours before
          { method: 'popup', minutes: 120 },  // 2 hours before
        ],
      },
    };

    const isPatch = Boolean(targetEventId);
    const endpoint = isPatch
      ? `${GCAL_EVENTS_BASE}/${encodeURIComponent(targetEventId)}`
      : GCAL_EVENTS_BASE;

    const res = await fetchImpl(endpoint, {
      method: isPatch ? 'PATCH' : 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(eventBody),
    });

    if (res.status === 401 || res.status === 403) {
      return { ok: false, tokenExpired: true, created, updated, skipped, failed, events };
    }

    if (!res.ok) {
      failed++;
      continue;
    }

    const savedEvent = await res.json();
    if (isPatch) updated++;
    else created++;

    if (typeof markSyncedFn === 'function') {
      await markSyncedFn(task.taskKey, {
        calendarEventId: savedEvent.id,
        calendarHtmlLink: savedEvent.htmlLink || null,
        calendarSyncedHash: task.contentHash,
        calendarSyncedAt: new Date().toISOString(),
      });
    }

    events.push({
      taskKey: task.taskKey,
      eventId: savedEvent.id,
      htmlLink: savedEvent.htmlLink || null,
      action: isPatch ? 'updated' : 'created',
      colorId: savedEvent.colorId || cal.colorId || null,
    });
  }

  return {
    ok: true,
    tokenExpired: false,
    created,
    updated,
    skipped,
    failed,
    events,
  };
}
