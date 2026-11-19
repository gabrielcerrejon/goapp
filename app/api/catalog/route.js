import { NextResponse } from 'next/server';
import { unstable_cache, revalidateTag } from 'next/cache';
import { adminDB } from '@/lib/firebase/admin';
import { DEFAULT_CATALOG_CONFIG } from '@/services/catalogSettings';
import { CACHE_TAGS, invalidateCacheTags } from '@/lib/cache/serverCache';

export const dynamic = 'force-dynamic';

function invalidateCatalogCache() {
  try {
    revalidateTag(CACHE_TAGS.CATALOG);
  } catch {}
  invalidateCacheTags([CACHE_TAGS.CATALOG]);
}

async function fetchCatalogConfigByMode(mode = 'published') {
  if (!adminDB) {
    return DEFAULT_CATALOG_CONFIG;
  }

  let raw = null;
  const pageDoc = await adminDB.collection('pages').doc('catalog').get();
  if (pageDoc.exists) {
    const data = pageDoc.data();
    raw = mode === 'draft' ? (data.draft || data) : (data.published || data.draft || data);
  } else {
    const settingsDoc = await adminDB.collection('settings').doc('catalog_config').get();
    if (settingsDoc.exists) {
      const data = settingsDoc.data();
      raw = mode === 'draft' ? (data.draft || data) : (data.published || data.draft || data);
    }
  }

  if (!raw) {
    return DEFAULT_CATALOG_CONFIG;
  }

  return {
    ...DEFAULT_CATALOG_CONFIG,
    ...raw,
    banner: { ...DEFAULT_CATALOG_CONFIG.banner, ...(raw.banner || {}) },
    layout: { ...DEFAULT_CATALOG_CONFIG.layout, ...(raw.layout || {}) },
    cards: { ...DEFAULT_CATALOG_CONFIG.cards, ...(raw.cards || {}) },
    categoryMarquee: { ...DEFAULT_CATALOG_CONFIG.categoryMarquee, ...(raw.categoryMarquee || {}) },
  };
}

const getCachedCatalogConfig = unstable_cache(
  async (mode) => fetchCatalogConfigByMode(mode),
  ['public-catalog-config-v4'],
  {
    tags: [CACHE_TAGS.CATALOG, CACHE_TAGS.PAGES],
    revalidate: 86400,
  }
);

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const mode = searchParams.get('mode') === 'draft' ? 'draft' : 'published';

    let config;
    if (mode === 'draft') {
      config = await fetchCatalogConfigByMode('draft');
    } else {
      try {
        config = await getCachedCatalogConfig('published');
      } catch {
        config = await fetchCatalogConfigByMode('published');
      }
    }

    return NextResponse.json(
      { config },
      {
        headers: {
          'Cache-Control':
            mode === 'draft'
              ? 'private, no-store'
              : 'public, max-age=0, s-maxage=0, must-revalidate',
        },
      }
    );
  } catch {
    return NextResponse.json({ config: DEFAULT_CATALOG_CONFIG });
  }
}
