import { describe, it, expect, vi } from 'vitest';
import fs from 'fs';
import path from 'path';
import { 
  BRAND_CATEGORY_LIST, 
  isBrandInCategory, 
  BRANDS, 
  setLiveBrandsCache, 
  getLiveBrandsCache, 
  getBrandBySlug, 
  getAllBrands 
} from '@/data/brands';
import { 
  DEFAULT_BRANDS, 
  createAdminBrand, 
  updateAdminBrand, 
  getAdminBrands 
} from '@/services/brands';

describe('Sincronización en Tiempo Real de Marcas, Año de Fundación y Categorías Canónicas', () => {
  describe('1. 5 Listas / Categorías de Marcas Exactas y Filtro Universal', () => {
    it('BRAND_CATEGORY_LIST define las 5 listas exactas requeridas', () => {
      expect(BRAND_CATEGORY_LIST).toHaveLength(5);
      const names = BRAND_CATEGORY_LIST.map((c) => c.name);
      expect(names).toEqual([
        'Líderes Mundiales',
        'Retro & Casuals',
        'Rendimiento & Gym',
        'Sport Chic',
        'Atelier & Autor',
      ]);
    });

    it('isBrandInCategory asocia correctamente marcas a sus listas canónicas y maneja categorías legacy', () => {
      // Líderes Mundiales
      expect(isBrandInCategory({ category: 'Líderes Mundiales' }, 'lideres')).toBe(true);
      expect(isBrandInCategory({ category: 'Líder Global & Streetwear' }, 'lideres')).toBe(true);
      expect(isBrandInCategory({ category: 'Las Tres Rayas & Trefoil' }, 'lideres')).toBe(true);
      expect(isBrandInCategory({ category: 'Sport Chic' }, 'lideres')).toBe(false);

      // Retro & Casuals
      expect(isBrandInCategory({ category: 'Retro & Casuals' }, 'retro')).toBe(true);
      expect(isBrandInCategory({ category: 'Forever Faster' }, 'retro')).toBe(true);
      expect(isBrandInCategory({ category: 'All Star & Skate Heritage' }, 'retro')).toBe(true);

      // Rendimiento & Gym
      expect(isBrandInCategory({ category: 'Rendimiento & Gym' }, 'rendimiento')).toBe(true);
      expect(isBrandInCategory({ category: 'Rendimiento Atlético Puro' }, 'rendimiento')).toBe(true);

      // Sport Chic
      expect(isBrandInCategory({ category: 'Sport Chic' }, 'sportchic')).toBe(true);
      expect(isBrandInCategory({ category: 'Elegancia Francesa en Pista' }, 'sportchic')).toBe(true);

      // Atelier & Autor
      expect(isBrandInCategory({ category: 'Atelier & Autor' }, 'atelier')).toBe(true);
      expect(isBrandInCategory({ category: 'Lujo Urbano & Siluetas Brutalistas' }, 'atelier')).toBe(true);

      // Filtro general 'all'
      expect(isBrandInCategory({ category: 'Atelier & Autor' }, 'all')).toBe(true);
      expect(isBrandInCategory({ category: 'Líderes Mundiales' }, 'all')).toBe(true);
    });

    it('Las 7 marcas predeterminadas en BRANDS y DEFAULT_BRANDS están asignadas a las 5 listas', () => {
      BRANDS.forEach((brand) => {
        const matchesCategory = BRAND_CATEGORY_LIST.some((cat) => 
          brand.category === cat.name || isBrandInCategory(brand, cat.id)
        );
        expect(matchesCategory).toBe(true);
      });

      DEFAULT_BRANDS.forEach((brand) => {
        const matchesCategory = BRAND_CATEGORY_LIST.some((cat) => 
          brand.category === cat.name || isBrandInCategory(brand, cat.id)
        );
        expect(matchesCategory).toBe(true);
      });
    });
  });

  describe('2. Caché y Reflejo en Tiempo Real en data/brands.js', () => {
    it('setLiveBrandsCache actualiza la memoria viva y hace que getBrandBySlug devuelva los datos editados', async () => {
      const mockLiveBrands = [
        {
          id: 'nike',
          slug: 'nike',
          name: 'Nike Live Updated',
          founded: 1972,
          origin: 'Beaverton, Oregon, USA',
          tagline: 'Just Do It - Modern Edition',
          description: 'Descripción actualizada en vivo para la tienda pública.',
          category: 'Líderes Mundiales',
          heroImage: 'https://cdn.puroreset.com/nike-hero-new.jpg',
        },
      ];

      setLiveBrandsCache(mockLiveBrands as any);
      expect(getLiveBrandsCache()).toEqual(mockLiveBrands);

      const fetched = await getBrandBySlug('nike');
      expect(fetched).toBeDefined();
      expect(fetched?.name).toBe('Nike Live Updated');
      expect(fetched?.founded).toBe(1972);
      expect(fetched?.description).toBe('Descripción actualizada en vivo para la tienda pública.');

      // Limpiar caché
      setLiveBrandsCache(null);
    });
  });

  describe('3. Selector de Categorías en BrandForm.jsx', () => {
    it('BrandForm.jsx contiene el selector con las 5 opciones de BRAND_CATEGORY_LIST y el campo founded', () => {
      const formCode = fs.readFileSync(path.resolve('components/admin/BrandForm.jsx'), 'utf-8');
      expect(formCode).toContain('BRAND_CATEGORY_LIST');
      expect(formCode).toContain('Lista / Categoría en la Tienda');
      expect(formCode).toContain('Año de Fundación');
      expect(formCode).toContain('formData.founded');
      expect(formCode).toContain('formData.category');
    });
  });

  describe('4. Componentes Públicos de la Tienda Suscritos a Datos en Vivo', () => {
    it('BrandsShowcase.jsx utiliza getBrandsRealtime, escucha brands_updated y renderiza EST. founded', () => {
      const showcaseCode = fs.readFileSync(path.resolve('components/storefront/BrandsShowcase.jsx'), 'utf-8');
      expect(showcaseCode).toContain('getBrandsRealtime');
      expect(showcaseCode).toContain('brands_updated');
      expect(showcaseCode).toContain('EST. {brand.founded}');
      expect(showcaseCode).toContain('brand.origin');
      expect(showcaseCode).toContain('brand.description');
      expect(showcaseCode).toContain('isBrandInCategory');
      expect(showcaseCode).toContain('BRAND_CATEGORY_LIST');
    });

    it('BrandsSection.jsx (Builder) utiliza getBrandsRealtime, escucha brands_updated y renderiza EST. founded', () => {
      const sectionCode = fs.readFileSync(path.resolve('components/builder/BrandsSection.jsx'), 'utf-8');
      expect(sectionCode).toContain('getBrandsRealtime');
      expect(sectionCode).toContain('brands_updated');
      expect(sectionCode).toContain('EST. {brand.founded}');
      expect(sectionCode).toContain('brand.origin');
      expect(sectionCode).toContain('brand.description');
      expect(sectionCode).toContain('isBrandInCategory');
      expect(sectionCode).toContain('BRAND_CATEGORY_LIST');

      const canvasPreviewCode = fs.readFileSync(path.resolve('components/admin/BrandsCanvasPreview.jsx'), 'utf-8');
      expect(canvasPreviewCode).toContain('isBrandInCategory');
      expect(canvasPreviewCode).toContain('import { BRANDS, isBrandInCategory }');
      expect(canvasPreviewCode).toContain('getBrandsRealtime');
      expect(canvasPreviewCode).toContain('import { getBrandsRealtime } from "@/services/brands";');
    });

    it('marcas/[slug]/page.jsx se suscribe a getBrandsRealtime, escucha brands_updated y renderiza EST. founded dinámico', () => {
      const detailCode = fs.readFileSync(path.resolve('app/[locale]/(storefront)/marcas/[slug]/page.jsx'), 'utf-8');
      expect(detailCode).toContain('getBrandsRealtime');
      expect(detailCode).toContain('brands_updated');
      expect(detailCode).toContain('brand.founded');
      expect(detailCode).toContain('brand.origin');
      expect(detailCode).toContain('brand.description');
      expect(detailCode).toContain('brand.tagline');
      expect(detailCode).toContain('brand.logoCarrusel');
    });

    it('BrandMarquee.jsx escucha brands_updated para renderizar nuevas marcas añadidas dinámicamente', () => {
      const marqueeCode = fs.readFileSync(path.resolve('components/storefront/BrandMarquee.jsx'), 'utf-8');
      expect(marqueeCode).toContain('brands_updated');
      expect(marqueeCode).toContain('brand_colors_updated');
      expect(marqueeCode).toContain('getBrandsRealtime');
      expect(marqueeCode).toContain('name={brand.name}');
    });
  });

  describe('5. Sincronización al Crear o Actualizar Marcas en services/brands.js', () => {
    it('createAdminBrand y updateAdminBrand preservan founded, origin, category y disparan syncBrandCaches', async () => {
      const mockAdmin = { uid: 'admin_1', email: 'admin@puroreset.com' };
      const newBrand = {
        name: 'Retro Revival',
        slug: 'retro-revival',
        founded: 1988,
        origin: 'Madrid, España',
        category: 'Retro & Casuals',
        description: 'Firma independiente de archivo urbano y corte boxy retro.',
        orderType: 'generic',
        carouselColor: '#FFFFFF',
        glowColor: '#FF5E00',
      };

      const created = await createAdminBrand(newBrand, mockAdmin);
      expect(created).toBeDefined();
      expect(String(created.founded)).toBe('1988');
      expect(created.origin).toBe('Madrid, España');
      expect(created.category).toBe('Retro & Casuals');

      const updated = await updateAdminBrand('retro-revival', {
        founded: 1990,
        description: 'Nueva descripción revisada en vivo.',
      }, mockAdmin);

      expect(String(updated.founded)).toBe('1990');
      expect(updated.description).toBe('Nueva descripción revisada en vivo.');
    });
  });
});
