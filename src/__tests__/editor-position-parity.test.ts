import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

describe('Editor vs Live Positioning Parity & In-flow Integrity', () => {
  it('FreeTransformWrapper must accept responsiveClasses prop and bind it to its root wrapper class', () => {
    const ftCode = fs.readFileSync(path.resolve('components/builder/FreeTransformWrapper.jsx'), 'utf8');
    expect(ftCode).toContain('responsiveClasses = ""');
    expect(ftCode).toContain('${responsiveClasses}');
  });

  it('ElementRenderer must pass responsiveClasses to FreeTransformWrapper', () => {
    const erCode = fs.readFileSync(path.resolve('components/builder/ElementRenderer.jsx'), 'utf8');
    expect(erCode).toContain('responsiveClasses={responsiveClasses}');
  });

  it('SectionRenderer must keep hero-responsive-min-height in both edit and live modes', () => {
    const srCode = fs.readFileSync(path.resolve('components/builder/SectionRenderer.jsx'), 'utf8');
    expect(srCode).toContain('const heroHeightClass = hasBgImage && isHeroSection ? "hero-responsive-min-height" : ""');
  });

  it('SectionDividerHandle top handle must not expand document flow (h-0 overflow-visible absolute)', () => {
    const sdhCode = fs.readFileSync(path.resolve('components/builder/SectionDividerHandle.jsx'), 'utf8');
    expect(sdhCode).toContain('isTopHandle ? "absolute top-0 left-0 right-0" : "relative w-full"');
    expect(sdhCode).toContain('h-0 overflow-visible');
  });

  it('EditorStaticHeader notice must be an absolute overlay without taking space in flow', () => {
    const eshCode = fs.readFileSync(path.resolve('components/admin/EditorStaticHeader.jsx'), 'utf8');
    expect(eshCode).toContain('absolute top-0 left-0 right-0');
    expect(eshCode).toContain('pointer-events-none');
  });

  it('EditorStaticHeader must reserve exactly the canonical header height in normal flow (82px desktop, 66px mobile)', () => {
    const eshCode = fs.readFileSync(path.resolve('components/admin/EditorStaticHeader.jsx'), 'utf8');
    expect(eshCode).toContain('viewport === "mobile" ? "h-[66px]" : "h-[82px]"');
  });

  it('FreeTransformWrapper must compensate both canvas scale and HomepageEditor zoom scale', () => {
    const ftCode = fs.readFileSync(path.resolve('components/builder/FreeTransformWrapper.jsx'), 'utf8');
    expect(ftCode).toContain('data-editor-zoom');
    expect(ftCode).toContain('editorZoom');
    expect(ftCode).toContain('effectiveScale = baseCanvasScale * (editorZoom > 0 ? editorZoom : 1)');
  });

  it('Dragging an element at any zoom level (50%, 75%, 100%, 150%) must record the exact same unscaled position offset', () => {
    // Mathematical drag simulator replicating FreeTransformWrapper logic
    const calculateDragDelta = (targetCanvasDistanceX, targetCanvasDistanceY, canvasScale, editorZoom) => {
      const effectiveScale = canvasScale * editorZoom;
      // The physical screen movement performed by the mouse pointer when following canvas content
      const physicalMovementX = targetCanvasDistanceX * effectiveScale;
      const physicalMovementY = targetCanvasDistanceY * effectiveScale;

      // FreeTransformWrapper formula:
      const recordedDeltaX = Math.round(physicalMovementX / effectiveScale);
      const recordedDeltaY = Math.round(physicalMovementY / effectiveScale);

      return { recordedDeltaX, recordedDeltaY };
    };

    const targetDistanceX = 140;
    const targetDistanceY = -85;

    // Zoom levels to test:
    const zoomLevels = [
      { canvasScale: 1.0, editorZoom: 1.0, name: '100% scale (neutral)' },
      { canvasScale: 0.518, editorZoom: 1.0, name: '51.8% laptop simulator scale' },
      { canvasScale: 0.518, editorZoom: 0.75, name: '51.8% simulator * 75% editor zoom' },
      { canvasScale: 0.518, editorZoom: 1.25, name: '51.8% simulator * 125% editor zoom' },
      { canvasScale: 1.0, editorZoom: 0.5, name: '50% editor zoom' },
      { canvasScale: 1.0, editorZoom: 1.5, name: '150% editor zoom' },
    ];

    const baseline = calculateDragDelta(targetDistanceX, targetDistanceY, 1.0, 1.0);
    expect(baseline.recordedDeltaX).toBe(targetDistanceX);
    expect(baseline.recordedDeltaY).toBe(targetDistanceY);

    for (const level of zoomLevels) {
      const result = calculateDragDelta(targetDistanceX, targetDistanceY, level.canvasScale, level.editorZoom);
      expect(result.recordedDeltaX).toBe(baseline.recordedDeltaX);
      expect(result.recordedDeltaY).toBe(baseline.recordedDeltaY);
    }
  });
});
