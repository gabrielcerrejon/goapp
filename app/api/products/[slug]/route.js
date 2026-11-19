import { NextResponse } from 'next/server';
import { adminDB } from '@/lib/firebase/admin';

export const dynamic = 'force-dynamic';

export async function GET(request, { params }) {
  try {
    const rawSlug = params?.slug;
    const slug = String(rawSlug || '').trim();
    if (!slug) {
      return NextResponse.json({ error: 'Slug requerido' }, { status: 400 });
    }

    if (!adminDB) {
      return NextResponse.json({ error: 'Base de datos no disponible' }, { status: 503 });
    }

    const colRef = adminDB.collection('products');
    let productData = null;

    // 1. Buscar por slug exacto
    try {
      const qSnap = await colRef.where('slug', '==', slug).limit(1).get();
      if (!qSnap.empty) {
        const docSnap = qSnap.docs[0];
        productData = { id: docSnap.id, ...docSnap.data() };
      }
    } catch (e) {
      console.warn('[GET /api/products/[slug]] Error en consulta por slug:', e.message);
    }

    // 2. Buscar por slug en minúsculas si difiere
    if (!productData && slug.toLowerCase() !== slug) {
      try {
        const qSnap = await colRef.where('slug', '==', slug.toLowerCase()).limit(1).get();
        if (!qSnap.empty) {
          const docSnap = qSnap.docs[0];
          productData = { id: docSnap.id, ...docSnap.data() };
        }
      } catch (e) {
        console.warn('[GET /api/products/[slug]] Error en consulta por slug minúsculas:', e.message);
      }
    }

    // 3. Buscar por SKU en mayúsculas (el enlace canónico del producto es su SKU)
    if (!productData) {
      try {
        const qSku = await colRef.where('sku', '==', slug.toUpperCase()).limit(1).get();
        if (!qSku.empty) {
          const docSnap = qSku.docs[0];
          productData = { id: docSnap.id, ...docSnap.data() };
        }
      } catch (e) {
        console.warn('[GET /api/products/[slug]] Error en consulta por SKU:', e.message);
      }
    }

    // 4. Buscar por SKU exacto o sendcloudSku
    if (!productData) {
      try {
        const qScSku = await colRef.where('sendcloudSku', '==', slug.toUpperCase()).limit(1).get();
        if (!qScSku.empty) {
          const docSnap = qScSku.docs[0];
          productData = { id: docSnap.id, ...docSnap.data() };
        }
      } catch (e) {
        console.warn('[GET /api/products/[slug]] Error en consulta por sendcloudSku:', e.message);
      }
    }

    // 5. Buscar en legacySlugs (compatibilidad retroactiva de enlaces anteriores)
    if (!productData) {
      try {
        const qLegacy = await colRef.where('legacySlugs', 'array-contains', slug.toLowerCase()).limit(1).get();
        if (!qLegacy.empty) {
          const docSnap = qLegacy.docs[0];
          productData = { id: docSnap.id, ...docSnap.data() };
        }
      } catch (e) {
        // Silencioso
      }
    }

    // 6. Si no se encuentra, buscar por ID directo del documento
    if (!productData) {
      try {
        const docSnap = await colRef.doc(slug).get();
        if (docSnap.exists) {
          productData = { id: docSnap.id, ...docSnap.data() };
        }
      } catch (e) {
        console.warn('[GET /api/products/[slug]] Error en consulta por id:', e.message);
      }
    }

    if (!productData || productData.active === false || productData.active === 'false') {
      return NextResponse.json({ error: 'Producto no encontrado' }, { status: 404 });
    }

    return NextResponse.json(
      { product: productData },
      {
        headers: {
          'Cache-Control': 'no-cache, no-store, must-revalidate',
        },
      }
    );
  } catch (error) {
    console.error('[GET /api/products/[slug]] Error interno:', error);
    return NextResponse.json({ error: 'Error interno del servidor' }, { status: 500 });
  }
}
