import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as devAdapter from '../../lib/dev/adapter';
import {
  DEFAULT_LEVEL_TICKET_TARGETS,
  LOCKIN_MS_PER_TICKET,
  MAX_SUBFACET_LEVEL,
  TICKET_SOURCES,
  applyLockInDurationTickets,
  applyTicketDeltaToElement,
  getSubfacetTicketProgress,
  getTicketsNeededForLevel,
} from '../../lib/facets/tickets';
import {
  addManualTicketToSubfacet,
  applyProgressionToUserFacets,
  recordSubfacetLockInSession,
} from '../../services/facets';
import {
  ensureMorningDailyReportForUser,
  readDailyReport,
} from '../../lib/notifications/dailyReport';
import {
  dispatchImportantTasksPushForUser,
  saveUserPushSubscription,
  saveUserPushSettings,
} from '../../lib/notifications/pushServerStore';
import { getDateStrInMadrid } from '../../lib/notifications/webPush';

const ROOT = path.resolve(__dirname, '../..');

describe('Subfacet Ticket Progression (20 / 30 / 40 / 50) & Dated Progress Log', () => {
  const uid = 'uid-tickets-test-1';

  beforeEach(() => {
    devAdapter.setDoc(`facetas_${uid}`, 'fac_uni', {
      id: 'fac_uni',
      name: 'Universidad',
      elements: [
        {
          id: 'sub_aero',
          name: 'Aerodinámica',
          level: 1,
          tickets: 0,
        },
      ],
    });
  });

  it('uses exact default thresholds 20 -> 30 -> 40 -> 50 up to max level 5', () => {
    expect(DEFAULT_LEVEL_TICKET_TARGETS).toEqual({ 1: 20, 2: 30, 3: 40, 4: 50 });
    expect(getTicketsNeededForLevel(1)).toBe(20);
    expect(getTicketsNeededForLevel(2)).toBe(30);
    expect(getTicketsNeededForLevel(3)).toBe(40);
    expect(getTicketsNeededForLevel(4)).toBe(50);
    expect(getTicketsNeededForLevel(5)).toBe(0);

    // 20 + 30 + 40 + 50 = 140 tickets reach max level 5
    let el: any = { id: 's1', level: 1, tickets: 0 };
    el = { ...el, ...applyTicketDeltaToElement(el, { deltaTickets: 19, source: TICKET_SOURCES.MANUAL, concept: 'Repaso' }) };
    expect(el.level).toBe(1);
    expect(el.tickets).toBe(19);

    el = { ...el, ...applyTicketDeltaToElement(el, { deltaTickets: 1, source: TICKET_SOURCES.MANUAL, concept: 'Examen' }) };
    expect(el.level).toBe(2);
    expect(el.tickets).toBe(0);

    el = { ...el, ...applyTicketDeltaToElement(el, { deltaTickets: 30 + 40 + 50, source: TICKET_SOURCES.MANUAL, concept: 'Bloque final' }) };
    expect(el.level).toBe(MAX_SUBFACET_LEVEL);
    expect(getSubfacetTicketProgress(el).isMaxLevel).toBe(true);
  });

  it('awards tickets with dated log from manual + with concept, 1h cumulative Lock In, and completed calendar tasks', async () => {
    // 1. Manual +1 ticket with custom concept
    const manualRes = await addManualTicketToSubfacet(uid, 'fac_uni', 'sub_aero', {
      concept: 'Lectura tema capa límite',
      tickets: 1,
    });
    expect(manualRes.element.level).toBe(1);
    expect(manualRes.element.tickets).toBe(1);
    expect(manualRes.ticketResult.entry.concept).toBe('Lectura tema capa límite');
    expect(manualRes.ticketResult.entry.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);

    // 2. Two partial Lock-In sessions (40m + 20m = 60m) award +1 ticket once 1 hour completes
    const partial = await recordSubfacetLockInSession(uid, {
      facetId: 'fac_uni',
      elementId: 'sub_aero',
      mode: 'crono',
      durationMs: 40 * 60 * 1000,
      productivity: 85,
    });
    expect(partial.ticketsEarned).toBe(0);
    expect(partial.element.tickets).toBe(1);

    const completedHour = await recordSubfacetLockInSession(uid, {
      facetId: 'fac_uni',
      elementId: 'sub_aero',
      mode: 'pomo',
      durationMs: 25 * 60 * 1000,
      productivity: 90,
      elementSnapshot: partial.element,
    });
    expect(completedHour.ticketsEarned).toBe(1);
    expect(completedHour.element.tickets).toBe(2);
    expect(completedHour.element.lockInCreditMs).toBe(5 * 60 * 1000);
    expect(completedHour.ticketEntry.source).toBe(TICKET_SOURCES.LOCK_IN_HOUR);

    // 3. Calendar task completion awards +1 ticket (NOT +1 full level)
    await addManualTicketToSubfacet(uid, 'fac_uni', 'sub_aero', {
      concept: 'Prep previo',
      tickets: 17,
    });
    const taskApplied = await applyProgressionToUserFacets(
      uid,
      [{ facetId: 'fac_uni', elementId: 'sub_aero', rawSubfacetName: 'aerodinámica' }],
      1,
      { taskId: 't_cal_1', concept: 'Entregar práctica túnel' }
    );
    expect(taskApplied).toHaveLength(1);
    expect(taskApplied[0].previousLevel).toBe(1);
    expect(taskApplied[0].newLevel).toBe(2);
    expect(taskApplied[0].newTickets).toBe(0);
    expect(taskApplied[0].leveledUp).toBe(true);
    expect(taskApplied[0].targetTickets).toBe(30);

    const savedFacet = devAdapter.getDoc(`facetas_${uid}`, 'fac_uni');
    const savedElem = savedFacet.elements.find((e: any) => e.id === 'sub_aero');
    expect(savedElem.ticketHistory.length).toBeGreaterThanOrEqual(4);
    expect(savedElem.ticketHistory[0].concept).toBe('Entregar práctica túnel');
    expect(savedElem.ticketHistory[0].source).toBe(TICKET_SOURCES.CALENDAR_TASK);
  });

  it('handles pure multi-hour Lock-In helper cleanly', () => {
    const res = applyLockInDurationTickets({ level: 1, tickets: 19 }, LOCKIN_MS_PER_TICKET * 2 + 60_000, {
      mode: 'tempo',
    });
    expect(res.ticketsEarned).toBe(2);
    expect(res.level).toBe(2);
    expect(res.tickets).toBe(1);
    expect(res.lockInCreditMs).toBe(60_000);
  });
});

