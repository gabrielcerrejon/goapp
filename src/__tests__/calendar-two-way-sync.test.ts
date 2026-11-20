import { describe, it, expect } from 'vitest';
import {
  parseIcsEvents,
  buildIcsCalendarFeed,
  computeBidirectionalCalendarPlan,
} from '../../lib/calendar/twoWaySync';
import {
  createCalendarFeedSignature,
  verifyCalendarFeedSignature,
  validateExternalIcalUrl,
} from '../../lib/calendar/icsAuth';

describe('Calendar Bidirectional Sync & iCal Bridge', () => {
  it('firma y verifica enlaces de feed por UID y valida URLs iCal seguras', () => {
    const sig = createCalendarFeedSignature('uid_test_123');
    expect(verifyCalendarFeedSignature('uid_test_123', sig)).toBe(true);
    expect(verifyCalendarFeedSignature('uid_other', sig)).toBe(false);
    expect(verifyCalendarFeedSignature('uid_test_123', 'tampered')).toBe(false);

    expect(
      validateExternalIcalUrl('https://calendar.google.com/calendar/ical/test/basic.ics')
    ).toBe('https://calendar.google.com/calendar/ical/test/basic.ics');
    expect(() => validateExternalIcalUrl('http://calendar.google.com/test.ics')).toThrow();
    expect(() => validateExternalIcalUrl('https://evil.example.com/a.ics')).toThrow();
  });

  it('parsea eventos RFC 5545 (.ics) y serializa tareas locales sin tareas docentes', () => {
    const ics = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'BEGIN:VEVENT',
      'UID:ev_1@google.com',
      'DTSTART:20261122T150000Z',
      'DTEND:20261122T160000Z',
      'SUMMARY:Reunión equipo VAXUR',
      'LOCATION:Madrid',
      'END:VEVENT',
      'BEGIN:VEVENT',
      'UID:ev_cancelled@google.com',
      'DTSTART:20261123T100000Z',
      'STATUS:CANCELLED',
      'SUMMARY:Cancelado',
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');

    const start = new Date('2026-11-01T00:00:00Z').getTime();
    const end = new Date('2026-12-31T23:59:59Z').getTime();
    const parsed = parseIcsEvents(ics, start, end);

    expect(parsed).toHaveLength(1);
    expect(parsed[0].title).toBe('Reunión equipo VAXUR');
    expect(parsed[0].location).toBe('Madrid');
    expect(parsed[0].source).toBe('google_calendar');

    const feedOut = buildIcsCalendarFeed([
      {
        id: 't1',
        title: 'Sist. Propulsión; Entrega Parcial',
        date: '2026-12-01T23:00:00+01:00',
        status: 'pending',
        source: 'calendar',
      },
      {
        id: 't_doc',
        title: 'Subir diapositivas',
        date: '2026-11-24T12:00:00+01:00',
        isFacultyInternal: true,
      },
    ]);
    expect(feedOut).toContain('SUMMARY:Sist. Propulsión\\; Entrega Parcial');
    expect(feedOut).not.toContain('Subir diapositivas');
  });

  it('calcula plan bidireccional exacto (Google <-> App) sin duplicados y propaga borrados', () => {
    const remoteEvents = [
      {
        id: 'g_new_1',
        summary: 'Cita médica',
        start: { dateTime: '2026-11-21T10:00:00+01:00' },
        end: { dateTime: '2026-11-21T11:00:00+01:00' },
      },
      {
        id: 'g_existing_linked',
        summary: 'Estudio nocturno (actualizado)',
        start: { dateTime: '2026-11-22T20:00:00+01:00' },
        end: { dateTime: '2026-11-22T21:00:00+01:00' },
      },
    ];

    const localTasks = [
      {
        id: 'l_manual_1',
        title: 'Preparar presentación',
        dueDate: '2026-11-25',
        date: '2026-11-25T18:00:00+01:00',
        source: 'manual',
        status: 'pending',
      },
      {
        id: 'l_linked',
        title: 'Estudio nocturno',
        dueDate: '2026-11-22',
        source: 'google_calendar',
        googleEventId: 'g_existing_linked',
        status: 'pending',
      },
      {
        id: 'l_deleted_remote',
        title: 'Evento borrado en Google',
        dueDate: '2026-11-28',
        source: 'google_calendar',
        googleEventId: 'g_removed_on_google',
        status: 'pending',
      },
    ];

    const plan = computeBidirectionalCalendarPlan(remoteEvents, localTasks);
    expect(plan.toImportCreate).toHaveLength(1);
    expect(plan.toImportCreate[0].title).toBe('Cita médica');
    expect(plan.toImportUpdate).toHaveLength(1);
    expect(plan.toImportUpdate[0].taskId).toBe('l_linked');
    expect(plan.toDeleteLocal).toEqual(['l_deleted_remote']);
    expect(plan.toExportCreate).toHaveLength(1);
    expect(plan.toExportCreate[0].task.id).toBe('l_manual_1');
  });
});
