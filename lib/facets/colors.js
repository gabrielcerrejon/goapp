/**
 * Canonical palette mapping Facet colors directly to Google Calendar's 11 Event colorIds ('1'..'11').
 * Using Google Calendar's exact colorId guarantees visual parity between Facets, Agenda, Calendar, and Google Calendar.
 */

export const FACET_COLOR_PALETTE = [
  {
    colorId: "7",
    name: "Pavo real",
    label: "Cian",
    hex: "#039be5",
    softBg: "rgba(3, 155, 229, 0.12)",
    borderHex: "rgba(3, 155, 229, 0.42)",
    softStart: "#7dd3fc",
    softEnd: "#38bdf8",
  },
  {
    colorId: "9",
    name: "Arándano",
    label: "Azul",
    hex: "#3f51b5",
    softBg: "rgba(63, 81, 181, 0.12)",
    borderHex: "rgba(63, 81, 181, 0.42)",
    softStart: "#93c5fd",
    softEnd: "#60a5fa",
  },
  {
    colorId: "1",
    name: "Lavanda",
    label: "Índigo",
    hex: "#7986cb",
    softBg: "rgba(121, 134, 203, 0.14)",
    borderHex: "rgba(121, 134, 203, 0.45)",
    softStart: "#c7d2fe",
    softEnd: "#a5b4fc",
  },
  {
    colorId: "3",
    name: "Uva",
    label: "Morado",
    hex: "#8e24aa",
    softBg: "rgba(142, 36, 170, 0.12)",
    borderHex: "rgba(142, 36, 170, 0.42)",
    softStart: "#e9d5ff",
    softEnd: "#c084fc",
  },
  {
    colorId: "11",
    name: "Tomate",
    label: "Rojo",
    hex: "#d50000",
    softBg: "rgba(213, 0, 0, 0.11)",
    borderHex: "rgba(213, 0, 0, 0.40)",
    softStart: "#fda4af",
    softEnd: "#fb7185",
  },
  {
    colorId: "4",
    name: "Flamenco",
    label: "Coral",
    hex: "#e67c73",
    softBg: "rgba(230, 124, 115, 0.14)",
    borderHex: "rgba(230, 124, 115, 0.45)",
    softStart: "#fecaca",
    softEnd: "#f87171",
  },
  {
    colorId: "6",
    name: "Mandarina",
    label: "Naranja",
    hex: "#f4511e",
    softBg: "rgba(244, 81, 30, 0.12)",
    borderHex: "rgba(244, 81, 30, 0.42)",
    softStart: "#fdba74",
    softEnd: "#fb923c",
  },
  {
    colorId: "5",
    name: "Plátano",
    label: "Ámbar",
    hex: "#f6bf26",
    softBg: "rgba(246, 191, 38, 0.16)",
    borderHex: "rgba(246, 191, 38, 0.50)",
    softStart: "#fde68a",
    softEnd: "#facc15",
  },
  {
    colorId: "10",
    name: "Albahaca",
    label: "Verde",
    hex: "#0b8043",
    softBg: "rgba(11, 128, 67, 0.12)",
    borderHex: "rgba(11, 128, 67, 0.42)",
    softStart: "#86efac",
    softEnd: "#4ade80",
  },
  {
    colorId: "2",
    name: "Salvia",
    label: "Esmeralda",
    hex: "#33b679",
    softBg: "rgba(51, 182, 121, 0.13)",
    borderHex: "rgba(51, 182, 121, 0.44)",
    softStart: "#6ee7b7",
    softEnd: "#34d399",
  },
  {
    colorId: "8",
    name: "Grafito",
    label: "Grafito",
    hex: "#616161",
    softBg: "rgba(97, 97, 97, 0.14)",
    borderHex: "rgba(97, 97, 97, 0.42)",
    softStart: "#d4d4d8",
    softEnd: "#a1a1aa",
  },
];

const PALETTE_BY_ID = new Map(FACET_COLOR_PALETTE.map((c) => [c.colorId, c]));

export const DEFAULT_FACET_COLOR = PALETTE_BY_ID.get("7");

export function getFacetColorById(colorId) {
  if (!colorId) return null;
  return PALETTE_BY_ID.get(String(colorId).trim()) || null;
}

export function sanitizeFacetColorInput({ colorId, colorHex } = {}) {
  const byId = getFacetColorById(colorId);
  if (byId) {
    return {
      colorId: byId.colorId,
      colorHex: byId.hex,
    };
  }
  if (typeof colorHex === "string" && colorHex.trim()) {
    const targetHex = colorHex.trim().toLowerCase();
    const matched = FACET_COLOR_PALETTE.find(
      (c) => c.hex.toLowerCase() === targetHex
    );
    if (matched) {
      return {
        colorId: matched.colorId,
        colorHex: matched.hex,
      };
    }
  }
  return {
    colorId: "",
    colorHex: "",
  };
}

export function resolveFacetColor(facet) {
  if (!facet) return null;
  const byId = getFacetColorById(facet.colorId);
  if (byId) return byId;
  if (facet.colorHex) {
    const cleanHex = String(facet.colorHex).trim();
    const matched = FACET_COLOR_PALETTE.find(
      (c) => c.hex.toLowerCase() === cleanHex.toLowerCase()
    );
    if (matched) return matched;
    return {
      colorId: "7",
      name: "Personalizado",
      label: "Color",
      hex: cleanHex,
      softBg: "rgba(3, 155, 229, 0.12)",
      borderHex: "rgba(3, 155, 229, 0.42)",
      softStart: `color-mix(in srgb, ${cleanHex} 45%, white)`,
      softEnd: `color-mix(in srgb, ${cleanHex} 72%, white)`,
    };
  }
  return null;
}

