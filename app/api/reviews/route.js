import { NextResponse } from 'next/server';
import { adminDB, adminAuth } from '@/lib/firebase/admin';
import { Timestamp } from 'firebase-admin/firestore';
import { CACHE_TAGS, invalidateCacheTags } from '@/lib/cache/serverCache';
import { revalidateTag } from 'next/cache';
import { slugify } from '@/lib/utils/slugify';

export const dynamic = 'force-dynamic';

function formatReviewTimestamp(val) {
  if (!val) return Date.now();
  if (val.toMillis) return val.toMillis();
  if (val._seconds) return val._seconds * 1000;
  if (typeof val === 'number') return val;
  const d = new Date(val).getTime();
  return isNaN(d) ? Date.now() : d;
}

export async function GET(request) {
  try {
    if (!adminDB) {
      return NextResponse.json({ success: true, reviews: [] });
    }

    const { searchParams } = new URL(request.url);
    const productId = searchParams.get('productId');
    const limitCount = Math.min(100, Math.max(1, Number(searchParams.get('limit')) || 50));

    let rawDocs = [];

    if (productId) {
      // 1. Buscar en la subcolección products/{productId}/reviews
      try {
        const subSnap = await adminDB
          .collection('products')
          .doc(productId)
          .collection('reviews')
          .limit(limitCount)
          .get();
        rawDocs = subSnap.docs || [];
      } catch (err) {
        console.warn('[GET /api/reviews] Subcollection notice:', err.message);
      }

      // 2. Fallback a la colección raíz reviews por productId
      if (rawDocs.length === 0) {
        try {
          const rootSnap = await adminDB
            .collection('reviews')
            .where('productId', '==', productId)
            .limit(limitCount)
            .get();
          rawDocs = rootSnap.docs || [];
        } catch (err) {
          console.warn('[GET /api/reviews] Root collection notice:', err.message);
        }
      }
    } else {
      // Si no se pide un producto específico, obtener las reseñas más recientes de la tienda
      try {
        const rootSnap = await adminDB
          .collection('reviews')
          .limit(limitCount)
          .get();
        rawDocs = rootSnap.docs || [];
      } catch (err) {
        console.warn('[GET /api/reviews] Global root notice:', err.message);
      }

      // Fallback a collectionGroup('reviews') si la raíz estaba vacía
      if (rawDocs.length === 0) {
        try {
          const cgSnap = await adminDB
            .collectionGroup('reviews')
            .limit(limitCount)
            .get();
          rawDocs = cgSnap.docs || [];
        } catch (cgErr) {
          console.warn('[GET /api/reviews] collectionGroup notice:', cgErr.message);
        }
      }
    }

    // Deduplicar documentos por ID
    const seenIds = new Set();
    const uniqueDocs = [];
    rawDocs.forEach((doc) => {
      if (!seenIds.has(doc.id)) {
        seenIds.add(doc.id);
        uniqueDocs.push(doc);
      }
    });

    // Mapear productos asociados si es necesario
    const pidsToFetch = Array.from(
      new Set(uniqueDocs.map((d) => d.data()?.productId || d.ref.parent?.parent?.id).filter(Boolean))
    );

    const productMap = new Map();
    if (pidsToFetch.length > 0) {
      try {
        const prodRefs = pidsToFetch.slice(0, 50).map((pid) => adminDB.collection('products').doc(String(pid)));
        const prodDocs = await adminDB.getAll(...prodRefs);
        prodDocs.forEach((pDoc) => {
          if (pDoc.exists) {
            productMap.set(pDoc.id, { id: pDoc.id, ...pDoc.data() });
          }
        });
      } catch (pErr) {
        console.warn('[GET /api/reviews] Product enrich notice:', pErr.message);
      }
    }

    const reviews = uniqueDocs.map((doc) => {
      const data = doc.data() || {};
      const parentProdId = doc.ref.parent?.parent?.id;
      const pid = data.productId || parentProdId || '';
      const prod = productMap.get(pid);

      const resolvedSlug = prod?.slug || data.productSlug || '';
      const resolvedSku = prod?.sku || data.productSku || '';

      return {
        id: doc.id,
        productId: pid,
        productName: prod?.name || data.productName || 'Prenda Puro Reset',
        productSlug: resolvedSlug,
        productSku: resolvedSku,
        productImage: prod?.images?.[0] || data.productImage || '',
        productPrice: prod?.price || data.productPrice || 0,
        categoryId: prod?.categoryId || data.categoryId || '',
        categoryName: prod?.category || data.categoryName || 'Catálogo',
        userId: data.userId || null,
        authorName: data.authorName || 'Cliente',
        authorPhoto: data.authorPhoto || data.avatarUrl || null,
        rating: Math.min(5, Math.max(1, Math.round(Number(data.rating) || 5))),
        comment: data.comment || '',
        verifiedPurchase: Boolean(data.verifiedPurchase),
        deliveryExperience: data.deliveryExperience || '',
        adminReply: data.adminReply || null,
        adminAuthor: data.adminAuthor || null,
        repliedAt: data.repliedAt ? formatReviewTimestamp(data.repliedAt) : null,
        createdAt: formatReviewTimestamp(data.createdAt),
      };
    });

    reviews.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

    return NextResponse.json(
      { success: true, reviews },
      {
        headers: {
          'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=60',
        },
      }
    );
  } catch (error) {
    console.error('Error in GET /api/reviews:', error);
    return NextResponse.json({ success: false, error: error.message || 'Error al obtener reseñas' }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    if (!adminDB) {
      return NextResponse.json({ error: 'Base de datos no disponible' }, { status: 503 });
    }

    const body = await request.json().catch(() => ({}));
    const {
      productId: rawProductId,
      rating: rawRating,
      comment: rawComment,
      authorName: rawAuthorName,
      authorPhoto: rawAuthorPhoto,
      orderId: rawOrderId,
      deliveryExperience: rawDeliveryExperience,
    } = body;

    const trimmedComment = String(rawComment || '').trim();
    if (!trimmedComment) {
      return NextResponse.json({ error: 'El comentario no puede estar vacío' }, { status: 400 });
    }

    const ratingNum = Math.min(5, Math.max(1, Math.round(Number(rawRating) || 5)));
    const productId = String(rawProductId || '').trim();

    if (!productId) {
      return NextResponse.json({ error: 'productId es obligatorio' }, { status: 400 });
    }

    // 1. Resolver el producto en Firestore
    let productRef = adminDB.collection('products').doc(productId);
    let productSnap = await productRef.get();
    let effectiveProductId = productId;
    let prodData = productSnap.exists ? productSnap.data() : null;

    if (!prodData) {
      // Fallback: buscar producto por slug o sku si productId fuera un slug o SKU
      const bySlugSnap = await adminDB
        .collection('products')
        .where('slug', '==', productId.toLowerCase())
        .limit(1)
        .get();
      if (!bySlugSnap.empty) {
        const found = bySlugSnap.docs[0];
        effectiveProductId = found.id;
        prodData = found.data();
        productRef = adminDB.collection('products').doc(effectiveProductId);
      } else {
        const bySkuSnap = await adminDB
          .collection('products')
          .where('sku', '==', productId.toUpperCase())
          .limit(1)
          .get();
        if (!bySkuSnap.empty) {
          const found = bySkuSnap.docs[0];
          effectiveProductId = found.id;
          prodData = found.data();
          productRef = adminDB.collection('products').doc(effectiveProductId);
        }
      }
    }

    // 2. Extraer usuario autenticado de forma opcional (cualquier persona puede reseñar)
    let authenticatedUid = null;
    let userEmail = null;
    let userAvatar = rawAuthorPhoto || null;
    let fallbackAuthorName = null;

    const authHeader = request.headers.get('authorization') || '';
    if (authHeader.startsWith('Bearer ')) {
      const idToken = authHeader.substring(7).trim();
      if (idToken && adminAuth) {
        try {
          const decoded = await adminAuth.verifyIdToken(idToken);
          authenticatedUid = decoded.uid || null;
          userEmail = decoded.email || null;
          fallbackAuthorName = decoded.name || decoded.displayName || (userEmail ? userEmail.split('@')[0] : null);
          if (!userAvatar && decoded.picture) userAvatar = decoded.picture;
        } catch {
          // Token expirado o inválido: continuar como usuario general
        }
      }
    }

    // Si tenemos UID y falta el avatar, buscar en users/{uid}
    if (authenticatedUid && !userAvatar) {
      try {
        const uSnap = await adminDB.collection('users').doc(authenticatedUid).get();
        if (uSnap.exists) {
          const uData = uSnap.data();
          userAvatar = uData.avatarUrl || uData.photoURL || null;
          if (!fallbackAuthorName && (uData.displayName || uData.name)) {
            fallbackAuthorName = uData.displayName || uData.name;
          }
        }
      } catch {}
    }

    // 3. Determinar verificación de compra:
    // Si el usuario ha comprado la prenda en algún pedido, se marca verifiedPurchase: true
    // Si no ha comprado o es invitado, se publica igualmente con verifiedPurchase: false
    let isVerifiedPurchase = false;

    if (rawOrderId) {
      try {
        const orderSnap = await adminDB.collection('orders').doc(String(rawOrderId)).get();
        if (orderSnap.exists) {
          const o = orderSnap.data();
          if (o.status !== 'cancelled' && o.status !== 'canceled') {
            const hasProd = Array.isArray(o.items) && o.items.some(
              (item) => item.productId === effectiveProductId || item.id === effectiveProductId
            );
            if (hasProd) isVerifiedPurchase = true;
          }
        }
      } catch {}
    }

    if (!isVerifiedPurchase && authenticatedUid) {
      try {
        const userOrdersSnap = await adminDB
          .collection('orders')
          .where('uid', '==', authenticatedUid)
          .limit(20)
          .get();
        isVerifiedPurchase = userOrdersSnap.docs.some((docSnap) => {
          const o = docSnap.data();
          if (o.status === 'cancelled' || o.status === 'canceled') return false;
          return Array.isArray(o.items) && o.items.some(
            (item) => item.productId === effectiveProductId || item.id === effectiveProductId
          );
        });
      } catch {}
    }

    const cleanAuthorName = (rawAuthorName || fallbackAuthorName || (isVerifiedPurchase ? 'Comprador Verificado' : 'Cliente'))
      .trim()
      .slice(0, 100);

    const reviewId = 'rev_' + Date.now().toString(36) + '_' + Math.random().toString(36).substr(2, 6);
    const nowTimestamp = Timestamp.now();
    const nowMs = Date.now();

    const reviewPayload = {
      id: reviewId,
      productId: effectiveProductId,
      productName: prodData?.name || 'Prenda Puro Reset',
      productSlug: prodData?.slug || '',
      productSku: prodData?.sku || '',
      productImage: prodData?.images?.[0] || '',
      productPrice: prodData?.price || 0,
      userId: authenticatedUid,
      authorName: cleanAuthorName,
      authorPhoto: userAvatar || null,
      rating: ratingNum,
      comment: trimmedComment.slice(0, 1000),
      deliveryExperience: String(rawDeliveryExperience || '').trim().slice(0, 200),
      orderId: rawOrderId || null,
      verifiedPurchase: Boolean(isVerifiedPurchase),
      createdAt: nowTimestamp,
      adminReply: null,
      repliedAt: null,
      adminAuthor: null,
    };

    // 4. Guardar en products/{productId}/reviews Y en la colección raíz reviews
    await Promise.all([
      adminDB.collection('products').doc(effectiveProductId).collection('reviews').doc(reviewId).set(reviewPayload),
      adminDB.collection('reviews').doc(reviewId).set(reviewPayload),
    ]);

    // 5. Recalcular y actualizar rating / reviewCount en el producto
    let newAvgRating = ratingNum;
    let newTotalCount = 1;
    try {
      const allRevsSnap = await adminDB
        .collection('products')
        .doc(effectiveProductId)
        .collection('reviews')
        .get();
      const allRevs = allRevsSnap.docs.map((d) => d.data());
      newTotalCount = allRevs.length;
      newAvgRating = newTotalCount > 0
        ? Number((allRevs.reduce((acc, r) => acc + (Number(r.rating) || 5), 0) / newTotalCount).toFixed(1))
        : ratingNum;

      await productRef.update({
        rating: newAvgRating,
        reviewCount: newTotalCount,
      });
    } catch (calcErr) {
      console.warn('[POST /api/reviews] Warning recalculating rating on product:', calcErr.message);
    }

    // 6. Invalidar caches de servidor
    try {
      revalidateTag(CACHE_TAGS.REVIEWS);
      revalidateTag(CACHE_TAGS.PRODUCTS);
      revalidateTag(CACHE_TAGS.STATS);
    } catch {}
    invalidateCacheTags([CACHE_TAGS.REVIEWS, CACHE_TAGS.PRODUCTS, CACHE_TAGS.STATS]);

    return NextResponse.json({
      success: true,
      review: {
        ...reviewPayload,
        createdAt: nowMs,
      },
      newRating: newAvgRating,
      newCount: newTotalCount,
    });
  } catch (error) {
    console.error('Error in POST /api/reviews:', error);
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 });
  }
}
