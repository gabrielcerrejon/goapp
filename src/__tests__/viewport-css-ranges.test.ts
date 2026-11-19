import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import { SCREEN_RANGES, getViewportForWidth } from "@/lib/builder/viewport";

describe("Motor Canónico de Rangos de Pantalla y Paridad Visual Editor-Web", () => {
  describe("1. Definición Canónica de Rangos de Ancho de Pantalla", () => {
    it("SCREEN_RANGES define con precisión matemática los 3 rangos canónicos", () => {
      // Rango 1: Móvil (< 768px)
      expect(SCREEN_RANGES.mobile.min).toBe(0);
      expect(SCREEN_RANGES.mobile.max).toBe(767);
      expect(SCREEN_RANGES.mobile.mediaQuery).toBe("(max-width: 767px)");
      expect(SCREEN_RANGES.mobile.canonicalWidth).toBe(390);

      // Rango 2: Tablet (768px a 1023px)
      expect(SCREEN_RANGES.tablet.min).toBe(768);
      expect(SCREEN_RANGES.tablet.max).toBe(1023);
      expect(SCREEN_RANGES.tablet.mediaQuery).toBe("(min-width: 768px) and (max-width: 1023px)");
      expect(SCREEN_RANGES.tablet.canonicalWidth).toBe(768);

      // Rango 3: Ordenador / Escritorio (>= 1024px)
      expect(SCREEN_RANGES.desktop.min).toBe(1024);
      expect(SCREEN_RANGES.desktop.max).toBe(Infinity);
      expect(SCREEN_RANGES.desktop.mediaQuery).toBe("(min-width: 1024px)");
      expect(SCREEN_RANGES.desktop.canonicalWidth).toBe(1536);
    });

    it("getViewportForWidth clasifica cualquier ancho en el viewport exacto", () => {
      // Móvil (< 768px)
      expect(getViewportForWidth(320)).toBe("mobile");
      expect(getViewportForWidth(375)).toBe("mobile");
      expect(getViewportForWidth(390)).toBe("mobile");
      expect(getViewportForWidth(767)).toBe("mobile");

      // Tablet (768px a 1023px)
      expect(getViewportForWidth(768)).toBe("tablet");
      expect(getViewportForWidth(820)).toBe("tablet");
      expect(getViewportForWidth(1023)).toBe("tablet");

      // Ordenador (>= 1024px)
      expect(getViewportForWidth(1024)).toBe("desktop");
      expect(getViewportForWidth(1280)).toBe("desktop");
      expect(getViewportForWidth(1440)).toBe("desktop");
      expect(getViewportForWidth(1536)).toBe("desktop");
      expect(getViewportForWidth(1920)).toBe("desktop");

      // Casos defensivos de fallback
      expect(getViewportForWidth(null)).toBe("desktop");
      expect(getViewportForWidth(undefined)).toBe("desktop");
      expect(getViewportForWidth(NaN)).toBe("desktop");
    });
  });

  describe("2. Reglas CSS en globals.css para los 3 Rangos de Pantalla", () => {
    const css = fs.readFileSync(path.resolve("app/globals.css"), "utf8");

    it("contiene los 3 bloques de media queries canónicos", () => {
      expect(css).toContain("@media (max-width: 767px)");
      expect(css).toContain("@media (min-width: 768px) and (max-width: 1023px)");
      expect(css).toContain("@media (min-width: 1024px)");
    });

    it("el rango móvil (< 768px) aplica todas las variables de móvil con !important", () => {
      const mobileBlockMatch = css.match(/@media \(max-width: 767px\) \{([\s\S]*?)\n\}/);
      expect(mobileBlockMatch).not.toBeNull();
      const mobileBlock = mobileBlockMatch[1];

      expect(mobileBlock).toContain("var(--ft-x-mobile, 0px)");
      expect(mobileBlock).toContain("var(--ft-y-mobile, 0px)");
      expect(mobileBlock).toContain("var(--ft-w-mobile, auto)");
      expect(mobileBlock).toContain("var(--el-justify-mobile, center)");
      expect(mobileBlock).toContain("var(--sec-pt-mobile, 24px)");
      expect(mobileBlock).toContain("var(--font-size-mobile, inherit)");
      expect(mobileBlock).toContain("var(--text-font-size-mobile, inherit)");
      expect(mobileBlock).toContain("var(--btn-font-mobile, inherit)");
      expect(mobileBlock).toContain("var(--svg-h-mobile");
      expect(mobileBlock).toContain("var(--hero-min-h-mobile, 580px)");
      expect(mobileBlock).toContain("var(--bg-pos-mobile, 50% 50%)");
      expect(mobileBlock).toContain("var(--crop-w-mobile, 100%)");
    });

    it("el rango tablet (768px-1023px) aplica todas las variables de tablet con !important", () => {
      const tabletBlockMatch = css.match(/@media \(min-width: 768px\) and \(max-width: 1023px\) \{([\s\S]*?)\n\}/);
      expect(tabletBlockMatch).not.toBeNull();
      const tabletBlock = tabletBlockMatch[1];

      expect(tabletBlock).toContain("var(--ft-x-tablet, 0px)");
      expect(tabletBlock).toContain("var(--ft-y-tablet, 0px)");
      expect(tabletBlock).toContain("var(--ft-w-tablet, auto)");
      expect(tabletBlock).toContain("var(--el-justify-tablet, center)");
      expect(tabletBlock).toContain("var(--sec-pt-tablet");
      expect(tabletBlock).toContain("var(--font-size-tablet, inherit)");
      expect(tabletBlock).toContain("var(--text-font-size-tablet, inherit)");
      expect(tabletBlock).toContain("var(--btn-font-tablet, inherit)");
      expect(tabletBlock).toContain("var(--svg-h-tablet, 72px)");
      expect(tabletBlock).toContain("var(--hero-min-h-tablet");
      expect(tabletBlock).toContain("var(--bg-pos-tablet");
      expect(tabletBlock).toContain("var(--crop-w-tablet");
    });

    it("el rango ordenador (>= 1024px) aplica todas las variables de ordenador con !important", () => {
      const desktopBlockMatch = css.match(/@media \(min-width: 1024px\) \{([\s\S]*?)\n\}/);
      expect(desktopBlockMatch).not.toBeNull();
      const desktopBlock = desktopBlockMatch[1];

      expect(desktopBlock).toContain("var(--ft-x-desktop, 0px)");
      expect(desktopBlock).toContain("var(--ft-y-desktop, 0px)");
      expect(desktopBlock).toContain("var(--ft-w-desktop, auto)");
      expect(desktopBlock).toContain("var(--el-justify-desktop, center)");
      expect(desktopBlock).toContain("var(--sec-pt-desktop, 44px)");
      expect(desktopBlock).toContain("var(--font-size-desktop, inherit)");
      expect(desktopBlock).toContain("var(--text-font-size-desktop, inherit)");
      expect(desktopBlock).toContain("var(--btn-font-desktop, inherit)");
      expect(desktopBlock).toContain("var(--svg-h-desktop, 96px)");
      expect(desktopBlock).toContain("var(--hero-min-h-desktop, 860px)");
      expect(desktopBlock).toContain("var(--bg-pos-desktop, 50% 50%)");
      expect(desktopBlock).toContain("var(--crop-w-desktop, 100%)");
    });

    it("mantiene paridad 1:1 con el simulador del editor para móvil, tablet y ordenador", () => {
      // Móvil en el editor
      expect(css).toContain(".builder-mobile-canvas .ft-decoupled-transform");
      expect(css).toContain('[data-active-viewport="mobile"] .ft-decoupled-transform');

      // Tablet en el editor
      expect(css).toContain(".builder-tablet-canvas .ft-decoupled-transform");
      expect(css).toContain('[data-active-viewport="tablet"] .ft-decoupled-transform');

      // Ordenador en el editor
      expect(css).toContain('[data-active-viewport="desktop"] .ft-decoupled-transform');
    });
  });

  describe("3. Arquitectura de Componentes del Builder", () => {
    it("PageRenderer detecta reactivamente el viewport de la ventana y escucha los 3 rangos", () => {
      const pageRendererCode = fs.readFileSync(path.resolve("components/builder/PageRenderer.jsx"), "utf8");
      expect(pageRendererCode).toContain('getViewportForWidth(window.innerWidth)');
      expect(pageRendererCode).toContain('window.matchMedia("(max-width: 767px)")');
      expect(pageRendererCode).toContain('window.matchMedia("(min-width: 768px) and (max-width: 1023px)")');
      expect(pageRendererCode).toContain('window.matchMedia("(min-width: 1024px)")');
      expect(pageRendererCode).toContain('window.addEventListener("resize", updateViewport');
    });

    it("FreeTransformWrapper en modo live no fija estilos inline de transform/width que bloquearían los media queries", () => {
      const ftwCode = fs.readFileSync(path.resolve("components/builder/FreeTransformWrapper.jsx"), "utf8");
      expect(ftwCode).toContain('transform: isEditMode');
      expect(ftwCode).toContain('width: isEditMode ? (activeW || undefined) : undefined');
      expect(ftwCode).toContain('height: isEditMode ? (activeH || undefined) : undefined');
    });

    it("ElementRenderer delega la alineación de texto a los media queries en modo live", () => {
      const elRendererCode = fs.readFileSync(path.resolve("components/builder/ElementRenderer.jsx"), "utf8");
      expect(elRendererCode).toContain('textAlign: isEditMode ? activeAlign : undefined');
    });

    it("ContainerRenderer soporta explícitamente viewport tablet en modo editor", () => {
      const contRendererCode = fs.readFileSync(path.resolve("components/builder/ContainerRenderer.jsx"), "utf8");
      expect(contRendererCode).toContain('if (viewport === "tablet")');
      expect(contRendererCode).toContain('renderElement(el, "tablet")');
    });
  });

  describe("4. Blindaje de Capas y Barra de Herramientas de Elementos", () => {
    const ftwCode = fs.readFileSync(path.resolve("components/builder/FreeTransformWrapper.jsx"), "utf8");
    const secCode = fs.readFileSync(path.resolve("components/builder/SectionRenderer.jsx"), "utf8");
    const contCode = fs.readFileSync(path.resolve("components/builder/ContainerRenderer.jsx"), "utf8");

    it("handleStartMove y handleStartResize definen elRect de manera segura previniendo ReferenceError", () => {
      expect(ftwCode).toContain("const elRect = elDom.getBoundingClientRect();");
      expect(ftwCode).not.toContain("Math.round((rect.left - secLeftBase)");
    });

    it("FreeTransformWrapper eleva el zIndex a 9999 cuando está seleccionado o arrastrándose", () => {
      expect(ftwCode).toContain("zIndex: (isEditMode && (isDraggingMove || isSelected))");
      expect(ftwCode).toContain("? 9999");
    });

    it("la barra de herramientas flotante tiene zIndex de 100000 y auto-flip según proximidad al borde superior", () => {
      expect(ftwCode).toContain("zIndex: 100000");
      expect(ftwCode).toContain("isNearTopEdge");
      expect(ftwCode).toContain("top-[calc(100%+8px)]");
    });

    it("SectionRenderer y ContainerRenderer elevan la sección y contenedor activo a zIndex prioritario", () => {
      expect(secCode).toContain("hasSelectedChildElement");
      expect(secCode).toContain("zIndex: 100");
      expect(contCode).toContain("hasSelectedChild");
      expect(contCode).toContain("zIndex: 50");
    });
  });
});
