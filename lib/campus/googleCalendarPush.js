import { detectFacultyInternalTask } from '@/lib/groq/campusSynthesizer';
import { resolveTaskColor } from '@/lib/facets/colors';

const GCAL_EVENTS_BASE = 'https://www.googleapis.com/calendar/v3/calendars/primary/events';
const GOOGLE_TOKENINFO_URL = 'https://www.googleapis.com/oauth2/v3/tokeninfo';
const WRITE_SCOPES = new Set([
  'https://www.googleapis.com/auth/calendar',
  'https://www.googleapis.com/auth/calendar.events',
]);

function toGoogleCalendarUtcStamp(isoString) {
  if (!isoString) return '';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

/**
 * Builds a direct Google Calendar Web intent URL (`calendar.google.com/calendar/render?action=TEMPLATE...`)
 * so events can be opened/saved in Google Calendar even when `calendar-json.googleapis.com` is not enabled in GCP.
 */
export function buildGoogleCalendarTemplateUrl(cal = {}) {
  const startStamp = toGoogleCalendarUtcStamp(cal.startIso);
  const endStamp = toGoogleCalendarUtcStamp(cal.endIso);
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: String(cal.summary || 'Entrega universitaria').slice(0, 140),
    details: String(cal.description || '').slice(0, 1200),
    ctz: cal.timeZone || 'Europe/Madrid',
  });
  if (startStamp && endStamp) {
    params.set('dates', `${startStamp}/${endStamp}`);
  }
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

export async function parseGoogleErrorResponse(res) {
  const errData = await res.json().catch(() => ({}));
  const reason = String(errData?.error?.errors?.[0]?.reason || '');
  const message = String(errData?.error?.message || '');
  const combined = `${reason} ${message}`.toLowerCase();

  if (
    res.status === 403 &&
    /accessnotconfigured|has not been used|is disabled|service_disabled/i.test(combined)
  ) {
    return {
      apiDisabled: true,
      tokenExpired: false,
      insufficientScope: false,
      reasonCode: reason || 'accessNotConfigured',
      googleError: message || 'Google Calendar API deshabilitada en Google Cloud.',
    };
  }

  if (
    res.status === 403 &&
    (/insufficient|permission|scope|unauthorized/i.test(combined) || !reason)
  ) {
    return {
      apiDisabled: false,
      tokenExpired: true,
      insufficientScope: true,
      reasonCode: reason || 'insufficientPermissions',
      googleError: message || 'Falta permiso de escritura (calendar.events).',
    };
  }

  return {
    apiDisabled: false,
    tokenExpired: true,
    insufficientScope: false,
    reasonCode: reason || 'expired_token',
    googleError: message || `HTTP ${res.status}`,
  };
}

/**
 * Verify OAuth access token via Google tokeninfo to distinguish expiry vs missing write scope.
 */
export async function verifyGoogleCalendarToken(accessToken, fetchImpl = fetch) {
  if (!accessToken) {
    return { valid: false, tokenExpired: true, insufficientScope: false, reasonCode: 'missing_token' };
  }
  try {
    const res = await fetchImpl(
      `${GOOGLE_TOKENINFO_URL}?access_token=${encodeURIComponent(accessToken)}`,
      { headers: { Accept: 'application/json' } }
    );
    if (!res.ok) {
      return { valid: false, tokenExpired: true, insufficientScope: false, reasonCode: 'expired_token' };
    }
    const info = await res.json().catch(() => ({}));
    const scopes = String(info?.scope || '')
      .split(/\s+/)
      .filter(Boolean);
    const hasWriteScope = scopes.some((s) => WRITE_SCOPES.has(s));
    if (!hasWriteScope) {
      return {
        valid: false,
        tokenExpired: true,
        insufficientScope: true,
        reasonCode: 'insufficient_scope',
        scope: info?.scope || '',
      };
    }
    return { valid: true, scope: info?.scope || '', expiresIn: Number(info?.expires_in || 0) };
  } catch {
    // Network fallback: allow direct Calendar call to adjudicate
    return { valid: true, skippedCheck: true };
  }
}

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
    const diag = await parseGoogleErrorResponse(res);
    return { ...diag, event: null };
  }
  if (!res.ok) return { tokenExpired: false, apiDisabled: false, insufficientScope: false, event: null };
  const data = await res.json();
  const item = Array.isArray(data?.items) ? data.items.find((ev) => ev.status !== 'cancelled') : null;
  return { tokenExpired: false, apiDisabled: false, insufficientScope: false, event: item || null };
}

function isWebFallbackEventId(eventId) {
  return typeof eventId === 'string' && eventId.startsWith('gcal_web_');
}

