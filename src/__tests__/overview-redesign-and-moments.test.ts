import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import {
  ACCENT_COLORS,
  getAccentCssVars,
} from '../../lib/constants/accentColors';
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

  it('keeps Resumen clean (4 blocks, chat hero, borderless dimensions, Today mini-agenda, reused EarAiShortcuts + FXReplay + Drive, no hardcoded blues)', () => {
    const overview = readRepoFile('components/account/OverviewWorkspace.jsx');
    const chat = readRepoFile('components/account/DashboardAssistantChat.jsx');
    const shortcuts = readRepoFile('components/account/EarAiShortcuts.jsx');
    const facets = readRepoFile('components/facets/FacetsWorkspace.jsx');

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

    // No hardcoded Tailwind sky-/blue- colors in Resumen components
    for (const src of [overview, chat, shortcuts]) {
      expect(src).not.toMatch(/\b(text|bg|border)-sky-\d+/);
      expect(src).not.toMatch(/\b(text|bg|border)-blue-\d+/);
    }
  });
});
