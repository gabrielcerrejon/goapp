import { describe, it, expect } from 'vitest';
import { DEFAULT_PRODUCTS, getProductBySlug } from '@/services/products';
import { extractCategorizedSizes } from '@/lib/utils/sizeCategories';

describe('Recuperación de Tallas Reales de Productos desde Firebase', () => {
  it('DEFAULT_PRODUCTS y productos de catálogo preservan el array de options y sizes', () => {
    const clothingProduct = DEFAULT_PRODUCTS.find(p => p.id === 'prod-1');
    expect(clothingProduct).toBeDefined();
    expect(clothingProduct?.options).toBeDefined();
    expect(Array.isArray(clothingProduct?.options)).toBe(true);
    expect(clothingProduct?.options.length).toBeGreaterThan(1);

    const values = clothingProduct?.options.map(o => o.value);
    expect(values).toEqual(['XS', 'S', 'M', 'L', 'XL']);
  });

  it('extractCategorizedSizes extrae las tallas reales (XS, S, M, L, XL, 38-44) sin colapsar a Talla Única', () => {
    const extracted = extractCategorizedSizes(DEFAULT_PRODUCTS);
    expect(extracted.allSizes.length).toBeGreaterThan(1);
    expect(extracted.allMap.generico).toContain('S');
    expect(extracted.allMap.generico).toContain('M');
    expect(extracted.allMap.generico).toContain('L');

    // Comprobar que no son todos 'Talla única'
    const nonUnique = extracted.allSizes.filter(s => s !== 'Única' && s !== 'One Size' && s !== 'Talla única');
    expect(nonUnique.length).toBeGreaterThan(5);
  });

  it('getProductBySlug devuelve el producto preservando todas sus opciones de tallas individuales', async () => {
    const product = await getProductBySlug('abrigo-lana-premium');
    expect(product).toBeDefined();
    expect(product?.options).toBeDefined();
    expect(Array.isArray(product?.options)).toBe(true);
    expect(product?.options.length).toBe(5);
    expect(product?.options[0].value).toBe('XS');
    expect(product?.options[1].value).toBe('S');
  });
});
