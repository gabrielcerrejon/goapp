/**
 * @file lib/images/brandImages.js
 * Catálogo único de imágenes oficiales de PURO RESET y escudo contra imágenes genéricas de stock.
 *
 * MOTIVO:
 * Las imágenes genéricas (Unsplash, Pexels, Picsum...) que venían como contenido por defecto
 * se estaban indexando en Google Imágenes asociadas al dominio de la tienda. Este módulo:
 *  1. Define las imágenes propias de la marca servidas desde la raíz pública con nombres
 *     descriptivos (SEO) para que Google Imágenes las indexe en su formato original.
 *  2. Detecta cualquier URL de stock genérico y la sustituye por una imagen oficial (lectura)
 *     o la elimina de listas de producto, de modo que nunca vuelva a renderizarse en la web.
 *
 * Los archivos de la raíz pública son copias byte a byte de los originales en /public/brand
 * y /public/uploads (no se han recomprimido ni convertido).
 */

export const BRAND_IMAGES = {
  logoSvg: {
    src: '/puro-reset-logo.svg',
    width: 392,
    height: 128,
    alt: 'Logotipo oficial de PURO RESET',
    title: 'Logotipo PURO RESET (SVG)',
    caption: 'Logotipo vectorial oficial de PURO RESET, tienda online de ropa y calzado de marca.',
  },
  logoPng: {
    src: '/puro-reset-logo.png',
    width: 800,
    height: 261,
    alt: 'Logotipo oficial de PURO RESET',
    title: 'Logotipo PURO RESET (PNG)',
    caption: 'Logotipo oficial de PURO RESET en formato PNG.',
  },
  panteraPng: {
    src: '/puro-reset-pantera.png',
    width: 921,
    height: 630,
    alt: 'Pantera, mascota oficial de PURO RESET, con una camiseta en la boca',
    title: 'Pantera mascota de PURO RESET (PNG)',
    caption: 'La pantera de PURO RESET, mascota oficial de la marca.',
  },
  panteraSvg: {
    src: '/puro-reset-pantera.svg',
    width: 1024,
    height: 1024,
    alt: 'Pantera, mascota oficial de PURO RESET',
    title: 'Pantera mascota de PURO RESET (SVG)',
    caption: 'Ilustración vectorial de la pantera de PURO RESET.',
  },
  panteraLogo: {
    src: '/puro-reset-pantera-logo.jpg',
    width: 1000,
    height: 1000,
    alt: 'Logotipo completo de PURO RESET by Noxa con la pantera',
    title: 'PURO RESET by Noxa — logotipo con pantera',
    caption: 'Emblema completo de PURO RESET by Noxa: la pantera con una camiseta y el logotipo.',
  },
  panteraAmigos: {
    src: '/puro-reset-pantera-y-amigos.webp',
    width: 1200,
    height: 1200,
    alt: 'La pantera de PURO RESET y sus amigos vestidos con ropa y zapatillas de marca',
    title: 'La pantera de PURO RESET y sus amigos',
    caption: 'La pantera de PURO RESET y sus amigos de los anuncios con prendas de ropa y calzado de marca.',
  },
  panteraCamiseta: {
    src: '/puro-reset-pantera-camiseta.jpg',
    width: 2000,
    height: 1536,
    alt: 'Pantera negra de PURO RESET junto a una camiseta naranja',
    title: 'Pantera de PURO RESET con camiseta naranja',
    caption: 'Pantera negra de PURO RESET junto a una prenda de ropa: camiseta naranja.',
  },
  noxaLogoSvg: {
    src: '/noxa-logo.svg',
    width: 447,
    height: 166,
    alt: 'Logotipo de NOXA, marca propia de PURO RESET',
    title: 'Logotipo NOXA (SVG)',
    caption: 'Logotipo de NOXA, la marca propia detrás de PURO RESET.',
  },
  noxaLogoPng: {
    src: '/noxa-logo.png',
    width: 447,
    height: 166,
    alt: 'Logotipo de NOXA, marca propia de PURO RESET',
    title: 'Logotipo NOXA (PNG)',
    caption: 'Logotipo de NOXA en formato PNG.',
  },
};

/** Imagen oficial por defecto para cualquier hueco visual que antes ocupaba una foto de stock. */
export const DEFAULT_BRAND_IMAGE = BRAND_IMAGES.panteraAmigos.src;

