import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  BRAND_LOADER_DURATION_MS,
  isBrandLoaderTargetPath,
  normalizeBrandPath,
  shouldShowBrandLoader,
} from '../../components/shared/BrandRouteLoader';

const ROOT = path.resolve(__dirname, '../..');

describe('Full-width sections, signed-in landing access via logo, and elastic ball route loader', () => {
  it('triggers the ~1.5s brand loader when navigating between landing, dashboard, and personal panel sections', () => {
    expect(BRAND_LOADER_DURATION_MS).toBeGreaterThanOrEqual(1300);
    expect(BRAND_LOADER_DURATION_MS).toBeLessThanOrEqual(1700);

    expect(normalizeBrandPath('/es-ES')).toBe('/');
    expect(normalizeBrandPath('/es-ES/account/ear')).toBe('/account/ear');
    expect(isBrandLoaderTargetPath('/es-ES')).toBe(true);
    expect(isBrandLoaderTargetPath('/es-ES/account')).toBe(true);
    expect(isBrandLoaderTargetPath('/es-ES/account/profile')).toBe(true);
    expect(isBrandLoaderTargetPath('/es-ES/login')).toBe(false);

    expect(shouldShowBrandLoader('/es-ES/account', '/es-ES?home=1')).toBe(true);
    expect(shouldShowBrandLoader('/es-ES?home=1', '/es-ES/account')).toBe(true);
    expect(shouldShowBrandLoader('/es-ES/account', '/es-ES/account/ear')).toBe(true);
    expect(shouldShowBrandLoader('/es-ES/account/ear', '/es-ES/account/profile')).toBe(true);
    expect(shouldShowBrandLoader('/es-ES/account', '/es-ES/account')).toBe(false);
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
});
