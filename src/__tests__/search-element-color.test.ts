import { describe, it, expect } from "vitest";
import {
  normalizeElement,
  getElementViewport,
  buildIsolatedElementUpdate,
} from "@/lib/builder/viewport";
import { createElementPreset, ELEMENT_TYPES } from "@/lib/builder/schema";
import { isDarkColor } from "@/lib/utils/colorContrast";

describe("Search Element Color & Viewport Customization", () => {
  it("crea un elemento buscador con los campos de color iniciales en el schema", () => {
    const searchEl = createElementPreset(ELEMENT_TYPES.SEARCH);
    expect(searchEl.type).toBe("search");
    expect(searchEl.style.backgroundColor).toBe("#ffffff");
    expect(searchEl.style.buttonBgColor).toBe("#000000");
    expect(searchEl.style.textColor).toBe("#111827");
    expect(searchEl.style.buttonTextColor).toBe("#ffffff");
  });

  it("normaliza un buscador preservando backgroundColor y buttonBgColor", () => {
    const raw = {
      id: "search_1",
      type: "search",
      style: {
        backgroundColor: "#f3f4f6",
        buttonBgColor: "#FF5E00",
        textColor: "#1f2937",
        buttonTextColor: "#ffffff",
      },
    };

    const norm = normalizeElement(raw);
    expect(norm.viewports.desktop.backgroundColor).toBe("#f3f4f6");
    expect(norm.viewports.desktop.buttonBgColor).toBe("#FF5E00");
    expect(norm.viewports.desktop.textColor).toBe("#1f2937");
    expect(norm.viewports.desktop.buttonTextColor).toBe("#ffffff");

    expect(norm.style.backgroundColor).toBe("#f3f4f6");
    expect(norm.style.buttonBgColor).toBe("#FF5E00");
  });

  it("permite elegir y actualizar el color del buscador mediante buildIsolatedElementUpdate sin que se pierda", () => {
    const initial = normalizeElement(createElementPreset(ELEMENT_TYPES.SEARCH));

    // El usuario selecciona un color personalizado para el fondo del buscador (ej: azul cobalto #1e40af)
    const updateBg = buildIsolatedElementUpdate(
      initial,
      "desktop",
      {
        backgroundColor: "#1e40af",
        isCustomBgColor: true,
      },
      {
        style: {
          ...initial.style,
          backgroundColor: "#1e40af",
          isCustomBgColor: true,
        },
      }
    );

    const mergedBg = normalizeElement({
      ...initial,
      ...updateBg,
    });

    expect(mergedBg.viewports.desktop.backgroundColor).toBe("#1e40af");
    expect(mergedBg.style.backgroundColor).toBe("#1e40af");
    expect(mergedBg.style.isCustomBgColor).toBe(true);

    // El usuario cambia el color de fondo del botón de negro a naranja #FF5E00
    const updateBtn = buildIsolatedElementUpdate(
      mergedBg,
      "desktop",
      {
        buttonBgColor: "#FF5E00",
        isCustomBtnBg: true,
      },
      {
        style: {
          ...mergedBg.style,
          buttonBgColor: "#FF5E00",
          isCustomBtnBg: true,
        },
      }
    );

    const mergedBtn = normalizeElement({
      ...mergedBg,
      ...updateBtn,
    });

    expect(mergedBtn.viewports.desktop.buttonBgColor).toBe("#FF5E00");
    expect(mergedBtn.style.buttonBgColor).toBe("#FF5E00");
    expect(mergedBtn.style.backgroundColor).toBe("#1e40af");
  });

  it("permite elegir color blanco (#ffffff) explícito sin que se revierta ni quede bloqueado", () => {
    const initial = normalizeElement({
      id: "search_dark_1",
      type: "search",
      style: {
        backgroundColor: "#18181b",
        buttonBgColor: "#ffffff",
      },
    });

    const updateToWhite = buildIsolatedElementUpdate(
      initial,
      "desktop",
      {
        backgroundColor: "#ffffff",
        isCustomBgColor: true,
      },
      {
        style: {
          ...initial.style,
          backgroundColor: "#ffffff",
          isCustomBgColor: true,
        },
      }
    );

    const result = normalizeElement({
      ...initial,
      ...updateToWhite,
    });

    expect(result.viewports.desktop.backgroundColor).toBe("#ffffff");
    expect(result.style.backgroundColor).toBe("#ffffff");
    expect(result.style.isCustomBgColor).toBe(true);
  });

  it("soporta colores independientes por viewport para móvil, tablet y pc", () => {
    const element = normalizeElement(createElementPreset(ELEMENT_TYPES.SEARCH));

    // Modificar solo en móvil
    const mobileUpdate = buildIsolatedElementUpdate(
      element,
      "mobile",
      {
        backgroundColor: "#111827",
        buttonBgColor: "#ef4444",
        isCustomBgColor: true,
      },
      {
        style: {
          ...element.style,
          mobileBackgroundColor: "#111827",
        },
      }
    );

    const result = normalizeElement({
      ...element,
      ...mobileUpdate,
    });

    const deskVp = getElementViewport(result, "desktop");
    const mobVp = getElementViewport(result, "mobile");

    expect(deskVp.backgroundColor).toBe("#ffffff");
    expect(deskVp.buttonBgColor).toBe("#000000");

    expect(mobVp.backgroundColor).toBe("#111827");
    expect(mobVp.buttonBgColor).toBe("#ef4444");
  });

  it("el campo del buscador es clickable para escribir en toda la totalidad del contenedor (cursor-text y focus)", () => {
    const fs = require("fs");
    const path = require("path");
    const elementRendererPath = path.join(process.cwd(), "components/builder/ElementRenderer.jsx");
    const catalogSearchPath = path.join(process.cwd(), "components/storefront/CatalogSearch.jsx");

    const elementRendererContent = fs.readFileSync(elementRendererPath, "utf8");
    const catalogSearchContent = fs.readFileSync(catalogSearchPath, "utf8");

    // SearchElementRenderer en el editor / storefront
    expect(elementRendererContent).toContain("handleContainerClick");
    expect(elementRendererContent).toContain("inputRef.current?.focus()");
    expect(elementRendererContent).toContain("cursor-text");
    expect(elementRendererContent).toContain("flex-1 h-full");
    expect(elementRendererContent).toContain("<label");
    expect(elementRendererContent).toContain("htmlFor={inputId}");

    // CatalogSearch en storefront
    expect(catalogSearchContent).toContain("inputRef.current?.focus()");
    expect(catalogSearchContent).toContain("cursor-text");
  });

  it("calcula el contraste del texto del buscador según el fondo del propio input (no blanco sobre blanco)", () => {
    function computeInputTextColor({ inputBg, rawInputColor, hasCustomInputColor }) {
      const isInputBgDark = isDarkColor(inputBg);
      return hasCustomInputColor
        ? rawInputColor
        : isInputBgDark
        ? "#f4f4f5"
        : "#111827";
    }

    // Fondo blanco en cualquier sección -> Texto oscuro legibilísimo (#111827)
    expect(computeInputTextColor({ inputBg: "#ffffff", hasCustomInputColor: false })).toBe("#111827");
    // Fondo oscuro (#18181b) -> Texto claro (#f4f4f5)
    expect(computeInputTextColor({ inputBg: "#18181b", hasCustomInputColor: false })).toBe("#f4f4f5");
    // Color personalizado explícito
    expect(computeInputTextColor({ inputBg: "#ffffff", rawInputColor: "#dc2626", hasCustomInputColor: true })).toBe("#dc2626");
  });

  it("SearchElementRenderer integra getCatalogSuggestions y renderiza marcas, categorías y productos", () => {
    const fs = require("fs");
    const path = require("path");
    const elementRendererPath = path.join(process.cwd(), "components/builder/ElementRenderer.jsx");
    const elementRendererContent = fs.readFileSync(elementRendererPath, "utf8");

    // Verificaciones de integración de sugerencias
    expect(elementRendererContent).toContain("getCatalogSuggestions");
    expect(elementRendererContent).toContain("extractAllKnownBrands");
    expect(elementRendererContent).toContain("HighlightMatch");
    expect(elementRendererContent).toContain("suggestions.brands");
    expect(elementRendererContent).toContain("suggestions.categories");
    expect(elementRendererContent).toContain("suggestions.products");
    expect(elementRendererContent).toContain("handleSelectBrand");
    expect(elementRendererContent).toContain("handleSelectCategory");
    expect(elementRendererContent).toContain("handleSelectProduct");
    expect(elementRendererContent).toContain("Ver todos los resultados");
  });
});
