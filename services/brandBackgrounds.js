import { BRANDS, getBrandBySlug } from '@/data/brands';

const STORAGE_KEY = 'puro_reset_brand_backgrounds';

/**
 * Retrieves the cached brand backgrounds from localStorage
 */
export function getCachedBrandBackgrounds() {
  if (typeof window !== 'undefined') {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === 'object') {
          return parsed;
        }
      }
    } catch (e) {
      console.warn('Error reading cached brand backgrounds:', e);
    }
  }
  return {};
}

/**
 * Saves brand backgrounds map into localStorage and dispatches a window event
 */
export function saveCachedBrandBackgrounds(backgrounds) {
  if (typeof window !== 'undefined' && backgrounds && typeof backgrounds === 'object') {
    try {
      const current = getCachedBrandBackgrounds();
      const merged = { ...current, ...backgrounds };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
      window.dispatchEvent(new CustomEvent('brand_backgrounds_updated', { detail: merged }));
      return merged;
    } catch (e) {
      console.warn('Error saving brand backgrounds:', e);
    }
  }
  return backgrounds;
}

/**
 * Gets effective hero / background image for a given brand slug
 */
export function getBrandHeroImage(slug, customOverrides = null) {
  if (!slug) return '';
  const brand = getBrandBySlug(slug);
  
  // 1. Direct explicit override passed
  if (customOverrides) {
    if (customOverrides[slug]) return customOverrides[slug];
    if (brand?.id && customOverrides[brand.id]) return customOverrides[brand.id];
  }

  // 2. Cached in localStorage / session
  const cached = getCachedBrandBackgrounds();
  if (cached) {
    if (cached[slug]) return cached[slug];
    if (brand?.id && cached[brand.id]) return cached[brand.id];
  }

  // 3. Fallback to default authentic brand heroImage
  return brand?.heroImage || '';
}

/**
 * Curated high-resolution sports and streetwear presets for quick replacement
 */
export const BRAND_PHOTO_PRESETS = [
  {
    label: 'La Pantera y Sus Amigos (Streetwear)',
    url: '/puro-reset-pantera-y-amigos.webp',
  },
  {
    label: 'Pantera y Ropa',
    url: '/puro-reset-pantera-camiseta.jpg',
  },
  {
    label: 'Logo Oficial Pantera',
    url: '/puro-reset-pantera-logo.jpg',
  },
  {
    label: 'Emblema Puro Reset',
    url: '/puro-reset-pantera.png',
  },
];
