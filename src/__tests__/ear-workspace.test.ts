import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import * as devAdapter from '../../lib/dev/adapter';
import {
  EAR_AI_SHORTCUTS,
  buildEarTimelineSeries,
  buildEarTxtContent,
  buildEarTxtFilename,
  countWords,
  filterEarSessions,
  formatEarClock,
} from '../../lib/ear/transcript';
import {
  createEarSession,
  deleteEarSession,
  getEarSessionById,
  listEarSessions,
} from '../../lib/ear/storage';

const ROOT = path.resolve(__dirname, '../..');

describe('Ear transcript & timeline utilities (zero AI)', () => {
  it('builds clean .txt download content and filenames for long class sessions (~2h)', () => {
    const session = {
      date: '2026-11-23',
      facetName: 'Universidad',
      elementName: 'Aerodinámica',
      concept: 'Tema 4: Capa límite laminar y turbulenta',
      durationMs: (1 * 3600 + 52 * 60 + 18) * 1000,
      transcript: '[00:00:00] Empezamos hoy con el espesor de desplazamiento en capa límite.',
    };

    expect(formatEarClock(session.durationMs)).toBe('01:52:18');
    expect(countWords(session.transcript)).toBe(11);

    const filename = buildEarTxtFilename(session);
    expect(filename).toBe('2026-11-23_aerodinamica_tema-4-capa-limite-laminar-y-turbule.txt');

    const txt = buildEarTxtContent(session);
    expect(txt).toContain('EAR · TRANSCRIPCIÓN DE CLASE');
    expect(txt).toContain('Faceta:     Universidad');
    expect(txt).toContain('Subfaceta:  Aerodinámica');
    expect(txt).toContain('Concepto:   Tema 4: Capa límite laminar y turbulenta');
    expect(txt).toContain('Duración:   01:52:18');
    expect(txt).toContain('espesor de desplazamiento');
  });

  it('filters history by facet, date and query and aggregates timeline chart by facet & subfacet', () => {
    const sessions = [
      {
        id: 'e1',
        date: '2026-11-23',
        facetId: 'f_uni',
        facetName: 'Universidad',
        elementId: 'sub_aero',
        elementName: 'Aerodinámica',
        concept: 'Capa límite',
        durationMs: 110 * 60 * 1000,
        wordCount: 14000,
      },
      {
        id: 'e2',
        date: '2026-11-21',
        facetId: 'f_uni',
        facetName: 'Universidad',
        elementId: 'sub_prop',
        elementName: 'Propulsión',
        concept: 'Turborreactores',
        durationMs: 90 * 60 * 1000,
        wordCount: 11000,
      },
      {
        id: 'e3',
        date: '2026-11-23',
        facetId: 'f_idiomas',
        facetName: 'Idiomas',
        elementId: 'sub_en',
        elementName: 'Inglés C1',
        concept: 'Speaking',
        durationMs: 60 * 60 * 1000,
        wordCount: 6000,
      },
    ];

    expect(filterEarSessions(sessions, { facetId: 'f_uni', date: '2026-11-23' }).map((s) => s.id)).toEqual(['e1']);
    expect(filterEarSessions(sessions, { query: 'turborreactores' }).map((s) => s.id)).toEqual(['e2']);

    const now = new Date('2026-11-23T12:00:00+01:00');
    const allSeries = buildEarTimelineSeries(sessions, { rangeDays: 14, now });
    expect(allSeries.points).toHaveLength(14);
    expect(allSeries.totalMinutes).toBe(260);
    expect(allSeries.totalSessions).toBe(3);

    const aeroOnly = buildEarTimelineSeries(sessions, {
      facetId: 'f_uni',
      elementId: 'sub_aero',
      rangeDays: 14,
      now,
    });
    expect(aeroOnly.totalMinutes).toBe(110);
    expect(aeroOnly.totalSessions).toBe(1);
    expect(aeroOnly.points.find((p) => p.date === '2026-11-23')?.minutes).toBe(110);
  });
});

describe('Ear per-UID storage isolation & UI wiring', () => {
  const uidA = 'uid-ear-student-a';
  const uidB = 'uid-ear-student-b';

  beforeEach(() => {
    for (const u of [uidA, uidB]) {
      for (const doc of devAdapter.getCollectionArray(`earSessions_${u}`)) {
        devAdapter.deleteDoc(`earSessions_${u}`, doc.id);
      }
    }
  });

  it('requires facetId + elementId and strictly isolates Ear sessions per UID', async () => {
    await expect(
      createEarSession(uidA, { facetId: 'f_uni', elementId: '', concept: 'Sin subfaceta', transcript: 'Hola' })
    ).rejects.toThrow(/faceta y una subfaceta/i);

    const saved = await createEarSession(uidA, {
      facetId: 'f_uni',
      facetName: 'Universidad',
      elementId: 'sub_aero',
      elementName: 'Aerodinámica',
      concept: 'Perfil alar NACA',
      transcript: '[00:00:00] Definición de cuerda aerodinámica media.',
      durationMs: 105 * 60 * 1000,
      date: '2026-11-23',
    });

    expect((await listEarSessions(uidA)).map((s) => s.id)).toEqual([saved.id]);
    expect(await listEarSessions(uidB)).toEqual([]);
    expect(await getEarSessionById(uidB, saved.id)).toBeNull();
    expect(await deleteEarSession(uidB, saved.id)).toBe(false);
    expect(await deleteEarSession(uidA, saved.id)).toBe(true);
    expect(await listEarSessions(uidA)).toEqual([]);
  });

  it('exposes Ear in AccountTopNav, icon-only static shortcuts for Gemini/Claude/ChatGPT, and zero AI calls in EarWorkspace', () => {
    expect(EAR_AI_SHORTCUTS.map((s) => s.id)).toEqual(['gemini', 'claude', 'chatgpt']);

    const nav = fs.readFileSync(path.join(ROOT, 'components/account/AccountTopNav.jsx'), 'utf8');
    expect(nav).toContain('/account/ear');
    expect(nav).toContain('label: "Ear"');

    const shortcuts = fs.readFileSync(path.join(ROOT, 'components/account/EarAiShortcuts.jsx'), 'utf8');
    expect(shortcuts).toContain('ear-ai-shortcuts');
    expect(shortcuts).not.toContain('animate-');

    const workspace = fs.readFileSync(path.join(ROOT, 'components/account/EarWorkspace.jsx'), 'utf8');
    expect(workspace).toContain('EarAiShortcuts');
    expect(workspace).toContain('Concepto de la sesión');
    expect(workspace).toContain('Resultados de hoy');
    expect(workspace).toContain('Historial de escuchas');
    expect(workspace).toContain('Escuchas a lo largo del tiempo');
    // Zero-AI guarantee: continuous browser speech recognition, never calling Whisper/Groq
    expect(workspace).toContain('SpeechRecognition');
    expect(workspace).not.toContain('/api/account/assistant/transcribe');
    expect(workspace).not.toContain('groq');
  });
});
