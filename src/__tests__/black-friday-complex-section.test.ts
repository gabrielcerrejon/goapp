import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  SECTION_TYPES,
  ELEMENT_TYPES,
  createSectionPreset,
  createElementPreset,
  DEFAULT_CANONICAL_SECTIONS,
} from "@/lib/builder/schema";
import { formatCurrency } from "@/lib/utils/formatCurrency";
import { ensureBlackFridaySection } from "@/services/homepage";

const ROOT = process.cwd();

describe("Black Friday Minimalist Complex Section & Decoupled Architecture", () => {
  it("lives in components/custom/black-friday with documentation and zero editor imports", () => {
    const customIndexPath = path.join(ROOT, "components", "custom", "black-friday", "index.jsx");
    const customReadmePath = path.join(ROOT, "components", "custom", "black-friday", "README.md");

    expect(fs.existsSync(customIndexPath)).toBe(true);
    expect(fs.existsSync(customReadmePath)).toBe(true);

    const code = fs.readFileSync(customIndexPath, "utf8");
    expect(code).not.toMatch(/from\s+["'][^"']*components\/admin/);
    expect(code).not.toMatch(/from\s+["'][^"']*components\/builder/);
    expect(code).not.toMatch(/from\s+["'][^"']*lib\/builder/);
    expect(code).toMatch(/prefers-reduced-motion/);
    expect(code).toMatch(/aria-pressed/);
  });

  it("registers black_friday in lib/complex/initBuiltins.js and wraps it in BlackFridaySection.jsx", () => {
    const bridgePath = path.join(ROOT, "components", "builder", "BlackFridaySection.jsx");
    const initBuiltinsPath = path.join(ROOT, "lib", "complex", "initBuiltins.js");

    expect(fs.existsSync(bridgePath)).toBe(true);
    const bridgeCode = fs.readFileSync(bridgePath, "utf8");
    expect(bridgeCode).toMatch(/@\/components\/custom\/black-friday/);

    const initCode = fs.readFileSync(initBuiltinsPath, "utf8");
    expect(initCode).toMatch(/registerComplexComponent\(["']black_friday["']/);
    expect(initCode).toMatch(/BlackFridaySection/);
  });

  it("defines schema section preset, element preset, and places sec_black_friday_canonical after sec_jaguar_paw_canonical", () => {
    expect(SECTION_TYPES.BLACK_FRIDAY).toBe("black_friday");

    const secPreset = createSectionPreset(SECTION_TYPES.BLACK_FRIDAY);
    expect(secPreset.type).toBe("black_friday");
    expect(secPreset.isComplex).toBe(true);
    expect(secPreset.antigravityLocked).toBe(true);
    expect(secPreset.variant).toBe("black-friday");
    expect(secPreset.visibility).toEqual({
      desktop: true,
      tablet: true,
      mobile: true,
      active: true,
    });
    expect(secPreset.viewports).toMatchObject({
      desktop: { hidden: false },
      tablet: { hidden: false },
      mobile: { hidden: false },
    });

    const elPreset = createElementPreset("complex_black_friday");
    expect(elPreset.type).toBe(ELEMENT_TYPES.COMPLEX);
    expect(elPreset.complexType).toBe("black_friday");

    const pawIndex = DEFAULT_CANONICAL_SECTIONS.findIndex((s) => s.id === "sec_jaguar_paw_canonical");
    const bfIndex = DEFAULT_CANONICAL_SECTIONS.findIndex((s) => s.id === "sec_black_friday_canonical");
    expect(pawIndex).toBe(2);
    expect(bfIndex).toBe(3);
    expect(DEFAULT_CANONICAL_SECTIONS[bfIndex].order).toBe(3);
  });

  it("ensureBlackFridaySection inserts when missing and preserves hidden device toggles when present", () => {
    const legacyPage = {
      id: "home",
      sections: [
        { id: "sec_muzw8god_fmtl", type: "hero", order: 0 },
        { id: "sec_brand_marquee_canonical", type: "brand_marquee", order: 1 },
        { id: "sec_jaguar_paw_canonical", type: "jaguar_paw", order: 2 },
        { id: "sec_muzw8goe_tbz5", type: "featured_products", order: 3 },
      ],
    };

    const migrated = ensureBlackFridaySection(legacyPage);
    expect(migrated.sections[3].id).toBe("sec_black_friday_canonical");
    expect(migrated.sections[3].order).toBe(3);
    expect(migrated.sections[4].id).toBe("sec_muzw8goe_tbz5");

    const hiddenPage = {
      id: "home",
      sections: [
        { id: "sec_muzw8god_fmtl", type: "hero", order: 0 },
        {
          id: "sec_black_friday_canonical",
          type: "black_friday",
          isComplex: true,
          visibility: { desktop: false, tablet: true, mobile: false, active: true },
          viewports: {
            desktop: { hidden: true },
            tablet: { hidden: false },
            mobile: { hidden: true },
          },
          order: 1,
        },
      ],
    };

    const preserved = ensureBlackFridaySection(hiddenPage);
    expect(preserved.sections[1].visibility.desktop).toBe(false);
    expect(preserved.sections[1].visibility.tablet).toBe(true);
    expect(preserved.sections[1].visibility.mobile).toBe(false);
    expect(preserved.sections[1].viewports.desktop.hidden).toBe(true);

    const dismissed = ensureBlackFridaySection({
      id: "home",
      _blackFridayDismissed: true,
      sections: [{ id: "sec_muzw8god_fmtl", type: "hero", order: 0 }],
    });
    expect(dismissed.sections).toHaveLength(1);
  });

  it("exposes Black Friday in editor libraries, renderer, and reduced Inspector with PC/Tablet/Mobile toggles", () => {
    const filesToCheck = [
      path.join(ROOT, "components", "admin", "SectionLibrary.jsx"),
      path.join(ROOT, "components", "admin", "ElementLibrary.jsx"),
      path.join(ROOT, "components", "admin", "SimpleEditorView.jsx"),
      path.join(ROOT, "components", "admin", "HomepageEditor.jsx"),
      path.join(ROOT, "components", "admin", "Inspector.jsx"),
      path.join(ROOT, "components", "builder", "SectionRenderer.jsx"),
      path.join(ROOT, "components", "builder", "interactive-complex", "InteractiveComplexSection.jsx"),
    ];

    for (const file of filesToCheck) {
      expect(fs.existsSync(file)).toBe(true);
      const text = fs.readFileSync(file, "utf8");
      expect(text).toMatch(/black[-_]friday/i);
    }

    const inspectorCode = fs.readFileSync(
      path.join(ROOT, "components", "admin", "Inspector.jsx"),
      "utf8"
    );
    expect(inspectorCode).toMatch(/isBlackFridaySec/);
    expect(inspectorCode).toMatch(/handleToggleSectionDevice\(["']tablet["']\)/);
    expect(inspectorCode).toMatch(/BlackFridayProductPicker/);

    const simpleCode = fs.readFileSync(
      path.join(ROOT, "components", "admin", "SimpleEditorView.jsx"),
      "utf8"
    );
    expect(simpleCode).toMatch(/BlackFridayProductPicker/);
  });

  it("allows product picking in admin and formats real catalog prices from cents to euros without invented values", () => {
    const pickerPath = path.join(ROOT, "components", "admin", "BlackFridayProductPicker.jsx");
    expect(fs.existsSync(pickerPath)).toBe(true);
    const pickerCode = fs.readFileSync(pickerPath, "utf8");
    expect(pickerCode).toMatch(/useCurrency/);
    expect(pickerCode).toMatch(/formatCurrency/);

    const customCode = fs.readFileSync(
      path.join(ROOT, "components", "custom", "black-friday", "index.jsx"),
      "utf8"
    );
    expect(customCode).toMatch(/useCurrency/);
    expect(customCode).toMatch(/selectedProductIds/);
    expect(customCode).not.toMatch(/formatEuroPrice/);

    const bridgeCode = fs.readFileSync(
      path.join(ROOT, "components", "builder", "BlackFridaySection.jsx"),
      "utf8"
    );
    expect(bridgeCode).toMatch(/selectedProductIds/);
    expect(bridgeCode).toMatch(/metadata\?\.productIds/);

    // Verificación explícita de conversión canónica céntimos -> euros (4999 céntimos = 49,99 €)
    expect(formatCurrency(4999, "EUR", "es-ES")).toMatch(/49,99/);
    expect(formatCurrency(11500, "EUR", "es-ES")).toMatch(/115,00/);
  });
});
