import { parseGoogleErrorResponse } from '@/lib/campus/googleCalendarPush';
import { resolveTaskColor } from '@/lib/facets/colors';

const GCAL_EVENTS_BASE = 'https://www.googleapis.com/calendar/v3/calendars/primary/events';
const DEFAULT_ACTIVATION_URL =
  'https://console.developers.google.com/apis/api/calendar-json.googleapis.com/overview?project=326938899964';
const MADRID_TZ = 'Europe/Madrid';

function unfoldIcsLines(icsText) {
  return String(icsText || '')
    .replace(/\r\n/g, '\n')
    .replace(/\n[ \t]/g, '');
}

function unescapeIcsValue(val) {
  return String(val || '')
    .replace(/\\n/gi, '\n')
    .replace(/\\,/g, ',')
    .replace(/\\;/g, ';')
    .replace(/\\\\/g, '\\')
    .trim();
}

function escapeIcsValue(val) {
  return String(val || '')
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function parseIcsDateToIso(rawVal) {
  const val = String(rawVal || '').trim();
  if (!val) return null;

  // YYYYMMDD (all-day event)
  const dayMatch = val.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (dayMatch) {
    return `${dayMatch[1]}-${dayMatch[2]}-${dayMatch[3]}T09:00:00+01:00`;
  }

  // YYYYMMDDTHHMMSSZ or YYYYMMDDTHHMMSS
  const dtMatch = val.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z?)$/i);
  if (dtMatch) {
    const [, y, m, d, hh, mm, ss, z] = dtMatch;
    if (z) {
      return new Date(Date.UTC(Number(y), Number(m) - 1, Number(d), Number(hh), Number(mm), Number(ss))).toISOString();
    }
    return `${y}-${m}-${d}T${hh}:${mm}:${ss}+01:00`;
  }

  const fallback = new Date(val);
  return Number.isNaN(fallback.getTime()) ? null : fallback.toISOString();
}

/**
 * Parses an RFC 5545 .ics calendar string into normalized Google-Calendar-compatible events
 * bounded to [windowStartMs, windowEndMs].
 */
export function parseIcsEvents(icsText, windowStartMs, windowEndMs) {
  const lines = unfoldIcsLines(icsText).split('\n');
  const events = [];
  let current = null;

  for (const rawLine of lines) {
    const line = rawLine.trimEnd();
    if (line === 'BEGIN:VEVENT') {
      current = {};
      continue;
    }
    if (line === 'END:VEVENT') {
      if (current && current.status !== 'CANCELLED' && current.start) {
        const startMs = new Date(current.start).getTime();
        if (
          Number.isFinite(startMs) &&
          (!Number.isFinite(windowStartMs) || startMs >= windowStartMs) &&
          (!Number.isFinite(windowEndMs) || startMs <= windowEndMs)
        ) {
          events.push({
            id: current.uid || `ics_${startMs}_${(current.summary || '').slice(0, 20)}`,
            title: current.summary || 'Evento de Google Calendar',
            description: current.description || '',
            location: current.location || '',
            start: current.start,
            end: current.end || current.start,
            allDay: Boolean(current.allDay),
            source: 'google_calendar',
          });
        }
      }
      current = null;
      continue;
    }

    if (!current) continue;
    const colonIdx = line.indexOf(':');
    if (colonIdx === -1) continue;
    const propPart = line.slice(0, colonIdx).toUpperCase();
    const valPart = line.slice(colonIdx + 1);
    const propName = propPart.split(';')[0];

    if (propName === 'UID') current.uid = unescapeIcsValue(valPart);
    else if (propName === 'SUMMARY') current.summary = unescapeIcsValue(valPart);
    else if (propName === 'DESCRIPTION') current.description = unescapeIcsValue(valPart);
    else if (propName === 'LOCATION') current.location = unescapeIcsValue(valPart);
    else if (propName === 'STATUS') current.status = valPart.trim().toUpperCase();
    else if (propName === 'DTSTART') {
      current.allDay = /^\d{8}$/.test(valPart.trim());
      current.start = parseIcsDateToIso(valPart);
    } else if (propName === 'DTEND') {
      current.end = parseIcsDateToIso(valPart);
    }
  }

  return events;
}

