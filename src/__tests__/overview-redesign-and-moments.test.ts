import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import {
  ACCENT_COLORS,
  getAccentCssVars,
} from '../../lib/constants/accentColors';
import {
  getFacetAccentCssVars,
  resolveFacetColor,
} from '../../lib/facets/colors';
import {
  getProductivityBarGradient,
  getProductivityBlueColor,
} from '../../lib/lockin/stats';
import {
  buildLockInAutostartHref,
  findLatestSessionFromFacets,
  getLockInRecentMeta,
  readRecentLockInUsage,
  saveRecentLockInUsage,
} from '../../lib/lockin/recent';
import {
  getLocalDateStr,
  getMonthKey,
  resolveMomentMonthKey,
} from '../../services/moments';
import { EAR_AI_SHORTCUTS } from '../../lib/ear/transcript';

const ROOT = path.resolve(__dirname, '../..');

function readRepoFile(relPath: string) {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

describe('Resumen Redesign, Accent Token System, /ear Reuse & Moments Fix', () => {
  it('emits soft warm progress bar tones and WCAG AA strong tokens for every accent color', () => {
    for (const color of ACCENT_COLORS) {
      const vars = getAccentCssVars(color.id);
      expect(vars['--ygt-accent-soft']).toBe(color.tokens.soft);
      expect(vars['--ygt-accent-soft-end']).toBe(color.tokens.softEnd);
      expect(vars['--ygt-accent-strong-light']).toBe(color.tokens.strongLight);
      expect(vars['--ygt-accent-strong-dark']).toBe(color.tokens.strongDark);
    }

    // Blue -> celeste, Rose (red) -> rosa
    expect(getAccentCssVars('blue')['--ygt-accent-soft']).toBe('#7dd3fc');
    expect(getAccentCssVars('rose')['--ygt-accent-soft']).toBe('#fda4af');
  });

  it('derives soft progress bar tones and full CSS variable overrides from each dimension chosen color (e.g. rojo -> rosa, verde -> menta)', () => {
    const uniColor = resolveFacetColor({ colorId: '11' }); // Tomate / Rojo
    expect(uniColor?.softStart).toBe('#fda4af');
    expect(uniColor?.softEnd).toBe('#fb7185');
    const uniVars = getFacetAccentCssVars(uniColor);
    expect(uniVars['--ygt-cyl-main']).toBe('#d50000');
    expect(uniVars['--ygt-accent-500']).toBe('213 0 0');

    const vaxurColor = resolveFacetColor({ colorId: '10' }); // Albahaca / Verde
    expect(vaxurColor?.softStart).toBe('#86efac');
    expect(vaxurColor?.softEnd).toBe('#4ade80');
    const vaxurVars = getFacetAccentCssVars(vaxurColor);
    expect(vaxurVars['--ygt-cyl-main']).toBe('#0b8043');
    expect(vaxurVars['--ygt-accent-500']).toBe('11 128 67');

    expect(getProductivityBlueColor(50, vaxurColor)).toContain('#0b8043');
    expect(getProductivityBarGradient(50, vaxurColor)).toContain('#86efac');
    expect(getProductivityBlueColor(50, 'accent')).toContain('--ygt-accent-600');
    expect(getProductivityBarGradient(50, 'accent')).toContain('--ygt-accent-soft');

    expect(resolveFacetColor({ colorId: '' })).toBeNull();
    expect(getFacetAccentCssVars(null)).toEqual({});
  });

  it('tracks the most recently used Lock in tool and builds autostart URLs for Resumen', () => {
    const uid = 'uid_lockin_recent_test';
    const memStore = new Map<string, string>();
    const prevWindow = (globalThis as any).window;
    (globalThis as any).window = {
      localStorage: {
        getItem: (k: string) => memStore.get(k) ?? null,
        setItem: (k: string, v: string) => memStore.set(k, v),
      },
      dispatchEvent: () => true,
    };

    try {
      const saved = saveRecentLockInUsage(uid, {
        mode: 'pomo',
        pomoCycles: 4,
        pomoFocusMin: 50,
        pomoRestMin: 10,
        target: {
          facetId: 'fac_uni',
          facetName: 'Universidad',
          elementId: 'el_prop',
          elementName: 'Propulsión',
        },
      });

      expect(saved.mode).toBe('pomo');
      const resolved = readRecentLockInUsage(uid, []);
      expect(resolved.mode).toBe('pomo');
      expect(resolved.pomoFocusMin).toBe(50);
      expect(getLockInRecentMeta(resolved).title).toBe('Pomodoro · 50/10 min');

      const href = buildLockInAutostartHref('es-ES', resolved);
      expect(href).toContain('/es-ES/account/lock-in?');
      expect(href).toContain('autostart=pomo');
      expect(href).toContain('focus=50');
      expect(href).toContain('facetId=fac_uni');
    } finally {
      if (prevWindow === undefined) {
        delete (globalThis as any).window;
      } else {
        (globalThis as any).window = prevWindow;
      }
    }

    // Fallback to session history when no local storage exists
    const fromHistory = findLatestSessionFromFacets([
      {
        id: 'fac_vaxur',
        name: 'Vaxur',
        elements: [
          {
            id: 'el_dev',
            name: 'App',
            lockInSessions: [
              { mode: 'tempo', durationMs: 45 * 60000, recordedAt: '2026-12-01T10:00:00.000Z' },
            ],
          },
        ],
      },
    ]);
    expect(fromHistory?.mode).toBe('tempo');
    expect(fromHistory?.tempoMinutes).toBe(45);
  });

  it('resolves moment month keys cleanly across string dates, Timestamps, and slot IDs', () => {
    expect(getLocalDateStr(new Date(2026, 11, 1))).toBe('2026-12-01');
    expect(getMonthKey('2026-12-01')).toBe('2026-12');
    expect(getMonthKey({ toDate: () => new Date(2026, 10, 15) })).toBe('2026-11');
    expect(getMonthKey({ seconds: Math.floor(new Date(2026, 9, 10).getTime() / 1000) })).toBe('2026-10');

    expect(resolveMomentMonthKey({ monthKey: '2026-11', date: '2026-11-18' })).toBe('2026-11');
    expect(resolveMomentMonthKey({ date: '2026-12-01' })).toBe('2026-12');
    expect(resolveMomentMonthKey({ id: '2026-11_04' })).toBe('2026-11');
  });

  it('uses shared MomentPhoto (supporting private photoPath) in both OverviewWorkspace and MomentsGalleryWorkspace and subscribes immediately in useMoments', () => {
    const overview = readRepoFile('components/account/OverviewWorkspace.jsx');
    const gallery = readRepoFile('components/account/MomentsGalleryWorkspace.jsx');
    const momentPhoto = readRepoFile('components/account/MomentPhoto.jsx');
    const useMomentsSrc = readRepoFile('hooks/useMoments.js');

    expect(overview).toContain('import MomentPhoto from "@/components/account/MomentPhoto"');
    expect(overview).toContain('<MomentPhoto');
    expect(gallery).toContain('import MomentPhoto from "@/components/account/MomentPhoto"');
    expect(gallery).toContain('<MomentPhoto');
    expect(momentPhoto).toContain('getMomentPhotoObjectUrl(photoPath)');

    // Realtime subscription must start before/independently of migrateLegacyMoments
    const realtimeIdx = useMomentsSrc.indexOf('getMomentsRealtime(');
    const migrateIdx = useMomentsSrc.indexOf('migrateLegacyMoments(uid)');
    expect(realtimeIdx).toBeGreaterThan(-1);
    expect(migrateIdx).toBeGreaterThan(realtimeIdx);
  });

  it('keeps Resumen clean (4 blocks, chat hero, larger logos, per-dimension colors, Lock in recent shortcut, reused EarAiShortcuts + FXReplay + Drive, no hardcoded blues)', () => {
    const overview = readRepoFile('components/account/OverviewWorkspace.jsx');
    const chat = readRepoFile('components/account/DashboardAssistantChat.jsx');
    const shortcuts = readRepoFile('components/account/EarAiShortcuts.jsx');
    const facets = readRepoFile('components/facets/FacetsWorkspace.jsx');
    const lockin = readRepoFile('components/account/LockInWorkspace.jsx');

    // Removed clutter from Resumen
    expect(chat).not.toContain('Vista General');
    expect(chat).not.toContain('Tu progreso global, inercia diaria');
    expect(overview).not.toContain('Compromiso Real');
    expect(overview).not.toContain('Nivel de Inercia Global');
    expect(overview).not.toContain('Evolución Geométrica Actual');
    expect(overview).not.toContain('ygt-bezel-shell');

    // Moved Global Inertia & Geometric Evolution to Mi Progreso (FacetsWorkspace)
    expect(facets).toContain('Nivel de Inercia Global');
    expect(facets).toContain('Evolución geométrica actual');
    expect(facets).toContain('getFacetAccentCssVars');
    expect(facets).toContain('selectedFacetCssVars');
    expect(facets).toContain('size={20}');
    expect(facets).not.toContain('w-full h-24 mb-3');
    expect(facets).not.toMatch(/\b(text|bg|border)-sky-\d+/);

    // Larger dimension logos + per-dimension bar color + Lock in recent shortcut
    expect(overview).toContain('size={40}');
    expect(overview).toContain('resolveFacetColor(facet)');
    expect(overview).toContain('barGradient');
    expect(overview).toContain('overview-lockin-recent-start');
    expect(lockin).toContain('saveRecentLockInUsage');
    expect(lockin).toContain('autostart');

    // Accessible progressbar & soft accent fill
    expect(overview).toContain('role="progressbar"');
    expect(overview).toContain('ygt-progress-bar-fill');
    expect(overview).toContain('CampusSyncPanel variant="indicator"');

    // Reuses EarAiShortcuts + EAR_AI_SHORTCUTS + adds FXReplay & Google Drive
    expect(overview).toContain('EarAiShortcuts');
    expect(overview).toContain('OVERVIEW_EXTRA_SHORTCUTS');
    expect(shortcuts).toContain('EAR_AI_SHORTCUTS');
    expect(shortcuts).toContain('https://app.fxreplay.com/es/auth/testing/dashboard');
    expect(shortcuts).toContain('https://drive.google.com');
    expect(EAR_AI_SHORTCUTS.length).toBeGreaterThanOrEqual(3);

    // No hardcoded Tailwind sky-/blue- colors in Resumen & LockIn components
    for (const src of [overview, chat, shortcuts, lockin]) {
      expect(src).not.toMatch(/\b(text|bg|border)-sky-\d+/);
      expect(src).not.toMatch(/\b(text|bg|border)-blue-\d+/);
    }
  });
});
