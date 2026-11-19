import { describe, it, expect } from 'vitest';
import {
  normalizeSearchText,
  extractAllKnownBrands,
  getCatalogSuggestions,
  isProductMatchingQuery,
  isProductMatchingCatalogSearch,
} from '@/lib/utils/catalogSearch';

describe('Buscador del Catálogo - Lógica de Coincidencias y Sugerencias en Tiempo Real', () => {
  const mockProducts = [
    {
      id: 'prod-1',
      name: 'Nike Air Force 1 07',
      slug: 'nike-air-force-1',
      category: 'Zapatillas',
      brand: 'Nike',
      price: 11999,
      active: true,
      stock: 5,
      tags: ['Streetwear', 'Air', 'Sneakers'],
    },
    {
      id: 'prod-2',
      name: 'Camiseta Básica Heavyweight',
      slug: 'camiseta-basica-heavyweight',
      category: 'Camisetas',
      brand: 'NOXA',
      price: 3499,
      active: true,
      stock: 12,
      tags: ['Algodón', 'Oversize'],
    },
    {
      id: 'prod-3',
      name: 'Sudadera con Capucha Club Fleece',
      slug: 'sudadera-club-fleece',
      category: 'Sudaderas',
      brand: 'Nike',
      price: 6499,
      active: true,
      stock: 3,
      tags: ['Fleece', 'Invierno'],
    },
    {
      id: 'prod-4',
      name: 'Adidas Forum Low Classic',
      slug: 'adidas-forum-low',
      category: 'Zapatillas',
      brand: 'Adidas',
      price: 9999,
      active: true,
      stock: 0,
      tags: ['Originals', 'Retro'],
    },
    {
      id: 'prod-5',
      name: 'Pantalón Cargo Vintage',
      slug: 'pantalon-cargo-vintage',
      category: 'Pantalones',
      brand: 'Puma',
      price: 5999,
      active: false, // Inactivo, no debe aparecer
      stock: 2,
    },
  ];

  const mockCategories = [
    { id: 'cat-1', name: 'Zapatillas', slug: 'zapatillas' },
    { id: 'cat-2', name: 'Camisetas', slug: 'camisetas' },
    { id: 'cat-3', name: 'Sudaderas', slug: 'sudaderas' },
    { id: 'cat-4', name: 'Pantalones', slug: 'pantalones' },
  ];

  const allKnownBrands = extractAllKnownBrands(mockProducts);

  it('normaliza correctamente acentos, mayúsculas y espacios', () => {
    expect(normalizeSearchText('  ZAPATILLAS  ')).toBe('zapatillas');
    expect(normalizeSearchText('Pantalón')).toBe('pantalon');
    expect(normalizeSearchText('Categoría')).toBe('categoria');
    expect(normalizeSearchText(null)).toBe('');
  });

  it('si pones "Nike", devuelve la marca Nike [Marca] y productos de Nike [Producto]', () => {
    const suggestions = getCatalogSuggestions({
      query: 'Nike',
      products: mockProducts,
      categories: mockCategories,
      allKnownBrands,
    });

    // 1. Marca Nike
    expect(suggestions.brands.some(b => b.name === 'Nike' && b.badge === 'Marca')).toBe(true);

    // 2. Productos coincidentes con etiqueta [Producto]
    const nikeProducts = suggestions.products.filter(p => p.badge === 'Producto');
    expect(nikeProducts.length).toBeGreaterThanOrEqual(2);
    expect(nikeProducts.some(p => p.name.includes('Air Force 1'))).toBe(true);
    expect(nikeProducts.some(p => p.name.includes('Club Fleece'))).toBe(true);
  });

  it('si pones "ike" (subcadena), detecta "Nike" como marca [Marca] y productos asociados [Producto]', () => {
    const suggestions = getCatalogSuggestions({
      query: 'ike',
      products: mockProducts,
      categories: mockCategories,
      allKnownBrands,
    });

    // Subcadena "ike" debe sugerir la marca Nike con la etiqueta [Marca]
    const matchedBrand = suggestions.brands.find(b => b.name.toLowerCase() === 'nike');
    expect(matchedBrand).toBeDefined();
    expect(matchedBrand?.badge).toBe('Marca');

    // También productos que contienen "ike"
    const productWithIke = suggestions.products.find(p => p.name.includes('Nike'));
    expect(productWithIke).toBeDefined();
    expect(productWithIke?.badge).toBe('Producto');
  });

  it('si pones "cami", sugiere la categoría "Camisetas" con etiqueta [Categoría]', () => {
    const suggestions = getCatalogSuggestions({
      query: 'cami',
      products: mockProducts,
      categories: mockCategories,
      allKnownBrands,
    });

    const catSuggestion = suggestions.categories.find(c => c.name === 'Camisetas');
    expect(catSuggestion).toBeDefined();
    expect(catSuggestion?.badge).toBe('Categoría');
  });

  it('filtra todos los resultados en el catálogo cuando se busca por marca o término', () => {
    // Al buscar "Nike", debe devolver todos los productos activos de Nike (2 productos)
    const activeNikeProducts = mockProducts.filter(p =>
      isProductMatchingCatalogSearch(p, 'Nike', null, allKnownBrands)
    );
    expect(activeNikeProducts).toHaveLength(2);
    expect(activeNikeProducts.map(p => p.id)).toEqual(['prod-1', 'prod-3']);

    // Al buscar "ike", debe encontrar también los productos vinculados a la marca Nike
    const ikeProducts = mockProducts.filter(p =>
      isProductMatchingCatalogSearch(p, 'ike', null, allKnownBrands)
    );
    expect(ikeProducts).toHaveLength(2);

    // Productos inactivos nunca deben ser devueltos
    const pumaProducts = mockProducts.filter(p =>
      isProductMatchingCatalogSearch(p, 'Puma', null, allKnownBrands)
    );
    expect(pumaProducts).toHaveLength(0); // prod-5 está active: false
  });

  it('aplica filtro estricto al hacer clic sobre una sugerencia de marca', () => {
    const brandNike = allKnownBrands.find(b => b.slug === 'nike');
    expect(brandNike).toBeDefined();

    const result = mockProducts.filter(p =>
      isProductMatchingCatalogSearch(p, '', brandNike, allKnownBrands)
    );
    expect(result.length).toBe(2);
    expect(result.every(p => p.brand === 'Nike')).toBe(true);
  });

  it('resuelve correctamente el color de fondo del catálogo según el tema claro u oscuro', async () => {
    const { getCatalogBackgroundColor } = await import('@/services/catalogSettings');

    // 1. Con ambos colores configurados
    const configWithBoth = {
      backgroundColorLight: '#F8F9FA',
      backgroundColorDark: '#0A1128',
    };
    expect(getCatalogBackgroundColor(configWithBoth, false)).toBe('#F8F9FA');
    expect(getCatalogBackgroundColor(configWithBoth, true)).toBe('#0A1128');

    // 2. Con color configurado en style
    const configWithStyle = {
      style: {
        backgroundColorLight: '#FFFFFF',
        backgroundColorDark: '#121826',
      },
    };
    expect(getCatalogBackgroundColor(configWithStyle, false)).toBe('#FFFFFF');
    expect(getCatalogBackgroundColor(configWithStyle, true)).toBe('#121826');

    // 3. Con configuración heredada (legacy backgroundColor)
    const legacyConfig = {
      backgroundColor: '#E5E7EB',
    };
    expect(getCatalogBackgroundColor(legacyConfig, false)).toBe('#E5E7EB');
    expect(getCatalogBackgroundColor(legacyConfig, true)).toBeUndefined();

    // 4. Sin configuración
    expect(getCatalogBackgroundColor(null, false)).toBeUndefined();
    expect(getCatalogBackgroundColor(null, true)).toBeUndefined();
  });
});
