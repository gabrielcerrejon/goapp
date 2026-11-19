import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import { isComplexRegistered, getComplexComponent } from "@/lib/complex/registry";
import { ensureBuiltinComplexComponents } from "@/lib/complex/initBuiltins";
import { 
  DEFAULT_CATALOG_CONFIG, 
  normalizeCatalogConfig, 
  isCategoryMarqueeVisible, 
  getCategoryMarqueeVisibilityClasses 
} from "@/services/catalogSettings";

describe("Elemento Interactivo Complejo: Carrusel de Categorías (1:1 Marquee)", () => {
  it("1. Está registrado en el registro canónico de componentes complejos (Tipo B)", () => {
    ensureBuiltinComplexComponents();
    expect(isComplexRegistered("category_marquee")).toBe(true);
    const def = getComplexComponent("category_marquee");
    expect(def).toBeDefined();
    expect(def.name).toContain("Carrusel de Categorías");
    expect(def.category).toBe("section");
    expect(def.defaultMetadata?.autoSlide).toBe("left-to-right");
    expect(def.defaultMetadata?.ratio).toBe("1:1");
  });

  it("2. DEFAULT_CATALOG_CONFIG y normalizeCatalogConfig incluyen categoryMarquee activo con visibilidad por dispositivo", () => {
    expect(DEFAULT_CATALOG_CONFIG.categoryMarquee).toBeDefined();
    expect(DEFAULT_CATALOG_CONFIG.categoryMarquee.enabled).toBe(true);
    expect(DEFAULT_CATALOG_CONFIG.categoryMarquee.visibility).toEqual({
      desktop: true,
      tablet: true,
      mobile: true,
    });

    const normalized = normalizeCatalogConfig({});
    expect(normalized.categoryMarquee.enabled).toBe(true);
    expect(normalized.categoryMarquee.visibility.desktop).toBe(true);
    expect(normalized.categoryMarquee.visibility.tablet).toBe(true);
    expect(normalized.categoryMarquee.visibility.mobile).toBe(true);

    const partialDisabled = normalizeCatalogConfig({
      categoryMarquee: {
        enabled: true,
        visibility: { desktop: true, tablet: false, mobile: false },
      },
    });
    expect(partialDisabled.categoryMarquee.visibility.desktop).toBe(true);
    expect(partialDisabled.categoryMarquee.visibility.tablet).toBe(false);
    expect(partialDisabled.categoryMarquee.visibility.mobile).toBe(false);

    const disabled = normalizeCatalogConfig({ categoryMarquee: { enabled: false } });
    expect(disabled.categoryMarquee.enabled).toBe(false);
  });

  it("3. Helpers isCategoryMarqueeVisible y getCategoryMarqueeVisibilityClasses evalúan visibilidad por dispositivo", () => {
    const fullConfig = {
      categoryMarquee: {
        enabled: true,
        visibility: { desktop: true, tablet: false, mobile: true },
      },
    };

    expect(isCategoryMarqueeVisible(fullConfig, "desktop")).toBe(true);
    expect(isCategoryMarqueeVisible(fullConfig, "tablet")).toBe(false);
    expect(isCategoryMarqueeVisible(fullConfig, "mobile")).toBe(true);

    const disabledConfig = {
      categoryMarquee: {
        enabled: false,
        visibility: { desktop: true, tablet: true, mobile: true },
      },
    };
    expect(isCategoryMarqueeVisible(disabledConfig, "desktop")).toBe(false);

    expect(getCategoryMarqueeVisibilityClasses(disabledConfig)).toBe("hidden");
    expect(getCategoryMarqueeVisibilityClasses({ categoryMarquee: { enabled: true, visibility: { desktop: true, tablet: true, mobile: true } } })).toBe("block");
    expect(getCategoryMarqueeVisibilityClasses(fullConfig)).toBe("block sm:hidden md:block");
  });

  it("4. El componente en components/custom/category-carousel existe, tiene su README y está desacoplado", () => {
    const compDir = path.resolve("components/custom/category-carousel");
    expect(fs.existsSync(compDir)).toBe(true);

    const indexFile = path.join(compDir, "index.jsx");
    expect(fs.existsSync(indexFile)).toBe(true);
    const indexCode = fs.readFileSync(indexFile, "utf8");

    // Proporción 1:1 y exactamente 2 por frame
    expect(indexCode).toContain("aspect-square");
    expect(indexCode).toContain("w-1/2");
    expect(indexCode).toContain("width: \"50%\"");
    // Oscurecimiento y título centrado
    expect(indexCode).toContain("bg-black/40");
    expect(indexCode).toContain("items-center justify-center");
    // Desplazamiento izquierda a derecha (scrollLeft decrece)
    expect(indexCode).toContain("el.scrollLeft -=");

    // README obligatorio
    const readmeFile = path.join(compDir, "README.md");
    expect(fs.existsSync(readmeFile)).toBe(true);
    const readmeCode = fs.readFileSync(readmeFile, "utf8");
    expect(readmeCode).toContain("Carrusel de Categorías 1:1");
    expect(readmeCode).toContain("izquierda a derecha");
  });

  it("5. CatalogInspector.jsx provee inspector reducido con visibilidad independiente (desktop, tablet, mobile)", () => {
    const inspectorFile = path.resolve("components/admin/CatalogInspector.jsx");
    const code = fs.readFileSync(inspectorFile, "utf8");

    expect(code).toContain('selectedSection === "category_marquee"');
    expect(code).toContain("BLOQUE COMPLEJO INEDITABLE");
    expect(code).toContain("Visibilidad en la Tienda");
    expect(code).toContain("Visibilidad por Tipo de Dispositivo");
    expect(code).toContain("Escritorio");
    expect(code).toContain("Tablet");
    expect(code).toContain("Móvil");
    expect(code).toContain("categoryMarquee");
    expect(code).toContain("Bloque Ineditable • Código Desacoplado");
  });

  it("6. app/[locale]/(storefront)/categories/page.jsx monta el carrusel con clases responsivas de visibilidad", () => {
    const pageFile = path.resolve("app/[locale]/(storefront)/categories/page.jsx");
    const code = fs.readFileSync(pageFile, "utf8");

    expect(code).toContain("CategoryCarousel");
    expect(code).toContain("catalogConfig?.categoryMarquee?.enabled !== false");
    expect(code).toContain("getCategoryMarqueeVisibilityClasses(catalogConfig)");
    // Carrusel está en el JSX antes de la rejilla de productos del catálogo
    const carouselIdx = code.indexOf("<CategoryCarousel");
    const productGridIdx = code.indexOf("<ProductCard");
    expect(carouselIdx).toBeGreaterThan(0);
    expect(carouselIdx).toBeLessThan(productGridIdx);
  });

  it("7. CatalogCanvasPreview.jsx muestra el carrusel fuera del banner con badge de bloque complejo y estado por dispositivo", () => {
    const previewFile = path.resolve("components/admin/CatalogCanvasPreview.jsx");
    const previewCode = fs.readFileSync(previewFile, "utf8");

    expect(previewCode).toContain("CategoryCarousel");
    expect(previewCode).toContain('selectedSection === "category_marquee"');
    expect(previewCode).toContain("⚡ BLOQUE COMPLEJO:");
    expect(previewCode).toContain("CARRUSEL CATEGORÍAS (1:1)");
    expect(previewCode).toContain("isCategoryMarqueeVisible(catalogConfig, viewport)");

    // El carrusel NO está dentro de ningún span de banner
    const bannerIdx = previewCode.indexOf('SECCIÓN: BANNER');
    const marqueeIdx = previewCode.indexOf('Carrusel Interactivo de Categorías');
    expect(marqueeIdx).toBeGreaterThan(bannerIdx);
  });

  it("8. SimpleEditorView.jsx y HomepageEditor.jsx integran el carrusel con controles de dispositivo", () => {
    const simpleFile = path.resolve("components/admin/SimpleEditorView.jsx");
    const simpleCode = fs.readFileSync(simpleFile, "utf8");
    expect(simpleCode).toContain("Carrusel de Categorías (1:1 Continuo)");
    expect(simpleCode).toContain("BLOQUE COMPLEJO");
    expect(simpleCode).toContain("Visibilidad Independiente por Dispositivo");
    expect(simpleCode).toContain("Escritorio (PC)");

    const editorFile = path.resolve("components/admin/HomepageEditor.jsx");
    const editorCode = fs.readFileSync(editorFile, "utf8");
    expect(editorCode).toContain('id: "category_marquee"');
    expect(editorCode).toContain("[COMPLEJO] Carrusel Categorías");
  });

  it("9. CatalogInspector.jsx importa correctamente Tablet, Monitor y Smartphone de lucide-react", () => {
    const inspectorFile = path.resolve("components/admin/CatalogInspector.jsx");
    const inspectorCode = fs.readFileSync(inspectorFile, "utf8");

    // Verificar que Tablet esté importado desde lucide-react
    const lucideImportMatch = inspectorCode.match(/import\s*\{([\s\S]*?)\}\s*from\s*["']lucide-react["']/);
    expect(lucideImportMatch).toBeTruthy();
    const importedIcons = lucideImportMatch![1];
    expect(importedIcons).toContain("Tablet");
    expect(importedIcons).toContain("Monitor");
    expect(importedIcons).toContain("Smartphone");

    // Verificar que se use en la sección de categoryMarquee
    expect(inspectorCode).toContain('icon: Tablet');
    expect(inspectorCode).toContain('icon: Monitor');
    expect(inspectorCode).toContain('icon: Smartphone');
  });
});