function toIcsUtcStamp(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

/**
 * Serializes user tasks (manual, campus deliverables, calendar items) as RFC 5545 .ics feed
 * so Google Calendar can subscribe to updates automatically via URL.
 */
export function buildIcsCalendarFeed(tasks = [], calendarName = 'You Got This') {
  const nowStamp = toIcsUtcStamp(new Date().toISOString());
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//You Got This//Calendar Sync//ES',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsValue(calendarName)}`,
    `X-WR-TIMEZONE:${MADRID_TZ}`,
  ];

  for (const t of tasks) {
    if (!t || t.isFacultyInternal || t.audience === 'faculty_internal') continue;
    if (t.source === 'google_calendar') continue; // Do not echo Google Calendar's own events back into the export feed
    const range = taskEventRange(t);
    if (!range) continue;
    const allDay = !!range.start.date;
    const dtStart = allDay ? range.start.date.replace(/-/g, '') : toIcsUtcStamp(range.start.dateTime);
    const dtEnd = allDay ? range.end.date.replace(/-/g, '') : toIcsUtcStamp(range.end.dateTime);

    const statusPrefix = t.status === 'completed' ? '[COMPLETADA] ' : '';
    const summary = `${statusPrefix}${t.title || 'Bloque'}`;
    const descParts = [];
    if (t.facetName) descParts.push(`Dimensión: ${t.facetName}`);
    if (t.description) descParts.push(t.description);
    if (t.moodleUrl) descParts.push(`Enlace: ${t.moodleUrl}`);

    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${escapeIcsValue(`ygt_${t.id || t.campusTaskKey || dtStart}@yougotthis.app`)}`);
    lines.push(`DTSTAMP:${nowStamp}`);
    lines.push(`DTSTART${allDay ? ';VALUE=DATE' : ''}:${dtStart}`);
    lines.push(`DTEND${allDay ? ';VALUE=DATE' : ''}:${dtEnd}`);
    lines.push(`SUMMARY:${escapeIcsValue(summary)}`);
    if (descParts.length > 0) {
      lines.push(`DESCRIPTION:${escapeIcsValue(descParts.join('\n'))}`);
    }
    lines.push(`STATUS:${t.status === 'missed' ? 'CANCELLED' : 'CONFIRMED'}`);
    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

function taskEventRange(task) {
  const raw = task.date || task.dueDate || task.startIso;
  const civil = /^\d{4}-\d\d-\d\d$/;
  if (civil.test(task.startIso || raw) && (!task.endIso || civil.test(task.endIso))) {
    const day = task.startIso || raw;
    const next = new Date(day + 'T12:00:00Z');
    if (!Number.isFinite(next.getTime()) || next.toISOString().slice(0, 10) !== day) return null;
    next.setUTCDate(next.getUTCDate() + 1);
    return { start: { date: day }, end: { date: task.endIso > day ? task.endIso : next.toISOString().slice(0, 10) } };
  }
  const end = new Date(task.endIso || raw);
  const start = task.startIso ? new Date(task.startIso) : new Date(end.getTime() - 3600000);
  if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime())) return null;
  return { start: { dateTime: start.toISOString(), timeZone: MADRID_TZ },
    end: { dateTime: new Date(end > start ? end.getTime() : start.getTime() + 3600000).toISOString(), timeZone: MADRID_TZ } };
}

function buildGoogleEventPayloadFromTask(task, facets = []) {
  const range = taskEventRange(task);

  const prefix = task.status === 'completed' ? '[COMPLETADA] ' : '';
  const summary = `${prefix}${task.title || 'Bloque'}`.slice(0, 180);
  const descLines = [];
  if (task.facetName) descLines.push(`Dimensión: ${task.facetName}`);
  if (task.elementName) descLines.push(`Subfaceta: ${task.elementName}`);
  if (task.description) descLines.push(String(task.description).slice(0, 800));
  if (task.moodleUrl) descLines.push(`Enlace: ${task.moodleUrl}`);

  const resolvedColor = resolveTaskColor(task, facets);

  return {
    summary,
    description: descLines.join('\n'),
    ...(resolvedColor?.colorId ? { colorId: String(resolvedColor.colorId) } : {}),
    ...range,
    extendedProperties: {
      private: {
        goappTaskId: String(task.id || ''),
        ...(task.campusTaskKey ? { campusTaskKey: String(task.campusTaskKey) } : {}),
        source: 'goapp_two_way',
      },
    },
  };
}

function normalizeTitleKey(str) {
  return String(str || '')
    .replace(/^\[(?:COMPLETADA|ENTREGADA)\]\s*/i, '')
    .trim()
    .toLowerCase();
}

/**
 * Computes deterministic bidirectional diff between Google Calendar remote events and local tasks.
 */
export function computeBidirectionalCalendarPlan(remoteEvents = [], localTasks = [], facets = []) {
  const activeRemote = remoteEvents.filter((ev) => ev?.status !== 'cancelled');
  const remoteById = new Map();
  const remoteByGoappTaskId = new Map();
  const remoteByCampusKey = new Map();
  const remoteByTitleDate = new Map();

  for (const ev of activeRemote) {
    if (ev.id) remoteById.set(ev.id, ev);
    const priv = ev.extendedProperties?.private || {};
    if (priv.goappTaskId) remoteByGoappTaskId.set(priv.goappTaskId, ev);
    if (priv.campusTaskKey) remoteByCampusKey.set(priv.campusTaskKey, ev);
    const evStart = ev.start?.dateTime || ev.start?.date || ev.start || '';
    const dateKey = String(evStart).slice(0, 10);
    const titleKey = normalizeTitleKey(ev.summary || ev.title);
    if (titleKey && dateKey) remoteByTitleDate.set(`${titleKey}|${dateKey}`, ev);
  }

  const localByGoogleId = new Map();
  const localByTitleDate = new Map();
  for (const t of localTasks) {
    if (t.googleEventId) localByGoogleId.set(t.googleEventId, t);
    const dateKey = String(t.dueDate || t.date || '').slice(0, 10);
    const titleKey = normalizeTitleKey(t.title);
    if (titleKey && dateKey) localByTitleDate.set(`${titleKey}|${dateKey}`, t);
  }

  const toImportCreate = [];
  const toImportUpdate = [];
  const remoteIdsSeen = new Set();

  for (const ev of activeRemote) {
    const priv = ev.extendedProperties?.private || {};
    const startRaw = ev.start?.dateTime || ev.start?.date || ev.start || '';
    const endRaw = ev.end?.dateTime || ev.end?.date || ev.end || startRaw;
    const dueDate = String(startRaw).slice(0, 10);
    const title = String(ev.summary || ev.title || 'Evento de Google Calendar').trim();
    const matchedById =
      localByGoogleId.get(ev.id) ||
      (priv.goappTaskId ? localTasks.find((t) => t.id === priv.goappTaskId) : null) ||
      (priv.campusTaskKey ? localTasks.find((t) => t.campusTaskKey === priv.campusTaskKey) : null);
    const matchedByTitle =
      !matchedById && dueDate ? localByTitleDate.get(`${normalizeTitleKey(title)}|${dueDate}`) : null;
    const existingLocal = matchedById || matchedByTitle;

    if (ev.id) remoteIdsSeen.add(ev.id);

    if (!existingLocal) {
      toImportCreate.push({
        title: title.slice(0, 200),
        description: String(ev.description || '').trim().slice(0, 2000),
        location: String(ev.location || '').trim().slice(0, 200),
        date: startRaw.length === 10 ? `${startRaw}T09:00:00+01:00` : startRaw,
        startIso: startRaw,
        endIso: endRaw,
        dueDate,
        source: 'google_calendar',
        googleEventId: ev.id,
        googleHtmlLink: ev.htmlLink || null,
        googleColorId: ev.colorId ? String(ev.colorId) : '',
      });
    } else if (existingLocal.source === 'google_calendar') {
      const nextDate = startRaw.length === 10 ? `${startRaw}T09:00:00+01:00` : startRaw;
      const incomingColorId = ev.colorId ? String(ev.colorId) : '';
      const changed =
        normalizeTitleKey(existingLocal.title) !== normalizeTitleKey(title) ||
        String(existingLocal.dueDate || '').slice(0, 10) !== dueDate ||
        String(existingLocal.description || '').trim() !== String(ev.description || '').trim() ||
        (incomingColorId && String(existingLocal.googleColorId || '') !== incomingColorId);
      if (changed) {
        toImportUpdate.push({
          taskId: existingLocal.id,
          patch: {
            title: title.slice(0, 200),
            description: String(ev.description || '').trim().slice(0, 2000),
            location: String(ev.location || '').trim().slice(0, 200),
            date: nextDate,
            startIso: startRaw,
            endIso: endRaw,
            dueDate,
            googleEventId: ev.id,
            googleHtmlLink: ev.htmlLink || existingLocal.googleHtmlLink || null,
            ...(incomingColorId ? { googleColorId: incomingColorId } : {}),
          },
        });
      }
    }
  }

  // Detect events imported from Google Calendar that were removed remotely
  const toDeleteLocal = [];
  for (const t of localTasks) {
    if (t.source === 'google_calendar' && t.googleEventId && !remoteIdsSeen.has(t.googleEventId)) {
      toDeleteLocal.push(t.id);
    }
  }

  // Outbound: local tasks (manual/campus) that don't yet exist on Google Calendar or changed after sync
  const toExportCreate = [];
  const toExportPatch = [];
  for (const t of localTasks) {
    if (!t || t.isFacultyInternal || t.audience === 'faculty_internal') continue;
    if (t.status === 'missed' || (!t.date && !t.dueDate && !t.startIso)) continue;

    // For tasks imported from Google Calendar, allow outbound color patch only when a facet color is configured
    if (t.source === 'google_calendar') {
      const expectedColor = resolveTaskColor(t, facets)?.colorId || '';
      const existingRemote = t.googleEventId ? remoteById.get(t.googleEventId) : null;
      if (
        existingRemote &&
        expectedColor &&
        String(existingRemote.colorId || '') !== String(expectedColor)
      ) {
        toExportPatch.push({
          task: t,
          remoteEventId: existingRemote.id,
          remoteHtmlLink: existingRemote.htmlLink || null,
          needsRemotePatch: true,
          payload: { colorId: String(expectedColor) },
        });
      }
      continue;
    }

    if (!taskEventRange(t)) continue;
    const existingRemote =
      (t.googleEventId && remoteById.get(t.googleEventId)) ||
      remoteByGoappTaskId.get(t.id) ||
      (t.campusTaskKey && remoteByCampusKey.get(t.campusTaskKey)) ||
      (t.dueDate && remoteByTitleDate.get(`${normalizeTitleKey(t.title)}|${String(t.dueDate).slice(0, 10)}`));

    if (!existingRemote) {
      toExportCreate.push({ task: t, payload: buildGoogleEventPayloadFromTask(t, facets) });
    } else {
      const expectedPrefix = t.status === 'completed' ? '[COMPLETADA] ' : '';
      const remoteTitle = String(existingRemote.summary || existingRemote.title || '');
      const localExpectedTitle = `${expectedPrefix}${t.title || ''}`.slice(0, 180);
      const expectedColorId = resolveTaskColor(t, facets)?.colorId || '';
      const colorChanged =
        Boolean(expectedColorId) &&
        String(existingRemote.colorId || '') !== String(expectedColorId);
      const needsTitleSync = t.source === 'manual' && remoteTitle !== localExpectedTitle;
      const needsLinkOrSync = !t.googleEventId || needsTitleSync || colorChanged;
      if (needsLinkOrSync) {
        toExportPatch.push({
          task: t,
          remoteEventId: existingRemote.id,
          remoteHtmlLink: existingRemote.htmlLink || null,
          needsRemotePatch: needsTitleSync || colorChanged,
          payload: buildGoogleEventPayloadFromTask(t, facets),
        });
      }
    }
  }

  return {
    toImportCreate,
    toImportUpdate,
    toDeleteLocal,
    toExportCreate,
    toExportPatch,
  };
}

/**
 * Fetches Google Calendar REST events (30 days back to 180 days ahead).
 */
export async function listGoogleCalendarEvents(accessToken, fetchImpl = fetch) {
  const timeMin = new Date(Date.now() - 30 * 86400000).toISOString();
  const timeMax = new Date(Date.now() + 180 * 86400000).toISOString();
  const url = `${GCAL_EVENTS_BASE}?timeMin=${encodeURIComponent(
    timeMin
  )}&timeMax=${encodeURIComponent(timeMax)}&singleEvents=true&orderBy=startTime&maxResults=250`;

  const res = await fetchImpl(url, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: 'application/json',
    },
  });

  if (res.status === 401 || res.status === 403) {
    const diag = await parseGoogleErrorResponse(res);
    return {
      ok: false,
      ...diag,
      activationUrl: diag.apiDisabled ? DEFAULT_ACTIVATION_URL : null,
      items: [],
    };
  }

  if (!res.ok) {
    return {
      ok: false,
      apiDisabled: false,
      tokenExpired: false,
      googleError: `HTTP ${res.status}`,
      items: [],
    };
  }

  const data = await res.json().catch(() => ({}));
  return {
    ok: true,
    items: Array.isArray(data?.items) ? data.items : [],
  };
}

/**
 * Creates or updates a single task event in Google Calendar (real-time "viceversa").
 */
export async function upsertSingleTaskInGoogleCalendar({
  accessToken,
  task,
  facets = [],
  fetchImpl = fetch,
}) {
  if (!accessToken || !task) return { ok: false, skipped: true };
  if (task.isFacultyInternal || task.audience === 'faculty_internal') {
    return { ok: false, skipped: true };
  }

  if (!taskEventRange(task)) return { ok: true, skipped: true };
  const eventBody = buildGoogleEventPayloadFromTask(task, facets);
  const existingId = task.googleEventId || null;
  const endpoint = existingId
    ? `${GCAL_EVENTS_BASE}/${encodeURIComponent(existingId)}`
    : GCAL_EVENTS_BASE;

  const res = await fetchImpl(endpoint, {
    method: existingId ? 'PATCH' : 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(eventBody),
  });

  if (res.status === 401 || res.status === 403) {
    const diag = await parseGoogleErrorResponse(res);
    return {
      ok: false,
      ...diag,
      activationUrl: diag.apiDisabled ? DEFAULT_ACTIVATION_URL : null,
    };
  }
  if (!res.ok) {
    return { ok: false, googleError: `HTTP ${res.status}` };
  }

  const saved = await res.json().catch(() => ({}));
  return {
    ok: true,
    googleEventId: saved.id || existingId,
    googleHtmlLink: saved.htmlLink || null,
    colorId: saved.colorId || eventBody.colorId || null,
  };
}

/**
 * Deletes a linked Google Calendar event when removed in goapp.
 */
export async function deleteSingleTaskFromGoogleCalendar({
  accessToken,
  googleEventId,
  fetchImpl = fetch,
}) {
  if (!accessToken || !googleEventId) return { ok: false, skipped: true };

  const res = await fetchImpl(`${GCAL_EVENTS_BASE}/${encodeURIComponent(googleEventId)}`, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: 'application/json',
    },
  });

  if (res.status === 404 || res.status === 410 || res.status === 204 || res.ok) {
    return { ok: true };
  }
  if (res.status === 401 || res.status === 403) {
    const diag = await parseGoogleErrorResponse(res);
    return {
      ok: false,
      ...diag,
      activationUrl: diag.apiDisabled ? DEFAULT_ACTIVATION_URL : null,
    };
  }
  return { ok: false, googleError: `HTTP ${res.status}` };
}

export { DEFAULT_ACTIVATION_URL };
