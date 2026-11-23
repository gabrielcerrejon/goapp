import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  hasTransparentBackground,
  sanitizeFacetImageData,
  sanitizeSvgMarkup,
  svgToDataUrl,
} from '../../lib/facets/media';
import { createFacet, updateFacet, getUserFacets } from '../../services/facets';

const ROOT = path.resolve(__dirname, '../..');

describe('Facet custom icon (.png without background or .svg) and mobile text container flattening', () => {
  it('accepts clean SVG and strips dangerous script/event handlers', () => {
    const dirtySvg =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" onload="alert(1)"><script>alert(1)</script><circle cx="12" cy="12" r="10" fill="#0ea5e9" /></svg>';
    const clean = sanitizeSvgMarkup(dirtySvg);
    expect(clean).toContain('<circle');
    expect(clean).not.toContain('<script');
    expect(clean).not.toContain('onload');

    const dataUrl = svgToDataUrl(dirtySvg);
    expect(dataUrl.startsWith('data:image/svg+xml;base64,')).toBe(true);
    expect(sanitizeFacetImageData(dataUrl)).toBe(dataUrl);
  });

  it('rejects non-PNG/non-SVG data URLs and validates PNG background transparency', () => {
    expect(sanitizeFacetImageData('data:image/jpeg;base64,AAAA')).toBe('');
    expect(sanitizeFacetImageData('https://example.com/photo.jpg')).toBe('');
    expect(sanitizeFacetImageData('data:image/png;base64,iVBORw0KGgo=')).toBe(
      'data:image/png;base64,iVBORw0KGgo='
    );

    // 4x4 completely opaque PNG (alpha = 255 everywhere) -> MUST be rejected
    const opaqueRgba = new Uint8ClampedArray(4 * 4 * 4);
    for (let i = 0; i < 16; i++) {
      opaqueRgba[i * 4] = 255;
      opaqueRgba[i * 4 + 1] = 255;
      opaqueRgba[i * 4 + 2] = 255;
      opaqueRgba[i * 4 + 3] = 255;
    }
    expect(hasTransparentBackground(opaqueRgba, 4, 4)).toBe(false);

    // 4x4 PNG with transparent background corners (alpha = 0) and solid center -> MUST pass
    const transparentRgba = new Uint8ClampedArray(4 * 4 * 4);
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        const idx = (y * 4 + x) * 4;
        const isCenter = x >= 1 && x <= 2 && y >= 1 && y <= 2;
        transparentRgba[idx] = 14;
        transparentRgba[idx + 1] = 165;
        transparentRgba[idx + 2] = 233;
        transparentRgba[idx + 3] = isCenter ? 255 : 0;
      }
    }
    expect(hasTransparentBackground(transparentRgba, 4, 4)).toBe(true);
  });

  it('persists sanitized SVG/PNG photo on createFacet and updateFacet', async () => {
    const uid = `facet_media_uid_${Date.now()}`;
    const svgUrl = svgToDataUrl(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><rect width="20" height="20" x="2" y="2" /></svg>'
    );

    const created = await createFacet(uid, {
      name: 'Universidad',
      description: 'Grado',
      photo: svgUrl,
    });
    expect(created.photo).toBe(svgUrl);

    const pngUrl = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVQI12NgAAIAAAUAAeImBZsAAAAASUVORK5CYII=';
    await updateFacet(uid, created.id, { photo: pngUrl });

    const list = await getUserFacets(uid);
    const saved = list.find((f) => f.id === created.id);
    expect(saved?.photo).toBe(pngUrl);

    // Reject JPEG on update -> sanitized to empty
    await updateFacet(uid, created.id, { photo: 'data:image/jpeg;base64,/9j/4AAQ' });
    const listAfter = await getUserFacets(uid);
    expect(listAfter.find((f) => f.id === created.id)?.photo).toBe('');
  });

  it('wires FacetVisualIcon picker in FacetsWorkspace & OverviewWorkspace and flattens mobile text containers in CSS', () => {
    const facetsUi = fs.readFileSync(
      path.join(ROOT, 'components/facets/FacetsWorkspace.jsx'),
      'utf8'
    );
    expect(facetsUi).toContain('accept=".png,.svg,image/png,image/svg+xml"');
    expect(facetsUi).toContain('validateAndPrepareFacetImageFile');
    expect(facetsUi).toContain('FacetVisualIcon');

    const overviewUi = fs.readFileSync(
      path.join(ROOT, 'components/account/OverviewWorkspace.jsx'),
      'utf8'
    );
    expect(overviewUi).toContain('FacetVisualIcon');
    expect(overviewUi).toContain('ygt-mobile-flat');

    const globalsCss = fs.readFileSync(path.join(ROOT, 'app/globals.css'), 'utf8');
    expect(globalsCss).toContain('.ygt-account-shell .ygt-bezel-core');
    expect(globalsCss).toContain('.ygt-account-shell .ygt-mobile-flat');
    expect(globalsCss).toContain('.ygt-account-shell .fixed .ygt-bezel-core');

    const accountLayout = fs.readFileSync(
      path.join(ROOT, 'app/[locale]/account/layout.jsx'),
      'utf8'
    );
    expect(accountLayout).toContain('ygt-account-shell');

    const shapesUi = fs.readFileSync(
      path.join(ROOT, 'components/shared/Vector3DShapes.jsx'),
      'utf8'
    );
    expect(shapesUi).toContain('ygt-cylinder-energy-stream');
    expect(shapesUi).toContain('ygt-cylinder-energy-pulse');
    expect(globalsCss).toContain('@keyframes ygtNeonEnergyStream');
    expect(globalsCss).toContain('@keyframes ygtNeonEnergyPulse');
  });
});
