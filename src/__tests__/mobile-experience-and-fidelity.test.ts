import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";

describe("Optimización Móvil y Fidelidad del Simulador del Editor", () => {
  const productCardPath = path.join(process.cwd(), "components/storefront/ProductCard.jsx");
  const categoryGridPath = path.join(process.cwd(), "components/storefront/CategoryGrid.jsx");
  const brandMarqueeSectionPath = path.join(process.cwd(), "components/builder/BrandMarqueeSection.jsx");
  const globalsCssPath = path.join(process.cwd(), "app/globals.css");

  it("1. ProductCard detecta automáticamente viewport móvil e integra contexto de simulador", () => {
    const content = fs.readFileSync(productCardPath, "utf-8");
    expect(content).toContain("isEffectiveMobile");
    expect(content).toContain("isClientMobile");
    expect(content).toContain('closest(\'[data-simulator="true"]\')');
  });

  it("2. ProductCard en móvil elimina la cuadrícula contenedora y aplica minimalismo editorial", () => {
    const content = fs.readFileSync(productCardPath, "utf-8");
    expect(content).toContain("isAnchoPremium");
    expect(content).toContain("bg-transparent overflow-hidden rounded-none border-0 shadow-none ring-0");
  });

  it("3. ProductCard en móvil renderiza la acción rápida estrictamente como un '+' limpio sin botón redondeado", () => {
    const content = fs.readFileSync(productCardPath, "utf-8");
    expect(content).toContain('isEffectiveMobile ?');
    expect(content).toContain('<span className="text-xl font-mono leading-none font-normal">+</span>');
    // Verifica que en móvil se desactive el fondo de botón tipo SaaS y los bordes redondeados
    expect(content).toContain("!isEffectiveMobile && !isOutOfStock && buttonBgColor");
  });

  it("4. ProductCard en móvil y simulador oculta flechas de foto y botón de superposición en hover", () => {
    const content = fs.readFileSync(productCardPath, "utf-8");
    expect(content).toContain("cardImages.length > 1 && !isEffectiveMobile");
    expect(content).toContain("showQuickAdd && !isEffectiveMobile");
  });

  it("5. CategoryGrid optimiza la vista móvil con 2 columnas limpias en tamaños estándar", () => {
    const content = fs.readFileSync(categoryGridPath, "utf-8");
    expect(content).toContain('enorme: {\n    mobileCols: "grid-cols-2"');
    expect(content).toContain('mediano: {\n    mobileCols: "grid-cols-2"');
    expect(content).toContain('medium: {\n    mobileCols: "grid-cols-2"');
    expect(content).toContain("isEffectiveMobile");
  });

  it("6. BrandMarqueeSection propaga el viewport móvil al carrusel de marcas para activar neones auténticos", () => {
    const content = fs.readFileSync(brandMarqueeSectionPath, "utf-8");
    expect(content).toContain('isMobileViewport={viewport === "mobile"}');
  });

  it("7. app/globals.css neutraliza overlays de hover en el simulador móvil", () => {
    const content = fs.readFileSync(globalsCssPath, "utf-8");
    expect(content).toContain(".builder-mobile-canvas .group-hover\\:opacity-100");
    expect(content).toContain('[data-simulator="true"] .group-hover\\:opacity-100');
    expect(content).toContain("opacity: 0 !important;");
  });
});
