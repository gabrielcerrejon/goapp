import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ALERT_CATEGORIES,
  READ_STATE_POR_LEER,
  decideAlertPriority,
  gateMessagesForTriage,
  isPromotionalEmail,
  messageFingerprint,
} from '../../lib/outlook/emailRules';
import { triageEmails } from '../../lib/outlook/emailTriage';
import {
  clearOutlookIntegration,
  listOutlookAlerts,
  readDecryptedTokens,
  readOutlookIntegration,
  saveOutlookTokens,
  writeOutlookIntegration,
} from '../../lib/outlook/outlookStore';
import {
  createOAuthState,
  generateClientState,
  hashClientState,
  signInternalUid,
  verifyInternalUid,
  verifyOAuthState,
} from '../../lib/outlook/signing';
import { markOutlookSignal, processOutlookSignalForUser } from '../../lib/outlook/syncEngine';
import {
  selectDailyAgendaTasksForNotification,
  selectImportantTasksForNotification,
} from '../../lib/notifications/webPush';

const ROOT = path.resolve(__dirname, '../..');

const FACETS = [
  {
    id: 'facet-uni',
    name: 'Universidad',
    elements: [
      { id: 'sub-redes', name: 'Redes de Computadores' },
      { id: 'sub-so', name: 'Sistemas Operativos' },
    ],
  },
];

const TASKS = [
  {
    id: 'task-practica-2',
    title: 'Entrega Práctica 2 de Redes de Computadores',
    courseName: 'Redes de Computadores',
    status: 'pending',
    date: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
    facetId: 'facet-uni',
    facetName: 'Universidad',
    elementId: 'sub-redes',
    elementName: 'Redes de Computadores',
    campusTaskKey: 'moodle-p2',
  },
  {
    id: 'task-sin-subfaceta',
    title: 'Memoria Laboratorio Física',
    courseName: 'Física',
    status: 'pending',
    date: new Date(Date.now() + 18 * 3600 * 1000).toISOString(),
    facetId: '',
    elementId: '',
  },
];

describe('Deterministic email gate (zero AI credits)', () => {
  it('filters promotional newsletters before AI while preserving Moodle university notices with bulk headers', () => {
    const promo = {
      id: 'm-promo',
      internetMessageId: '<promo@shop.example.com>',
      subject: '🔥 Black Friday: 50% descuento exclusivo para ti',
      bodyPreview: 'Compra ya con envío gratis. Darse de baja / unsubscribe.',
      from: { emailAddress: { address: 'newsletter@shop.example.com', name: 'Shop' } },
      internetMessageHeaders: [{ name: 'List-Unsubscribe', value: '<mailto:unsub@shop.example.com>' }],
    };

    const moodleGrade = {
      id: 'm-moodle',
      internetMessageId: '<moodle-grade-1@campus.ugr.es>',
      subject: 'Calificación publicada: Examen Parcial Redes de Computadores',
      bodyPreview: 'El profesor ha publicado tu nota del examen parcial en el Aula Virtual.',
      from: { emailAddress: { address: 'noreply@campus.ugr.es', name: 'Aula Virtual' } },
      internetMessageHeaders: [{ name: 'Precedence', value: 'bulk' }],
    };

    expect(isPromotionalEmail(promo, { universityDomain: 'alumni.ugr.es' })).toBe(true);
    expect(isPromotionalEmail(moodleGrade, { universityDomain: 'alumni.ugr.es' })).toBe(false);

    const seenFp = messageFingerprint({ internetMessageId: '<already@campus.ugr.es>' });
    const alreadySeenMsg = {
      id: 'm-seen',
      internetMessageId: '<already@campus.ugr.es>',
      subject: 'Nota final Sistemas Operativos',
      bodyPreview: 'Calificación disponible',
      from: { emailAddress: { address: 'prof@ugr.es' } },
    };

    const gate = gateMessagesForTriage([promo, moodleGrade, alreadySeenMsg], {
      seenIds: [seenFp],
      universityDomain: 'alumni.ugr.es',
    });

    expect(gate.alreadySeen).toBe(1);
    expect(gate.promo).toHaveLength(1);
    expect(gate.candidates).toHaveLength(1);
    expect(gate.candidates[0].id).toBe('m-moodle');
  });
});