/** Lista ordenada para sitemaps / datos estructurados. */
export const INDEXABLE_BRAND_IMAGES = Object.values(BRAND_IMAGES);

const STOCK_IMAGE_PATTERNS = [
  /^(https?:)?\/\/([a-z0-9-]+\.)*unsplash\.com\//i,
  /^(https?:)?\/\/([a-z0-9-]+\.)*pexels\.com\//i,
  /^(https?:)?\/\/([a-z0-9-]+\.)*picsum\.photos\//i,
  /^(https?:)?\/\/([a-z0-9-]+\.)*loremflickr\.com\//i,
  /^(https?:)?\/\/([a-z0-9-]+\.)*placehold\.co\//i,
  /^(https?:)?\/\/([a-z0-9-]+\.)*placeholder\.com\//i,
  /^(https?:)?\/\/([a-z0-9-]+\.)*istockphoto\.com\//i,
  /^(https?:)?\/\/([a-z0-9-]+\.)*shutterstock\.com\//i,
];

/**
 * Indica si una URL apunta a un banco de imágenes genérico de stock.
 * @param {unknown} url
 * @returns {boolean}
 */
export function isGenericStockImage(url) {
  if (typeof url !== 'string') return false;
  const value = url.trim();
  if (!value) return false;
  // También cubre URLs proxificadas (p. ej. /_next/image?url=https%3A%2F%2Fimages.unsplash.com...)
  let decoded = value;
  try {
    decoded = decodeURIComponent(value);
  } catch {
    decoded = value;
  }
  if (STOCK_IMAGE_PATTERNS.some((re) => re.test(value))) return true;
  return /[?&]url=(https?:)?\/\/([a-z0-9-]+\.)*(unsplash\.com|pexels\.com|picsum\.photos)\//i.test(decoded);
}

/**
 * Devuelve la URL si es válida y no es de stock; en caso contrario devuelve el fallback.
 * @param {unknown} url
 * @param {string} [fallback]
 */
export function sanitizeImageUrl(url, fallback = DEFAULT_BRAND_IMAGE) {
  if (isGenericStockImage(url)) return fallback;
  return url;
}

/**
 * Elimina las URLs de stock de una lista de imágenes (p. ej. galería de producto).
 * @param {unknown} list
 * @returns {unknown}
 */
export function stripStockImagesFromList(list) {
  if (!Array.isArray(list)) return list;
  return list.filter((item) => {
    if (typeof item === 'string') return !isGenericStockImage(item);
    if (item && typeof item === 'object') {
      return !isGenericStockImage(item.url) && !isGenericStockImage(item.src);
    }
    return true;
  });
}

/**
 * Recorre en profundidad un objeto/array y reemplaza toda URL de stock por la imagen oficial.
 * Las claves `images` / `gallery` (listas de producto) se filtran en vez de reemplazarse.
 * No muta la entrada; devuelve la misma referencia si no hubo cambios.
 *
 * @template T
 * @param {T} value
 * @param {string} [fallback]
 * @returns {T}
 */
export function replaceStockImagesDeep(value, fallback = DEFAULT_BRAND_IMAGE) {
  const walk = (node, depth) => {
    if (depth > 40) return node;
    if (typeof node === 'string') {
      return isGenericStockImage(node) ? fallback : node;
    }
    if (Array.isArray(node)) {
      let changed = false;
      const next = node.map((item) => {
        const res = walk(item, depth + 1);
        if (res !== item) changed = true;
        return res;
      });
      return changed ? next : node;
    }
    if (node && typeof node === 'object') {
      // Respetar instancias especiales (Timestamp de Firestore, Date, etc.)
      const proto = Object.getPrototypeOf(node);
      if (proto !== Object.prototype && proto !== null) return node;
      let changed = false;
      const next = {};
      for (const [key, val] of Object.entries(node)) {
        let res;
        if ((key === 'images' || key === 'gallery') && Array.isArray(val)) {
          const filtered = stripStockImagesFromList(val);
          res = filtered.length !== val.length ? filtered : walk(val, depth + 1);
        } else {
          res = walk(val, depth + 1);
        }
        if (res !== val) changed = true;
        next[key] = res;
      }
      return changed ? next : node;
    }
    return node;
  };
  return walk(value, 0);
}

/**
 * Indica si un valor contiene alguna URL de stock en cualquier nivel.
 * @param {unknown} value
 */
export function containsStockImages(value) {
  return replaceStockImagesDeep(value, '__stock__') !== value;
}
