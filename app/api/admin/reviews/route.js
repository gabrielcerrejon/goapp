import { NextResponse } from 'next/server';
import { unstable_cache, revalidateTag } from 'next/cache';
import { verifyAdmin, AuthError } from '@/lib/utils/auth';
import { adminDB } from '@/lib/firebase/admin';
import { Timestamp, FieldValue } from 'firebase-admin/firestore';
import { CACHE_TAGS, invalidateCacheTags } from '@/lib/cache/serverCache';

export const dynamic = 'force-dynamic';

async function fetchAdminReviewsList() {
  if (!adminDB) return [];

  const [cgSnap, rootSnap, productsSnapshot] = await Promise.all([
    adminDB
      .collectionGroup('reviews')
      .limit(100)
      .get()
      .catch(() => ({ docs: [] })),
    adminDB
      .collection('reviews')
      .limit(100)
      .get()
      .catch(() => ({ docs: [] })),
    adminDB
      .collection('products')
      .select('name', 'slug', 'sku', 'images', 'price', 'categoryId', 'category')
      .limit(100)
      .get()
      .catch(() => ({ docs: [] })),
  ]);

  const prodMap = new Map();
  (productsSnapshot.docs || []).forEach((doc) => {
    prodMap.set(doc.id, { id: doc.id, ...doc.data() });
  });

  // Deduplicar documentos combinando collectionGroup y colección raíz reviews
  const seenIds = new Set();
  const rawDocs = [];
  [...(cgSnap.docs || []), ...(rootSnap.docs || [])].forEach((doc) => {
    if (!seenIds.has(doc.id)) {
      seenIds.add(doc.id);
      rawDocs.push(doc);
    }
  });

  // Solo consultar avatares de los usuarios que realmente tienen reseña (evita leer toda la colección users)
  const uniqueUserIds = Array.from(
    new Set(rawDocs.map((d) => d.data()?.userId).filter(Boolean))
  ).slice(0, 50);

  const userMap = new Map();
  if (uniqueUserIds.length > 0) {
    try {
      const userRefs = uniqueUserIds.map((uid) => adminDB.collection('users').doc(String(uid)));
      const userDocs = await adminDB.getAll(...userRefs);
      userDocs.forEach((uDoc) => {
        if (uDoc.exists) {
          const uData = uDoc.data() || {};
          userMap.set(uDoc.id, {
            avatarUrl: uData.avatarUrl || uData.photoURL || null,
          });
        }
      });
    } catch {
      // Silencioso
    }
  }

  const reviews = rawDocs.map((doc) => {
    const data = doc.data();
    const parentProdId = doc.ref.parent?.parent?.id;
    const productId = data.productId || parentProdId || '';
    const prod = prodMap.get(productId);
    const u = data.userId ? userMap.get(data.userId) : null;
    const authorPhoto = data.authorPhoto || data.avatarUrl || u?.avatarUrl || null;

    let createdAtMs = Date.now();
    if (data.createdAt?.toMillis) {
      createdAtMs = data.createdAt.toMillis();
    } else if (data.createdAt?._seconds) {
      createdAtMs = data.createdAt._seconds * 1000;
    } else if (typeof data.createdAt === 'number') {
      createdAtMs = data.createdAt;
    } else if (data.createdAt) {
      createdAtMs = new Date(data.createdAt).getTime() || Date.now();
    }

    let repliedAtMs = null;
    if (data.repliedAt?.toMillis) {
      repliedAtMs = data.repliedAt.toMillis();
    } else if (data.repliedAt?._seconds) {
      repliedAtMs = data.repliedAt._seconds * 1000;
    } else if (typeof data.repliedAt === 'number') {
      repliedAtMs = data.repliedAt;
    }

    return {
      id: doc.id,
      productId,
      userId: data.userId || null,
      authorPhoto,
      productName: prod?.name || data.productName || 'Prenda Puro Reset',
      productSlug: prod?.slug || data.productSlug || '',
      productImage: prod?.images?.[0] || data.productImage || '',
      productPrice: prod?.price || 0,
      categoryId: prod?.categoryId || data.categoryId || '',
      categoryName: prod?.category || data.categoryName || 'Catálogo',
      authorName: data.authorName || 'Cliente',
      rating: Number(data.rating) || 5,
      comment: data.comment || '',
      verifiedPurchase: Boolean(data.verifiedPurchase),
      deliveryExperience: data.deliveryExperience || '',
      adminReply: data.adminReply || null,
      adminAuthor: data.adminAuthor || null,
      repliedAt: repliedAtMs,
      createdAt: createdAtMs,
    };
  });

  reviews.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  return reviews;
}

const getCachedAdminReviews = unstable_cache(
  async () => fetchAdminReviewsList(),
  ['admin-reviews-list-v2'],
  {
    tags: [CACHE_TAGS.REVIEWS, CACHE_TAGS.PRODUCTS, CACHE_TAGS.STATS],
    revalidate: 120,
  }
);

