import { NextResponse } from 'next/server';
import { unstable_cache, revalidateTag } from 'next/cache';
import { adminDB } from '@/lib/firebase/admin';
import { DEFAULT_PRODUCTS } from '@/services/products';
import { CACHE_TAGS, invalidateCacheTags } from '@/lib/cache/serverCache';

export const dynamic = 'force-dynamic';

function invalidateProductsCache() {
  try {
    revalidateTag(CACHE_TAGS.PRODUCTS);
  } catch {}
  invalidateCacheTags([CACHE_TAGS.PRODUCTS]);
}

const PUBLIC_PRODUCT_FIELDS = [
  'name',
  'title',
  'slug',
  'description',
  'price',
  'originalPrice',
  'discount',
  'stock',
  'category',
  'categoryId',
  'brand',
  'brandId',
  'image',
  'images',
  'sizes',
  'options',
  'colors',
  'variants',
  'featured',
  'isFeatured',
  'active',
  'badge',
  'sku',
  'weight',
  'rating',
  'reviewCount',
  'reviewsCount',
  'tags',
  'metadata',
  'bajoPedido',
  'isCustomOrder',
  'orderType',
  'demandNote',
  'estimatedDays',
  'createdAt',
  'updatedAt',
];

const NEXT_CACHE_SAFE_BYTES = 1_850_000; // < 2 MB Next.js unstable_cache limit

function ensureUnderNextCacheLimit(products) {
  try {
    const serialized = JSON.stringify(products);
    if (serialized.length <= NEXT_CACHE_SAFE_BYTES) {
      return products;
    }
    // Si existen imágenes Base64 heredadas que acerquen el payload a 2 MB,
    // conservar solo la imagen principal en el listado general para no romper unstable_cache
    return products.map((p) => {
      if (!Array.isArray(p.images) || p.images.length <= 1) return p;
      const hasBase64 = p.images.some((img) => typeof img === 'string' && img.startsWith('data:image/'));
      if (!hasBase64) return p;
      return {
        ...p,
        images: [p.images[0]],
      };
    });
  } catch {
    return products;
  }
}

async function fetchPublicProductsFromFirestore() {
  if (!adminDB) {
    return DEFAULT_PRODUCTS.filter((p) => p.active !== false);
  }

  const colRef = adminDB.collection('products');

  let snapshot;
  try {
    snapshot = await colRef.orderBy('createdAt', 'desc').limit(100).get();
  } catch {
    snapshot = await colRef.limit(100).get();
  }

  if (snapshot.empty) {
    return [];
  }

  const products = snapshot.docs
    .map((doc) => {
      const d = doc.data();
      const createdAtMs = d.createdAt?.toMillis
        ? d.createdAt.toMillis()
        : d.createdAt?._seconds
        ? d.createdAt._seconds * 1000
        : (typeof d.createdAt === 'string' ? new Date(d.createdAt).getTime() : 0) || 0;
      const updatedAtMs = d.updatedAt?.toMillis
        ? d.updatedAt.toMillis()
        : d.updatedAt?._seconds
        ? d.updatedAt._seconds * 1000
        : (typeof d.updatedAt === 'string' ? new Date(d.updatedAt).getTime() : 0) || 0;
      return {
        id: doc.id,
        ...d,
        createdAt: createdAtMs ? new Date(createdAtMs).toISOString() : null,
        updatedAt: updatedAtMs ? new Date(updatedAtMs).toISOString() : null,
      };
    })
    .filter((p) => p.active !== false && p.active !== 'false');

  products.sort((a, b) => {
    const isFeatA = Boolean(a.featured === true || a.featured === 'true' || a.featured === 1 || a.isFeatured === true);
    const isFeatB = Boolean(b.featured === true || b.featured === 'true' || b.featured === 1 || b.isFeatured === true);
    if (isFeatA && !isFeatB) return -1;
    if (!isFeatA && isFeatB) return 1;

    const tA = new Date(a.createdAt || 0).getTime() || 0;
    const tB = new Date(b.createdAt || 0).getTime() || 0;
    return tB - tA;
  });

  return ensureUnderNextCacheLimit(products);
}

const getCachedPublicProducts = unstable_cache(
  async () => fetchPublicProductsFromFirestore(),
  ['public-products-catalog-v7'],
  {
    tags: [CACHE_TAGS.PRODUCTS],
    revalidate: 86400,
  }
);

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const categoryId = searchParams.get('categoryId');
    const featuredParam = searchParams.get('featured') || searchParams.get('query');

    let products;
    try {
      products = await getCachedPublicProducts();
    } catch {
      products = await fetchPublicProductsFromFirestore();
    }

    let filtered = products;
    if (featuredParam === 'true' || featuredParam === '1' || featuredParam === 'featured') {
      filtered = filtered.filter(
        (p) => Boolean(p.featured === true || p.featured === 'true' || p.featured === 1 || p.isFeatured === true)
      );
    }
    if (categoryId && categoryId !== 'all') {
      filtered = products.filter(
        (p) => p.categoryId === categoryId || p.category === categoryId
      );
    }

    const limitParam = parseInt(searchParams.get('limit') || '', 10);
    const pageParam = Math.max(1, parseInt(searchParams.get('page') || '1', 10));
    if (!isNaN(limitParam) && limitParam > 0) {
      const start = (pageParam - 1) * limitParam;
      filtered = filtered.slice(start, start + limitParam);
    }

    return NextResponse.json(
      { products: filtered },
      {
        headers: {
          'Cache-Control': 'no-cache, no-store, must-revalidate',
        },
      }
    );
  } catch (error) {
    console.warn('[GET /api/products] Fallback a memoria local:', error.message);
    return NextResponse.json({ products: DEFAULT_PRODUCTS.filter((p) => p.active !== false) });
  }
}
