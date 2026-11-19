import { unstable_cache, revalidateTag, revalidatePath } from 'next/cache';

/**
 * Semantic Cache Tags for Next.js Data Cache (Vercel Shared Data Cache)
 */
export const CACHE_TAGS = {
  PRODUCTS: 'products',
  CATALOG: 'catalog',
  CATEGORIES: 'categories',
  BRANDS: 'brands',
  PROMOTIONS: 'promotions',
  HOMEPAGE: 'homepage',
  PAGES: 'pages',
  ORDERS: 'orders',
  STATS: 'stats',
  ADMIN_STATS: 'admin-stats',
  STORE_CONFIG: 'store_config',
  REVIEWS: 'reviews',
  USERS: 'users',
};

// Fallback in-memory map ONLY used when running outside Next.js IncrementalCache runtime (e.g. Vitest unit tests)
const fallbackCacheStore = new Map();
const tagVersionMap = new Map();

function getTagVersionSignature(tags = []) {
  return tags.map((t) => `${t}:${tagVersionMap.get(t) || 0}`).join('|');
}

/**
 * Wraps an async function in Next.js `unstable_cache` so results persist in Vercel's
 * distributed Data Cache across Serverless Function instances, and can be invalidated
 * instantaneously via `revalidateTag(...)`.
 *
 * Includes a transparent fallback when executed outside a Next.js request context (e.g., Vitest).
 */
export function withServerCache(fn, keyParts = [], options = {}) {
  const tags = Array.isArray(options.tags) ? options.tags : [];
  const revalidate = typeof options.revalidate === 'number' ? options.revalidate : 3600;
  const nextCachedFn = unstable_cache(fn, keyParts, { tags, revalidate });

  return async (...args) => {
    try {
      return await nextCachedFn(...args);
    } catch (err) {
      const msg = String(err?.message || '');
      if (
        msg.includes('incrementalCache') ||
        msg.includes('static generation store') ||
        msg.includes('Invariant')
      ) {
        const cacheKey = `${keyParts.join(':')}:${JSON.stringify(args)}:${getTagVersionSignature(tags)}`;
        const now = Date.now();
        const existing = fallbackCacheStore.get(cacheKey);
        if (existing && now - existing.timestamp < revalidate * 1000) {
          return existing.value;
        }
        const value = await fn(...args);
        fallbackCacheStore.set(cacheKey, { value, timestamp: now });
        return value;
      }
      throw err;
    }
  };
}

/**
 * Safely invalidates one or more semantic tags in Next.js Data Cache (`revalidateTag`)
 * and optionally paths (`revalidatePath`).
 */
export function invalidateCacheTags(tags = [], paths = []) {
  const rawList = Array.isArray(tags) ? tags : [tags];
  const expandedSet = new Set(rawList.filter(Boolean));
  if (expandedSet.has(CACHE_TAGS.STATS) || expandedSet.has(CACHE_TAGS.ADMIN_STATS)) {
    expandedSet.add(CACHE_TAGS.STATS);
    expandedSet.add(CACHE_TAGS.ADMIN_STATS);
  }
  for (const tag of expandedSet) {
    tagVersionMap.set(tag, (tagVersionMap.get(tag) || 0) + 1);
    try {
      revalidateTag(tag);
    } catch {
      // Safe no-op in non-Next test environments
    }
  }

  const pathList = Array.isArray(paths) ? paths : [paths];
  for (const p of pathList) {
    if (!p) continue;
    try {
      revalidatePath(p, 'layout');
    } catch {
      // Safe no-op in non-Next test environments
    }
  }
}


export function invalidateBrandsCache() {
  invalidateCacheTags(
    [CACHE_TAGS.BRANDS, CACHE_TAGS.HOMEPAGE],
    ['/', '/[locale]', '/marcas', '/[locale]/marcas', '/es-ES/marcas', '/en-US/marcas', '/fr-FR/marcas', '/api/brands']
  );
}

export function invalidateCatalogCache() {
  invalidateCacheTags(
    [CACHE_TAGS.CATALOG, CACHE_TAGS.HOMEPAGE],
    ['/', '/[locale]', '/categories', '/[locale]/categories', '/es-ES/categories', '/en-US/categories', '/fr-FR/categories', '/api/catalog']
  );
}

export function invalidateCategoriesCache() {
  invalidateCacheTags(
    [CACHE_TAGS.CATEGORIES, CACHE_TAGS.HOMEPAGE],
    ['/', '/[locale]', '/categories', '/[locale]/categories', '/es-ES/categories', '/en-US/categories', '/fr-FR/categories', '/api/categories']
  );
}

export function invalidateHomepageCache() {
  invalidateCacheTags(
    [CACHE_TAGS.HOMEPAGE, CACHE_TAGS.PAGES],
    ['/', '/[locale]', '/es-ES', '/en-US', '/fr-FR', '/api/homepage']
  );
}

export function invalidateProductsCache() {
  invalidateCacheTags([CACHE_TAGS.PRODUCTS, CACHE_TAGS.STATS, CACHE_TAGS.HOMEPAGE], ['/', '/categories']);
}

export function invalidateSettingsCache() {
  invalidateCacheTags([CACHE_TAGS.STORE_CONFIG, CACHE_TAGS.HOMEPAGE], ['/']);
}