/**
 * Push unsynced or updated evaluated university tasks into Google Calendar using the user's chosen calendar color.
 * If the Google Cloud project has `calendar-json.googleapis.com` disabled (`accessNotConfigured`),
 * seamlessly falls back to direct Google Calendar web template links + local calendar sync so Refresh never errors out.
 */
export async function pushEvaluatedTasksToGoogleCalendar({
  accessToken,
  evaluatedTasks = [],
  facets = [],
  markSyncedFn = null,
  fetchImpl = fetch,
  now = new Date(),
  allowWebFallback = true,
}) {
  if (!accessToken) {
    throw new Error('Se requiere accessToken de Google Calendar con permiso de escritura.');
  }

  const nowMs = now instanceof Date ? now.getTime() : Date.now();
  let created = 0;
  let updated = 0;
  let skipped = 0;
  let failed = 0;
  let useWebFallbackMode = false;
  const events = [];

  for (const task of evaluatedTasks) {
    if (
      task?.isFacultyInternal === true ||
      task?.audience === 'faculty_internal' ||
      detectFacultyInternalTask(task).isFacultyInternal
    ) {
      skipped++;
      continue;
    }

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

    const existingRealEventId =
      task.calendarEventId && !isWebFallbackEventId(task.calendarEventId)
        ? task.calendarEventId
        : null;

    let targetEventId = existingRealEventId;

    if (!useWebFallbackMode && !targetEventId) {
      const lookup = await findExistingEventByTaskKey(accessToken, task.taskKey, fetchImpl);
      if (lookup.apiDisabled) {
        if (allowWebFallback) {
          useWebFallbackMode = true;
        } else {
          return {
            ok: false,
            tokenExpired: false,
            apiDisabled: true,
            insufficientScope: false,
            reasonCode: lookup.reasonCode || 'accessNotConfigured',
            googleError: lookup.googleError || '',
            created,
            updated,
            skipped,
            failed,
            events,
          };
        }
      } else if (lookup.tokenExpired) {
        return {
          ok: false,
          tokenExpired: true,
          apiDisabled: false,
          insufficientScope: Boolean(lookup.insufficientScope),
          reasonCode: lookup.reasonCode || '',
          googleError: lookup.googleError || '',
          created,
          updated,
          skipped,
          failed,
          events,
        };
      } else if (lookup.event?.id) {
        targetEventId = lookup.event.id;
      }
    }

    if (!useWebFallbackMode) {
      const facetColor = resolveTaskColor(
        {
          facetId: task.facetAssociation?.facetId || '',
          facetName: task.facetAssociation?.facetName || '',
        },
        facets
      );
      const effectiveColorId = facetColor?.colorId || cal.colorId;
      const eventBody = {
        summary: cal.summary,
        description: cal.description,
        ...(effectiveColorId ? { colorId: String(effectiveColorId) } : {}),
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
            { method: 'popup', minutes: 1440 },
            { method: 'popup', minutes: 120 },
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
        const diag = await parseGoogleErrorResponse(res);
        if (diag.apiDisabled && allowWebFallback) {
          useWebFallbackMode = true;
        } else {
          return {
            ok: false,
            tokenExpired: Boolean(diag.tokenExpired),
            apiDisabled: Boolean(diag.apiDisabled),
            insufficientScope: Boolean(diag.insufficientScope),
            reasonCode: diag.reasonCode || '',
            googleError: diag.googleError || '',
            created,
            updated,
            skipped,
            failed,
            events,
          };
        }
      } else if (!res.ok) {
        failed++;
        continue;
      } else {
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
        continue;
      }
    }

    // Seamless fallback when Google Cloud project has calendar-json.googleapis.com disabled
    if (useWebFallbackMode) {
      const wasExisting = Boolean(task.calendarEventId);
      const fallbackEventId = task.calendarEventId || `gcal_web_${task.taskKey}`;
      const htmlLink = buildGoogleCalendarTemplateUrl(cal);

      if (wasExisting) updated++;
      else created++;

      if (typeof markSyncedFn === 'function') {
        await markSyncedFn(task.taskKey, {
          calendarEventId: fallbackEventId,
          calendarHtmlLink: htmlLink,
          calendarSyncedHash: task.contentHash,
          calendarSyncedAt: new Date().toISOString(),
        });
      }

      events.push({
        taskKey: task.taskKey,
        eventId: fallbackEventId,
        htmlLink,
        action: wasExisting ? 'updated' : 'created',
        fallbackMode: 'gcal_web_template',
      });
    }
  }

  return {
    ok: true,
    tokenExpired: false,
    apiDisabled: false,
    ...(useWebFallbackMode ? { fallbackMode: 'gcal_web_template' } : {}),
    created,
    updated,
    skipped,
    failed,
    events,
  };
}
