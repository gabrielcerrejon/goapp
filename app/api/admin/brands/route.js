import { NextResponse } from 'next/server';
import { revalidateTag, revalidatePath } from 'next/cache';
import { verifyAdmin, AuthError } from '@/lib/utils/auth';
import { adminDB } from '@/lib/firebase/admin';
import { Timestamp } from 'firebase-admin/firestore';
import { DEFAULT_BRANDS } from '@/services/brands';
import { CACHE_TAGS, invalidateCacheTags } from '@/lib/cache/serverCache';

function revalidateBrands() {
  try {
    revalidatePath('/', 'layout');
    revalidateTag('homepage');
    revalidateTag(CACHE_TAGS.HOMEPAGE);
    revalidateTag(CACHE_TAGS.BRANDS);
  } catch {}
  invalidateCacheTags([CACHE_TAGS.HOMEPAGE, CACHE_TAGS.BRANDS], ['/']);
}

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    await verifyAdmin(request);
    
    let snapshot;
    try {
      snapshot = await adminDB.collection('brands').orderBy('order', 'asc').limit(100).get();
    } catch (orderErr) {
      snapshot = await adminDB.collection('brands').limit(100).get();
    }

    const brands = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    brands.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

    return NextResponse.json({ brands });
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status || 403 });
    console.error('Error in GET /api/admin/brands:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    await verifyAdmin(request);
    const body = await request.json();
    const { 
      id, 
      name, 
      slug, 
      description, 
      tagline,
      category,
      origin,
      founded,
      tags,
      orderType,
      heroImage, 
      logoCarrusel,
      carouselColor,
      glowColor,
      colors,
      active, 
      order 
    } = body;
    
    const docRef = id ? adminDB.collection('brands').doc(id) : adminDB.collection('brands').doc();
    const cleanSlug = slug || name?.toLowerCase().replace(/[^a-z0-9]+/g, '-') || docRef.id;

    const data = {
      name: name || '',
      slug: cleanSlug,
      description: description || '',
      tagline: tagline || '',
      category: category || 'Streetwear & Lifestyle',
      origin: origin || '',
      founded: founded || '',
      tags: Array.isArray(tags) ? tags : [],
      orderType: orderType === 'custom' ? 'custom' : 'generic',
      isCustomOnly: orderType === 'custom',
      heroImage: heroImage || '',
      logoCarrusel: logoCarrusel || '',
      carouselColor: carouselColor || (cleanSlug === 'noxa' ? '#FF5E00' : '#9ca3af'),
      glowColor: glowColor || '#FF5E00',
      colors: colors || {
        primary: '#111111',
        accent: glowColor || '#FF5E00',
        textOnCard: '#FFFFFF',
      },
      active: active !== false,
      order: typeof order === 'number' ? order : 0,
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now()
    };
    await docRef.set(data, { merge: true });
    revalidateBrands();

    return NextResponse.json({ success: true, brand: { id: docRef.id, ...data } });
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status || 403 });
    console.error('Error in POST /api/admin/brands:', error);
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 });
  }
}

export async function PUT(request) {
  try {
    await verifyAdmin(request);
    const body = await request.json();
    const { id, ...updates } = body;
    if (!id) return NextResponse.json({ error: 'Missing ID' }, { status: 400 });

    let docRef = adminDB.collection('brands').doc(id);
    const docSnap = await docRef.get();
    if (!docSnap.exists && (updates.slug || id)) {
      const targetSlug = String(updates.slug || id).toLowerCase();
      const q = await adminDB.collection('brands').where('slug', '==', targetSlug).limit(1).get();
      if (!q.empty) {
        docRef = q.docs[0].ref;
      }
    }

    const updatedData = {
      ...updates,
      orderType: updates.orderType === 'custom' ? 'custom' : 'generic',
      isCustomOnly: updates.orderType === 'custom',
      updatedAt: Timestamp.now()
    };
    await docRef.set(updatedData, { merge: true });
    revalidateBrands();

    const freshSnap = await docRef.get();
    return NextResponse.json({ success: true, brand: { id: docRef.id, ...freshSnap.data() } });
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status || 403 });
    console.error('Error in PUT /api/admin/brands:', error);
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 });
  }
}

export async function DELETE(request) {
  try {
    await verifyAdmin(request);
    const { id } = await request.json();
    if (!id) return NextResponse.json({ error: 'Missing ID' }, { status: 400 });

    let docRef = adminDB.collection('brands').doc(id);
    const docSnap = await docRef.get();
    if (!docSnap.exists) {
      const q = await adminDB.collection('brands').where('slug', '==', String(id).toLowerCase()).limit(1).get();
      if (!q.empty) {
        docRef = q.docs[0].ref;
      }
    }
    await docRef.delete();
    revalidateBrands();

    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status || 403 });
    console.error('Error in DELETE /api/admin/brands:', error);
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 });
  }
}

export async function PATCH(request) {
  try {
    await verifyAdmin(request);
    const body = await request.json();
    const { items, orderedIds } = body || {};

    let listToUpdate = [];
    if (Array.isArray(items)) {
      listToUpdate = items.map((item, idx) => ({
        id: item.id,
        order: typeof item.order === 'number' ? item.order : idx,
      }));
    } else if (Array.isArray(orderedIds)) {
      listToUpdate = orderedIds.map((id, idx) => ({
        id,
        order: idx,
      }));
    } else {
      return NextResponse.json({ error: 'items or orderedIds array is required' }, { status: 400 });
    }

    if (listToUpdate.length > 0) {
      const batch = adminDB.batch();
      listToUpdate.forEach((item) => {
        if (item.id) {
          const ref = adminDB.collection('brands').doc(item.id);
          batch.set(ref, {
            order: item.order,
            updatedAt: Timestamp.now(),
          }, { merge: true });
        }
      });
      await batch.commit();
      revalidateBrands();
    }

    return NextResponse.json({ success: true, count: listToUpdate.length });
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status || 403 });
    console.error('Error in PATCH /api/admin/brands (reorder):', error);
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 });
  }
}
