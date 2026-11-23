import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  BRAND_LOADER_DURATION_MS,
  isBrandLoaderTargetPath,
  normalizeBrandPath,
  shouldShowBrandLoader,
} from '../../components/shared/BrandRouteLoader';
import {
  DEFAULT_CAMPUS_STALE_MINUTES,
  computeLiveStaleness,
  reconcileEvaluatedTasksWithMirroredTasks,
} from '../../lib/campus/storage';

const ROOT = path.resolve(__dirname, '../..');

describe('Full-width sections, signed-in landing access via logo, and restricted elastic ball route loader', () => {
  it('triggers the ~1.5s brand loader ONLY when entering /, /account/profile, or /account/calendar — never during dashboard navigation', () => {
    expect(BRAND_LOADER_DURATION_MS).toBeGreaterThanOrEqual(1300);
    expect(BRAND_LOADER_DURATION_MS).toBeLessThanOrEqual(1700);

    expect(normalizeBrandPath('/es-ES')).toBe('/');
    expect(normalizeBrandPath('/es-ES/account/ear')).toBe('/account/ear');

    // Allowed destinations only
    expect(isBrandLoaderTargetPath('/es-ES')).toBe(true);
    expect(isBrandLoaderTargetPath('/es-ES/account/profile')).toBe(true);
    expect(isBrandLoaderTargetPath('/es-ES/account/calendar')).toBe(true);

    // Dashboard and other routes must NOT trigger the loader
    expect(isBrandLoaderTargetPath('/es-ES/account')).toBe(false);
    expect(isBrandLoaderTargetPath('/es-ES/account/facets')).toBe(false);
    expect(isBrandLoaderTargetPath('/es-ES/account/ear')).toBe(false);
    expect(isBrandLoaderTargetPath('/es-ES/account/moments')).toBe(false);
    expect(isBrandLoaderTargetPath('/es-ES/account/lock-in')).toBe(false);
    expect(isBrandLoaderTargetPath('/es-ES/login')).toBe(false);

    // Navigating INTO /, /account/profile, or /account/calendar triggers loader
    expect(shouldShowBrandLoader('/es-ES/account', '/es-ES?home=1')).toBe(true);
    expect(shouldShowBrandLoader('/es-ES/account', '/es-ES/account/profile')).toBe(true);
    expect(shouldShowBrandLoader('/es-ES/account', '/es-ES/account/calendar')).toBe(true);
    expect(shouldShowBrandLoader('/es-ES/account/facets', '/es-ES/account/calendar#campus-sync')).toBe(true);

    // Navigating INSIDE the dashboard or back to /account does NOT trigger loader
    expect(shouldShowBrandLoader('/es-ES?home=1', '/es-ES/account')).toBe(false);
    expect(shouldShowBrandLoader('/es-ES/account', '/es-ES/account/ear')).toBe(false);
    expect(shouldShowBrandLoader('/es-ES/account/ear', '/es-ES/account/facets')).toBe(false);
    expect(shouldShowBrandLoader('/es-ES/account/profile', '/es-ES/account')).toBe(false);
    expect(shouldShowBrandLoader('/es-ES/account/calendar', '/es-ES/account/calendar#campus-sync')).toBe(false);
  });

  it('uses full-width layout without thick rounded bezel pillow frames, links YOU GOT THIS logo to ?home=1, and mounts the bouncing ball loader', () => {
    const accountLayout = fs.readFileSync(path.join(ROOT, 'app/[locale]/account/layout.jsx'), 'utf8');
    expect(accountLayout).not.toContain('max-w-6xl');

    const globalsCss = fs.readFileSync(path.join(ROOT, 'app/globals.css'), 'utf8');
    expect(globalsCss).toContain('@keyframes ygtElasticBallBounce');
    expect(globalsCss).toContain('.ygt-elastic-ball');
    expect(globalsCss).toMatch(/\.ygt-bezel-shell\s*\{[\s\S]*?padding:\s*0;/);

    const topNav = fs.readFileSync(path.join(ROOT, 'components/account/AccountTopNav.jsx'), 'utf8');
    expect(topNav).toContain('href={`/${locale}?home=1`}');

    const homePage = fs.readFileSync(path.join(ROOT, 'app/[locale]/(storefront)/page.jsx'), 'utf8');
    expect(homePage).toContain("get('home') === '1'");
    expect(homePage).toContain('if (user && !allowLandingForUser)');

    const header = fs.readFileSync(path.join(ROOT, 'components/storefront/Header.jsx'), 'utf8');
    expect(header).toContain('href={user ? "/account" : "/login?redirect=/account"}');

    const rootLayout = fs.readFileSync(path.join(ROOT, 'app/[locale]/layout.js'), 'utf8');
    expect(rootLayout).toContain('BrandRouteLoader');
  });

  it('renders university subareas (selectedFacet.elements) before Aula Virtual tasks (CampusSyncPanel)', () => {
    const facetsWorkspace = fs.readFileSync(
      path.join(ROOT, 'components/facets/FacetsWorkspace.jsx'),
      'utf8'
    );
    const elementsGridIdx = facetsWorkspace.indexOf('{/* Grid de Elementos */}');
    const campusPanelIdx = facetsWorkspace.indexOf('<CampusSyncPanel variant="university" />');
    expect(elementsGridIdx).toBeGreaterThan(-1);
    expect(campusPanelIdx).toBeGreaterThan(elementsGridIdx);
  });

  it('reconciles Google Calendar event IDs from mirrored tasks so VAXUR syncedCalendarCount is accurate', () => {
    const evaluated = [
      {
        taskKey: 'urjc_assign_1',
        courseAbbr: 'ALG',
        generalConcept: 'Entrega Tema 3',
        title: 'Entrega Tema 3',
        dueIso: '2026-11-30T23:59:00.000Z',
        isDeliverable: true,
        calendarEventId: null,
      },
      {
        taskKey: 'urjc_assign_2',
        courseAbbr: 'FIS',
        generalConcept: 'Práctica Laboratorio',
        title: 'Práctica Laboratorio',
        dueIso: '2026-12-02T23:59:00.000Z',
        isDeliverable: true,
        calendarEventId: null,
      },
      {
        taskKey: 'urjc_assign_3',
        courseAbbr: 'SO',
        generalConcept: 'Entrega pendiente sin calendario',
        title: 'Entrega pendiente sin calendario',
        dueIso: '2026-12-05T23:59:00.000Z',
        isDeliverable: true,
        calendarEventId: null,
      },
    ];

    const mirroredTasks = [
      {
        id: 'campus_urjc_assign_1',
        campusTaskKey: 'urjc_assign_1',
        title: 'ALG; Entrega Tema 3',
        dueDate: '2026-11-30',
        googleEventId: 'gcal_ev_101',
        googleHtmlLink: 'https://calendar.google.com/event?eid=101',
      },
      {
        id: 'gcal_imported_202',
        source: 'google_calendar',
        title: 'FIS; Práctica Laboratorio',
        dueDate: '2026-12-02',
        googleEventId: 'gcal_ev_202',
        googleHtmlLink: 'https://calendar.google.com/event?eid=202',
      },
    ];

    const reconciled = reconcileEvaluatedTasksWithMirroredTasks(evaluated, mirroredTasks);
    expect(reconciled[0].calendarEventId).toBe('gcal_ev_101');
    expect(reconciled[1].calendarEventId).toBe('gcal_ev_202');
    expect(reconciled[2].calendarEventId).toBeNull();
  });

  it('does not falsely flag recent syncs or passive Moodle idle cookie timeouts as stale', () => {
    expect(DEFAULT_CAMPUS_STALE_MINUTES).toBeGreaterThanOrEqual(24 * 60);

    const twoHoursAgo = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();
    const okTwoHours = computeLiveStaleness({ status: 'OK', lastSuccessAt: twoHoursAgo });
    expect(okTwoHours.isStale).toBe(false);
    expect(okTwoHours.status).toBe('OK');

    const authExpiredButRecentlySynced = computeLiveStaleness({
      status: 'AUTH_REQUIRED',
      isStale: true,
      lastSuccessAt: twoHoursAgo,
      reason: 'Sesión cerrada en URJC',
    });
    expect(authExpiredButRecentlySynced.isStale).toBe(false);
    expect(authExpiredButRecentlySynced.status).toBe('OK');

    const fiveDaysAgo = new Date(Date.now() - 5 * 24 * 60 * 60 * 1000).toISOString();
    const genuinelyStale = computeLiveStaleness({ status: 'OK', lastSuccessAt: fiveDaysAgo });
    expect(genuinelyStale.isStale).toBe(true);
    expect(genuinelyStale.status).toBe('STALE_TIMEOUT');
  });

  it('removes manual app URL copy/paste from CampusSyncPanel and the extension, auto-detecting the app origin instead', () => {
    const panel = fs.readFileSync(
      path.join(ROOT, 'components/account/CampusSyncPanel.jsx'),
      'utf8'
    );
    expect(panel).not.toContain('URL de tu instancia goapp');
    expect(panel).not.toContain('Copiar URL de goapp');

    const popupHtml = fs.readFileSync(
      path.join(ROOT, 'campus-sync-extension/popup/popup.html'),
      'utf8'
    );
    expect(popupHtml).not.toContain('input-api-url');
    expect(popupHtml).not.toContain('URL de goapp');

    const popupJs = fs.readFileSync(
      path.join(ROOT, 'campus-sync-extension/popup/popup.js'),
      'utf8'
    );
    expect(popupJs).not.toContain('inputApiUrl');

    const bridge = fs.readFileSync(
      path.join(ROOT, 'campus-sync-extension/content/campus-sync-bridge.js'),
      'utf8'
    );
    expect(bridge).toContain('REGISTER_APP_ORIGIN');

    const sw = fs.readFileSync(
      path.join(ROOT, 'campus-sync-extension/background/service-worker.js'),
      'utf8'
    );
    expect(sw).toContain('resolveApiBaseUrl');
    expect(sw).toContain('REGISTER_APP_ORIGIN');
    expect(sw).not.toContain("const DEFAULT_API_BASE_URL = 'http://localhost:3000'");
  });
});

