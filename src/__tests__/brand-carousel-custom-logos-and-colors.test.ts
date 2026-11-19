import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import BrandLogo from '@/components/brand/BrandLogos';
import NoxaLogo from '@/components/brand/NoxaLogo';
import fs from 'fs';
import path from 'path';

describe('Blindaje del Carrusel de Marcas (Brand Marquee) - Logotipos Personalizados y Colores Elegidos', () => {
  describe('1. Renderizado de Logotipo Personalizado en BrandLogo', () => {
    it('cuando brand.logoCarrusel está definido (URL externa o Storage), BrandLogo renderiza el elemento con mask-image y color seleccionado', () => {
      const customLogoUrl = 'https://firebasestorage.googleapis.com/v0/b/puro-reset-storage/o/brands%2Fnike-custom-neon.png';
      const html = renderToStaticMarkup(
        React.createElement(BrandLogo, {
          slug: 'nike',
          name: 'Nike',
          logoCarrusel: customLogoUrl,
          colorMode: 'currentColor',
          color: '#00FFAA',
        })
      );

      // No debe ser el SVG plano predeterminado del swoosh
      expect(html).not.toContain('<path d="M24 7.8L6.442');

      // Debe contener la máscara o imagen con la URL personalizada y el color aplicado
      expect(html).toContain('role="img"');
      expect(html).toContain(customLogoUrl);
      expect(html).toContain('#00FFAA');
    });

    it('si el logoCarrusel es un JPG, BrandLogo lo renderiza directamente con img sin máscara destructiva', () => {
      const jpgLogoUrl = 'https://puroreset.com/uploads/adidas-photo.jpg';
      const html = renderToStaticMarkup(
        React.createElement(BrandLogo, {
          slug: 'adidas',
          name: 'Adidas',
          logoCarrusel: jpgLogoUrl,
          colorMode: 'currentColor',
        })
      );

      expect(html).toContain('<img');
      expect(html).toContain(jpgLogoUrl);
      expect(html).not.toContain('mask-image');
    });

    it('cuando NOXA tiene un logoCarrusel personalizado, éste tiene precedencia sobre el SVG/PNG interno de Noxa', () => {
      const noxaCustomLogo = 'https://firebasestorage.googleapis.com/v0/b/puro-reset-storage/o/brands%2Fnoxa-custom.png';
      const html = renderToStaticMarkup(
        React.createElement(BrandLogo, {
          slug: 'noxa',
          name: 'NOXA',
          logoCarrusel: noxaCustomLogo,
          colorMode: 'currentColor',
          color: '#FF0088',
        })
      );

      expect(html).toContain(noxaCustomLogo);
      expect(html).toContain('#FF0088');
    });

    it('cuando NOXA no tiene logo personalizado, NoxaLogo respeta el color personalizado (restColor o glowColor)', () => {
      const html = renderToStaticMarkup(
        React.createElement(BrandLogo, {
          slug: 'noxa',
          name: 'NOXA',
          colorMode: 'currentColor',
          color: '#38BDF8',
        })
      );

      expect(html).toContain('<svg');
      expect(html).toContain('#38BDF8');
    });
  });

  describe('2. Integridad de Campos en /api/brands y Protección contra Lecturas Masivas', () => {
    it('/api/brands incluye logoCarrusel, carouselColor, glowColor y category en PUBLIC_BRAND_FIELDS', () => {
      const apiBrandsCode = fs.readFileSync(path.resolve('app/api/brands/route.js'), 'utf-8');

      expect(apiBrandsCode).toContain("'logoCarrusel'");
      expect(apiBrandsCode).toContain("'carouselColor'");
      expect(apiBrandsCode).toContain("'glowColor'");
      expect(apiBrandsCode).toContain("'category'");

      // Verifica la proyección de Firestore
      expect(apiBrandsCode).toContain('colRef.select(...PUBLIC_BRAND_FIELDS)');

      // Verifica que no se lean sin caché: usa unstable_cache con revalidate largo (86400s)
      expect(apiBrandsCode).toContain('unstable_cache');
      expect(apiBrandsCode).toContain('revalidate: 86400');
    });

    it('bySlug en /api/brands fusiona correctamente logoCarrusel, carouselColor y glowColor desde Firestore', () => {
      const apiBrandsCode = fs.readFileSync(path.resolve('app/api/brands/route.js'), 'utf-8');

      expect(apiBrandsCode).toContain("logoCarrusel: doc.logoCarrusel || doc.logo || base.logoCarrusel || ''");
      expect(apiBrandsCode).toContain('carouselColor: doc.carouselColor || base.carouselColor');
      expect(apiBrandsCode).toContain('glowColor: doc.glowColor || doc.colors?.accent || base.glowColor');
    });
  });

  describe('3. BrandMarquee transmite color y logoCarrusel reactivamente', () => {
    it('BrandMarquee pasa color y style={color} al componente BrandLogo', () => {
      const marqueeCode = fs.readFileSync(path.resolve('components/storefront/BrandMarquee.jsx'), 'utf-8');

      expect(marqueeCode).toContain('color={isGlowActive ? glowColor : restColor}');
      expect(marqueeCode).toContain('color: isGlowActive ? glowColor : restColor');
      expect(marqueeCode).toContain('logoCarrusel={brand.logoCarrusel}');
    });

    it('BrandMarquee se suscribe a getBrandsRealtime y escucha brand_colors_updated en vivo', () => {
      const marqueeCode = fs.readFileSync(path.resolve('components/storefront/BrandMarquee.jsx'), 'utf-8');

      expect(marqueeCode).toContain('getBrandsRealtime');
      expect(marqueeCode).toContain('brand_colors_updated');
      expect(marqueeCode).toContain('brands_updated');
    });
  });
});
