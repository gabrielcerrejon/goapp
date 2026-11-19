import { BRANDS, isProductOfBrand } from '@/data/brands';

/**
 * Normaliza cadenas para búsquedas insensibles a mayúsculas, minúsculas,
 * espacios y acentos/diacríticos.
 */
export function normalizeSearchText(text) {
  if (text === null || text === undefined) return '';
  return String(text)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/**
 * Extrae y unifica todas las marcas conocidas:
 * Las marcas oficiales (Nike, Adidas, Puma, Converse, Lacoste, Under Armour, NOXA, Calvin Klein Jeans, Guess Jeans, Tommy Hilfiger, Tommy Jeans, U.S. Polo Assn.)
 * más cualquier otra marca declarada en los productos de la tienda.
 */
export function extractAllKnownBrands(products = [], officialBrands = BRANDS) {
  const brandMap = new Map();

  // 1. Registrar marcas oficiales
  (officialBrands || []).forEach(b => {
    if (b && b.name) {
      const key = normalizeSearchText(b.name);
      brandMap.set(key, {
        id: b.id || b.slug,
        slug: b.slug || b.id,
        name: b.name,
        origin: b.origin || '',
        category: b.category || 'Marca',
        tags: Array.isArray(b.tags) ? b.tags : [],
        colors: b.colors || null,
        isOfficial: true,
      });
    }
  });

  // 2. Descubrir marcas personalizadas añadidas a productos en Firestore
  (products || []).forEach(p => {
    if (!p) return;
    const rawBrand = p.brand || p.brandId || p.characteristics?.marca || p.characteristics?.brand;
    if (rawBrand && typeof rawBrand === 'string' && rawBrand.trim()) {
      const norm = normalizeSearchText(rawBrand);
      if (!brandMap.has(norm)) {
        brandMap.set(norm, {
          id: norm.replace(/\s+/g, '-'),
          slug: norm.replace(/\s+/g, '-'),
          name: rawBrand.trim(),
          origin: '',
          category: 'Marca',
          tags: [],
          isOfficial: false,
        });
      }
    }
  });

  return Array.from(brandMap.values());
}

/**
 * Comprueba si un producto individual coincide con el término de búsqueda.
 * Busca coincidencias en:
 * - Nombre / Título
 * - SKU / ID
 * - Categoría / Colección
 * - Tags / Etiquetas
 * - Badge
 * - Descripción
 * - Marca asignada al producto
 * - Marcas que coincidan con la búsqueda (ej. si busca "ike", la marca "Nike" coincide,
 *   por lo que los productos de Nike coinciden automáticamente).
 */
export function isProductMatchingQuery(product, query, allKnownBrands = []) {
  if (!query || !query.trim()) return true;
  if (!product || product.active === false) return false;

  const normQ = normalizeSearchText(query);
  if (!normQ) return true;

  // 1. Coincidencia en nombre del producto
  if (normalizeSearchText(product.name).includes(normQ)) return true;

  // 2. Coincidencia en SKU o ID
  if (normalizeSearchText(product.sku).includes(normQ)) return true;
  if (normalizeSearchText(product.id).includes(normQ)) return true;

  // 3. Coincidencia en Categoría
  if (normalizeSearchText(product.category).includes(normQ)) return true;
  if (normalizeSearchText(product.categorySlug).includes(normQ)) return true;
  if (normalizeSearchText(product.categoryName).includes(normQ)) return true;

  // 4. Coincidencia en Tags
  if (Array.isArray(product.tags) && product.tags.some(t => normalizeSearchText(t).includes(normQ))) {
    return true;
  }

  // 5. Coincidencia en Badge destacado
  if (normalizeSearchText(product.badge).includes(normQ)) return true;

  // 6. Coincidencia en marca directa del producto
  const prodBrand = product.brand || product.brandId || product.characteristics?.marca || product.characteristics?.brand;
  if (prodBrand && normalizeSearchText(prodBrand).includes(normQ)) return true;

  // 7. Coincidencia en Descripción
  if (normalizeSearchText(product.description).includes(normQ)) return true;

  // 8. Coincidencia por afinidad de marca (ej. "ike" o "nike" -> marca Nike -> productos de Nike)
  const matchingBrands = allKnownBrands.filter(b => {
    if (normalizeSearchText(b.name).includes(normQ)) return true;
    if (normalizeSearchText(b.slug).includes(normQ)) return true;
    if (Array.isArray(b.tags) && b.tags.some(t => normalizeSearchText(t).includes(normQ))) return true;
    return false;
  });

  if (matchingBrands.some(brand => isProductOfBrand(product, brand))) {
    return true;
  }

  return false;
}

/**
 * Filtro compuesto para el catálogo general:
 * Aplica filtro de búsqueda por texto y/o filtro estricto de marca seleccionada.
 */
export function isProductMatchingCatalogSearch(product, query, selectedBrand, allKnownBrands = []) {
  if (!product || product.active === false) return false;

  // Si se ha seleccionado una marca específica (ej. al pulsar la sugerencia [Marca] Nike)
  if (selectedBrand) {
    if (!isProductOfBrand(product, selectedBrand)) {
      return false;
    }
  }

  // Si se ha introducido un término de búsqueda por texto
  if (query && query.trim()) {
    if (!isProductMatchingQuery(product, query, allKnownBrands)) {
      return false;
    }
  }

  return true;
}

/**
 * Genera sugerencias clasificadas en tiempo real mientras el usuario escribe:
 * - Marcas con etiqueta [Marca] (ej. "ike" -> "Nike")
 * - Categorías con etiqueta [Categoría] (ej. "cami" -> "Camisetas")
 * - Productos con etiqueta [Producto] (ej. "nike" -> "Nike Air Force 1")
 * - Recuento total de coincidencias en el catálogo
 */
export function getCatalogSuggestions({
  query = '',
  products = [],
  categories = [],
  allKnownBrands = [],
  maxProducts = 6,
  maxBrands = 4,
  maxCategories = 3,
}) {
  const normQ = normalizeSearchText(query);
  if (!normQ) {
    return {
      brands: [],
      categories: [],
      products: [],
      totalMatches: 0,
    };
  }

  // 1. Marcas coincidentes (ej: "ike" coincide con "Nike" [Marca])
  const matchedBrands = allKnownBrands
    .filter(b => {
      const matchName = normalizeSearchText(b.name).includes(normQ);
      const matchSlug = normalizeSearchText(b.slug).includes(normQ);
      const matchTags = Array.isArray(b.tags) && b.tags.some(t => normalizeSearchText(t).includes(normQ));
      return matchName || matchSlug || matchTags;
    })
    .map(brand => {
      const productCount = products.filter(p => isProductOfBrand(p, brand)).length;
      return {
        ...brand,
        type: 'brand',
        badge: 'Marca',
        productCount,
      };
    })
    .slice(0, maxBrands);

  // 2. Categorías coincidentes (ej: "cami" coincide con "Camisetas" [Categoría])
  const matchedCategories = categories
    .filter(c => {
      const matchName = normalizeSearchText(c.name).includes(normQ);
      const matchSlug = normalizeSearchText(c.slug).includes(normQ);
      return matchName || matchSlug;
    })
    .map(category => {
      const productCount = products.filter(p => {
        if (!p || p.active === false) return false;
        if (p.categoryId === category.id || p.category === category.id) return true;
        if (p.category && category.name && normalizeSearchText(p.category) === normalizeSearchText(category.name)) return true;
        if (p.category && category.slug && normalizeSearchText(p.category) === normalizeSearchText(category.slug)) return true;
        return false;
      }).length;
      return {
        ...category,
        type: 'category',
        badge: 'Categoría',
        productCount,
      };
    })
    .slice(0, maxCategories);

  // 3. Productos coincidentes en tiempo real con etiqueta [Producto]
  const matchingProductsAll = products.filter(p => isProductMatchingQuery(p, query, allKnownBrands));

  const matchedProducts = matchingProductsAll
    .slice(0, maxProducts)
    .map(p => ({
      id: p.id,
      slug: p.slug || p.id,
      name: p.name,
      price: p.price || 0,
      image: (Array.isArray(p.images) && p.images[0]) || p.image || '',
      badge: 'Producto',
      category: p.category || '',
      inStock: p.stock === undefined || p.stock > 0,
      stock: p.stock,
      sku: p.sku || '',
      type: 'product',
      brand: p.brand || p.brandId || '',
    }));

  return {
    brands: matchedBrands,
    categories: matchedCategories,
    products: matchedProducts,
    totalMatches: matchingProductsAll.length,
  };
}
