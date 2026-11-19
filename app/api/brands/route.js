import { NextResponse } from 'next/server';
import { unstable_cache, revalidateTag } from 'next/cache';
import { adminDB } from '@/lib/firebase/admin';
import { DEFAULT_BRANDS } from '@/services/brands';
import { CACHE_TAGS, invalidateCacheTags } from '@/lib/cache/serverCache';

export const dynamic = 'force-dynamic';

function invalidateBrandsCache() {
  try {
    revalidateTag(CACHE_TAGS.BRANDS);
  } catch {}
  invalidateCacheTags([CACHE_TAGS.BRANDS]);
}

const PUBLIC_BRAND_FIELDS = [
  'name',
  'slug',
  'tagline',
  'description',
  'category',
  'origin',
  'founded',
  'tags',
  'logo',
  'logoCarrusel',
  'carouselColor',
  'glowColor',
  'colors',
  'heroImage',
  'accentColor',
  'order',
  'orderType',
  'isCustomOnly',
  'active',
  'featured',
  'updatedAt',
];

async function fetchPublicBrandsFromFirestore() {
  if (!adminDB) {
    return DEFAULT_BRANDS;
  }

  const colRef = adminDB.collection('brands');
  const projectedRef =
    typeof colRef.select === 'function' ? colRef.select(...PUBLIC_BRAND_FIELDS) : colRef;

  let snapshot;
  try {
    snapshot = await projectedRef.orderBy('order', 'asc').limit(50).get();
  } catch {
    snapshot = await projectedRef.limit(50).get();
  }

  if (snapshot.empty) {
    return DEFAULT_BRANDS;
  }

  const dbDocs = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
  const bySlug = new Map();
  DEFAULT_BRANDS.forEach((b) => bySlug.set(b.slug.toLowerCase(), { ...b }));
  dbDocs.forEach((doc) => {
    const key = (doc.slug || doc.id || '').toLowerCase();
    const base = bySlug.get(key) || {};
    bySlug.set(key, {
      ...base,
      ...doc,
      slug: doc.slug || base.slug || (doc.name ? doc.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') : doc.id),
      logoCarrusel: doc.logoCarrusel || doc.logo || base.logoCarrusel || '',
      carouselColor: doc.carouselColor || base.carouselColor || (key === 'noxa' ? '#FF5E00' : '#9ca3af'),
      glowColor: doc.glowColor || doc.colors?.accent || base.glowColor || '#FF5E00',
      orderType: doc.orderType === 'custom' ? 'custom' : 'generic',
      isCustomOnly: doc.orderType === 'custom',
    });
  });

  const brands = Array.from(bySlug.values());
  brands.sort((a, b) => (a.order ?? 99) - (b.order ?? 99));
  return brands;
}

const getCachedPublicBrands = unstable_cache(
  async () => fetchPublicBrandsFromFirestore(),
  ['public-brands-v5'],
  {
    tags: [CACHE_TAGS.BRANDS],
    revalidate: 86400,
  }
);

export async function GET() {
  try {
    let brands;
    try {
      brands = await getCachedPublicBrands();
    } catch {
      brands = await fetchPublicBrandsFromFirestore();
    }

    return NextResponse.json(
      { brands },
      {
        headers: {
          'Cache-Control': 'public, max-age=0, s-maxage=0, must-revalidate',
        },
      }
    );
  } catch (error) {
    console.warn('[GET /api/brands] Fallback a memoria local:', error.message);
    return NextResponse.json({ brands: DEFAULT_BRANDS });
  }
}
