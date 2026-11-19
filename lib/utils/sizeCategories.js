/**
 * Clasificación y filtrado inteligente de tallas por tipo en el catálogo.
 * Soporta grupos como: Genérico (Ropa), Zapatos (Calzado), Pantalones y Accesorios.
 */

export const SIZE_GROUP_CONFIG = {
  generico: {
    id: 'generico',
    label: 'Genérico (Ropa)',
    shortLabel: 'Genérico',
    order: ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL', '2XL', '3XL', 'Única', 'One Size', 'Talla única'],
  },
  zapatos: {
    id: 'zapatos',
    label: 'Zapatos (Calzado)',
    shortLabel: 'Zapatos',
    order: ['34', '35', '36', '37', '38', '39', '40', '41', '42', '43', '44', '45', '46', '47', '48'],
  },
  pantalones: {
    id: 'pantalones',
    label: 'Pantalones',
    shortLabel: 'Pantalones',
    order: ['34', '36', '38', '40', '42', '44', '46', '48', '50'],
  },
  otros: {
    id: 'otros',
    label: 'Otros / Accesorios',
    shortLabel: 'Otros',
    order: ['Única', 'One Size'],
  },
};

const LETTER_SIZE_REGEX = /^(xxs|xs|s|m|l|xl|xxl|xxxl|2xl|3xl|única|unica|one size|talla única)$/i;

/**
 * Determina el tipo predominante de talla de un producto según su categoría, nombre y opciones.
 */
export function getProductSizeType(product) {
  if (!product) return 'generico';
  const cat = (product.category || product.categoryName || '').toLowerCase();
  const name = (product.name || '').toLowerCase();

  // 1. Zapatos / Calzado
  if (
    cat.includes('calzado') ||
    cat.includes('zapato') ||
    /zapato|zapatilla|bota|botin|botín|sandalia|calzado|sneaker|mocas[ií]n|tacon|tacón/i.test(name)
  ) {
    return 'zapatos';
  }

  // 2. Pantalones
  if (
    cat.includes('pantalon') ||
    cat.includes('pantalón') ||
    /pantalon|pantalón|vaquero|jean|chino|bermuda|short|legging/i.test(name)
  ) {
    return 'pantalones';
  }

  // 3. Accesorios
  if (
    cat.includes('accesorio') ||
    /bolso|gorro|gafa|cinturon|cinturón|bufanda|cartera|joyer[ií]a|reloj|mochila/i.test(name)
  ) {
    return 'otros';
  }

  // 4. Genérico por defecto (Prendas de vestir, tops, chaquetas, vestidos, etc.)
  return 'generico';
}

/**
 * Extrae y clasifica todas las tallas reales existentes en los productos.
 */