describe('Priority notification rule & "por leer" state', () => {
  it('marks unassigned-subfacet alerts/tasks as NOT priority, never pushes them, and leaves them "por leer"', () => {
    const withSubfacet = decideAlertPriority({
      category: ALERT_CATEGORIES.GRADE,
      subfacetId: 'sub-redes',
    });
    expect(withSubfacet).toEqual({
      isPriority: true,
      shouldPush: true,
      readState: READ_STATE_POR_LEER,
      reason: 'prioritaria',
    });

    const withoutSubfacet = decideAlertPriority({
      category: ALERT_CATEGORIES.DUE_SOON,
      subfacetId: '',
      dueIso: new Date(Date.now() + 6 * 3600 * 1000).toISOString(),
    });
    expect(withoutSubfacet.isPriority).toBe(false);
    expect(withoutSubfacet.shouldPush).toBe(false);
    expect(withoutSubfacet.readState).toBe(READ_STATE_POR_LEER);
    expect(withoutSubfacet.reason).toBe('sin_subfaceta');

    const now = new Date('2026-05-10T08:00:00Z');
    const tasks = [
      { id: 'assigned', title: 'Examen', dueDate: '2026-05-10', isImportant: true, facetId: 'f1', elementId: 's1' },
      { id: 'unassigned', title: 'Suelta', dueDate: '2026-05-10', isImportant: true, facetId: '', elementId: '' },
      { id: 'inbox', title: 'Buzón', dueDate: '2026-05-10', isImportant: true, needsFacetInbox: true },
    ];
    expect(selectImportantTasksForNotification(tasks, now).map((t) => t.id)).toEqual(['assigned']);
    expect(selectDailyAgendaTasksForNotification(tasks, now).map((t) => t.id)).toEqual(['assigned']);
  });
});

describe('Signal-gated sync engine (strict credit & UID isolation)', () => {
  const uidA = 'uid-student-a';
  const uidB = 'uid-student-b';

  beforeEach(async () => {
    await clearOutlookIntegration(uidA);
    await clearOutlookIntegration(uidB);
  });

  it('encrypts tokens at rest and isolates state and HMAC signatures per UID', async () => {
    await saveOutlookTokens(uidA, {
      accessToken: 'secret-access-a',
      refreshToken: 'secret-refresh-a',
      expiresAtMs: Date.now() + 3600_000,
    });
    const rawA = await readOutlookIntegration(uidA);
    expect(rawA.accessTokenEnc).toMatch(/^enc:v1:/);
    expect(rawA.accessTokenEnc).not.toContain('secret-access-a');
    expect(readDecryptedTokens(rawA).accessToken).toBe('secret-access-a');
    expect(await readOutlookIntegration(uidB)).toMatchObject({ connected: false });

    const state = createOAuthState({ uid: uidA, locale: 'es-ES' });
    expect(verifyOAuthState(state)).toEqual({ uid: uidA, locale: 'es-ES' });
    expect(verifyOAuthState(`${state}tamper`)).toBeNull();

    const internal = signInternalUid(uidA);
    expect(verifyInternalUid(internal)).toBe(uidA);
    expect(verifyInternalUid(`${internal}x`)).toBeNull();

    const cs = generateClientState();
    expect(hashClientState(cs)).toHaveLength(64);
  });

  it('makes 0 Graph calls and 0 AI calls when there is no new-mail signal', async () => {
    await writeOutlookIntegration(uidA, {
      connected: true,
      accountEmail: 'alumno@alumni.ugr.es',
      pendingSignal: false,
      deltaLink: 'https://graph.microsoft.com/v1.0/delta?token=1',
    });

    const fetchDelta = vi.fn();
    const completeFn = vi.fn();
    const res = await processOutlookSignalForUser(uidA, {
      trigger: 'cron',
      completeFn,
      deps: { getAccessToken: async () => 'tok', fetchDelta },
    });

    expect(res.skipped).toBe('no_signal');
    expect(fetchDelta).not.toHaveBeenCalled();
    expect(completeFn).not.toHaveBeenCalled();
  });

  it('on signal: skips seen & promo before AI, batches candidates into 1 AI call, pushes only subfacet-assigned priority alerts, and never re-analyzes on next signal', async () => {
    await writeOutlookIntegration(uidA, {
      connected: true,
      accountEmail: 'alumno@alumni.ugr.es',
      deltaLink: 'https://graph.microsoft.com/v1.0/delta?token=baseline',
    });
    await markOutlookSignal(uidA);

    const incoming = [
      {
        id: '1',
        internetMessageId: '<promo-1@ofertas.com>',
        subject: 'Oferta 40% dto en portátiles - newsletter',
        bodyPreview: 'Cancelar suscripción / unsubscribe',
        from: { emailAddress: { address: 'marketing@ofertas.com' } },
        internetMessageHeaders: [{ name: 'List-Unsubscribe', value: '<mailto:u@ofertas.com>' }],
      },
      {
        id: '2',
        internetMessageId: '<redes-p2@campus.ugr.es>',
        subject: 'Aviso Aula Virtual: Entrega Práctica 2 de Redes de Computadores vence mañana',
        bodyPreview: 'Recuerda subir la entrega de la práctica 2 antes de las 23:59.',
        receivedDateTime: new Date().toISOString(),
        from: { emailAddress: { address: 'moodle@campus.ugr.es', name: 'Aula Virtual UGR' } },
      },
      {
        id: '3',
        internetMessageId: '<fisica-lab@campus.ugr.es>',
        subject: 'Tarea pendiente: Memoria Laboratorio Física vence en 18h',
        bodyPreview: 'Entrega de la memoria de laboratorio de Física.',
        receivedDateTime: new Date().toISOString(),
        from: { emailAddress: { address: 'moodle@campus.ugr.es', name: 'Aula Virtual UGR' } },
      },
    ];

    const completeFn = vi.fn(async () =>
      JSON.stringify({
        items: [
          { e: 0, c: 'due_soon_alert', t: 1, f: 'Universidad', s: 'Redes de Computadores', r: 'Práctica 2 de Redes vence mañana' },
          { e: 1, c: 'due_soon_alert', t: 0, f: '', s: '', r: 'Memoria Laboratorio Física vence en 18h' },
        ],
      })
    );
    const sendPush = vi.fn(async () => ({ ok: true, sentCount: 1 }));

    const run1 = await processOutlookSignalForUser(uidA, {
      trigger: 'webhook',
      completeFn,
      deps: {
        getAccessToken: async () => 'tok',
        fetchDelta: async () => ({ messages: incoming, deltaLink: 'https://graph.microsoft.com/v1.0/delta?token=2' }),
        readTasks: async () => TASKS,
        readFacets: async () => FACETS,
        sendPush,
      },
    });

    expect(run1.ok).toBe(true);
    expect(run1.stats.promoSkipped).toBe(1);
    expect(run1.stats.aiCalls).toBe(1);
    expect(completeFn).toHaveBeenCalledTimes(1);
    // Only the subfacet-assigned Redes alert is pushed; the unassigned Física alert stays "por leer".
    expect(sendPush).toHaveBeenCalledTimes(1);
    expect(run1.stats.pushed).toBe(1);
    expect(run1.stats.porLeer).toBe(1);

    const saved = await listOutlookAlerts(uidA);
    const redes = saved.find((a) => a.taskId === 'task-practica-2');
    const fisica = saved.find((a) => a.taskId === 'task-sin-subfaceta');
    expect(redes?.isPriority).toBe(true);
    expect(redes?.subfacetId).toBe('sub-redes');
    expect(redes?.pushed).toBe(true);
    expect(fisica?.isPriority).toBe(false);
    expect(fisica?.priorityReason).toBe('sin_subfaceta');
    expect(fisica?.readState).toBe('por_leer');
    expect(fisica?.pushed).toBe(false);

    // Second signal with the exact same messages → 0 AI calls, 0 pushes.
    await markOutlookSignal(uidA);
    const run2 = await processOutlookSignalForUser(uidA, {
      trigger: 'webhook',
      completeFn,
      deps: {
        getAccessToken: async () => 'tok',
        fetchDelta: async () => ({ messages: incoming, deltaLink: 'https://graph.microsoft.com/v1.0/delta?token=3' }),
        readTasks: async () => TASKS,
        readFacets: async () => FACETS,
        sendPush,
      },
    });
    expect(run2.stats.alreadySeen).toBe(3);
    expect(run2.stats.aiCalls).toBe(0);
    expect(completeFn).toHaveBeenCalledTimes(1);
    expect(sendPush).toHaveBeenCalledTimes(1);
  });

  it('correlates emails and classifies grades heuristically when GROQ_API_KEY is absent (0 credits)', async () => {
    const { results, aiCalls } = await triageEmails(
      [
        {
          id: 'g1',
          subject: 'Calificación publicada: Entrega Práctica 2 de Redes de Computadores',
          bodyPreview: 'Tu nota ha sido publicada.',
        },
      ],
      { tasks: TASKS, facets: FACETS, apiKey: '' }
    );
    expect(aiCalls).toBe(0);
    expect(results[0].category).toBe(ALERT_CATEGORIES.GRADE);
    expect(results[0].taskId).toBe('task-practica-2');
    expect(results[0].subfacetId).toBe('sub-redes');
  });
});

