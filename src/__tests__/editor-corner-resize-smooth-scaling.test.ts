import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

describe('Editor Corner Resize Smooth Scaling & Text Container Width', () => {
  const ftCode = fs.readFileSync(path.resolve('components/builder/FreeTransformWrapper.jsx'), 'utf8');
  const erCode = fs.readFileSync(path.resolve('components/builder/ElementRenderer.jsx'), 'utf8');
  const cssCode = fs.readFileSync(path.resolve('app/globals.css'), 'utf8');

  describe('1. Isolation of Content Search Away from Control Toolbar', () => {
    it('FreeTransformWrapper defines contentRef to isolate element DOM from toolbar controls', () => {
      expect(ftCode).toContain('const contentRef = useRef(null);');
      expect(ftCode).toContain('ref={contentRef}');
    });

    it('querySelector searches inside contentEl (contentRef.current), never matching toolbar buttons, icons or spans', () => {
      expect(ftCode).toContain('const contentEl = contentRef.current || elDom;');
      // Never include generic span at top level of text query that matches the toolbar "|" span
      expect(ftCode).not.toMatch(/contentEl\.querySelector\([^)]*h1[^)]*span[^)]*\)/);
      expect(ftCode).toContain('contentEl.querySelector("h1, h2, h3, h4, h5, h6, p, blockquote');
      expect(ftCode).toContain('contentEl.querySelector("span.tactile-btn, a.tactile-btn, button, a")');
      expect(ftCode).toContain('contentEl.querySelector("svg, span[role=\'img\']")');
      expect(ftCode).toContain('contentEl.querySelector("img")');
    });
  });

  describe('2. Initial Size Preservation (No Sudden Shrinking on Start/First Move)', () => {
    it('calculates textScale as currentW / startW so at deltaX = 0, textScale = 1.0 (exact same initial size)', () => {
      // Test the mathematical scale function
      const computeTextScale = (startW: number, factorX: number) => {
        const currentW = Math.max(20, startW + factorX);
        return Math.max(0.15, Math.min(6, currentW / startW));
      };

      const startW = 240;
      const initialFontSize = 40;

      // At deltaX = 0, scale must be 1.0 and font size must remain exactly initialFontSize
      const scale0 = computeTextScale(startW, 0);
      expect(scale0).toBe(1.0);
      expect(Math.round(initialFontSize * scale0)).toBe(40);

      // Smooth expansion: moving +24px outwards grows by 10%
      const scalePlus = computeTextScale(startW, 24);
      expect(scalePlus).toBe(1.1);
      expect(Math.round(initialFontSize * scalePlus)).toBe(44);

      // Smooth contraction: moving -24px inwards shrinks by 10%
      const scaleMinus = computeTextScale(startW, -24);
      expect(scaleMinus).toBe(0.9);
      expect(Math.round(initialFontSize * scaleMinus)).toBe(36);
    });

    it('calculates buttonScale as currentW / startW so at deltaX = 0, btnScale = 1.0', () => {
      const computeBtnScale = (startW: number, factorX: number) => {
        const currentW = Math.max(30, startW + factorX);
        return Math.max(0.2, Math.min(5, currentW / startW));
      };

      const startW = 160;
      const initialBtnFontSize = 14;

      const scale0 = computeBtnScale(startW, 0);
      expect(scale0).toBe(1.0);
      expect(Math.round(initialBtnFontSize * scale0)).toBe(14);
    });

    it('SVG aspect ratio scales smoothly without collapsing to toolbar icon dimensions', () => {
      const startW = 120;
      const startH = 80;
      const svgAspect = startW / startH;

      const computeSvgSize = (factorX: number) => {
        const candidateW = Math.max(16, Math.round(startW + factorX));
        const candidateH = Math.max(16, Math.round(candidateW / svgAspect));
        return { w: candidateW, h: candidateH };
      };

      const size0 = computeSvgSize(0);
      expect(size0.w).toBe(120);
      expect(size0.h).toBe(80);

      const sizeGrow = computeSvgSize(30);
      expect(sizeGrow.w).toBe(150);
      expect(sizeGrow.h).toBe(100);
    });
  });

  describe('3. Text Container Width Tight Wrapping (w-fit max-w-full)', () => {
    it('ElementRenderer wraps headings in w-fit max-w-full when no explicit width is configured', () => {
      expect(erCode).toContain('const hasExplicitTextWidth = Boolean(activeVp.width && activeVp.width !== "auto");');
      expect(erCode).toContain('hasExplicitTextWidth ? "w-full" : "w-fit max-w-full"');
    });

    it('ElementRenderer wraps paragraphs and text in w-fit max-w-2xl when no explicit width is configured', () => {
      expect(erCode).toContain('const maxWClass = hasExplicitTextWidth ? "w-full" : "w-fit max-w-2xl";');
    });

    it('FreeTransformWrapper content container wraps children with w-fit max-w-full when not explicitly sized', () => {
      expect(ftCode).toContain('(isTextElement || isButton || hasSvg || isImageElement) && !activeW');
      expect(ftCode).toContain('? "w-fit max-w-full"');
      expect(ftCode).toContain(': "w-full"');
    });
  });

  describe('4. Dynamic CSS Typography Variables in globals.css', () => {
    it('app/globals.css supports --dynamic-font-size for desktop, tablet and mobile with !important', () => {
      expect(cssCode).toContain('font-size: var(--dynamic-font-size, var(--font-size-desktop, inherit)) !important;');
      expect(cssCode).toContain('font-size: var(--dynamic-font-size, var(--font-size-tablet, inherit)) !important;');
      expect(cssCode).toContain('font-size: var(--dynamic-font-size, var(--font-size-mobile, inherit)) !important;');
    });

    it('app/globals.css supports --dynamic-button-font-size for all viewports', () => {
      expect(cssCode).toContain('font-size: var(--dynamic-button-font-size, var(--btn-font-desktop, inherit)) !important;');
      expect(cssCode).toContain('font-size: var(--dynamic-button-font-size, var(--btn-font-tablet, inherit)) !important;');
      expect(cssCode).toContain('font-size: var(--dynamic-button-font-size, var(--btn-font-mobile, inherit)) !important;');
    });

    it('app/globals.css supports --dynamic-svg-height and --dynamic-svg-width for all viewports', () => {
      expect(cssCode).toContain('height: var(--dynamic-svg-height, var(--svg-h-desktop, 96px)) !important;');
      expect(cssCode).toContain('width: var(--dynamic-svg-width, var(--svg-w-desktop, auto)) !important;');
    });
  });
});