function hexToRgb(hex) {
  const clean = String(hex || "").replace(/^#/, "").trim();
  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((c) => c + c)
          .join("")
      : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return null;
  const num = parseInt(full, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function mixRgb(a, b, ratioB) {
  const t = Math.min(1, Math.max(0, ratioB));
  return [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t),
  ];
}

function toRgbSpace(rgb) {
  return `${rgb[0]} ${rgb[1]} ${rgb[2]}`;
}

/**
 * Generates CSS custom property overrides (--ygt-cyl-*, --ygt-accent-*, --accent-*)
 * so a selected dimension/facet renders all its bars, pills, icons, and percentages
 * in its own chosen color (falling back to global user accent when null).
 */
export function getFacetAccentCssVars(facetColor) {
  if (!facetColor?.hex) return {};
  const base = hexToRgb(facetColor.hex);
  const white = [255, 255, 255];
  const dark = [10, 14, 22];

  const vars = {
    "--ygt-cyl-highlight": facetColor.softStart || `color-mix(in srgb, ${facetColor.hex} 45%, white)`,
    "--ygt-cyl-mid-light": facetColor.softEnd || `color-mix(in srgb, ${facetColor.hex} 72%, white)`,
    "--ygt-cyl-main": facetColor.hex,
    "--ygt-cyl-dark": `color-mix(in srgb, ${facetColor.hex} 78%, #000000)`,
    "--ygt-cyl-deeper": `color-mix(in srgb, ${facetColor.hex} 62%, #000000)`,
    "--ygt-cyl-edge": facetColor.hex,
    "--ygt-cyl-bounce": facetColor.softBg || `color-mix(in srgb, ${facetColor.hex} 25%, transparent)`,
    "--ygt-cyl-shadow": `color-mix(in srgb, ${facetColor.hex} 35%, rgba(0,0,0,0.45))`,
    "--ygt-cyl-glow": facetColor.borderHex || `color-mix(in srgb, ${facetColor.hex} 42%, transparent)`,
    "--ygt-accent-soft": facetColor.softStart || facetColor.hex,
    "--ygt-accent-soft-end": facetColor.softEnd || facetColor.hex,
    "--accent-soft": facetColor.softStart || facetColor.hex,
    "--accent-soft-end": facetColor.softEnd || facetColor.hex,
    "--accent-strong": facetColor.hex,
  };

  if (base) {
    const s50 = mixRgb(base, white, 0.9);
    const s100 = mixRgb(base, white, 0.8);
    const s200 = mixRgb(base, white, 0.65);
    const s300 = mixRgb(base, white, 0.45);
    const s400 = mixRgb(base, white, 0.25);
    const s600 = mixRgb(base, dark, 0.12);
    const s700 = mixRgb(base, dark, 0.28);
    const s800 = mixRgb(base, dark, 0.42);
    const s900 = mixRgb(base, dark, 0.56);

    vars["--ygt-accent-50"] = toRgbSpace(s50);
    vars["--ygt-accent-100"] = toRgbSpace(s100);
    vars["--ygt-accent-200"] = toRgbSpace(s200);
    vars["--ygt-accent-300"] = toRgbSpace(s300);
    vars["--ygt-accent-400"] = toRgbSpace(s400);
    vars["--ygt-accent-500"] = toRgbSpace(base);
    vars["--ygt-accent-600"] = toRgbSpace(s600);
    vars["--ygt-accent-700"] = toRgbSpace(s700);
    vars["--ygt-accent-800"] = toRgbSpace(s800);
    vars["--ygt-accent-900"] = toRgbSpace(s900);
    vars["--accent-surface"] = `rgb(${toRgbSpace(s100)} / 0.65)`;
    vars["--accent-border"] = `rgb(${toRgbSpace(s300)} / 0.78)`;
    vars["--accent-ring"] = `rgb(${toRgbSpace(base)} / 0.52)`;
  }

  return vars;
}

/**
 * Resolves the effective color metadata for a task by checking its assigned Facet first,
 * then falling back to task-level colorId / googleColorId / colorHex.
 */
export function resolveTaskColor(task, facets = []) {
  if (!task) return null;

  if (task.facetId && Array.isArray(facets) && facets.length > 0) {
    const facet = facets.find((f) => f && f.id === task.facetId);
    const facetColor = resolveFacetColor(facet);
    if (facetColor) return facetColor;
  }

  if (task.facetName && Array.isArray(facets) && facets.length > 0) {
    const norm = String(task.facetName).trim().toLowerCase();
    const facetByName = facets.find(
      (f) => f && String(f.name || "").trim().toLowerCase() === norm
    );
    const facetColor = resolveFacetColor(facetByName);
    if (facetColor) return facetColor;
  }

  const fromTaskId =
    getFacetColorById(task.colorId) || getFacetColorById(task.googleColorId);
  if (fromTaskId) return fromTaskId;

  if (task.colorHex) {
    return resolveFacetColor({ colorHex: task.colorHex });
  }

  return null;
}
