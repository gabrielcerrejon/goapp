import { describe, it, expect, vi } from 'vitest';
import {
  stripHtml,
  parseSpanishMoodleDate,
  extractDeadlineDetails,
  buildDeterministicTaskKey,
  computeTaskContentHash,
  normalizeExtensionPayload,
  buildDeterministicCalendarEvent,
  diffAgainstEvaluatedRegistry,
} from '../../lib/groq/campusSynthesizer';
import { pushEvaluatedTasksToGoogleCalendar } from '../../lib/campus/googleCalendarPush';

describe('Campus Sync Synthesizer & Anti-Duplicate Calendar Engine', () => {
  const refNow = new Date('2026-11-19T10:00:00+01:00');

  it('limpia etiquetas HTML en fechas del timeline de Moodle', () => {
    const raw = '<a href="https://www.aulavirtual.urjc.es/moodle/calendar/view.php?view=day">martes, 1 diciembre</a>, 23:00';
    expect(stripHtml(raw)).toBe('martes, 1 diciembre, 23:00');
    const iso = parseSpanishMoodleDate(raw, refNow);
    expect(iso).toBe('2026-12-01T23:00:00+01:00');
  });

  it('parsea fechas completas, relativas (Hoy / Mañana) y cambio de año académico', () => {
    expect(parseSpanishMoodleDate('domingo, 15 de noviembre de 2026, 23:59', refNow)).toBe(
      '2026-11-15T23:59:00+01:00'
    );
    expect(parseSpanishMoodleDate('Mañana, 11:03', refNow)).toBe(
      '2026-11-20T11:03:00+01:00'
    );
    expect(parseSpanishMoodleDate('Hoy, 13:00', refNow)).toBe(
      '2026-11-19T13:00:00+01:00'
    );
    expect(parseSpanishMoodleDate('jueves, 14 enero, 23:00', refNow)).toBe(
      '2027-01-14T23:00:00+01:00'
    );
  });

  it('extrae fecha límite principal y entrega tardía de notificaciones españolas', () => {
    const msg =
      'Temática trabajo asignatura, del curso 2356 - ALEACIONES AEROESPACIALES - MAÑANA A - 1Q venció el domingo, 15 de noviembre de 2026, 23:59. Puede que aún pueda entregarla el domingo, 22 de noviembre de 2026, 23:59.';
    const res = extractDeadlineDetails(msg, refNow);
    expect(res.dueIso).toBe('2026-11-15T23:59:00+01:00');
    expect(res.lateDueIso).toBe('2026-11-22T23:59:00+01:00');
  });

  it('genera claves deterministas e ignora duplicados aunque el snapshot se sobrescriba desde otro ordenador', () => {
    const payload = {
      university: { id: 'urjc', shortName: 'URJC' },
      courses: [
        {
          id: 254066,
          fullname: '2356 - SISTEMAS DE PROPULSION - MAÑANA A - 1Q',
          teachers: [{ name: 'JOSÉ MANUEL GALÁN CASTELA' }],
        },
      ],
      courseTasks: [
        {
          type: 'assign',
          courseId: 254066,
          title: 'Trabajo por Equipos Entrega Parcial se cierra',
          url: 'https://www.aulavirtual.urjc.es/moodle/mod/assign/view.php?id=11330629',
          dueDateText: '<a href="#">martes, 1 diciembre</a>, 23:00',
          submissionStatus: 'Agregar entrega',
        },
      ],
      notifications: [],
    };

    const normalized = normalizeExtensionPayload(payload, refNow);
    expect(normalized.tasks).toHaveLength(1);
    const task = normalized.tasks[0];
    expect(task.taskKey).toBe('urjc_assign_11330629');
    expect(task.title).toBe('Trabajo por Equipos Entrega Parcial');
    expect(task.courseShort).toBe('Sistemas de Propulsion');

    const cal = buildDeterministicCalendarEvent(task);
    expect(cal.colorId).toBe('11'); // Rojo universidad
    expect(cal.summary).toBe('[Sistemas de Propulsion] Trabajo por Equipos Entrega Parcial');
    expect(cal.startIso).toBe('2026-12-01T22:00:00+01:00');
    expect(cal.endIso).toBe('2026-12-01T23:00:00+01:00');
    expect(cal.description).toContain('[CAMPUS_SYNC_KEY:urjc_assign_11330629]');

    // Simular segunda sincronización desde otro PC sin cambios -> debe detectarse como unchanged
    const evaluatedMap = {
      [task.taskKey]: {
        ...task,
        contentHash: task.contentHash,
        calendarEventId: 'gcal_existing_1',
        calendarSyncedHash: task.contentHash,
      },
    };
    const diffSame = diffAgainstEvaluatedRegistry(normalized.tasks, evaluatedMap);
    expect(diffSame.toCreate).toHaveLength(0);
    expect(diffSame.toUpdate).toHaveLength(0);
    expect(diffSame.unchanged).toHaveLength(1);

    // Si el profesor cambia la fecha límite, contentHash cambia -> pasa a toUpdate
    const modifiedTask = {
      ...task,
      dueIso: '2026-12-05T23:00:00+01:00',
    };
    modifiedTask.contentHash = computeTaskContentHash(modifiedTask);
    const diffUpdated = diffAgainstEvaluatedRegistry([modifiedTask], evaluatedMap);
    expect(diffUpdated.toUpdate).toHaveLength(1);
  });

  it('crea eventos rojos (#11), actualiza si cambia hash, salta duplicados y adopta eventos previos por extendedProperties', async () => {
    const taskNew = {
      taskKey: 'urjc_assign_100',
      title: 'Entrega 1',
      status: 'pendiente',
      shouldAddToCalendar: true,
      contentHash: 'hash_v1',
      calendarEvent: {
        colorId: '11',
        summary: '[Propulsión] Entrega 1',
        description: 'Desc\n[CAMPUS_SYNC_KEY:urjc_assign_100]',
        startIso: '2026-12-01T22:00:00+01:00',
        endIso: '2026-12-01T23:00:00+01:00',
        timeZone: 'Europe/Madrid',
      },
    };

    const taskUnchanged = {
      ...taskNew,
      taskKey: 'urjc_assign_200',
      contentHash: 'hash_same',
      calendarEventId: 'evt_already_200',
      calendarSyncedHash: 'hash_same',
    };

    const taskAdoptedAndPatched = {
      ...taskNew,
      taskKey: 'urjc_assign_300',
      contentHash: 'hash_v2',
      calendarEventId: null,
    };

    const fetchCalls: Array<{ url: string; method: string; body?: any }> = [];
    const mockFetch = vi.fn(async (url: string, init: any = {}) => {
      const method = init.method || 'GET';
      const parsedBody = init.body ? JSON.parse(init.body) : undefined;
      fetchCalls.push({ url, method, body: parsedBody });

      if (method === 'GET' && url.includes('urjc_assign_100')) {
        return new Response(JSON.stringify({ items: [] }), { status: 200 });
      }
      if (method === 'GET' && url.includes('urjc_assign_300')) {
        return new Response(
          JSON.stringify({ items: [{ id: 'gcal_preexisting_300', status: 'confirmed' }] }),
          { status: 200 }
        );
      }
      if (method === 'POST') {
        return new Response(
          JSON.stringify({ id: 'gcal_created_100', htmlLink: 'https://calendar.google.com/e/100' }),
          { status: 200 }
        );
      }
      if (method === 'PATCH') {
        return new Response(
          JSON.stringify({ id: 'gcal_preexisting_300', htmlLink: 'https://calendar.google.com/e/300' }),
          { status: 200 }
        );
      }
      return new Response('{}', { status: 404 });
    });

    const markSyncedFn = vi.fn(async () => {});
    const res = await pushEvaluatedTasksToGoogleCalendar({
      accessToken: 'fake_oauth_token',
      evaluatedTasks: [taskNew, taskUnchanged, taskAdoptedAndPatched],
      markSyncedFn,
      fetchImpl: mockFetch as any,
    });

    expect(res.ok).toBe(true);
    expect(res.created).toBe(1);
    expect(res.updated).toBe(1);
    expect(res.skipped).toBe(1);
    expect(markSyncedFn).toHaveBeenCalledTimes(2);

    const postCall = fetchCalls.find((c) => c.method === 'POST');
    expect(postCall?.body?.colorId).toBe('11');
    expect(postCall?.body?.extendedProperties?.private?.campusTaskKey).toBe('urjc_assign_100');

    const patchCall = fetchCalls.find((c) => c.method === 'PATCH');
    expect(patchCall?.url).toContain('gcal_preexisting_300');
    expect(patchCall?.body?.colorId).toBe('11');
  });

  it('construye taskKey estable para URLs sin módulo estándar', () => {
    const k1 = buildDeterministicTaskKey('upm', {
      courseId: 77,
      title: 'Práctica 2: Compresor Axial',
      url: '',
    });
    expect(k1).toBe('upm_c77_practica_2_compresor_axial');
  });
});
