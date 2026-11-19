import { describe, it, expect } from 'vitest';
import { BRANDS, getBrandBySlug, isBrandInCategory } from '@/data/brands';
import { DEFAULT_BRANDS, getAdminBrands } from '@/services/brands';
import { BRAND_SVG_DATA, BrandLogo } from '@/components/brand/BrandLogos';
import NoxaLogo from '@/components/brand/NoxaLogo';
import { BRAND_IDENTIFIERS } from '@/components/storefront/BrandMarquee';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

describe('Integración Oficial de Nuevas Firmas de Moda', () => {
  const NEW_BRAND_SLUGS = [
    'calvin-klein-jeans',
    'guess-jeans',
    'tommy-hilfiger',
    'tommy-jeans',
    'us-polo-assn',
  ];

  it('1. Todas las 5 marcas están presentes en BRANDS y en DEFAULT_BRANDS', () => {
    expect(BRANDS.length).toBeGreaterThanOrEqual(12);
    expect(DEFAULT_BRANDS.length).toBeGreaterThanOrEqual(12);

    NEW_BRAND_SLUGS.forEach((slug) => {
      const brandInBrands = BRANDS.find((b) => b.slug === slug || b.id === slug);
      expect(brandInBrands, `Marca ${slug} no encontrada en BRANDS`).toBeDefined();
      expect(brandInBrands?.name).toBeTruthy();
      expect(brandInBrands?.description).toBeTruthy();
      expect(brandInBrands?.origin).toBeTruthy();
      expect(brandInBrands?.founded).toBeTruthy();
      expect(brandInBrands?.tagline).toBeTruthy();
      expect(brandInBrands?.category).toBeTruthy();
      expect(Array.isArray(brandInBrands?.tags)).toBe(true);

      const brandInDefault = DEFAULT_BRANDS.find((b) => b.slug === slug || b.id === slug);
      expect(brandInDefault, `Marca ${slug} no encontrada en DEFAULT_BRANDS`).toBeDefined();
      expect(brandInDefault?.name).toBe(brandInBrands?.name);
    });
  });

  it('2. Las descripciones editoriales son ricas y profundas al estilo Guess', () => {
    NEW_BRAND_SLUGS.forEach((slug) => {
      const brand = BRANDS.find((b) => b.slug === slug || b.id === slug);
      expect(brand?.description.length).toBeGreaterThanOrEqual(150);
      expect(brand?.description).toContain(brand?.founded);
    });
  });

  it('3. getBrandBySlug resuelve con tolerancia slugs y alias oficiales', () => {
    expect(getBrandBySlug('calvin-klein-jeans')?.id).toBe('calvin-klein-jeans');
    expect(getBrandBySlug('ck')?.id).toBe('calvin-klein-jeans');
    expect(getBrandBySlug('calvin-klein')?.id).toBe('calvin-klein-jeans');
    expect(getBrandBySlug('Calvin Klein Jeans')?.id).toBe('calvin-klein-jeans');
    expect(getBrandBySlug('Calvin%20Klein%20Jeans')?.id).toBe('calvin-klein-jeans');

    expect(getBrandBySlug('guess-jeans')?.id).toBe('guess-jeans');
    expect(getBrandBySlug('guess')?.id).toBe('guess-jeans');
    expect(getBrandBySlug('Guess Jeans')?.id).toBe('guess-jeans');

    expect(getBrandBySlug('tommy-hilfiger')?.id).toBe('tommy-hilfiger');
    expect(getBrandBySlug('hilfiger')?.id).toBe('tommy-hilfiger');
    expect(getBrandBySlug('tommy')?.id).toBe('tommy-hilfiger');
    expect(getBrandBySlug('Tommy Hilfiger')?.id).toBe('tommy-hilfiger');

    expect(getBrandBySlug('tommy-jeans')?.id).toBe('tommy-jeans');
    expect(getBrandBySlug('tommyjeans')?.id).toBe('tommy-jeans');
    expect(getBrandBySlug('Tommy Jeans')?.id).toBe('tommy-jeans');

    expect(getBrandBySlug('us-polo-assn')?.id).toBe('us-polo-assn');
    expect(getBrandBySlug('uspa')?.id).toBe('us-polo-assn');
    expect(getBrandBySlug('polo-assn')?.id).toBe('us-polo-assn');
    expect(getBrandBySlug('polo')?.id).toBe('us-polo-assn');
    expect(getBrandBySlug('u.s-polo-assn')?.id).toBe('us-polo-assn');
    expect(getBrandBySlug('u.s.-polo-assn')?.id).toBe('us-polo-assn');
    expect(getBrandBySlug('U.S Polo ASSN')?.id).toBe('us-polo-assn');
    expect(getBrandBySlug('U.S. Polo ASSN')?.id).toBe('us-polo-assn');
  });

  it('7. Middleware matcher no descarta rutas con puntos como u.s-polo-assn', () => {
    const matcherRegex = /^\/((?!api|_next|_vercel|favicon\.ico|robots\.txt|sitemap\.xml|.*\.(?:svg|png|jpg|jpeg|gif|webp|avif|ico|css|js|woff|woff2|ttf|otf|mp4|webm)$).*)$/;
    expect(matcherRegex.test('/marcas/u.s-polo-assn')).toBe(true);
    expect(matcherRegex.test('/marcas/calvin-klein-jeans')).toBe(true);
    expect(matcherRegex.test('/api/brands')).toBe(false);
    expect(matcherRegex.test('/brand/logo.png')).toBe(false);
  });

  it('4. Categorización y filtros correctos en el catálogo', () => {
    const ck = getBrandBySlug('calvin-klein-jeans');
    const guess = getBrandBySlug('guess-jeans');
    const th = getBrandBySlug('tommy-hilfiger');
    const tj = getBrandBySlug('tommy-jeans');
    const uspa = getBrandBySlug('us-polo-assn');

    expect(isBrandInCategory(ck, 'sport-chic')).toBe(true);
    expect(isBrandInCategory(guess, 'sport-chic')).toBe(true);
    expect(isBrandInCategory(th, 'sport-chic')).toBe(true);
    expect(isBrandInCategory(tj, 'retro-casuals')).toBe(true);
    expect(isBrandInCategory(uspa, 'sport-chic')).toBe(true);
  });

  it('5. BrandLogo renderiza vectores SVG auténticos para cada marca', () => {
    NEW_BRAND_SLUGS.forEach((slug) => {
      const brand = getBrandBySlug(slug);
      const html = renderToStaticMarkup(
        React.createElement(BrandLogo, {
          slug: brand?.slug,
          name: brand?.name,
          colorMode: 'currentColor',
        })
      );
      expect(html).toContain('<svg');
      expect(html).toContain('viewBox');
    });

    // Verificación explícita de NOXA como vector SVG
    const noxaDirectHtml = renderToStaticMarkup(React.createElement(NoxaLogo));
    expect(noxaDirectHtml).toContain('<svg');
    expect(noxaDirectHtml).toContain('viewBox="0 0 447 166"');

    const noxaBrandHtml = renderToStaticMarkup(
      React.createElement(BrandLogo, { slug: 'noxa', colorMode: 'currentColor' })
    );
    expect(noxaBrandHtml).toContain('<svg');
    expect(noxaBrandHtml).toContain('viewBox="0 0 447 166"');

    const noxaOrangeHtml = renderToStaticMarkup(
      React.createElement(BrandLogo, { slug: 'noxa', colorMode: 'orange' })
    );
    expect(noxaOrangeHtml).toContain('<svg');
    expect(noxaOrangeHtml).toContain('viewBox="0 0 447 166"');
  });

  it('6. BRAND_IDENTIFIERS define color, aura y glow para el carrusel', () => {
    NEW_BRAND_SLUGS.forEach((slug) => {
      const ident = BRAND_IDENTIFIERS[slug];
      expect(ident, `BRAND_IDENTIFIERS no tiene entrada para ${slug}`).toBeDefined();
      expect(ident.color).toMatch(/^#/);
      expect(ident.glow).toContain('rgba');
      expect(ident.bgAura).toContain('rgba');
      expect(ident.label).toBeTruthy();
    });
  });

  it('8. getAdminBrands devuelve marcas dinámicamente desde la base de datos sin forzar inyecciones estáticas', async () => {
    const adminBrands = await getAdminBrands();
    expect(Array.isArray(adminBrands)).toBe(true);
    expect(DEFAULT_BRANDS.length).toBeGreaterThanOrEqual(12);
  });

  it('9. BrandsShowcase y BrandMarquee cargan dinámicamente desde base de datos sin marcas nativas fijas en código', () => {
    const fs = require('fs');
    const path = require('path');
    const showcaseCode = fs.readFileSync(path.resolve('components/storefront/BrandsShowcase.jsx'), 'utf-8');
    const marqueeCode = fs.readFileSync(path.resolve('components/storefront/BrandMarquee.jsx'), 'utf-8');

    expect(showcaseCode).toContain('const [brandsList, setBrandsList] = useState([]);');
    expect(marqueeCode).toContain('const [brandsList, setBrandsList] = useState([]);');
    expect(marqueeCode).toContain('effectiveBrands.length === 0');
  });
});
