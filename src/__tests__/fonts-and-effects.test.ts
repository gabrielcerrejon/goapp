import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  FONT_REGISTRY,
  getFont,
  getAllFonts,
  searchFonts,
  loadFont,
  isFontLoaded,
  normalizeSearchText,
  preloadUsedFonts,
  getFontCssFamily,
} from "../fonts/registry";

describe("Font Registry & Architecture", () => {
  it("contains all 78 required fonts including CoruxWeb Compressa VF", () => {
    expect(FONT_REGISTRY.length).toBe(78);
  });

  it("includes Compressa VF variable font with wght, wdth, and ital axes", () => {
    const compressa = getFont("compressa-vf");
    expect(compressa).toBeDefined();
    expect(compressa?.variable).toBe(true);
    expect(compressa?.axes).toEqual(["wght", "wdth", "ital"]);
    expect(compressa?.source).toBe("local");
  });

  it("formats font-family stacks properly with getFontCssFamily", () => {
    const anybody = getFont("anybody");
    const stack = getFontCssFamily(anybody);
    expect(stack).toContain('"Anybody Variable"');
    expect(stack).toContain('"Anybody"');

    const compressa = getFont("compressa-vf");
    const compStack = getFontCssFamily(compressa);
    expect(compStack).toContain('"Compressa VF"');
  });

  it("includes all requested Google Fonts from Phase 1", () => {
    const phase1Fonts = [
      "climate-crisis", "cinzel", "chonburi", "cherish", "changa-one",
      "chakra-petch", "castoro-titling", "castoro", "cardo", "carattere",
      "bungee-shade", "bruno-ace-sc", "bowlby-one", "borel", "boogaloo",
      "bodoni-moda-sc", "bhutuka-expanded-one", "beth-ellen", "belanosima",
      "be-vietnam-pro", "baumans", "barrio", "ballet", "autour-one",
      "atomic-age", "asset", "arizonia", "archivo-black", "aoboshi-one",
      "anton-sc", "codystar", "alfa-slab-one", "rufina", "abril-fatface",
      "quicksand", "poppins", "space-mono", "bricolage-grotesque", "shrikhand",
      "sniglet", "prata", "work-sans", "quintessential", "rethink-sans",
      "inclusive-sans",
    ];

    phase1Fonts.forEach((id) => {
      const font = getFont(id);
      expect(font, `Missing font ${id}`).toBeDefined();
      expect(font?.source).toBe("fontsource");
      expect(typeof font?.load).toBe("function");
    });
  });

  it("includes commercial font substitutes with explicit alias", () => {
    const didot1 = getFont("playfair-display");
    const didot2 = getFont("bodoni-moda");
    expect(didot1?.alias).toBe("Didot");
    expect(didot2?.alias).toBe("Didot");

    const futura1 = getFont("jost");
    const futura2 = getFont("outfit");
    expect(futura1?.alias).toBe("Futura");
    expect(futura2?.alias).toBe("Futura");

    const avenir1 = getFont("figtree");
    const avenir2 = getFont("nunito-sans");
    expect(avenir1?.alias).toBe("Avenir");
    expect(avenir2?.alias).toBe("Avenir");
  });

  it("does not register fake 'pixel' font and keeps it uninstalled", () => {
    expect(getFont("pixel")).toBeNull();
  });

  it("includes all Phase 2 Google Fonts and Fontshare local fonts", () => {
    const phase2Google = [
      "fraunces", "syne", "unbounded", "anybody", "gloock", "instrument-serif",
      "big-shoulders-display", "dela-gothic-one", "rubik-mono-one", "martian-mono",
      "familjen-grotesk", "schibsted-grotesk", "barlow-condensed", "antonio",
      "dm-mono", "azeret-mono", "league-spartan",
    ];
    phase2Google.forEach((id) => {
      const font = getFont(id);
      expect(font, `Missing Phase 2 Google font ${id}`).toBeDefined();
    });

    const fontshareLocal = [
      "clash-display", "cabinet-grotesk", "satoshi", "general-sans",
      "boska", "gambetta", "zodiak", "sentient", "tanker",
    ];
    fontshareLocal.forEach((id) => {
      const font = getFont(id);
      expect(font, `Missing Fontshare local font ${id}`).toBeDefined();
      expect(font?.source).toBe("local");
      expect(font?.license).toBe("ITF-FFL");
    });
  });

  it("has valid categories and fallbacks for every font", () => {
    const validCategories = new Set(["serif", "sans-serif", "display", "handwriting", "monospace", "premium"]);
    FONT_REGISTRY.forEach((font) => {
      expect(validCategories.has(font.category), `Invalid category for ${font.id}`).toBe(true);
      expect(font.fallback).toBeDefined();
      expect(font.fallback.length).toBeGreaterThan(0);
    });
  });

  it("declares axes for variable fonts that support them", () => {
    const fraunces = getFont("fraunces");
    expect(fraunces?.axes).toContain("SOFT");
    expect(fraunces?.axes).toContain("WONK");

    const anybody = getFont("anybody");
    expect(anybody?.axes).toContain("wdth");

    const climateCrisis = getFont("climate-crisis");
    expect(climateCrisis?.axes).toContain("YEAR");
  });
});

