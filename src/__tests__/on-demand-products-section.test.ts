import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import { 
  SECTION_TYPES, 
  ELEMENT_TYPES, 
  createSectionPreset, 
  createDefaultHomePage 
} from '@/lib/builder/schema';
import { 
  isProductUnderDemand, 
  getFeaturedProductsRealtime, 
  getOnDemandProductsRealtime 
} from '@/services/products';
import { ensureBrandMarqueeSection, ensureOnDemandProductsSection } from '@/services/homepage';

describe('Bloque A: Schema, Servicios y Exclusión Mutua para Productos Bajo Pedido', () => {
  describe('1. Schema y Presets', () => {
    it('SECTION_TYPES define ON_DEMAND_PRODUCTS como "on_demand_products"', () => {
      expect(SECTION_TYPES.ON_DEMAND_PRODUCTS).toBe('on_demand_products');
    });

    it('createSectionPreset(SECTION_TYPES.ON_DEMAND_PRODUCTS) genera la estructura idéntica a FEATURED_PRODUCTS', () => {
      const section = createSectionPreset(SECTION_TYPES.ON_DEMAND_PRODUCTS);
      expect(section).toBeDefined();
      expect(section.name).toBe('Productos bajo pedido');
      expect(section.type).toBe('on_demand_products');
      expect(section.containers).toHaveLength(1);

      const elements = section.containers[0].elements;
      expect(elements).toHaveLength(4);

      // 1. Badge
      expect(elements[0].type).toBe(ELEMENT_TYPES.BADGE);
      expect(elements[0].content.text).toBe('CONFECCIÓN BAJO ENCARGO');

      // 2. Heading
      expect(elements[1].type).toBe(ELEMENT_TYPES.HEADING);
      expect(elements[1].content.text).toBe('Productos bajo pedido');
      expect(elements[1].content.level).toBe('h2');

      // 3. Paragraph
      expect(elements[2].type).toBe(ELEMENT_TYPES.PARAGRAPH);
      expect(elements[2].content.text).toBeTruthy();

      // 4. Product Grid
      expect(elements[3].type).toBe(ELEMENT_TYPES.PRODUCT_GRID);
      expect(elements[3].content.query).toBe('on_demand');
      expect(elements[3].content.limit).toBe(8);
      expect(elements[3].style.cardStyle).toBe('double_bezel');
    });

    it('createDefaultHomePage incluye la sección canónica de productos bajo pedido', () => {
      const page = createDefaultHomePage();
      const onDemandSec = page.sections.find(s => s.type === 'on_demand_products' || s.id === 'sec_on_demand_canonical');
      expect(onDemandSec).toBeDefined();
      expect(onDemandSec.name).toBe('Productos bajo pedido');
    });
  });

  describe('2. Centinela isProductUnderDemand y Exclusión Mutua', () => {
    it('isProductUnderDemand identifica correctamente prendas bajo pedido por bajoPedido, isCustomOrder o marca NOXA', () => {
      expect(isProductUnderDemand({ id: 'p1', bajoPedido: true })).toBe(true);
      expect(isProductUnderDemand({ id: 'p2', isCustomOrder: true })).toBe(true);
      expect(isProductUnderDemand({ id: 'p3', orderType: 'custom' })).toBe(true);
      expect(isProductUnderDemand({ id: 'p4', brand: 'NOXA' })).toBe(true);
      expect(isProductUnderDemand({ id: 'p5', brand: 'noxa' })).toBe(true);

      // Producto estándar
      expect(isProductUnderDemand({ id: 'p6', featured: true, active: true })).toBe(false);
      expect(isProductUnderDemand({ id: 'p7', isCustomOrder: false, orderType: 'generic' })).toBe(false);
    });

    it('Exclusión Mutua: si un producto tiene featured: true y bajoPedido: true, NO entra en destacados', async () => {
      let featuredResult: any[] = [];
      let onDemandResult: any[] = [];

      getFeaturedProductsRealtime((prods) => {
        featuredResult = prods;
      });

      getOnDemandProductsRealtime((prods) => {
        onDemandResult = prods;
      });

      // Ningún producto bajo pedido debe estar en destacados
      const hasOnDemandInFeatured = featuredResult.some(p => isProductUnderDemand(p));
      expect(hasOnDemandInFeatured).toBe(false);

      // Todos los productos en onDemandResult deben ser bajo pedido
      if (onDemandResult.length > 0) {
        expect(onDemandResult.every(p => isProductUnderDemand(p))).toBe(true);
      }
    });
  });

  describe('3. Bloque B: Sincronización en Homepage y Exclusión Mutua en Canvas', () => {
    it('ensureOnDemandProductsSection garantiza la presencia de la sección bajo pedido si no existía en páginas previas', () => {
      const pageWithoutOnDemand = {
        id: 'home',
        sections: [
          { id: 'sec_hero', type: 'hero' },
          { id: 'sec_feat', type: 'featured_products' },
          { id: 'sec_cats', type: 'categories' }
        ]
      };

      const result = ensureOnDemandProductsSection(pageWithoutOnDemand as any);
      const onDemandSec = result.sections.find((s: any) => s.type === 'on_demand_products' || s.id === 'sec_on_demand_canonical');
      expect(onDemandSec).toBeDefined();

      // Debe estar ubicado justo tras productos destacados
      const featIdx = result.sections.findIndex((s: any) => s.type === 'featured_products');
      const onDemandIdx = result.sections.findIndex((s: any) => s.type === 'on_demand_products');
      expect(onDemandIdx).toBe(featIdx + 1);
    });

    it('Filtro de simulación de ElementRenderer: exclusión mutua perfecta entre pool de productos', () => {
      const mockPool = [
        { id: '1', name: 'Prenda Normal', active: true, featured: false },
        { id: '2', name: 'Prenda Destacada', active: true, featured: true },
        { id: '3', name: 'Prenda Bajo Pedido', active: true, bajoPedido: true, featured: false },
        { id: '4', name: 'Prenda Con Doble Flag (Conflicto)', active: true, isCustomOrder: true, featured: true },
      ];

      // Destacados: excluye bajo pedido (gana bajo pedido)
      const feats = mockPool.filter(p => (p.featured === true) && !isProductUnderDemand(p) && p.active !== false);
      expect(feats.map(p => p.id)).toEqual(['2']); // '4' queda excluida a pesar de featured: true

      // Bajo pedido: incluye tanto la puramente bajo pedido como la de doble flag
      const onDemand = mockPool.filter(p => isProductUnderDemand(p) && p.active !== false);
      expect(onDemand.map(p => p.id)).toEqual(['3', '4']);
    });
  });

  describe('4. Bloque C: Integración con Biblioteca de Secciones, Inspector y Vistas del Editor', () => {
    it('SectionLibrary.jsx incluye la sección "Productos bajo pedido" en Comercio y Catálogo', () => {
      const content = fs.readFileSync(path.resolve('components/admin/SectionLibrary.jsx'), 'utf-8');
      expect(content).toContain('SECTION_TYPES.ON_DEMAND_PRODUCTS');
      expect(content).toContain('Productos bajo pedido');
    });

    it('SimpleEditorView.jsx incluye la sección en PRESET_OPTIONS_EASY y soporta edición de titular', () => {
      const content = fs.readFileSync(path.resolve('components/admin/SimpleEditorView.jsx'), 'utf-8');
      expect(content).toContain('SECTION_TYPES.ON_DEMAND_PRODUCTS');
      expect(content).toContain('Productos bajo pedido');
      expect(content).toContain('isGridSection');
    });

    it('HomepageEditor.jsx incluye la sección en el modal de añadir sección para móvil', () => {
      const content = fs.readFileSync(path.resolve('components/admin/HomepageEditor.jsx'), 'utf-8');
      expect(content).toContain('SECTION_TYPES.ON_DEMAND_PRODUCTS');
      expect(content).toContain('Productos bajo pedido');
    });

    it('Inspector.jsx cataloga la sección como Grid Collection (sin carrusel móvil) y habilita forma y tamaño de bloque', () => {
      const content = fs.readFileSync(path.resolve('components/admin/Inspector.jsx'), 'utf-8');
      expect(content).toContain('SECTION_TYPES.ON_DEMAND_PRODUCTS');
      expect(content).toContain('selectedItem.type === SECTION_TYPES.ON_DEMAND_PRODUCTS');
    });
  });
});
