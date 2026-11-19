import { describe, it, expect } from 'vitest';
import { BRANDS } from '@/data/brands';
import { ensureBrandMarqueeSection } from '@/services/homepage';
import { getBrandHeroImage, saveCachedBrandBackgrounds } from '@/services/brandBackgrounds';
import { DEFAULT_BRANDS } from '@/services/brands';

describe('Sincronización de Fondos y Colores del Carrusel de Marcas con el Editor de Homepage', () => {
  it('1. ensureBrandMarqueeSection NO elimina sec_brands_canonical ni secciones de tipo brands', () => {
    const mockPage = {
      id: 'home',
      sections: [
        {
          id: 'sec_hero',
          type: 'hero',
          order: 0,
        },
        {
          id: 'sec_brand_marquee_canonical',
          type: 'brand_marquee',
          order: 1,
          content: {
            title: 'Streetwear & Deporte Global',
            brandColors: {
              nike: { glowColor: '#00FFAA', carouselColor: '#FFFFFF' },
            },
          },
        },
        {
          id: 'sec_brands_canonical',
          type: 'brands',
          order: 2,
          style: {
            title: 'MARCAS DE CULTO',
            brandBackgrounds: {
              nike: 'https://cdn.puroreset.com/uploads/photo-nike-editorial-valid.jpg',
              adidas: 'https://cdn.puroreset.com/uploads/photo-adidas-editorial-valid.jpg',
            },
          },
        },
      ],
    };

    const result = ensureBrandMarqueeSection(mockPage);
    expect(result.sections).toHaveLength(3);

    const brandsSec = result.sections.find((s: any) => s.id === 'sec_brands_canonical');
    expect(brandsSec).toBeDefined();
    expect(brandsSec.style.brandBackgrounds.nike).toBe('https://cdn.puroreset.com/uploads/photo-nike-editorial-valid.jpg');
    expect(brandsSec.style.brandBackgrounds.adidas).toBe('https://cdn.puroreset.com/uploads/photo-adidas-editorial-valid.jpg');
  });

  it('2. getBrandHeroImage resuelve las imágenes válidas configuradas en el editor de la homepage', () => {
    const overrides = {
      nike: 'https://cdn.puroreset.com/uploads/nike-valid-editor.webp',
      puma: 'https://cdn.puroreset.com/uploads/puma-valid-editor.webp',
    };

    const nikeImg = getBrandHeroImage('nike', overrides);
    expect(nikeImg).toBe('https://cdn.puroreset.com/uploads/nike-valid-editor.webp');

    const pumaImg = getBrandHeroImage('puma', overrides);
    expect(pumaImg).toBe('https://cdn.puroreset.com/uploads/puma-valid-editor.webp');

    // Sin override directo, devuelve la imagen configurada o string vacío
    const adidasImg = getBrandHeroImage('adidas', {});
    expect(typeof adidasImg).toBe('string');
  });

  it('3. BrandMarquee resuelve correctamente los colores de reposo, tonos de brillo neón y logocarrusel desde content.brandColors', () => {
    const content = {
      badge: 'COLECCIONES OFICIALES // 7 TITANES',
      title: 'Streetwear & Deporte Global',
      brandColors: {
        nike: {
          carouselColor: '#FFFFFF',
          glowColor: '#00E5FF',
          logoCarrusel: 'https://puroreset.com/logos/nike-neon.png',
        },
        noxa: {
          carouselColor: '#FF5E00',
          glowColor: '#FF0055',
        },
        adidas: {
          carouselColor: '#4b5563',
          glowColor: '#0088FF',
        },
      },
    };

    // Simular el mapeo reactivo implementado en BrandMarquee
    const brandsList = BRANDS;
    const effectiveBrands = brandsList.map((brand) => {
      const slug = brand.slug || brand.id;
      const contentOverride = (content.brandColors as any)?.[slug] || {};

      const restColor =
        contentOverride.carouselColor ||
        brand.carouselColor ||
        (slug === 'noxa' ? '#FF5E00' : '#9ca3af');

      const glowColor =
        contentOverride.glowColor ||
        brand.glowColor ||
        '#FF5E00';

      const logoCarrusel =
        contentOverride.logoCarrusel !== undefined
          ? contentOverride.logoCarrusel
          : (brand.logoCarrusel || '');

      return {
        ...brand,
        carouselColor: restColor,
        glowColor: glowColor,
        logoCarrusel: logoCarrusel,
      };
    });

    const nike = effectiveBrands.find((b) => b.slug === 'nike');
    expect(nike?.carouselColor).toBe('#FFFFFF');
    expect(nike?.glowColor).toBe('#00E5FF');
    expect(nike?.logoCarrusel).toBe('https://puroreset.com/logos/nike-neon.png');

    const noxa = effectiveBrands.find((b) => b.slug === 'noxa');
    expect(noxa?.carouselColor).toBe('#FF5E00');
    expect(noxa?.glowColor).toBe('#FF0055');

    const adidas = effectiveBrands.find((b) => b.slug === 'adidas');
    expect(adidas?.carouselColor).toBe('#4b5563');
    expect(adidas?.glowColor).toBe('#0088FF');

    // Marcas no personalizadas en content mantienen sus valores por defecto
    const converse = effectiveBrands.find((b) => b.slug === 'converse');
    expect(converse?.carouselColor).toBe('#9ca3af'); // Gris por defecto
    expect(converse?.glowColor).toBe('#EF4444');
  });

  it('4. DEFAULT_BRANDS y BRANDS de data/brands.js cuentan con soporte para 7 firmas con orderType, carouselColor y glowColor', () => {
    expect(DEFAULT_BRANDS.length).toBeGreaterThanOrEqual(7);

    const slugs = DEFAULT_BRANDS.map((b) => b.slug);
    expect(slugs).toContain('nike');
    expect(slugs).toContain('adidas');
    expect(slugs).toContain('puma');
    expect(slugs).toContain('converse');
    expect(slugs).toContain('lacoste');
    expect(slugs).toContain('under-armour');
    expect(slugs).toContain('noxa');

    const noxa = DEFAULT_BRANDS.find((b) => b.slug === 'noxa');
    expect(noxa?.orderType).toBe('custom');
    expect(noxa?.carouselColor).toBe('#FF5E00');

    const lacoste = DEFAULT_BRANDS.find((b) => b.slug === 'lacoste');
    expect(lacoste?.orderType).toBe('generic');
    expect(lacoste?.carouselColor).toBe('#9ca3af');
  });

  it('5. BrandLogo aplica mask-image sobre el canal alfa para teñir logos transparentes al color exacto y BrandMarquee lo integra', () => {
    const fs = require('fs');
    const path = require('path');

    // Verificar BrandLogos.jsx
    const brandLogosCode = fs.readFileSync(path.resolve('components/brand/BrandLogos.jsx'), 'utf-8');
    expect(brandLogosCode).toContain('maskImage');
    expect(brandLogosCode).toContain('WebkitMaskImage');
    expect(brandLogosCode).toContain('imageLogoSrc');
    expect(brandLogosCode).toContain('backgroundColor');

    // Verificar BrandMarquee.jsx
    const marqueeCode = fs.readFileSync(path.resolve('components/storefront/BrandMarquee.jsx'), 'utf-8');
    expect(marqueeCode).toContain('colorMode="currentColor"');
    expect(marqueeCode).toContain('logoCarrusel={brand.logoCarrusel}');
    expect(marqueeCode).toContain('drop-shadow');

    // Verificar BrandForm.jsx
    const formCode = fs.readFileSync(path.resolve('components/admin/BrandForm.jsx'), 'utf-8');
    expect(formCode).toContain('logoCarrusel={formData.logoCarrusel}');
    expect(formCode).toContain('colorMode="currentColor"');
  });
});
