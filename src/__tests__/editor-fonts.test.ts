import { describe, it, expect } from 'vitest';
import { extractFonts, buildGoogleFontsHref } from '../../scripts/generate-fonts.mjs';
import {
  isBoldActive,
  isItalicActive,
  toggleBold,
  toggleItalic,
  resolveFontOverrides,
  resolveFontClass,
  PROJECT_FONTS,
} from '@/lib/editor/textStyle';

const MD = [
  '## 3. Tipografía y Jerarquía (Google Fonts)',
  '* **Display (`Space Grotesk` & `Exo 2`):**',
  '  * Pesos: Bold (700)',
  '* **Cuerpo (`Inter`):**',
  '* **Nueva (`Playfair Display`):**',
  '## 4. Otra sección',
  '* **Ignorada (`Roboto`):**',
].join('\n');

describe('Fuentes del proyecto (design.md -> editor)', () => {
  it('extrae fuentes de design.md sin duplicar las básicas (Inter) ni leer otras secciones', () => {
    const fonts = extractFonts(MD);
    expect(fonts.map((f) => f.label)).toEqual(['Space Grotesk', 'Exo 2', 'Playfair Display']);
    expect(fonts[0].id).toBe('pf:space-grotesk');
    expect(fonts[0].hasItalic).toBe(false);
    expect(fonts[1].hasItalic).toBe(true);
  });

  it('genera una URL de Google Fonts sin pedir ejes inexistentes', () => {
    const href = buildGoogleFontsHref(extractFonts(MD));
    expect(href).toContain('family=Space+Grotesk:wght@400;700');
    expect(href).toContain('family=Exo+2:ital,wght@0,400;0,700;1,400;1,700');
    expect(href).toContain('display=swap');
  });

  it('el JSON generado real incluye las fuentes de design.md', () => {
    expect(PROJECT_FONTS.map((f) => f.label)).toEqual(expect.arrayContaining(['Space Grotesk', 'Exo 2', 'Chivo']));
  });
});

describe('Estilo de texto: negrita, cursiva y compatibilidad', () => {
  it('textos antiguos (sin campos) no generan estilos en línea', () => {
    expect(resolveFontOverrides({})).toEqual({});
    expect(resolveFontOverrides({ fontFamily: 'font-serif' })).toEqual({});
    expect(resolveFontClass({ fontFamily: 'font-mono' })).toBe('font-mono');
  });

  it('fuente de design.md va en línea; fuente inexistente usa fallback seguro', () => {
    expect(resolveFontOverrides({ fontFamily: 'pf:exo-2' }).fontFamily).toContain('Exo 2');
    expect(resolveFontOverrides({ fontFamily: 'pf:no-existe' }).fontFamily).toContain('sans-serif');
    expect(resolveFontClass({ fontFamily: 'pf:exo-2' })).toBe('');
  });

  it('negrita y cursiva se combinan y respetan los valores por defecto de cada tipo', () => {
    expect(isBoldActive({}, 'heading')).toBe(true);
    expect(isBoldActive({}, 'text')).toBe(false);
    expect(isItalicActive({}, 'quote')).toBe(true);
    expect(isItalicActive({}, 'text')).toBe(false);

    let st = toggleBold({ fontFamily: 'pf:chivo' }, 'text');
    st = toggleItalic(st, 'text');
    expect(st).toMatchObject({ fontFamily: 'pf:chivo', fontWeight: 'font-bold', fontStyle: 'italic' });
    expect(resolveFontOverrides(st)).toMatchObject({ fontWeight: 700, fontStyle: 'italic' });

    st = toggleBold(st, 'text');
    st = toggleItalic(st, 'text');
    expect(resolveFontOverrides(st)).toMatchObject({ fontWeight: 400, fontStyle: 'normal' });
  });
});
