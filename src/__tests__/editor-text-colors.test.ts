import { describe, it, expect } from 'vitest';
import {
  isVeryLightColor,
  isColorRiskyForThemeSwitch,
  THEME_SWITCH_WARNING_MESSAGE,
} from '@/lib/utils/colorContrast';
import { buildIsolatedElementUpdate, normalizeElement } from '@/lib/builder/viewport';
import fs from 'fs';

describe('Editor Text Colors - Personalización libre y soporte Diferenciado Claro / Oscuro', () => {
  it('identifica correctamente colores muy claros para análisis de contraste', () => {
    expect(isVeryLightColor('#ffffff')).toBe(true);
    expect(isVeryLightColor('#fff')).toBe(true);
    expect(isVeryLightColor('#fafafa')).toBe(true);
    expect(isVeryLightColor('#f4f4f5')).toBe(true);
    expect(isVeryLightColor('#f5f5f5')).toBe(true);
    expect(isVeryLightColor('white')).toBe(true);

    // Colores oscuros o vivos no son "muy claros"
    expect(isVeryLightColor('#000000')).toBe(false);
    expect(isVeryLightColor('#0A1128')).toBe(false);
    expect(isVeryLightColor('#111827')).toBe(false);
    expect(isVeryLightColor('#FF5E00')).toBe(false);
    expect(isVeryLightColor('#6B7280')).toBe(false);
  });

  it('detecta colores que podrían verse mal al cambiar de tema (claro <-> oscuro)', () => {
    // 1. Colores oscuros: contrastan bien en tema claro pero se pierden en tema oscuro (fondo #09090b / #0A1128)
    expect(isColorRiskyForThemeSwitch('#000000')).toBe(true);
    expect(isColorRiskyForThemeSwitch('#0A1128')).toBe(true);
    expect(isColorRiskyForThemeSwitch('#111827')).toBe(true);

    // 2. Colores claros: contrastan bien en tema oscuro pero se pierden en tema claro (fondo #ffffff)
    expect(isColorRiskyForThemeSwitch('#ffffff')).toBe(true);
    expect(isColorRiskyForThemeSwitch('#fafafa')).toBe(true);
    expect(isColorRiskyForThemeSwitch('#f5f5f5')).toBe(true);

    // 3. Colores con contraste equilibrado en ambos fondos (ej. naranja streetwear de Puro Reset)
    expect(isColorRiskyForThemeSwitch('#FF5E00')).toBe(false);
  });

  it('la frase de advertencia coincide con el texto amigable', () => {
    expect(THEME_SWITCH_WARNING_MESSAGE).toBe(
      'este color podría no verse bien en el cambio de tema claro/oscuro'
    );
  });

  it('ElementRenderer permite cualquier color en tema claro y no fuerza reemplazo a oscuro', () => {
    const rendererCode = fs.readFileSync('components/builder/ElementRenderer.jsx', 'utf8');

    // No debe existir el bloqueo/override forzado que transformaba colores claros a #09090b o #4b5563
    expect(rendererCode).not.toContain('!isDarkBg && activeColor && isVeryLightColor(activeColor)');
    expect(rendererCode).not.toContain('isDarkBg && activeColor && isDarkColor(activeColor)');

    // Soporta colores diferenciados por tema
    expect(rendererCode).toContain('activeColorLight');
    expect(rendererCode).toContain('activeColorDark');
    expect(rendererCode).toContain('theme-dual-color');
    expect(rendererCode).toContain('--color-light');
    expect(rendererCode).toContain('--color-dark');
  });

  it('Inspector permite colores diferenciados e independientes para Tema Claro y Tema Oscuro', () => {
    const inspectorCode = fs.readFileSync('components/admin/Inspector.jsx', 'utf8');
    expect(inspectorCode).toContain('Color del Texto por Tema');
    expect(inspectorCode).toContain('Tema Claro');
    expect(inspectorCode).toContain('Tema Oscuro');
    expect(inspectorCode).toContain('colorLight');
    expect(inspectorCode).toContain('colorDark');

    // Ya no debe bloquear colores claros en tema claro
    expect(inspectorCode).not.toContain('toast.error(LIGHT_THEME_RESTRICTION_MESSAGE');
  });

  it('SimpleEditorView y CatalogInspector permiten cualquier color sin restricción bloqueante', () => {
    const simpleCode = fs.readFileSync('components/admin/SimpleEditorView.jsx', 'utf8');
    const catalogCode = fs.readFileSync('components/admin/CatalogInspector.jsx', 'utf8');

    expect(simpleCode).not.toContain('toast.error(LIGHT_THEME_RESTRICTION_MESSAGE');
    expect(catalogCode).not.toContain('toast.error(LIGHT_THEME_RESTRICTION_MESSAGE');
  });

  it('viewport.js persiste y sincroniza colorLight y colorDark independientemente', () => {
    const el = {
      id: 'text-1',
      type: 'heading',
      content: { text: 'Título Dual' },
      style: { colorLight: '#ffffff', colorDark: '#000000' },
      viewports: {
        mobile: {
          style: { colorLight: '#fafafa', colorDark: '#121212' },
        },
      },
    };

    const normalized = normalizeElement(el);
    expect(normalized.style.colorLight).toBe('#ffffff');
    expect(normalized.style.colorDark).toBe('#000000');
    expect(normalized.viewports.mobile.style.colorLight).toBe('#fafafa');
    expect(normalized.viewports.mobile.style.colorDark).toBe('#121212');

    const updateLight = buildIsolatedElementUpdate(el, 'desktop', { colorLight: '#e0e0e0' });
    expect(updateLight.style.colorLight).toBe('#e0e0e0');

    const updateDark = buildIsolatedElementUpdate(el, 'desktop', { colorDark: '#1a1a1a' });
    expect(updateDark.style.colorDark).toBe('#1a1a1a');
  });
});