export async function GET(request) {
  try {
    if (!adminDB) {
      return NextResponse.json({ error: 'Firebase Admin no está configurado.' }, { status: 503 });
    }

    try {
      await verifyAdmin(request);
    } catch (authErr) {
      const status = authErr instanceof AuthError ? authErr.status : 403;
      return NextResponse.json(
        { error: authErr?.message || 'Acceso denegado' },
        { status: status || 403 }
      );
    }

    let reviews;
    try {
      reviews = await getCachedAdminReviews();
    } catch {
      reviews = await fetchAdminReviewsList();
    }

    return NextResponse.json({ reviews });
  } catch (error) {
    console.error('Error in GET /api/admin/reviews:', error);
    return NextResponse.json({ error: error.message || 'Error al obtener reseñas' }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    if (adminDB) {
      await verifyAdmin(request);
    } else {
      return NextResponse.json({ success: true, devMode: true });
    }

    const body = await request.json();
    const { action, productId, reviewId, replyText, adminAuthor } = body;

    if (!reviewId) {
      return NextResponse.json({ error: 'reviewId es obligatorio' }, { status: 400 });
    }

    const invalidateReviews = () => {
      try {
        revalidateTag(CACHE_TAGS.REVIEWS);
        revalidateTag(CACHE_TAGS.STATS);
        revalidateTag(CACHE_TAGS.PRODUCTS);
      } catch {}
      invalidateCacheTags([CACHE_TAGS.REVIEWS, CACHE_TAGS.STATS, CACHE_TAGS.PRODUCTS]);
    };

    if (action === 'reply') {
      if (!productId) {
        return NextResponse.json({ error: 'productId es obligatorio para responder' }, { status: 400 });
      }
      const reviewRef = adminDB.collection('products').doc(productId).collection('reviews').doc(reviewId);
      const cleanReply = (replyText || '').trim();
      if (!cleanReply) {
        return NextResponse.json({ error: 'replyText no puede estar vacío' }, { status: 400 });
      }

      const updatePayload = {
        adminReply: cleanReply,
        adminAuthor: adminAuthor || 'Puro Reset',
        repliedAt: Timestamp.now(),
      };

      await reviewRef.update(updatePayload);
      try {
        await adminDB.collection('reviews').doc(reviewId).update(updatePayload);
      } catch {}

      invalidateReviews();
      return NextResponse.json({ success: true, adminReply: cleanReply });
    }

    if (action === 'delete-reply') {
      if (!productId) {
        return NextResponse.json({ error: 'productId es obligatorio para eliminar respuesta' }, { status: 400 });
      }
      const reviewRef = adminDB.collection('products').doc(productId).collection('reviews').doc(reviewId);
      const deletePayload = {
        adminReply: FieldValue.delete(),
        adminAuthor: FieldValue.delete(),
        repliedAt: FieldValue.delete(),
      };
      await reviewRef.update(deletePayload);
      try {
        await adminDB.collection('reviews').doc(reviewId).update(deletePayload);
      } catch {}

      invalidateReviews();
      return NextResponse.json({ success: true });
    }

    if (action === 'delete-review') {
      let docDeleted = false;

      if (productId) {
        try {
          const reviewRef = adminDB.collection('products').doc(productId).collection('reviews').doc(reviewId);
          await reviewRef.delete();
          docDeleted = true;
        } catch (delErr) {
          console.warn('[delete-review] Error al borrar doc en subcolección de producto:', delErr.message);
        }
      }

      try {
        await adminDB.collection('reviews').doc(reviewId).delete();
        docDeleted = true;
      } catch {}

      if (!docDeleted) {
        try {
          const snap = await adminDB.collectionGroup('reviews').limit(100).get();
          const targetDoc = snap.docs.find((d) => d.id === reviewId);
          if (targetDoc) {
            await targetDoc.ref.delete();
            docDeleted = true;
          }
        } catch (cgErr) {
          console.warn('[delete-review] Error buscando en collectionGroup:', cgErr.message);
        }
      }

      if (productId) {
        try {
          const prodDocRef = adminDB.collection('products').doc(productId);
          const prodDocSnap = await prodDocRef.get();
          if (prodDocSnap.exists) {
            const remainingSnap = await prodDocRef.collection('reviews').limit(50).get();
            const remaining = remainingSnap.docs.map((d) => d.data());
            const totalCount = remaining.length;
            const avgRating = totalCount > 0
              ? Number((remaining.reduce((acc, r) => acc + (Number(r.rating) || 5), 0) / totalCount).toFixed(1))
              : 0;

            await prodDocRef.update({
              rating: avgRating,
              reviewCount: totalCount,
            });

            invalidateReviews();
            return NextResponse.json({ success: true, newRating: avgRating, newCount: totalCount });
          }
        } catch (calcErr) {
          console.warn('[delete-review] Aviso al recalcular rating:', calcErr.message);
        }
      }

      invalidateReviews();
      return NextResponse.json({ success: true, newRating: 0, newCount: 0 });
    }

    return NextResponse.json({ error: 'Acción no soportada' }, { status: 400 });
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status || 403 });
    console.error('Error in POST /api/admin/reviews:', error);
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 });
  }
}
