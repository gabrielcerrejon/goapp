/**
 * Normaliza y convierte un texto arbitrario en un slug URL-friendly.
 * Limpia acentos y caracteres especiales diacríticos.
 */
export function slugify(text) {
  if (!text) return '';
  return text
    .toString()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // Elimina tildes y diacríticos
    .toLowerCase()
    .trim()
    .replace(/[\s_/\\]+/g, '-')     // Convierte espacios, guiones bajos y barras en guiones
    .replace(/[^a-z0-9-]/g, '')      // Elimina cualquier otro carácter no alfanumérico ni guion
    .replace(/-+/g, '-')            // Colapsa guiones múltiples consecutivos
    .replace(/^-+|-+$/g, '');       // Elimina guiones al principio y al final
}

export function escapeRegex(string) {
  return String(string || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Resuelve un slug único para un producto evitando colisiones en el catálogo.
 * Si el usuario no introduce un candidateSlug personalizado, el slug por defecto
 * es automáticamente el SKU del producto.
 * Si el slug ("zapatillas-adidas" o "prod-a1b2") ya existe en otro producto,
 * calcula automáticamente "slug-n", donde n es el número de veces que se repite.
 *
 * @param {Object} params
 * @param {string} [params.candidateSlug] - Slug propuesto o escrito manualmente (opcional)
 * @param {string} [params.sku] - SKU del producto (utilizado como slug por defecto si candidateSlug no se especifica)
 * @param {string} [params.productName] - Nombre del producto como fallback secundario
 * @param {Array<Object|string>|Set<string>} [params.existingProducts] - Lista de productos o slugs existentes
 * @param {string|number} [params.currentProductId] - ID del producto actual si es una edición
 * @returns {string} Slug garantizado único
 */
export function resolveUniqueProductSlug({
  candidateSlug,
  productName,
  sku,
  existingProducts = [],
  currentProductId = null,
} = {}) {
  const trimmedCandidate = String(candidateSlug || '').trim();
  const trimmedSku = String(sku || '').trim();
  const trimmedName = String(productName || '').trim();

  const rawCandidate = trimmedCandidate || trimmedSku || trimmedName || 'producto';
  let baseSlug = slugify(rawCandidate);
  if (!baseSlug) baseSlug = 'producto';

  // Extraer y normalizar los slugs ocupados por otros productos
  const otherSlugs = [];
  const currentIdStr = currentProductId != null ? String(currentProductId) : null;

  if (Array.isArray(existingProducts)) {
    for (const item of existingProducts) {
      if (!item) continue;
      if (typeof item === 'string') {
        const s = slugify(item);
        if (s) otherSlugs.push(s);
      } else if (typeof item === 'object') {
        const itemId = item.id || item._id;
        if (currentIdStr && itemId && String(itemId) === currentIdStr) {
          continue; // Excluir el propio producto en caso de edición
        }
        const s = slugify(item.slug || (item.data && item.data.slug) || '');
        if (s) otherSlugs.push(s);
      }
    }
  } else if (existingProducts instanceof Set) {
    for (const item of existingProducts) {
      const s = slugify(item);
      if (s) otherSlugs.push(s);
    }
  }

  const occupiedSet = new Set(otherSlugs);

  // Si no está ocupado por ningún otro producto, es seguro usarlo directamente
  if (!occupiedSet.has(baseSlug)) {
    return baseSlug;
  }

  // Colisión detectada: determinar la raíz de la familia del slug
  let rootBase = baseSlug;
  const matchSuffix = baseSlug.match(/^(.*?)-(\d+)$/);
  if (matchSuffix && matchSuffix[1]) {
    const candidateRoot = matchSuffix[1];
    // Si la raíz sin sufijo está ocupada o existe en la familia, tomar candidateRoot como raíz
    if (occupiedSet.has(candidateRoot)) {
      rootBase = candidateRoot;
    }
  }

  // Buscar todos los slugs que pertenezcan a esta familia (rootBase o rootBase-X)
  const familyRegex = new RegExp(`^${escapeRegex(rootBase)}(?:-(\\d+))?$`, 'i');
  const familyMatches = otherSlugs.filter((s) => familyRegex.test(s));

  // n es el número de repeticiones contando la actual:
  // Si ya existe 1 ("zapatillas-adidas"), contando esta vez es 2 ("zapatillas-adidas-2").
  // Si ya existen 2 ("zapatillas-adidas", "zapatillas-adidas-2"), contando esta vez es 3 ("zapatillas-adidas-3").
  let n = Math.max(2, familyMatches.length + 1);

  // Evitar saltos de colisión si existiesen huecos no consecutivos
  while (occupiedSet.has(`${rootBase}-${n}`)) {
    n++;
  }

  return `${rootBase}-${n}`;
}
