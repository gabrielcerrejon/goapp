import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

describe('Section Boundary Narrowing & Background Image Cropping', () => {
  it('1. SectionRenderer must honor configuredFrameHeight without blocking heights below 650px', () => {
    const srCode = fs.readFileSync(path.resolve('components/builder/SectionRenderer.jsx'), 'utf8');
    // Ensure the old 650px hardcode limit is removed
    expect(srCode).not.toContain('parseFloat(configuredFrameHeight) >= 650');
    // Ensure effectiveDesktopHeroH and effectiveMobileHeroH use configuredFrameHeight
    expect(srCode).toContain('const effectiveDesktopHeroH = deskVp.minHeight || deskVp.frameHeight || (hasExplicitHeight ? configuredFrameHeight : defaultHeroHeightDesktop);');
    expect(srCode).toContain('const effectiveMobileHeroH = mobVp.minHeight || mobVp.frameHeight || (hasExplicitHeight ? configuredFrameHeight : defaultHeroHeightMobile);');
    expect(srCode).toContain('"hero-responsive-min-height"');
  });

  it('2. SectionRenderer applies custom height to CSS variables and minHeight so background images crop smoothly', () => {
    const srCode = fs.readFileSync(path.resolve('components/builder/SectionRenderer.jsx'), 'utf8');
    expect(srCode).toContain('"--hero-min-h-mobile": effectiveMobileHeroH');
    expect(srCode).toContain('"--hero-min-h-desktop": effectiveDesktopHeroH');
    expect(srCode).toContain('...(configuredFrameHeight ? { minHeight: configuredFrameHeight } : {})');
  });

  it('3. SectionDividerHandle calculates content-boundary limit (maxBottomInSec) to protect contained elements', () => {
    const sdhCode = fs.readFileSync(path.resolve('components/builder/SectionDividerHandle.jsx'), 'utf8');
    expect(sdhCode).toContain('maxBottomInSec');
    expect(sdhCode).toContain('const minAllowedHeight = Math.max(80, Math.round(maxBottomInSec + safetyMargin));');
    expect(sdhCode).toContain('const clampedH = Math.max(minAllowedHeight, rawNewH);');
    expect(sdhCode).toContain('const atLimit = rawNewH <= minAllowedHeight;');
  });

  it('4. SectionDividerHandle updates minHeight, frameHeight, and paddingBottom on the upper section when dragging boundary', () => {
    const sdhCode = fs.readFileSync(path.resolve('components/builder/SectionDividerHandle.jsx'), 'utf8');
    expect(sdhCode).toContain('secDom.style.minHeight = `${clampedH}px`');
    expect(sdhCode).toContain('secDom.style.setProperty("--hero-min-h-desktop", `${clampedH}px`)');
    expect(sdhCode).toContain('minHeight: `${lastClampedH}px`');
    expect(sdhCode).toContain('frameHeight: `${lastClampedH}px`');
    expect(sdhCode).toContain('paddingBottom: lastAutoPb');
  });

  it('5. SectionDividerHandle supports narrowing top boundary (first_top) towards content to crop top of background image', () => {
    const sdhCode = fs.readFileSync(path.resolve('components/builder/SectionDividerHandle.jsx'), 'utf8');
    expect(sdhCode).toContain('targetSide === "first_top"');
    expect(sdhCode).toContain('--sec-pt-desktop');
    expect(sdhCode).toContain('paddingTop: lastClampedPt');
  });

  it('6. SectionHeightResizeHandle syncs live hero CSS variables so dragged resizing does not conflict with responsive classes', () => {
    const shCode = fs.readFileSync(path.resolve('components/builder/SectionHeightResizeHandle.jsx'), 'utf8');
    expect(shCode).toContain('secDom.style.setProperty("--hero-min-h-desktop", `${clampedH}px`)');
    expect(shCode).toContain('secDom.style.setProperty("--hero-min-h-mobile", `${clampedH}px`)');
  });

  it('7. Inspector includes compact presets (380px, 480px) to easily fit Section 1 and Carousel on the same screen frame', () => {
    const insCode = fs.readFileSync(path.resolve('components/admin/Inspector.jsx'), 'utf8');
    expect(insCode).toContain('380px');
    expect(insCode).toContain('Ultra compacto');
    expect(insCode).toContain('480px');
    expect(insCode).toContain('Compacto');
  });

  it('8. SectionDividerHandle ignores container wrappers, compacts padding-top and allows reducing background height even further', () => {
    const sdhCode = fs.readFileSync(path.resolve('components/builder/SectionDividerHandle.jsx'), 'utf8');
    // Bypasses container wrappers
    expect(sdhCode).toContain('hasChildCandidate');
    // Safety margin is zero to prevent dead-space blocking
    expect(sdhCode).toContain('const safetyMargin = 0;');
    // Dynamically compacts paddingTop
    expect(sdhCode).toContain('--sec-pt-desktop');
    expect(sdhCode).toContain('lastAutoPt');
    expect(sdhCode).toContain('paddingTop: lastAutoPt');
  });
});
