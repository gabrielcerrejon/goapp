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
  applyDeterministicTaskStateUpdate,
  computeSemanticTaskHash,
  isEffectiveDeadlinePast,
  computeDeterministicDeliverableScore,
  detectFacultyInternalTask,
  isNegativeSubmissionStatus,
  synthesizeTaskWithGroq,
} from '../../lib/groq/campusSynthesizer';
import {
  pushEvaluatedTasksToGoogleCalendar,
  verifyGoogleCalendarToken,
} from '../../lib/campus/googleCalendarPush';
import {
  verifyConfidentialPassword,
  createConfidentialSessionToken,
  verifyConfidentialSessionToken,
} from '../../lib/campus/confidentialAuth';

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
    expect(cal.colorId).toBeUndefined();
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

  it('crea eventos con el color elegido por defecto en Google Calendar, actualiza si cambia hash, salta duplicados y adopta eventos previos por extendedProperties', async () => {
    const taskNew = {
      taskKey: 'urjc_assign_100',
      title: 'Entrega 1',
      status: 'pendiente',
      shouldAddToCalendar: true,
      contentHash: 'hash_v1',
      calendarEvent: {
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
    expect(postCall?.body?.colorId).toBeUndefined();
    expect(postCall?.body?.extendedProperties?.private?.campusTaskKey).toBe('urjc_assign_100');

    const patchCall = fetchCalls.find((c) => c.method === 'PATCH');
    expect(patchCall?.url).toContain('gcal_preexisting_300');
    expect(patchCall?.body?.colorId).toBeUndefined();
  });

  it('construye taskKey estable para URLs sin módulo estándar', () => {
    const k1 = buildDeterministicTaskKey('upm', {
      courseId: 77,
      title: 'Práctica 2: Compresor Axial',
      url: '',
    });
    expect(k1).toBe('upm_c77_practica_2_compresor_axial');
  });

  it('retiene tareas con prórroga (lateDueIso futura) y descarta vencidas sin prórroga', () => {
    const expiredNoLate = isEffectiveDeadlinePast(
      '2026-11-18T23:59:00+01:00',
      '',
      refNow
    );
    const expiredWithOpenLate = isEffectiveDeadlinePast(
      '2026-11-15T23:59:00+01:00',
      '2026-11-22T23:59:00+01:00',
      refNow
    );
    expect(expiredNoLate).toBe(true);
    expect(expiredWithOpenLate).toBe(false);
  });

  it('calcula puntuación determinista (>50% entrega real vs <=50% aviso informativo)', () => {
    const infoNotice = computeDeterministicDeliverableScore({
      title: 'Aviso: Cambio de aula seminario',
      type: 'notification',
      submissionStatus: '',
      dueIso: '',
      url: '',
      description: 'Se traslada la clase al aula 104.',
    });
    expect(infoNotice.deliverableProbability).toBeLessThanOrEqual(50);
    expect(infoNotice.itemKind).toBe('info_notification');

    const realAssign = computeDeterministicDeliverableScore({
      title: 'Entrega Práctica 3: Turbina de Gas',
      type: 'assign',
      submissionStatus: 'Sin entregar',
      dueIso: '2026-11-25T23:59:00+01:00',
      url: 'https://www.aulavirtual.urjc.es/moodle/mod/assign/view.php?id=991',
    });
    expect(realAssign.deliverableProbability).toBeGreaterThan(50);
    expect(realAssign.itemKind).toBe('deliverable');
  });

  it('aplica estrictamente el umbral >50% con respuesta Groq AI simulada', async () => {
    const makeMockGroq = (mockPayload) => ({
      chat: {
        completions: {
          create: vi.fn(async () => ({
            choices: [{ message: { content: JSON.stringify(mockPayload) } }],
          })),
        },
      },
    });

    const baseTask = {
      taskKey: 'urjc_notice_50',
      title: 'Recordatorio foro tutorías',
      courseId: 254066,
      courseName: '2356 - SISTEMAS DE PROPULSION - MAÑANA A - 1Q',
      type: 'notification',
      status: 'pendiente',
      dueIso: '2026-11-26T23:59:00+01:00',
      url: 'https://www.aulavirtual.urjc.es/moodle/mod/forum/discuss.php?d=5',
      teachers: [],
    };

    const borderline50 = await synthesizeTaskWithGroq(baseTask, [], {
      groqClient: makeMockGroq({
        shortTitle: 'Foro tutorías',
        courseShort: 'PROPULSIÓN',
        itemKind: 'info_notification',
        deliverableProbability: 50,
        classificationReason: 'Mensaje informativo sin entregable evaluable',
        summaryNote: 'Recordatorio de horarios de tutoría.',
      }),
      referenceNow: refNow,
    });

    expect(borderline50.deliverableProbability).toBe(50);
    expect(borderline50.isDeliverable).toBe(false);
    expect(borderline50.itemKind).toBe('info_notification');
    expect(borderline50.shouldAddToCalendar).toBe(false);

    const deliverable51 = await synthesizeTaskWithGroq(
      {
        ...baseTask,
        taskKey: 'urjc_assign_51',
        title: 'Entrega Informe Lab 2',
        type: 'assign',
        url: 'https://www.aulavirtual.urjc.es/moodle/mod/assign/view.php?id=808',
      },
      [],
      {
        groqClient: makeMockGroq({
          shortTitle: 'Informe Lab 2',
          courseShort: 'PROPULSIÓN',
          itemKind: 'deliverable',
          deliverableProbability: 51,
          classificationReason: 'Práctica de laboratorio con buzón de entrega',
          summaryNote: 'Subir PDF de resultados antes del cierre.',
        }),
        referenceNow: refNow,
      }
    );

    expect(deliverable51.deliverableProbability).toBe(51);
    expect(deliverable51.isDeliverable).toBe(true);
    expect(deliverable51.itemKind).toBe('deliverable');
    expect(deliverable51.shouldAddToCalendar).toBe(true);
  });

  it('filtra <=50%, vencidas sin entrega y solo hace PATCH (nunca POST) a entregadas en Google Calendar', async () => {
    const fetchCalls: any[] = [];
    const mockFetch = vi.fn(async (url: string, init: any) => {
      const method = (init?.method || 'GET').toUpperCase();
      const body = init?.body ? JSON.parse(init.body) : null;
      fetchCalls.push({ url, method, body });
      return {
        ok: true,
        status: 200,
        json: async () => ({ id: 'patched_id', status: 'confirmed' }),
      };
    });

    const infoTask = {
      taskKey: 'urjc_info_20',
      title: 'Aviso cafetería escuela',
      itemKind: 'info_notification',
      deliverableProbability: 20,
      isDeliverable: false,
      status: 'pendiente',
      dueIso: '2026-11-28T12:00:00+01:00',
      calendarEvent: buildDeterministicCalendarEvent({
        taskKey: 'urjc_info_20',
        title: 'Aviso cafetería',
        courseShort: 'URJC',
        dueIso: '2026-11-28T12:00:00+01:00',
      }),
    };

    const pastUnsubmittedTask = {
      taskKey: 'urjc_past_95',
      title: 'Práctica pasada sin entregar',
      itemKind: 'deliverable',
      deliverableProbability: 95,
      isDeliverable: true,
      isPastDue: true,
      isSubmitted: false,
      status: 'vencida',
      dueIso: '2026-11-10T23:59:00+01:00',
      calendarEvent: buildDeterministicCalendarEvent({
        taskKey: 'urjc_past_95',
        title: 'Práctica pasada',
        courseShort: 'PROPULSIÓN',
        dueIso: '2026-11-10T23:59:00+01:00',
      }),
    };

    const submittedNoEvent = {
      taskKey: 'urjc_done_new',
      title: 'Entrega ya enviada antes de sincronizar',
      itemKind: 'deliverable',
      deliverableProbability: 98,
      isDeliverable: true,
      isSubmitted: true,
      status: 'entregada',
      dueIso: '2026-11-29T23:59:00+01:00',
      calendarEvent: buildDeterministicCalendarEvent({
        taskKey: 'urjc_done_new',
        title: 'Entrega enviada',
        courseShort: 'PROPULSIÓN',
        dueIso: '2026-11-29T23:59:00+01:00',
      }),
    };

    const submittedWithEvent = {
      taskKey: 'urjc_done_existing',
      title: 'Entrega recién completada',
      itemKind: 'deliverable',
      deliverableProbability: 98,
      isDeliverable: true,
      isSubmitted: true,
      status: 'entregada',
      calendarEventId: 'gcal_existing_777',
      contentHash: 'hash_changed_submitted',
      lastSyncedContentHash: 'hash_before_submitted',
      dueIso: '2026-11-29T23:59:00+01:00',
      calendarEvent: buildDeterministicCalendarEvent({
        taskKey: 'urjc_done_existing',
        title: '[ENTREGADA] Entrega',
        courseShort: 'PROPULSIÓN',
        dueIso: '2026-11-29T23:59:00+01:00',
      }),
    };

    const markSyncedFn = vi.fn(async () => {});
    const res = await pushEvaluatedTasksToGoogleCalendar({
      accessToken: 'fake_oauth_token',
      evaluatedTasks: [infoTask, pastUnsubmittedTask, submittedNoEvent, submittedWithEvent],
      markSyncedFn,
      fetchImpl: mockFetch as any,
      now: refNow,
    });

    expect(res.ok).toBe(true);
    expect(res.created).toBe(0);
    expect(res.updated).toBe(1);
    expect(res.skipped).toBe(3);
    expect(fetchCalls.filter((c) => c.method === 'POST')).toHaveLength(0);
    expect(fetchCalls.filter((c) => c.method === 'PATCH')).toHaveLength(1);
    expect(fetchCalls[0].url).toContain('gcal_existing_777');
  });

  it('no confunde "- MAÑANA A - 1Q" con fecha de mañana y respeta "Mañana, 11:03"', () => {
    const noticeMsg =
      'Archivo Diapositivas Tema 6 se ha cambiado en la asignatura 2356 - SISTEMAS DE PROPULSION - MAÑANA A - 1Q.';
    const extracted = extractDeadlineDetails(noticeMsg, refNow);
    expect(extracted.dueIso).toBeNull();
    expect(parseSpanishMoodleDate('2356 - SISTEMAS DE CONTROL - MAÑANA A - 1Q', refNow)).toBeNull();
    expect(parseSpanishMoodleDate('Mañana, 11:03', refNow)).toBe('2026-11-20T11:03:00+01:00');
  });

  it('no marca estados negativos ("No se ha enviado nada en esta tarea", "No entregado", "Agregar entrega") como entregada', () => {
    expect(isNegativeSubmissionStatus('No se ha enviado nada en esta tarea')).toBe(true);
    expect(isNegativeSubmissionStatus('No entregado')).toBe(true);
    expect(isNegativeSubmissionStatus('Agregar entrega')).toBe(true);
    expect(isNegativeSubmissionStatus('Enviado para calificar')).toBe(false);

    const normalized = normalizeExtensionPayload(
      {
        university: { id: 'urjc', shortName: 'URJC' },
        courses: [{ id: 254066, fullname: '2356 - SISTEMAS DE PROPULSION - MAÑANA A - 1Q' }],
        courseTasks: [
          {
            type: 'assign',
            courseId: 254066,
            title: 'Trabajo por Equipos Entrega Parcial',
            url: 'https://www.aulavirtual.urjc.es/moodle/mod/assign/view.php?id=11330629',
            dueDateText: 'martes, 1 diciembre, 23:00',
            submissionStatus: 'No se ha enviado nada en esta tarea',
          },
          {
            type: 'assign',
            courseId: 254066,
            title: 'Parcial I',
            url: 'https://www.aulavirtual.urjc.es/moodle/mod/assign/view.php?id=11330640',
            dueDateText: '',
            submissionStatus: 'No entregado',
          },
        ],
      },
      refNow
    );

    const t1 = normalized.tasks.find((t) => t.taskKey === 'urjc_assign_11330629');
    const t2 = normalized.tasks.find((t) => t.taskKey === 'urjc_assign_11330640');
    expect(t1?.status).toBe('pendiente');
    expect(t1?.isSubmitted).toBe(false);
    expect(t2?.status).toBe('pendiente');
    expect(t2?.isSubmitted).toBe(false);
  });

  it('separa tareas internas docentes hacia Área Confidencial y excluye de alumnos y Google Calendar', async () => {
    const teacherSlides = {
      taskKey: 'urjc_teacher_slides',
      title: 'Subir diapositivas Tema 6 antes del viernes',
      courseName: '2356 - SISTEMAS DE PROPULSION - MAÑANA A - 1Q',
      type: 'notification',
      status: 'pendiente',
      dueIso: '2026-11-27T23:59:00+01:00',
      url: '',
      sources: ['notification'],
    };

    const resourceUpdate = {
      taskKey: 'urjc_resource_11330594',
      title: 'Actualización en 2356 - SISTEMAS DE PROPULSION - MAÑANA A - 1Q',
      description: 'Archivo Diapositivas Tema 6 se ha cambiado en la asignatura.',
      type: 'notification',
      status: 'pendiente',
      url: 'https://www.aulavirtual.urjc.es/moodle/mod/resource/view.php?id=11330594',
      sources: ['notification'],
    };

    const calendarSyllabusBlock = {
      taskKey: 'urjc_c253973_diseno_en_el_ldr_1',
      title: 'Diseño en el LdR 1',
      type: 'calendar_event',
      status: 'pendiente',
      dueIso: '2026-11-23T09:00:00+01:00',
      url: '',
      sources: ['calendar'],
      description: 'Introducción al lugar de las raíces.',
    };

    const hiddenAssign = {
      taskKey: 'urjc_assign_hidden',
      title: 'Corregir entregas Práctica 2',
      type: 'assign',
      status: 'pendiente',
      dueIso: '2026-11-28T23:59:00+01:00',
      url: 'https://www.aulavirtual.urjc.es/moodle/mod/assign/view.php?id=9991',
      hiddenFromStudents: true,
    };

    const studentAssign = {
      taskKey: 'urjc_assign_11330629',
      title: 'Trabajo por Equipos Entrega Parcial',
      courseName: '2356 - SISTEMAS DE PROPULSION - MAÑANA A - 1Q',
      courseShort: 'Sistemas de Propulsion',
      type: 'assign',
      status: 'entregada',
      submissionStatus: 'No se ha enviado nada en esta tarea',
      dueIso: '2026-12-01T23:00:00+01:00',
      url: 'https://www.aulavirtual.urjc.es/moodle/mod/assign/view.php?id=11330629',
      sources: ['course_index', 'timeline'],
    };

    expect(detectFacultyInternalTask(teacherSlides).isFacultyInternal).toBe(true);
    expect(detectFacultyInternalTask(resourceUpdate).isFacultyInternal).toBe(true);
    expect(detectFacultyInternalTask(calendarSyllabusBlock).isFacultyInternal).toBe(true);
    expect(detectFacultyInternalTask(hiddenAssign).isFacultyInternal).toBe(true);
    expect(detectFacultyInternalTask(studentAssign).isFacultyInternal).toBe(false);

    const evalSlides = await synthesizeTaskWithGroq(teacherSlides, [], { apiKey: '', referenceNow: refNow });
    expect(evalSlides.isFacultyInternal).toBe(true);
    expect(evalSlides.audience).toBe('faculty_internal');
    expect(evalSlides.shouldAddToCalendar).toBe(false);

    const evalStudent = await synthesizeTaskWithGroq(studentAssign, [], { apiKey: '', referenceNow: refNow });
    expect(evalStudent.isFacultyInternal).toBe(false);
    expect(evalStudent.audience).toBe('student');
    expect(evalStudent.status).toBe('pendiente');
    expect(evalStudent.isSubmitted).toBe(false);
    expect(evalStudent.isDeliverable).toBe(true);
    expect(evalStudent.shouldAddToCalendar).toBe(true);

    const mockFetch = vi.fn();
    const gcalRes = await pushEvaluatedTasksToGoogleCalendar({
      accessToken: 'fake_oauth_token',
      evaluatedTasks: [evalSlides, resourceUpdate],
      fetchImpl: mockFetch as any,
      now: refNow,
    });
    expect(gcalRes.created).toBe(0);
    expect(gcalRes.skipped).toBe(2);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('verifica la contraseña del Área Confidencial en servidor y valida tokens de sesión por UID', () => {
    expect(verifyConfidentialPassword('orquestador')).toBe(true);
    expect(verifyConfidentialPassword(' orquestador ')).toBe(true);
    expect(verifyConfidentialPassword('incorrecta')).toBe(false);
    expect(verifyConfidentialPassword('')).toBe(false);

    const nowMs = Date.now();
    const token = createConfidentialSessionToken('uid_docente_1', nowMs);
    expect(verifyConfidentialSessionToken(token, 'uid_docente_1', nowMs + 1000)).toBe(true);
    expect(verifyConfidentialSessionToken(token, 'uid_otro', nowMs + 1000)).toBe(false);
    expect(verifyConfidentialSessionToken(token, 'uid_docente_1', nowMs + 5 * 3600 * 1000)).toBe(false);
  });

  it('diagnostica scope readonly vs token caducado vs API deshabilitada en Google Calendar', async () => {
    const roFetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          scope: 'https://www.googleapis.com/auth/calendar.readonly https://www.googleapis.com/auth/calendar.events.readonly',
          expires_in: '3500',
        }),
        { status: 200 }
      )
    );
    const roCheck = await verifyGoogleCalendarToken('ro_token', roFetch as any);
    expect(roCheck.valid).toBe(false);
    expect(roCheck.insufficientScope).toBe(true);

    const rwFetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          scope: 'https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/calendar.readonly',
          expires_in: '3500',
        }),
        { status: 200 }
      )
    );
    const rwCheck = await verifyGoogleCalendarToken('rw_token', rwFetch as any);
    expect(rwCheck.valid).toBe(true);

    const expFetch = vi.fn(async () => new Response('{"error":"invalid_token"}', { status: 400 }));
    const expCheck = await verifyGoogleCalendarToken('exp_token', expFetch as any);
    expect(expCheck.valid).toBe(false);
    expect(expCheck.insufficientScope).toBe(false);

    const taskPending = {
      taskKey: 'urjc_assign_900',
      title: 'Entrega test scope',
      status: 'pendiente',
      deliverableProbability: 95,
      contentHash: 'h1',
      calendarEvent: {
        summary: '[Test] Entrega',
        description: 'Desc',
        startIso: '2026-12-01T22:00:00+01:00',
        endIso: '2026-12-01T23:00:00+01:00',
      },
    };
    const api403Fetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          error: {
            code: 403,
            message: 'Request had insufficient authentication scopes.',
            errors: [{ reason: 'insufficientPermissions' }],
          },
        }),
        { status: 403 }
      )
    );
    const pushErr = await pushEvaluatedTasksToGoogleCalendar({
      accessToken: 'ro_token',
      evaluatedTasks: [taskPending],
      fetchImpl: api403Fetch as any,
      now: refNow,
    });
    expect(pushErr.ok).toBe(false);
    expect(pushErr.tokenExpired).toBe(true);
    expect(pushErr.insufficientScope).toBe(true);

    // Si Google Calendar API está deshabilitada en GCP (accessNotConfigured), sincroniza vía plantilla web directa sin fallar
    const disabledApiFetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          error: {
            code: 403,
            message:
              'Google Calendar API has not been used in project 326938899964 before or it is disabled.',
            errors: [{ reason: 'accessNotConfigured' }],
          },
        }),
        { status: 403 }
      )
    );
    const markSyncedFn = vi.fn();
    const fallbackRes = await pushEvaluatedTasksToGoogleCalendar({
      accessToken: 'valid_token',
      evaluatedTasks: [taskPending],
      markSyncedFn,
      fetchImpl: disabledApiFetch as any,
      now: refNow,
    });
    expect(fallbackRes.ok).toBe(true);
    expect(fallbackRes.fallbackMode).toBe('gcal_web_template');
    expect(fallbackRes.created).toBe(1);
    expect(markSyncedFn).toHaveBeenCalledTimes(1);
    expect(markSyncedFn.mock.calls[0][1].calendarHtmlLink).toContain(
      'https://calendar.google.com/calendar/render?'
    );
  });

  it('hace la resta delta contra el estado previo y ahorra llamadas IA en cambios solo de estado o sin cambios', () => {
    const tUnchanged = {
      taskKey: 'k_same',
      title: 'Práctica 1',
      courseName: '2356 - AERODINAMICA SUBSONICA Y SUPERSONICA - MAÑANA A - 1Q',
      courseId: 101,
      dueIso: '2026-12-10T23:00:00+01:00',
      status: 'pendiente',
      description: 'Entregar PDF',
      url: 'https://www.aulavirtual.urjc.es/moodle/mod/assign/view.php?id=1',
    };
    const tStateChangedNext = {
      taskKey: 'k_state',
      title: 'Práctica 2',
      courseName: '2356 - SISTEMAS DE PROPULSION - MAÑANA A - 1Q',
      courseId: 101,
      dueIso: '2026-12-12T23:00:00+01:00',
      status: 'entregada',
      submissionStatus: 'Enviado para calificar',
      description: 'Memoria grupal',
      url: 'https://www.aulavirtual.urjc.es/moodle/mod/assign/view.php?id=2',
    };
    const tSemanticNew = {
      taskKey: 'k_new',
      title: 'Trabajo Nuevo',
      courseName: '2356 - ALEACIONES AEROESPACIALES - MAÑANA A - 1Q',
      courseId: 101,
      dueIso: '2026-12-20T23:00:00+01:00',
      status: 'pendiente',
      description: 'Nuevo enunciado',
      url: 'https://www.aulavirtual.urjc.es/moodle/mod/assign/view.php?id=3',
    };

    const existingSame = {
      ...tUnchanged,
      contentHash: computeTaskContentHash(tUnchanged),
      semanticHash: computeSemanticTaskHash(tUnchanged),
      aiSynthesized: true,
      deliverableProbability: 95,
      audience: 'student',
      isDeliverable: true,
    };
    const prevStateOld = {
      ...tStateChangedNext,
      status: 'pendiente',
      submissionStatus: 'Sin entregar',
    };
    const existingState = {
      ...prevStateOld,
      contentHash: computeTaskContentHash(prevStateOld),
      semanticHash: computeSemanticTaskHash(prevStateOld),
      aiSynthesized: true,
      deliverableProbability: 90,
      audience: 'student',
      isDeliverable: true,
      courseAbbr: 'Sist. Propulsión',
      generalConcept: 'Práctica 2',
    };

    const evaluatedMap = {
      k_same: existingSame,
      k_state: existingState,
      k_removed: {
        taskKey: 'k_removed',
        courseId: 101,
        status: 'pendiente',
        isSubmitted: false,
      },
    };

    const incoming = [tUnchanged, tStateChangedNext, tSemanticNew].map((t) => ({
      ...t,
      contentHash: computeTaskContentHash(t),
      semanticHash: computeSemanticTaskHash(t),
    }));

    const diff = diffAgainstEvaluatedRegistry(incoming, evaluatedMap, {
      scrapedCourseIds: new Set([101]),
    });

    expect(diff.toCreate.map((x) => x.taskKey)).toEqual(['k_new']);
    expect(diff.toUpdateSemantic).toHaveLength(0);
    expect(diff.toUpdateStateOnly.map((x) => x.task.taskKey)).toEqual(['k_state']);
    expect(diff.unchanged).toHaveLength(1);
    expect(diff.removedKeys).toEqual(['k_removed']);
    expect(diff.diffStats.aiCallsRequired).toBe(1);
    expect(diff.diffStats.aiCallsSaved).toBe(2);

    const updatedStateOnly = applyDeterministicTaskStateUpdate(
      diff.toUpdateStateOnly[0].existing,
      diff.toUpdateStateOnly[0].task,
      refNow
    );
    expect(updatedStateOnly.isSubmitted).toBe(true);
    expect(updatedStateOnly.status).toBe('entregada');
    expect(updatedStateOnly.calendarEvent.summary).toContain('[ENTREGADA]');
  });
});
