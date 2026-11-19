import { describe, it, expect } from "vitest";
import {
  normalizeElement,
  normalizeSection,
  getElementViewport,
  buildIsolatedElementUpdate,
  buildIsolatedSectionUpdate,
  resolveViewportTypography,
  resolveSectionPaddingPx,
} from "@/lib/builder/viewport";

describe("Tablet Viewport Engine (Trio Viewports: PC, Tablet, Móvil)", () => {
  it("normaliza un elemento poblando desktop, tablet y mobile sin perder datos", () => {
    const rawElement = {
      id: "el_test_1",
      type: "heading",
      content: { text: "Título Heroico" },
      style: {
        fontSize: 48,
        color: "#ffffff",
        tabletFontSize: 36,
        tabletColor: "#e2e8f0",
        mobileFontSize: 28,
        mobileColor: "#94a3b8",
      },
      responsive: {
        hideOnTablet: false,
        hideOnMobile: true,
      },
    };

    const norm = normalizeElement(rawElement);

    expect(norm.viewports).toBeDefined();
    expect(norm.viewports.desktop).toBeDefined();
    expect(norm.viewports.tablet).toBeDefined();
    expect(norm.viewports.mobile).toBeDefined();

    // Verificación de herencia y valores de Tablet
    expect(norm.viewports.tablet.fontSize).toBe(36);
    expect(norm.viewports.tablet.color).toBe("#e2e8f0");
    expect(norm.viewports.tablet.hidden).toBe(false);

    // Verificación de Desktop
    expect(norm.viewports.desktop.fontSize).toBe(48);
    expect(norm.viewports.desktop.color).toBe("#ffffff");
    expect(norm.viewports.desktop.hidden).toBe(false);

    // Verificación de Mobile
    expect(norm.viewports.mobile.fontSize).toBe(28);
    expect(norm.viewports.mobile.color).toBe("#94a3b8");
    expect(norm.viewports.mobile.hidden).toBe(true);
  });

  it("getElementViewport devuelve la configuración correcta para desktop, tablet y mobile", () => {
    const element = normalizeElement({
      id: "el_test_2",
      type: "button",
      viewports: {
        desktop: { x: 100, y: 50, width: 200, height: 50 },
        tablet: { x: 80, y: 40, width: 180, height: 46 },
        mobile: { x: 20, y: 20, width: 140, height: 40 },
      },
    });

    const deskVp = getElementViewport(element, "desktop");
    const tabVp = getElementViewport(element, "tablet");
    const mobVp = getElementViewport(element, "mobile");

    expect(deskVp.width).toBe(200);
    expect(tabVp.width).toBe(180);
    expect(mobVp.width).toBe(140);
  });

  it("buildIsolatedElementUpdate aísla al 100% las ediciones en tablet sin contaminar desktop ni mobile", () => {
    const element = normalizeElement({
      id: "el_test_3",
      type: "paragraph",
      viewports: {
        desktop: { x: 10, y: 10, width: 400, height: 100, fontSize: 18 },
        tablet: { x: 10, y: 10, width: 350, height: 90, fontSize: 16 },
        mobile: { x: 5, y: 5, width: 300, height: 80, fontSize: 14 },
      },
    });

    // Modificamos únicamente el viewport 'tablet'
    const update = buildIsolatedElementUpdate(element, "tablet", {
      x: 55,
      y: 65,
      width: 320,
      fontSize: 17,
      color: "#38bdf8",
    });

    const updatedElement = normalizeElement({
      ...element,
      ...update,
    });

    // Tablet ha cambiado a los nuevos valores
    expect(updatedElement.viewports.tablet.x).toBe(55);
    expect(updatedElement.viewports.tablet.y).toBe(65);
    expect(updatedElement.viewports.tablet.width).toBe(320);
    expect(updatedElement.viewports.tablet.fontSize).toBe(17);
    expect(updatedElement.viewports.tablet.color).toBe("#38bdf8");

    // Desktop permanece intacto
    expect(updatedElement.viewports.desktop.x).toBe(10);
    expect(updatedElement.viewports.desktop.y).toBe(10);
    expect(updatedElement.viewports.desktop.width).toBe(400);
    expect(updatedElement.viewports.desktop.fontSize).toBe(18);

    // Mobile permanece intacto
    expect(updatedElement.viewports.mobile.x).toBe(5);
    expect(updatedElement.viewports.mobile.y).toBe(5);
    expect(updatedElement.viewports.mobile.width).toBe(300);
    expect(updatedElement.viewports.mobile.fontSize).toBe(14);
  });

  it("resolveViewportTypography aplica la escala adecuada para Tablet", () => {
    // Heading con fallback 32px
    const headingSizeTablet = parseInt(resolveViewportTypography("heading", {}, 32, "tablet").fontSize, 10);
    const headingSizeMobile = parseInt(resolveViewportTypography("heading", {}, 32, "mobile").fontSize, 10);
    const headingSizeDesktop = parseInt(resolveViewportTypography("heading", {}, 32, "desktop").fontSize, 10);

    expect(headingSizeDesktop).toBe(42);
    // Escala tablet (0.88x) se sitúa armónicamente entre móvil (0.75x) y desktop (1.0x)
    expect(headingSizeTablet).toBeGreaterThan(headingSizeMobile);
    expect(headingSizeTablet).toBeLessThan(headingSizeDesktop);
  });

  it("normaliza una sección poblando viewports.tablet y padding responsive", () => {
    const rawSection = {
      id: "sec_test_tab",
      type: "hero",
      style: {
        paddingTop: 60,
        paddingBottom: 60,
        tabletPaddingTop: 40,
        tabletPaddingBottom: 40,
        mobilePaddingTop: 24,
        mobilePaddingBottom: 24,
      },
      responsive: {
        hideOnTablet: false,
      },
    };

    const normSec = normalizeSection(rawSection);

    expect(normSec.viewports.tablet).toBeDefined();
    expect(normSec.viewports.tablet.paddingTop).toBe(40);
    expect(normSec.viewports.tablet.paddingBottom).toBe(40);
    expect(normSec.visibility.tablet).toBe(true);

    const paddingPx = resolveSectionPaddingPx(normSec.style);
    expect(paddingPx.tabletTop).toBe(40);
    expect(paddingPx.tabletBottom).toBe(40);
  });

  it("buildIsolatedSectionUpdate actualiza la visibilidad de tablet sin alterar desktop o mobile", () => {
    const section = normalizeSection({
      id: "sec_test_iso",
      type: "banner",
      visibility: { desktop: true, tablet: true, mobile: true },
      responsive: { hideOnDesktop: false, hideOnTablet: false, hideOnMobile: false },
    });

    const update = buildIsolatedSectionUpdate(section, "tablet", {
      hidden: true,
      paddingTop: 30,
    });

    const updatedSection = normalizeSection({
      ...section,
      ...update,
    });

    expect(updatedSection.viewports.tablet.hidden).toBe(true);
    expect(updatedSection.viewports.tablet.paddingTop).toBe(30);
    expect(updatedSection.responsive.hideOnTablet).toBe(true);

    // Desktop y Mobile permanecen visibles
    expect(updatedSection.viewports.desktop.hidden).toBe(false);
    expect(updatedSection.responsive.hideOnDesktop).toBe(false);
    expect(updatedSection.viewports.mobile.hidden).toBe(false);
    expect(updatedSection.responsive.hideOnMobile).toBe(false);
  });
});
