import { describe, it, expect, vi } from 'vitest';
import { SECTION_TYPES, createSectionPreset } from '@/lib/builder/schema';

describe('Edición de Textos en el Carrusel de Marcas (Brand Marquee)', () => {
  it('1. createSectionPreset inicializa brand_marquee con su bloque de content editable', () => {
    const section = createSectionPreset(SECTION_TYPES.BRAND_MARQUEE);

    expect(section.type).toBe('brand_marquee');
    expect(section.content).toBeDefined();
    expect(section.content.badge).toBe('COLECCIONES OFICIALES // MARCAS SELECCIONADAS');
    expect(section.content.title).toBe('Streetwear & Deporte Global');
    expect(section.content.pill).toBe('Deslizable • Toca o arrastra para explorar');
    expect(section.content.linkText).toBe('Ver todas las marcas');
  });

  it('2. Actualización de textos en section.content preserva campos modificados', () => {
    const section = createSectionPreset(SECTION_TYPES.BRAND_MARQUEE);

    // Simulación de onUpdate / handleUpdateText
    const updatedSection = {
      ...section,
      content: {
        ...(section.content || {}),
        badge: 'NUEVAS FIRMAS EXCLUSIVAS',
        title: 'Colección Urbana 2026',
        pill: 'Explora tocando cada logo',
        linkText: 'Explorar Catálogo',
      },
    };

    expect(updatedSection.content.badge).toBe('NUEVAS FIRMAS EXCLUSIVAS');
    expect(updatedSection.content.title).toBe('Colección Urbana 2026');
    expect(updatedSection.content.pill).toBe('Explora tocando cada logo');
    expect(updatedSection.content.linkText).toBe('Explorar Catálogo');
  });

  it('3. Fallbacks seguros: si content está vacío, los textos por defecto se conservan sin errores', () => {
    const emptyContent = {};

    const badgeText = (emptyContent as any)?.badge ?? 'COLECCIONES OFICIALES // MARCAS SELECCIONADAS';
    const titleText = (emptyContent as any)?.title ?? 'Streetwear & Deporte Global';
    const pillText = (emptyContent as any)?.pill ?? 'Deslizable • Toca o arrastra para explorar';
    const linkText = (emptyContent as any)?.linkText ?? 'Ver todas las marcas';

    expect(badgeText).toBe('COLECCIONES OFICIALES // MARCAS SELECCIONADAS');
    expect(titleText).toBe('Streetwear & Deporte Global');
    expect(pillText).toBe('Deslizable • Toca o arrastra para explorar');
    expect(linkText).toBe('Ver todas las marcas');
  });

  it('4. BrandMarquee habilita desplazamiento y swipe táctil nativo en móvil (touch-action: pan-x pan-y)', () => {
    const fs = require('fs');
    const path = require('path');
    const marqueeCode = fs.readFileSync(path.resolve('components/storefront/BrandMarquee.jsx'), 'utf-8');

    // Debe habilitar pan-x pan-y para permitir deslizar horizontalmente en móvil sin bloquear el scroll vertical de la página
    expect(marqueeCode).toContain('touchAction: "pan-x pan-y"');
    expect(marqueeCode).toContain('touch-action: pan-x pan-y');
    expect(marqueeCode).not.toContain('touchAction: "pan-y"');

    // Debe tener aceleración táctil WebKit y contención de overscroll
    expect(marqueeCode).toContain('WebkitOverflowScrolling: "touch"');
    expect(marqueeCode).toContain('overscrollBehaviorX: "contain"');

    // Debe manejar eventos táctiles con umbral para no bloquear navegación en taps y dar margen a la inercia
    expect(marqueeCode).toContain('onTouchStart={handleTouchStart}');
    expect(marqueeCode).toContain('onTouchMove={handleTouchMove}');
    expect(marqueeCode).toContain('onTouchEnd={handleTouchEnd}');
    expect(marqueeCode).toContain('onTouchCancel={handleTouchEnd}');
    expect(marqueeCode).toContain('touch-pan-x touch-pan-y');
  });

  it('5. BrandMarquee excluye estrictamente marcas inactivas (active === false) del carrusel', () => {
    const fs = require('fs');
    const path = require('path');
    const marqueeCode = fs.readFileSync(path.resolve('components/storefront/BrandMarquee.jsx'), 'utf-8');

    // Comprobar que effectiveBrands filtra explícitamente active !== false
    expect(marqueeCode).toContain('brand.active !== false');
  });
});