export function extractCategorizedSizes(products = []) {
  const sets = {
    generico: new Set(),
    zapatos: new Set(),
    pantalones: new Set(),
    otros: new Set(),
  };

  const allSet = new Set();

  products.forEach((p) => {
    const defaultType = getProductSizeType(p);

    const collectSize = (rawVal, specificType) => {
      const val = String(rawVal || '').trim();
      if (!val) return;
      allSet.add(val);

      const isLetter = LETTER_SIZE_REGEX.test(val);
      if (isLetter) {
        sets.generico.add(val);
        return;
      }

      const target = specificType || defaultType;
      if (sets[target]) {
        sets[target].add(val);
      } else {
        sets.generico.add(val);
      }
    };

    // 1. Tallas desglosadas en p.sizes
    if (Array.isArray(p.sizes)) {
      p.sizes.forEach((s) => collectSize(s));
    }

    // 2. Tallas desglosadas en p.options
    if (Array.isArray(p.options)) {
      p.options.forEach((opt) => {
        const optName = (opt.name || '').toLowerCase();
        if (
          optName.includes('talla') ||
          optName.includes('size') ||
          optName.includes('zapato') ||
          optName.includes('pantalon') ||
          optName.includes('pantalón')
        ) {
          let specType = null;
          if (optName.includes('zapato') || optName.includes('calzado')) specType = 'zapatos';
          else if (optName.includes('pantalon') || optName.includes('pantalón')) specType = 'pantalones';
          else if (optName.includes('genérico') || optName.includes('generico')) specType = 'generico';

          collectSize(opt.value, specType);
        }
      });
    }
  });

  const sortBySizeList = (set, preferredOrder) => {
    return Array.from(set).sort((a, b) => {
      const idxA = preferredOrder.indexOf(a);
      const idxB = preferredOrder.indexOf(b);
      if (idxA !== -1 && idxB !== -1) return idxA - idxB;
      if (idxA !== -1) return -1;
      if (idxB !== -1) return 1;
      const numA = parseFloat(a);
      const numB = parseFloat(b);
      if (!isNaN(numA) && !isNaN(numB)) return numA - numB;
      return a.localeCompare(b);
    });
  };

  const genericoSizes = sortBySizeList(sets.generico, SIZE_GROUP_CONFIG.generico.order);
  const zapatosSizes = sortBySizeList(sets.zapatos, SIZE_GROUP_CONFIG.zapatos.order);
  const pantalonesSizes = sortBySizeList(sets.pantalones, SIZE_GROUP_CONFIG.pantalones.order);
  const otrosSizes = sortBySizeList(sets.otros, SIZE_GROUP_CONFIG.otros.order);

  const groups = [];
  if (genericoSizes.length > 0) {
    groups.push({
      id: 'generico',
      label: SIZE_GROUP_CONFIG.generico.label,
      shortLabel: SIZE_GROUP_CONFIG.generico.shortLabel,
      sizes: genericoSizes,
    });
  }
  if (zapatosSizes.length > 0) {
    groups.push({
      id: 'zapatos',
      label: SIZE_GROUP_CONFIG.zapatos.label,
      shortLabel: SIZE_GROUP_CONFIG.zapatos.shortLabel,
      sizes: zapatosSizes,
    });
  }
  if (pantalonesSizes.length > 0) {
    groups.push({
      id: 'pantalones',
      label: SIZE_GROUP_CONFIG.pantalones.label,
      shortLabel: SIZE_GROUP_CONFIG.pantalones.shortLabel,
      sizes: pantalonesSizes,
    });
  }
  if (otrosSizes.length > 0) {
    groups.push({
      id: 'otros',
      label: SIZE_GROUP_CONFIG.otros.label,
      shortLabel: SIZE_GROUP_CONFIG.otros.shortLabel,
      sizes: otrosSizes,
    });
  }

  // Ordenar lista general de todas las tallas
  const orderAll = [
    ...SIZE_GROUP_CONFIG.generico.order,
    ...SIZE_GROUP_CONFIG.zapatos.order,
    ...SIZE_GROUP_CONFIG.pantalones.order,
  ];
  const allSortedSizes = sortBySizeList(allSet, orderAll);

  return {
    groups,
    allMap: {
      generico: genericoSizes,
      zapatos: zapatosSizes,
      pantalones: pantalonesSizes,
      otros: otrosSizes,
    },
    allSizes: allSortedSizes,
  };
}

/**
 * Comprueba si un producto tiene alguna de las tallas seleccionadas.
 * selectedSizes puede contener claves con ámbito 'grupo:talla' (ej. 'zapatos:40') o tallas simples '40'.
 */
export function isProductMatchingSizes(product, selectedSizes = []) {
  if (!selectedSizes || selectedSizes.length === 0) return true;

  const productType = getProductSizeType(product);
  const productSizes = new Set();

  if (Array.isArray(product.sizes)) {
    product.sizes.forEach((s) => productSizes.add(String(s).trim()));
  }

  if (Array.isArray(product.options)) {
    product.options.forEach((opt) => {
      const optName = (opt.name || '').toLowerCase();
      if (
        (optName.includes('talla') ||
          optName.includes('size') ||
          optName.includes('zapato') ||
          optName.includes('pantalon') ||
          optName.includes('pantalón')) &&
        (opt.stock > 0 || opt.stock === undefined)
      ) {
        if (opt.value) productSizes.add(String(opt.value).trim());
      }
    });
  }

  return selectedSizes.some((item) => {
    const colonIdx = item.indexOf(':');
    if (colonIdx === -1) {
      return productSizes.has(item);
    }
    const group = item.slice(0, colonIdx);
    const sizeVal = item.slice(colonIdx + 1);

    if (!productSizes.has(sizeVal)) return false;
    if (group === 'all') return true;

    // Comprobar coincidencia de tipo:
    // Las letras siempre son compatibles con generico
    if (group === 'generico' && LETTER_SIZE_REGEX.test(sizeVal)) return true;
    return productType === group;
  });
}
