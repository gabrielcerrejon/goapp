import { NextResponse } from 'next/server';
import { unstable_cache, revalidateTag } from 'next/cache';
import { adminDB } from '@/lib/firebase/admin';
import { DEFAULT_CATEGORIES } from '@/services/categories';
import { CACHE_TAGS, invalidateCacheTags } from '@/lib/cache/serverCache';

export const revalidate = 3600;

function invalidateCategoriesCache() {
  try {
    revalidateTag(CACHE_TAGS.CATEGORIES);
  } catch {}
  invalidateCacheTags([CACHE_TAGS.CATEGORIES]);
}

const PUBLIC_CATEGORY_FIELDS = [
  'name',
  'slug',
  'description',
  'image',
  'imageUrl',
  'icon',
  'order',
  'active',
  'featured',
  'parentId',
  'metadata',
  'updatedAt',
];

async function fetchPublicCategoriesFromFirestore() {
  if (!adminDB) {
    return DEFAULT_CATEGORIES;
  }

  const colRef = adminDB.collection('categories');
  const projectedRef =
    typeof colRef.select === 'function' ? colRef.select(...PUBLIC_CATEGORY_FIELDS) : colRef;

  let snapshot;
  try {
    snapshot = await projectedRef.orderBy('order', 'asc').limit(50).get();
  } catch {
    snapshot = await projectedRef.limit(50).get();
  }

  if (snapshot.empty) {
    return DEFAULT_CATEGORIES;
  }

  const categories = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
  categories.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  return categories.length > 0 ? categories : DEFAULT_CATEGORIES;
}

const getCachedPublicCategories = unstable_cache(
  async () => fetchPublicCategoriesFromFirestore(),
  ['public-categories-v4'],
  {
    tags: [CACHE_TAGS.CATEGORIES],
    revalidate: 86400,
  }
);

export async function GET() {
  try {
    let categories;
    try {
      categories = await getCachedPublicCategories();
    } catch {
      categories = await fetchPublicCategoriesFromFirestore();
    }

    return NextResponse.json(
      { categories },
      {
        headers: {
          'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400',
        },
      }
    );
  } catch (error) {
    console.warn('[GET /api/categories] Fallback a memoria local:', error.message);
    return NextResponse.json({ categories: DEFAULT_CATEGORIES });
  }
}
