import { describe, it, expect } from 'vitest';
import { slugify, resolveUniqueProductSlug } from '@/lib/utils/slugify';

describe('Product Slug Collision & Uniqueness System', () => {
  describe('slugify baseline and normalization', () => {
    it('normalizes spanish accents and diacritics', () => {
      expect(slugify('Zapatillas Cómodas')).toBe('zapatillas-comodas');
      expect(slugify('Camisa de Algodón y Lino')).toBe('camisa-de-algodon-y-lino');
      expect(slugify('Niño / Niña')).toBe('nino-nina');
      expect(slugify('Chaqueta Térmica Impermeable')).toBe('chaqueta-termica-impermeable');
    });

    it('trims hyphens and collapses spaces, slashes and underscores', () => {
      expect(slugify('   --- Sudadera  Oversize  ---  ')).toBe('sudadera-oversize');
      expect(slugify('botas___cuero///negras')).toBe('botas-cuero-negras');
    });
  });

  describe('SKU as automatic default slug', () => {
    it('uses the product SKU when candidateSlug is not provided', () => {
      const result = resolveUniqueProductSlug({
        sku: 'PROD-A1B2',
        productName: 'Camiseta de Prueba',
        existingProducts: [],
      });
      expect(result).toBe('prod-a1b2');
    });

    it('uses the product SKU when candidateSlug is an empty string', () => {
      const result = resolveUniqueProductSlug({
        candidateSlug: '   ',
        sku: 'PAN-004',
        productName: 'Pantalón Chino',
        existingProducts: [],
      });
      expect(result).toBe('pan-004');
    });

    it('prefers custom candidateSlug when explicitly filled by the user', () => {
      const result = resolveUniqueProductSlug({
        candidateSlug: 'mi-pantalon-favorito',
        sku: 'PAN-004',
        productName: 'Pantalón Chino',
        existingProducts: [],
      });
      expect(result).toBe('mi-pantalon-favorito');
    });

    it('resolves collision if SKU-based slug already exists in another product', () => {
      const existing = [
        { id: '1', slug: 'prod-a1b2' },
      ];
      const result = resolveUniqueProductSlug({
        candidateSlug: '',
        sku: 'PROD-A1B2',
        existingProducts: existing,
      });
      expect(result).toBe('prod-a1b2-2');
    });
  });

  describe('resolveUniqueProductSlug collision prevention', () => {
    it('returns base slug if no collision exists', () => {
      const existing = [
        { id: '1', slug: 'camiseta-negra' },
        { id: '2', slug: 'pantalon-vaquero' },
      ];
      const result = resolveUniqueProductSlug({
        productName: 'Zapatillas Adidas',
        existingProducts: existing,
      });
      expect(result).toBe('zapatillas-adidas');
    });

    it('assigns base-2 when a single collision occurs (1st duplicate, 2nd time counting this one)', () => {
      const existing = [
        { id: '1', slug: 'zapatillas-adidas' },
      ];
      const result = resolveUniqueProductSlug({
        productName: 'Zapatillas Adidas',
        existingProducts: existing,
      });
      expect(result).toBe('zapatillas-adidas-2');
    });

    it('assigns base-3 when two identical items exist (2nd duplicate, 3rd time counting this one)', () => {
      const existing = [
        { id: '1', slug: 'zapatillas-adidas' },
        { id: '2', slug: 'zapatillas-adidas-2' },
      ];
      const result = resolveUniqueProductSlug({
        productName: 'Zapatillas Adidas',
        existingProducts: existing,
      });
      expect(result).toBe('zapatillas-adidas-3');
    });

    it('assigns base-4 when three items exist (3rd duplicate, 4th time counting this one)', () => {
      const existing = [
        { id: '1', slug: 'zapatillas-adidas' },
        { id: '2', slug: 'zapatillas-adidas-2' },
        { id: '3', slug: 'zapatillas-adidas-3' },
      ];
      const result = resolveUniqueProductSlug({
        productName: 'Zapatillas Adidas',
        existingProducts: existing,
      });
      expect(result).toBe('zapatillas-adidas-4');
    });

    it('resolves collision if candidateSlug was manually typed matching an existing slug', () => {
      const existing = [
        { id: '1', slug: 'zapatillas-adidas' },
      ];
      const result = resolveUniqueProductSlug({
        candidateSlug: 'zapatillas-adidas',
        productName: 'Zapatillas Adidas Edición Limitada',
        existingProducts: existing,
      });
      expect(result).toBe('zapatillas-adidas-2');
    });

    it('preserves slug when editing an existing product (excluding currentProductId)', () => {
      const existing = [
        { id: 'prod-1', slug: 'zapatillas-adidas' },
        { id: 'prod-2', slug: 'zapatillas-adidas-2' },
      ];
      // Editing prod-2 with its current slug
      const result = resolveUniqueProductSlug({
        candidateSlug: 'zapatillas-adidas-2',
        productName: 'Zapatillas Adidas (Editado)',
        existingProducts: existing,
        currentProductId: 'prod-2',
      });
      expect(result).toBe('zapatillas-adidas-2');
    });

    it('resolves if editing a product but colliding with a different product', () => {
      const existing = [
        { id: 'prod-1', slug: 'zapatillas-adidas' },
        { id: 'prod-2', slug: 'zapatillas-adidas-2' },
      ];
      // prod-2 tries to claim prod-1's slug
      const result = resolveUniqueProductSlug({
        candidateSlug: 'zapatillas-adidas',
        productName: 'Zapatillas Adidas',
        existingProducts: existing,
        currentProductId: 'prod-2',
      });
      // prod-2 cannot take prod-1's slug, so it gets next available
      expect(result).toBe('zapatillas-adidas-2');
    });

    it('handles product names containing numbers gracefully without stripping them', () => {
      const existing = [
        { id: '1', slug: 'air-jordan-1' },
      ];
      const result = resolveUniqueProductSlug({
        productName: 'Air Jordan 1',
        existingProducts: existing,
      });
      expect(result).toBe('air-jordan-1-2');

      const nextResult = resolveUniqueProductSlug({
        productName: 'Air Jordan 1',
        existingProducts: [
          { id: '1', slug: 'air-jordan-1' },
          { id: '2', slug: 'air-jordan-1-2' },
        ],
      });
      expect(nextResult).toBe('air-jordan-1-3');
    });

    it('handles accented product names with collisions', () => {
      const existing = [
        { id: '1', slug: 'zapatillas-comodas' },
      ];
      const result = resolveUniqueProductSlug({
        productName: 'Zapatillas Cómodas',
        existingProducts: existing,
      });
      expect(result).toBe('zapatillas-comodas-2');
    });

    it('guarantees collision avoidance when existing numbering has non-consecutive gaps', () => {
      const existing = [
        { id: '1', slug: 'zapatillas-adidas' },
        { id: '2', slug: 'zapatillas-adidas-2' },
        { id: '3', slug: 'zapatillas-adidas-4' }, // gap: 3 was skipped or deleted
      ];
      const result = resolveUniqueProductSlug({
        productName: 'Zapatillas Adidas',
        existingProducts: existing,
      });
      // 3 items exist in family, next candidate is 3+1=4, but 4 is occupied, so it advances to 5
      expect(result).toBe('zapatillas-adidas-5');
    });

    it('handles array of string slugs or Set of strings', () => {
      const existingSet = new Set(['sudadera-gris', 'sudadera-gris-2']);
      const result = resolveUniqueProductSlug({
        productName: 'Sudadera Gris',
        existingProducts: existingSet,
      });
      expect(result).toBe('sudadera-gris-3');

      const stringArray = ['polo-clasico'];
      const arrayResult = resolveUniqueProductSlug({
        productName: 'Polo Clásico',
        existingProducts: stringArray,
      });
      expect(arrayResult).toBe('polo-clasico-2');
    });

    it('handles empty inputs with fallback to producto', () => {
      const result = resolveUniqueProductSlug({
        candidateSlug: '',
        productName: '',
        sku: '',
        existingProducts: [],
      });
      expect(result).toBe('producto');

      const collisionResult = resolveUniqueProductSlug({
        candidateSlug: '',
        productName: '',
        sku: '',
        existingProducts: [{ id: '1', slug: 'producto' }],
      });
      expect(collisionResult).toBe('producto-2');
    });
  });
});