describe('Morning Daily Written Report saved to Agenda & Pushed to Mobile', () => {
  const uid = 'uid-morning-report-1';

  beforeEach(async () => {
    await saveUserPushSettings(uid, { enabled: true, lastDailyDigestDate: '' });
  });

  it('generates and saves a written daily report into Agenda del Día once per day and sends mobile push', async () => {
    const todayStr = getDateStrInMadrid(new Date());
    devAdapter.setDoc(`facetas_${uid}`, 'fac_uni', {
      id: 'fac_uni',
      name: 'Universidad',
      elements: [
        {
          id: 'sub_aero',
          name: 'Aerodinámica',
          level: 2,
          tickets: 4,
          ticketHistory: [
            {
              id: 'tkt_1',
              date: todayStr,
              source: 'manual',
              concept: 'Tema 4 terminado',
              tickets: 1,
            },
          ],
        },
      ],
    });
    devAdapter.setDoc(`tasks_${uid}`, 't_today_1', {
      id: 't_today_1',
      title: 'Práctica Perfil Alar',
      status: 'pending',
      dueDate: todayStr,
      isImportant: true,
      facetId: 'fac_uni',
      facetName: 'Universidad',
      elementId: 'sub_aero',
      elementName: 'Aerodinámica',
    });

    const clientEcdh = crypto.createECDH('prime256v1');
    clientEcdh.generateKeys();
    await saveUserPushSubscription(uid, {
      endpoint: 'https://web.push.apple.com/Qtest-morning-report',
      keys: {
        p256dh: clientEcdh.getPublicKey().toString('base64url'),
        auth: crypto.randomBytes(16).toString('base64url'),
      },
    });

    const fetchMock = vi.fn(async () => new Response('', { status: 201 }));
    const res = await dispatchImportantTasksPushForUser(uid, {
      isTest: false,
      respectDailyDedupe: true,
      morningReport: true,
      locale: 'es-ES',
      fetchImpl: fetchMock as any,
    });

    expect(res.ok).toBe(true);
    expect(res.sentCount).toBe(1);
    expect(res.dailyReport?.reportText).toBeTruthy();
    expect(res.payload?.url).toBe(`/es-ES/account/calendar?view=agenda&date=${todayStr}`);
    expect(res.payload?.title).toContain('Práctica Perfil Alar (Aerodinámica)');

    const storedReport = await readDailyReport(uid, todayStr);
    expect(storedReport?.date).toBe(todayStr);
    expect(storedReport?.reportText).toContain('Práctica Perfil Alar (Aerodinámica)');

    // Idempotent second call on same day returns saved report without extra LLM cost
    const cached = await ensureMorningDailyReportForUser(uid, { dateStr: todayStr, apiKey: '' });
    expect(cached?.id).toBe(todayStr);
  });

  it('wires ticket UI, daily report API and DayAgendaDetailedView banner', () => {
    const facetsUi = fs.readFileSync(path.join(ROOT, 'components/facets/FacetsWorkspace.jsx'), 'utf8');
    expect(facetsUi).toContain('Concepto del ticket (+1)');
    expect(facetsUi).toContain('Registro de avances');

    const agendaUi = fs.readFileSync(path.join(ROOT, 'components/account/DayAgendaDetailedView.jsx'), 'utf8');
    expect(agendaUi).toContain('/api/account/daily-report');
    expect(agendaUi).toContain('Informe diario matutino');
  });
});
