import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import { createElementPreset, ELEMENT_TYPES } from '@/lib/builder/schema';

describe('Editor SVG Buttons - Configuración y Renderizado de Botones como SVG', () => {
  it('1. schema.js define ELEMENT_TYPES.BUTTON_SVG y preset button_svg con configuración de puro SVG', () => {
    expect(ELEMENT_TYPES.BUTTON_SVG).toBe('button_svg');

    const svgBtnEl = createElementPreset('button_svg');
    expect(svgBtnEl.type).toBe('button');
    expect(svgBtnEl.content.buttonFormat).toBe('svg_only');
    expect(svgBtnEl.content.text).toBe('');
    expect(svgBtnEl.content.svg).toContain('<svg');
    expect(svgBtnEl.style.buttonFormat).toBe('svg_only');
    expect(svgBtnEl.style.buttonShape).toBe('none');
    expect(svgBtnEl.style.isPureSvg).toBe(true);
    expect(svgBtnEl.style.surface).toBe('transparent');
    expect(svgBtnEl.style.hasArrow).toBe(false);
  });

  it('2. createElementPreset(ELEMENT_TYPES.BUTTON_SVG) genera un botón canónico de tipo button', () => {
    const svgBtnEl = createElementPreset(ELEMENT_TYPES.BUTTON_SVG, {
      content: { ariaLabel: 'Ver carrito' },
      link: { url: '/cart' },
    });
    expect(svgBtnEl.type).toBe('button');
    expect(svgBtnEl.content.buttonFormat).toBe('svg_only');
    expect(svgBtnEl.content.ariaLabel).toBe('Ver carrito');
    expect(svgBtnEl.link.url).toBe('/cart');
  });

  it('3. ElementLibrary.jsx incluye la opción "Botón SVG / Icono" en el catálogo de elementos', () => {
    const libCode = fs.readFileSync(path.resolve('components/admin/ElementLibrary.jsx'), 'utf8');
    expect(libCode).toContain('type: "button_svg"');
    expect(libCode).toContain('label: "Botón SVG / Icono"');
  });

  it('4. ElementRenderer.jsx detecta isSvgOnly y no muestra flecha por defecto ni texto fallback "Botón"', () => {
    const erCode = fs.readFileSync(path.resolve('components/builder/ElementRenderer.jsx'), 'utf8');
    expect(erCode).toContain('const isSvgOnly = rawFormat === "svg_only"');
    expect(erCode).toContain('const isPureSvg = isSvgOnly && (style.buttonShape === "none" || style.surface === "transparent" || style.isPureSvg === true || style.pureSvg === true);');
    expect(erCode).toContain('const showTrailingArrow = isSvgOnly');
    expect(erCode).toContain('style.hasArrow === true');
    expect(erCode).toContain('style.hasArrow !== false');
  });

  it('5. ElementRenderer.jsx en modo isPureSvg desactiva cajas, bordes y fondos dejando el SVG como el botón en sí', () => {
    const erCode = fs.readFileSync(path.resolve('components/builder/ElementRenderer.jsx'), 'utf8');
    expect(erCode).toContain('surfaceBtnClass = "bg-transparent border-0 shadow-none hover:bg-transparent"');
    expect(erCode).toContain('pureSvgInteractiveClass');
    expect(erCode).toContain('aria-label={accessibleAriaLabel}');
    expect(erCode).toContain('title={accessibleTitle}');
  });

  it('6. Inspector.jsx ofrece selector de formato (Solo Texto, Solo SVG, SVG + Texto) y modo Puro SVG', () => {
    const insCode = fs.readFileSync(path.resolve('components/admin/Inspector.jsx'), 'utf8');
    expect(insCode).toContain('Solo Texto');
    expect(insCode).toContain('Solo SVG');
    expect(insCode).toContain('SVG + Texto');
    expect(insCode).toContain('Presentación del Botón SVG');
    expect(insCode).toContain('Puro SVG');
    expect(insCode).toContain('El botón es el SVG en sí (sin caja ni fondo)');
    expect(insCode).toContain('Modo Puro SVG Activo');
  });

  it('7. Inspector.jsx incluye subida de archivo .svg y presets rápidos de iconos', () => {
    const insCode = fs.readFileSync(path.resolve('components/admin/Inspector.jsx'), 'utf8');
    expect(insCode).toContain('Subir archivo .svg');
    expect(insCode).toContain('svg-button-file-input');
    expect(insCode).toContain('Iconos rápidos');
    expect(insCode).toContain('Modo de Color del SVG');
  });
});
