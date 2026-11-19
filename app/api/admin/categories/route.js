import { NextResponse } from 'next/server';
import { revalidateTag, revalidatePath } from 'next/cache';
import { verifyAdmin, AuthError } from '@/lib/utils/auth';
import { adminDB } from '@/lib/firebase/admin';
import { Timestamp } from 'firebase-admin/firestore';
import { CACHE_TAGS, invalidateCacheTags } from '@/lib/cache/serverCache';

function revalidateCategories() {
  try {
    revalidatePath('/', 'layout');
    revalidateTag('homepage');
    revalidateTag(CACHE_TAGS.HOMEPAGE);
    revalidateTag(CACHE_TAGS.CATEGORIES);
  } catch {}
  invalidateCacheTags([CACHE_TAGS.HOMEPAGE, CACHE_TAGS.CATEGORIES], ['/']);
}

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    await verifyAdmin(request);
    
    let snapshot;
    try {
      snapshot = await adminDB.collection('categories').orderBy('order', 'asc').limit(50).get();
    } catch (orderErr) {
      snapshot = await adminDB.collection('categories').limit(50).get();
    }

    const categories = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    categories.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

    return NextResponse.json({ categories });
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status || 403 });
    console.error('Error in GET /api/admin/categories:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    await verifyAdmin(request);
    const body = await request.json();
    const { id, name, slug, description, image, active, order } = body;
    
    const docRef = id ? adminDB.collection('categories').doc(id) : adminDB.collection('categories').doc();
    const data = {
      name: name || '',
      slug: slug || name?.toLowerCase().replace(/[^a-z0-9]+/g, '-') || docRef.id,
      description: description || '',
      image: image || '',
      active: active !== false,
      order: typeof order === 'number' ? order : 0,
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now()
    };
    await docRef.set(data, { merge: true });
    revalidateCategories();

    return NextResponse.json({ success: true, category: { id: docRef.id, ...data } });
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status || 403 });
    console.error('Error in POST /api/admin/categories:', error);
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 });
  }
}

export async function PUT(request) {
  try {
    await verifyAdmin(request);
    const body = await request.json();
    const { id, ...updates } = body;
    if (!id) return NextResponse.json({ error: 'Missing ID' }, { status: 400 });

    const docRef = adminDB.collection('categories').doc(id);
    const updatedData = {
      ...updates,
      updatedAt: Timestamp.now()
    };
    await docRef.set(updatedData, { merge: true });
    revalidateCategories();

    const freshSnap = await docRef.get();
    return NextResponse.json({ success: true, category: { id, ...freshSnap.data() } });
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status || 403 });
    console.error('Error in PUT /api/admin/categories:', error);
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 });
  }
}

export async function DELETE(request) {
  try {
    await verifyAdmin(request);
    const { id } = await request.json();
    if (!id) return NextResponse.json({ error: 'Missing ID' }, { status: 400 });

    const docRef = adminDB.collection('categories').doc(id);
    await docRef.delete();
    revalidateCategories();

    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status || 403 });
    console.error('Error in DELETE /api/admin/categories:', error);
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
          const ref = adminDB.collection('categories').doc(item.id);
          batch.set(ref, {
            order: item.order,
            updatedAt: Timestamp.now(),
          }, { merge: true });
        }
      });
      await batch.commit();
      revalidateCategories();
    }

    return NextResponse.json({ success: true, count: listToUpdate.length });
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status || 403 });
    console.error('Error in PATCH /api/admin/categories (reorder):', error);
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 });
  }
}