describe('iOS Safari PWA subprocess, app logo & Profile toggle wiring', () => {
  it('ships standalone manifest, existing PNG app logos, SW logo icon and Apple PWA meta tags', () => {
    const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/site.webmanifest'), 'utf8'));
    expect(manifest.display).toBe('standalone');
    expect(manifest.scope).toBe('/');
    for (const icon of manifest.icons) {
      expect(fs.existsSync(path.join(ROOT, 'public', icon.src.replace(/^\//, '')))).toBe(true);
    }

    const sw = fs.readFileSync(path.join(ROOT, 'public/sw.js'), 'utf8');
    expect(sw).toContain('/favicon-192x192.png');
    expect(sw).toContain('/favicon-96x96.png');

    const layout = fs.readFileSync(path.join(ROOT, 'app/[locale]/layout.js'), 'utf8');
    expect(layout).toContain('apple-mobile-web-app-capable');
    expect(layout).toContain('appleWebApp');

    const profileForm = fs.readFileSync(path.join(ROOT, 'components/account/ProfileForm.jsx'), 'utf8');
    expect(profileForm).toContain('ProfilePushAndOutlookSection');

    const section = fs.readFileSync(path.join(ROOT, 'components/account/ProfilePushAndOutlookSection.jsx'), 'utf8');
    expect(section).toContain('Añadir a pantalla de inicio');
    expect(section).toContain('Conectar cuenta universitaria');
  });
});
