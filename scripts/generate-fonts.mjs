/**
 * scripts/generate-fonts.mjs
 *
 * Fuente única de verdad de las fuentes del proyecto: design.md.
 * Lee la sección de tipografía de design.md, extrae las familias (entre `backticks`
 * dentro del texto en **negrita** de cada viñeta) y genera config/fonts.generated.json,
 * que consume el editor (selector de fuentes) y el layout (carga desde Google Fonts).
 *
 * - Las 3 fuentes básicas del editor NO se generan aquí: siguen definidas en el Inspector.
 * - Las familias que coinciden con las básicas (p. ej. Inter = "Moderna") se omiten para no duplicar.
 * - Se ejecuta automáticamente en predev y prebuild.
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DESIGN_MD = resolve(ROOT, 'design.md');
const OUTPUT = resolve(ROOT, 'config', 'fonts.generated.json');

/** Familias que ya cubren las 3 fuentes básicas del editor (no se duplican). */
const BASIC_FAMILIES = new Set(['inter', 'georgia', 'times new roman', 'serif', 'sans-serif', 'monospace', 'ui-monospace', 'courier new']);

/**
 * Capacidades reales (Google Fonts) para no pedir ejes inexistentes (la API devolvería 400)
 * y poder avisar en la UI cuando una fuente no tiene cursiva/negrita reales.
 * Familias desconocidas: se asume regular + negrita y SIN cursiva real (carga segura).
 */
const CAPABILITIES = {
  'google sans': { bold: true, italic: true, generic: 'sans-serif' },
  'space grotesk': { bold: true, italic: false, generic: 'sans-serif' },
  'exo 2': { bold: true, italic: true, generic: 'sans-serif' },
  chivo: { bold: true, italic: true, generic: 'sans-serif' },
  'bebas neue': { bold: false, italic: false, generic: 'sans-serif' },
  'dm sans': { bold: true, italic: true, generic: 'sans-serif' },
  manrope: { bold: true, italic: false, generic: 'sans-serif' },
  poppins: { bold: true, italic: true, generic: 'sans-serif' },
  montserrat: { bold: true, italic: true, generic: 'sans-serif' },
  oswald: { bold: true, italic: false, generic: 'sans-serif' },
  'playfair display': { bold: true, italic: true, generic: 'serif' },
  'jetbrains mono': { bold: true, italic: true, generic: 'monospace' },
};

function slugify(name) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

export function extractFonts(markdown) {
  const lines = markdown.split(/\r?\n/);
  const start = lines.findIndex((l) => /^##\s+.*tipograf/i.test(l));
  if (start === -1) return [];

  let end = lines.length;
  for (let i = start + 1; i < lines.length; i++) {
    if (/^##\s/.test(lines[i])) { end = i; break; }
  }

  const fonts = [];
  const seen = new Set();
  for (const line of lines.slice(start + 1, end)) {
    // Solo viñetas de primer nivel con un segmento en negrita: * **Rol (`Familia` & `Otra`):**
    const m = line.match(/^\*\s+\*\*(.+?)\*\*/);
    if (!m) continue;
    const bold = m[1];
    const families = [...bold.matchAll(/`([^`]+)`/g)].map((x) => x[1].trim()).filter(Boolean);
    const role = bold.replace(/\(.*$/, '').replace(/:$/, '').trim();
    for (const family of families) {
      const key = family.toLowerCase();
      if (BASIC_FAMILIES.has(key) || seen.has(key)) continue;
      seen.add(key);
      const caps = CAPABILITIES[key] || { bold: true, italic: false, generic: 'sans-serif' };
      fonts.push({
        id: `pf:${slugify(family)}`,
        label: family,
        family,
        css: `'${family}', ${caps.generic}`,
        role,
        hasBold: caps.bold,
        hasItalic: caps.italic,
      });
    }
  }
  return fonts;
}

export function buildGoogleFontsHref(fonts) {
  if (!fonts.length) return '';
  const params = fonts.map((f) => {
    const name = f.family.replace(/ /g, '+');
    const weights = f.hasBold ? [400, 700] : [400];
    if (f.hasItalic) {
      const tuples = [...weights.map((w) => `0,${w}`), ...weights.map((w) => `1,${w}`)];
      return `family=${name}:ital,wght@${tuples.join(';')}`;
    }
    return weights.length > 1 ? `family=${name}:wght@${weights.join(';')}` : `family=${name}`;
  });
  return `https://fonts.googleapis.com/css2?${params.join('&')}&display=swap`;
}

function main() {
  const markdown = readFileSync(DESIGN_MD, 'utf8');
  const fonts = extractFonts(markdown);
  const output = {
    source: 'design.md',
    note: 'GENERADO por scripts/generate-fonts.mjs. No editar a mano: declara las fuentes en design.md.',
    googleFontsHref: buildGoogleFontsHref(fonts),
    fonts,
  };
  mkdirSync(dirname(OUTPUT), { recursive: true });
  writeFileSync(OUTPUT, JSON.stringify(output, null, 2) + '\n', 'utf8');
  console.log(`[fonts] ${fonts.length} fuente(s) de design.md -> config/fonts.generated.json: ${fonts.map((f) => f.label).join(', ') || '(ninguna)'}`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