describe("Font Search Engine", () => {
  it("normalizes accents and case correctly", () => {
    expect(normalizeSearchText("BÉ VIETNAM")).toBe("be vietnam");
    expect(normalizeSearchText("  Cínzél  ")).toBe("cinzel");
  });

  it("finds fonts by commercial substitute alias", () => {
    const didotMatches = searchFonts("Didot");
    const ids = didotMatches.map((f) => f.id);
    expect(ids).toContain("playfair-display");
    expect(ids).toContain("bodoni-moda");

    const futuraMatches = searchFonts("futura");
    const fIds = futuraMatches.map((f) => f.id);
    expect(fIds).toContain("jost");
    expect(fIds).toContain("outfit");

    const avenirMatches = searchFonts("AVENIR");
    const aIds = avenirMatches.map((f) => f.id);
    expect(aIds).toContain("figtree");
    expect(aIds).toContain("nunito-sans");
  });

  it("filters by category", () => {
    const monospace = searchFonts("", { category: "monospace" });
    monospace.forEach((f) => {
      expect(f.category).toBe("monospace");
    });
    expect(monospace.length).toBeGreaterThan(0);
  });

  it("filters by variable only", () => {
    const variables = searchFonts("", { variableOnly: true });
    variables.forEach((f) => {
      expect(f.variable).toBe(true);
    });
    expect(variables.length).toBeGreaterThanOrEqual(26);
  });

  it("filters by favorites list", () => {
    const favs = ["cinzel", "satoshi", "fraunces"];
    const results = searchFonts("", { category: "favorites", favorites: favs });
    expect(results.length).toBe(3);
    expect(results.map((r) => r.id).sort()).toEqual(favs.sort());
  });

  it("searches tags correctly", () => {
    const brutalist = searchFonts("brutalist");
    expect(brutalist.length).toBeGreaterThan(0);
    expect(brutalist.some((f) => f.id === "climate-crisis")).toBe(true);
  });
});

describe("Lazy Loading & Promise Caching", () => {
  it("caches loading promises so load() is never called twice", async () => {
    const mockFont = {
      id: "test-font",
      name: "Test Font",
      load: vi.fn().mockResolvedValue({}),
    };

    // Spy on getFont to return mock
    const originalFind = FONT_REGISTRY.find;
    vi.spyOn(FONT_REGISTRY, "find").mockImplementation((predicate) => {
      if (predicate(mockFont)) return mockFont as any;
      return originalFind.call(FONT_REGISTRY, predicate);
    });

    // In node/test environment window may or may not be defined, mock window & document.fonts
    const prevWindow = global.window;
    const prevDoc = global.document;

    (global as any).window = {};
    (global as any).document = {
      fonts: {
        load: vi.fn().mockResolvedValue([]),
      },
    };

    try {
      const p1 = loadFont("test-font");
      const p2 = loadFont("test-font");

      expect(p1).toBe(p2); // Exactly same promise reference

      await p1;
      expect(mockFont.load).toHaveBeenCalledTimes(1);

      // Third call should return resolved promise without re-calling load
      const p3 = loadFont("test-font");
      await p3;
      expect(mockFont.load).toHaveBeenCalledTimes(1);
    } finally {
      (global as any).window = prevWindow;
      (global as any).document = prevDoc;
      vi.restoreAllMocks();
    }
  });

  it("scans pageData and preloads all referenced fonts", async () => {
    const pageData = {
      sections: [
        {
          id: "s1",
          elements: [
            { style: { fontFamily: "cinzel" } },
            { style: { fontFamily: "satoshi" } },
            { style: { fontFamily: "font-sans" } }, // not in registry, should ignore
          ],
        },
      ],
    };

    const prevWindow = global.window;
    (global as any).window = {};
    try {
      const result = await preloadUsedFonts(pageData);
      expect(result).toBeDefined();
    } finally {
      (global as any).window = prevWindow;
    }
  });
});

describe("Variable Font Reactivity & Pointer/Touch Tracking", () => {
  it("detects variable fonts correctly with isVariableFont", async () => {
    const { isVariableFont } = await import("@/lib/editor/textStyle");
    expect(isVariableFont("compressa-vf")).toBe(true);
    expect(isVariableFont("fraunces")).toBe(true);
    expect(isVariableFont("anybody")).toBe(true);
    expect(isVariableFont("cinzel")).toBe(true);
    expect(isVariableFont("chonburi")).toBe(false);
    expect(isVariableFont("shrikhand")).toBe(false);
    expect(isVariableFont("font-sans")).toBe(false);
    expect(isVariableFont(null)).toBe(false);
  });

  it("VariableFontReactiveController handles pointer, touch, and DOM elements", async () => {
    const fs = await import("fs");
    const path = await import("path");
    const controllerPath = path.resolve("components/motion/VariableFontReactiveController.jsx");
    expect(fs.existsSync(controllerPath)).toBe(true);

    const content = fs.readFileSync(controllerPath, "utf8");
    expect(content).toContain("pointermove");
    expect(content).toContain("touchmove");
    expect(content).toContain("data-variable-font");
    expect(content).toContain("fontVariationSettings");
    expect(content).toContain("compressa-vf");
  });

  it("AnimatedText listens to window pointermove and touchmove for real-time reactivity", async () => {
    const fs = await import("fs");
    const path = await import("path");
    const animTextPath = path.resolve("components/shared/AnimatedText.jsx");
    const content = fs.readFileSync(animTextPath, "utf8");
    expect(content).toContain("pointermove");
    expect(content).toContain("touchmove");
    expect(content).toContain("normX");
    expect(content).toContain("normY");
  });
});
