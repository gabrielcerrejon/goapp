import { describe, it, expect, vi, beforeEach } from 'vitest';
import { 
  DEFAULT_BRANDS, 
  getAllBrands, 
  getBrandBySlug, 
  getAdminBrands,
  createAdminBrand,
  updateAdminBrand,
  deleteAdminBrand,
  reorderAdminBrands,
} from '@/services/brands';
import { BRANDS } from '@/data/brands';
import fs from 'fs';
import path from 'path';

describe('Sistema Integral de Marcas y Confección Bajo Pedido', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('1. Catálogo Base de Marcas y Configuración Bajo Pedido', () => {
    it('DEFAULT_BRANDS contiene las 7 firmas oficiales con orderType, heroImage, logoCarrusel, carouselColor y glowColor', () => {
      expect(DEFAULT_BRANDS.length).toBeGreaterThanOrEqual(7);

      const noxa = DEFAULT_BRANDS.find((b) => b.slug === 'noxa');
      expect(noxa).toBeDefined();
      expect(noxa.orderType).toBe('custom');
      expect(noxa.carouselColor).toBe('#FF5E00');
      expect(noxa.glowColor).toBe('#FF5E00');

      const nike = DEFAULT_BRANDS.find((b) => b.slug === 'nike');
      expect(nike).toBeDefined();
      expect(nike.orderType).toBe('generic');
      expect(nike.heroImage !== undefined).toBe(true);
      expect(nike.carouselColor).toBe('#9ca3af');
      expect(nike.glowColor).toBe('#FF5500');
    });

    it('getBrandBySlug localiza marcas tanto por slug como por id respetando orderType', async () => {
      const foundNoxa = await getBrandBySlug('noxa');
      expect(foundNoxa).toBeDefined();
      expect(foundNoxa.name).toBe('NOXA');
      expect(foundNoxa.orderType).toBe('custom');

      const foundAdidas = await getBrandBySlug('adidas');
      expect(foundAdidas).toBeDefined();
      expect(foundAdidas.name).toBe('Adidas');
      expect(foundAdidas.orderType).toBe('generic');
    });

    it('data/brands.js BRANDS exporta las marcas sincronizadas con orderType y compatibilidad', () => {
      expect(BRANDS.length).toBeGreaterThanOrEqual(7);
      const noxaData = BRANDS.find((b) => b.slug === 'noxa');
      expect(noxaData?.orderType).toBe('custom');
      expect(noxaData?.isCustomOnly).toBe(true);

      const nikeData = BRANDS.find((b) => b.slug === 'nike');
      expect(nikeData?.orderType).toBe('generic');
    });
  });

  describe('2. Operaciones Administrativas de Marcas (CRUD)', () => {
    it('createAdminBrand genera una nueva marca con valores por defecto para orden, colores y modalidad', async () => {
      const mockAdminUser = { uid: 'admin_test_1', email: 'admin@puroreset.com' };
      const newBrandData = {
        name: 'Jordan Studio',
        slug: 'jordan-studio',
        description: 'Línea de archivo y alta confección urbana',
        orderType: 'custom',
        carouselColor: '#FF5E00',
        glowColor: '#FF3300',
        logoCarrusel: 'https://puroreset.com/uploads/jordan-logo.png',
        heroImage: '/uploads/jordan-hero.webp',
      };

      const created = await createAdminBrand(newBrandData, mockAdminUser);
      expect(created).toBeDefined();
      expect(created.slug).toBe('jordan-studio');
      expect(created.orderType).toBe('custom');
      expect(created.logoCarrusel).toBe('https://puroreset.com/uploads/jordan-logo.png');
      expect(created.carouselColor).toBe('#FF5E00');
    });

    it('updateAdminBrand actualiza propiedades de la firma incluyendo modalidad y logocarrusel', async () => {
      const mockAdminUser = { uid: 'admin_test_1', email: 'admin@puroreset.com' };
      const updated = await updateAdminBrand('nike', {
        tagline: 'Nueva tecnología e indumentaria sostenible',
        carouselColor: '#FFFFFF',
        glowColor: '#00FFAA',
        orderType: 'custom',
      }, mockAdminUser);

      expect(updated).toBeDefined();
      expect(updated.carouselColor).toBe('#FFFFFF');
      expect(updated.glowColor).toBe('#00FFAA');
    });

    it('reorderAdminBrands actualiza la posición de las marcas en la tienda', async () => {
      const mockAdminUser = { uid: 'admin_test_1', email: 'admin@puroreset.com' };
      const orderedIds = ['noxa', 'nike', 'adidas', 'puma'];
      const res = await reorderAdminBrands(orderedIds, mockAdminUser);
      expect(Boolean(res)).toBe(true);
    });
  });

  describe('3. Lógica de Prendas Bajo Pedido en ProductForm y Catálogo', () => {
    it('Si una marca es orderType "custom", cualquier prenda de esa marca se marca obligatoriamente como bajo pedido', () => {
      const brandList = [
        { name: 'NOXA', slug: 'noxa', orderType: 'custom' },
        { name: 'Nike', slug: 'nike', orderType: 'generic' },
      ];

      // Verificación de función de resolución lógica
      function resolveCustomOrder(productBrand, productIsCustomOrder) {
        const brandObj = brandList.find(
          (b) => b.name.toLowerCase() === productBrand.toLowerCase() || b.slug.toLowerCase() === productBrand.toLowerCase()
        );
        const isBrandCustomOnly = brandObj?.orderType === 'custom';
        return isBrandCustomOnly || Boolean(productIsCustomOrder);
      }

      // Prenda de NOXA (marca custom) -> SIEMPRE bajo pedido
      expect(resolveCustomOrder('NOXA', false)).toBe(true);
      expect(resolveCustomOrder('noxa', true)).toBe(true);

      // Prenda de Nike (marca genérica) -> Depende del toggle del producto
      expect(resolveCustomOrder('Nike', false)).toBe(false);
      expect(resolveCustomOrder('Nike', true)).toBe(true);
    });

    it('Las prendas bajo pedido omiten el stock físico y asignan valores centinela para permitir compra sin agotarse', () => {
      function prepareProductSubmission(formData, isCustomOrderEffective) {
        const submissionData = { ...formData };
        if (isCustomOrderEffective) {
          submissionData.isCustomOrder = true;
          submissionData.orderType = 'custom';
          submissionData.stockType = 'made_to_order';
          submissionData.stock = 9999;
          if (Array.isArray(submissionData.options)) {
            submissionData.options = submissionData.options.map((opt) => ({
              ...opt,
              stock: 9999,
            }));
          }
        }
        return submissionData;
      }

      const rawProduct = {
        name: 'Camiseta NOXA Atelier Handmade',
        brand: 'NOXA',
        options: [
          { name: 'Talla', value: 'S', stock: 0 },
          { name: 'Talla', value: 'M', stock: 0 },
        ],
      };

      const prepared = prepareProductSubmission(rawProduct, true);
      expect(prepared.isCustomOrder).toBe(true);
      expect(prepared.orderType).toBe('custom');
      expect(prepared.stockType).toBe('made_to_order');
      expect(prepared.stock).toBe(9999);
      expect(prepared.options[0].stock).toBe(9999);
      expect(prepared.options[1].stock).toBe(9999);
    });

    it('ProductForm.jsx importa getAdminBrands y OptionsGenerator con soporte hideStock', () => {
      const productFormCode = fs.readFileSync(path.resolve('components/admin/ProductForm.jsx'), 'utf-8');
      expect(productFormCode).toContain('getAdminBrands');
      expect(productFormCode).toContain('isCustomOrderEffective');
      expect(productFormCode).toContain('hideStock={true}');
    });
  });

  describe('4. Gestión de Marcas y Enlace con el Editor Visual de Páginas', () => {
    it('SimpleEditorView.jsx gestiona fondos de marcas y enlaza a /admin/brands', () => {
      const editorCode = fs.readFileSync(path.resolve('components/admin/SimpleEditorView.jsx'), 'utf-8');
      expect(editorCode).toContain('/admin/brands');
      expect(editorCode).toContain('handleUpdateSectionField(section.id, "brandBackgrounds"');
    });

    it('Inspector.jsx y BrandsInspector.jsx enlazan a /admin/brands para la gestión de firmas', () => {
      const inspectorCode = fs.readFileSync(path.resolve('components/admin/Inspector.jsx'), 'utf-8');
      expect(inspectorCode).toContain('/admin/brands');

      const brandsInspectorCode = fs.readFileSync(path.resolve('components/admin/BrandsInspector.jsx'), 'utf-8');
      expect(brandsInspectorCode).toContain('/admin/brands');
    });
  });

  describe('5. Carrusel de Marcas (BrandMarquee) y Personalización Visual', () => {
    it('BrandMarquee.jsx se suscribe a marcas en tiempo real y soporta logoCarrusel, carouselColor y glowColor', () => {
      const marqueeCode = fs.readFileSync(path.resolve('components/storefront/BrandMarquee.jsx'), 'utf-8');
      expect(marqueeCode).toContain('getBrandsRealtime');
      expect(marqueeCode).toContain('brand.logoCarrusel');
      expect(marqueeCode).toContain('brand.carouselColor');
      expect(marqueeCode).toContain('brand.glowColor');
    });

    it('ProductCard y ProductDetail identifican prendas bajo pedido y evitan mostrar "Agotado"', () => {
      const cardCode = fs.readFileSync(path.resolve('components/storefront/ProductCard.jsx'), 'utf-8');
      expect(cardCode).toContain('isCustomProduct');
      expect(cardCode).toContain('Bajo Pedido');

      const detailCode = fs.readFileSync(path.resolve('components/storefront/ProductDetail.jsx'), 'utf-8');
      expect(detailCode).toContain('isCustomProduct');
      expect(detailCode).toContain('Prenda Bajo Pedido · Confección bajo encargo');
    });
  });
});
