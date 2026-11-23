import { NextResponse } from 'next/server';
import { Timestamp } from 'firebase-admin/firestore';
import { verifyAuthToken, AuthError } from '@/lib/utils/auth';
import { adminDB } from '@/lib/firebase/admin';
import { sanitizeInput } from '@/lib/security/sanitize';
import { handleApiError } from '@/lib/security/validation';
import {
  recordUserDomainMutation,
  syncUserCollectionDelta,
} from '@/lib/cache/userDeltaCache';
import { sanitizeFacetImageData } from '@/lib/facets/media';

export const dynamic = 'force-dynamic';

const PRIVATE_HEADERS = {
  'Cache-Control': 'no-store, private',
};

function generateId(prefix = 'facet') {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
}

function serializePlainDoc(data = {}) {
  return {
    ...data,
    createdAt: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : data.createdAt || null,
    updatedAt: data.updatedAt?.toDate ? data.updatedAt.toDate().toISOString() : data.updatedAt || null,
  };
}

export async function GET(request) {
  try {
    const decoded = await verifyAuthToken(request);
    const uid = decoded.uid;

    const rawFacets = await syncUserCollectionDelta(uid, 'facets', {
      collectionName: 'facetas',
      idKey: 'id',
      limitCount: 50,
      deltaField: 'updatedAtMs',
      clientWritable: true,
    });

    const facets = rawFacets
      .map(serializePlainDoc)
      .filter((f) => f.id !== '__moments_gallery__' && f.kind !== 'moments' && f.name !== '__moments_gallery__');

    facets.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

    return NextResponse.json({ facets }, { headers: PRIVATE_HEADERS });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 401, headers: PRIVATE_HEADERS });
    }
    return handleApiError(error, 'Account Facets GET');
  }
}

export async function POST(request) {
  try {
    const decoded = await verifyAuthToken(request);
    const uid = decoded.uid;
    const rawBody = await request.json().catch(() => ({}));
    const body = sanitizeInput(rawBody);
    const action = body.action || 'create_facet';

    const facetsCol = adminDB.collection('users').doc(uid).collection('facetas');

    if (action === 'add_element') {
      const facetId = String(body.facetId || '').trim();
      const elementData = body.elementData || {};
      const elemName = String(elementData.name || '').trim().slice(0, 150);
      if (!facetId || !elemName) {
        return NextResponse.json(
          { error: 'facetId y nombre del elemento son obligatorios.' },
          { status: 400, headers: PRIVATE_HEADERS }
        );
      }
      if (facetId === '__moments_gallery__') {
        return NextResponse.json({ error: 'ID de dimensión reservado.' }, { status: 400, headers: PRIVATE_HEADERS });
      }

      const docRef = facetsCol.doc(facetId);
      const snap = await docRef.get();
      if (!snap.exists) {
        return NextResponse.json({ error: 'Dimensión no encontrada.' }, { status: 404, headers: PRIVATE_HEADERS });
      }

      const data = snap.data() || {};
      const currentElements = Array.isArray(data.elements) ? data.elements : [];
      if (currentElements.length >= 300) {
        return NextResponse.json(
          { error: 'Límite máximo de 300 elementos por dimensión alcanzado.' },
          { status: 400, headers: PRIVATE_HEADERS }
        );
      }

      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();
      const newElement = {
        id: generateId('elem'),
        name: elemName,
        photo: elementData.photo ? String(elementData.photo).trim().slice(0, 200000) : '',
        level: Math.max(1, Number(elementData.level) || 1),
        characteristics:
          elementData.characteristics && typeof elementData.characteristics === 'object'
            ? elementData.characteristics
            : {},
        notes: elementData.notes ? String(elementData.notes).trim().slice(0, 2000) : '',
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      const nextElements = [...currentElements, newElement];
      await docRef.update({
        elements: nextElements,
        updatedAt: Timestamp.now(),
        updatedAtMs: nowMs,
      });

      await recordUserDomainMutation(uid, 'facets', {
        upsertedDocs: [{ id: facetId, ...data, elements: nextElements, updatedAt: nowIso, updatedAtMs: nowMs }],
        idKey: 'id',
      });

      return NextResponse.json({ element: newElement }, { status: 201, headers: PRIVATE_HEADERS });
    }

    // Default: create_facet
    const name = String(body.name || '').trim().slice(0, 150);
    if (!name) {
      return NextResponse.json(
        { error: 'El nombre de la dimensión es obligatorio.' },
        { status: 400, headers: PRIVATE_HEADERS }
      );
    }

    const facetId = String(body.id || '').trim() || generateId('facet');
    if (facetId === '__moments_gallery__') {
      return NextResponse.json({ error: 'ID de dimensión reservado.' }, { status: 400, headers: PRIVATE_HEADERS });
    }

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const colorId = body.colorId ? String(body.colorId).trim().slice(0, 12) : '';
    const colorHex = body.colorHex ? String(body.colorHex).trim().slice(0, 20) : '';
    const safePhoto = sanitizeFacetImageData(body.photo);
    const facetDoc = {
      id: facetId,
      userId: uid,
      name,
      description: body.description ? String(body.description).trim().slice(0, 1000) : '',
      order: Number(body.order) || 0,
      ...(colorId ? { colorId } : {}),
      ...(colorHex ? { colorHex } : {}),
      ...(safePhoto ? { photo: safePhoto } : {}),
      elements: Array.isArray(body.elements) ? body.elements.slice(0, 300) : [],
      createdAt: nowIso,
      updatedAt: nowIso,
      updatedAtMs: nowMs,
    };

    await facetsCol.doc(facetId).set({
      ...facetDoc,
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
      updatedAtMs: nowMs,
    });

    await recordUserDomainMutation(uid, 'facets', {
      upsertedDocs: [facetDoc],
      idKey: 'id',
    });

    return NextResponse.json({ facet: facetDoc }, { status: 201, headers: PRIVATE_HEADERS });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 401, headers: PRIVATE_HEADERS });
    }
    return handleApiError(error, 'Account Facets POST');
  }
}

export async function PUT(request) {
  try {
    const decoded = await verifyAuthToken(request);
    const uid = decoded.uid;
    const rawBody = await request.json().catch(() => ({}));
    const body = sanitizeInput(rawBody);
    const action = body.action || 'update_facet';

    const facetId = String(body.facetId || '').trim();
    if (!facetId || facetId === '__moments_gallery__') {
      return NextResponse.json({ error: 'facetId inválido.' }, { status: 400, headers: PRIVATE_HEADERS });
    }

    const docRef = adminDB.collection('users').doc(uid).collection('facetas').doc(facetId);
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();

    if (action === 'update_element') {
      const elementId = String(body.elementId || '').trim();
      const updatedFields = body.updatedFields || {};
      if (!elementId) {
        return NextResponse.json({ error: 'elementId es obligatorio.' }, { status: 400, headers: PRIVATE_HEADERS });
      }
      const snap = await docRef.get();
      if (!snap.exists) {
        return NextResponse.json({ error: 'Dimensión no encontrada.' }, { status: 404, headers: PRIVATE_HEADERS });
      }
      const data = snap.data() || {};
      const elements = Array.isArray(data.elements) ? [...data.elements] : [];
      const idx = elements.findIndex((el) => el.id === elementId);
      if (idx === -1) {
        return NextResponse.json({ error: 'Elemento no encontrado.' }, { status: 404, headers: PRIVATE_HEADERS });
      }
      elements[idx] = {
        ...elements[idx],
        ...updatedFields,
        id: elementId,
        updatedAt: nowIso,
      };

      await docRef.update({
        elements,
        updatedAt: Timestamp.now(),
        updatedAtMs: nowMs,
      });

      await recordUserDomainMutation(uid, 'facets', {
        upsertedDocs: [{ id: facetId, ...data, elements, updatedAt: nowIso, updatedAtMs: nowMs }],
        idKey: 'id',
      });

      return NextResponse.json({ element: elements[idx] }, { headers: PRIVATE_HEADERS });
    }

    // Default: update_facet
    const updateData = body.updateData && typeof body.updateData === 'object' ? { ...body.updateData } : {};
    delete updateData.id;
    delete updateData.userId;
    if ('name' in updateData) updateData.name = String(updateData.name || '').trim().slice(0, 150);
    if ('description' in updateData) updateData.description = String(updateData.description || '').trim().slice(0, 1000);
    if ('order' in updateData) updateData.order = Number(updateData.order) || 0;
    if ('colorId' in updateData) updateData.colorId = updateData.colorId ? String(updateData.colorId).trim().slice(0, 12) : '';
    if ('colorHex' in updateData) updateData.colorHex = updateData.colorHex ? String(updateData.colorHex).trim().slice(0, 20) : '';
    if ('photo' in updateData) updateData.photo = sanitizeFacetImageData(updateData.photo);

    await docRef.update({
      ...updateData,
      updatedAt: Timestamp.now(),
      updatedAtMs: nowMs,
    });

    const updatedSnap = await docRef.get().catch(() => null);
    const fullDoc = updatedSnap?.exists
      ? { id: facetId, ...updatedSnap.data(), updatedAtMs: nowMs }
      : { id: facetId, ...updateData, updatedAtMs: nowMs };

    await recordUserDomainMutation(uid, 'facets', {
      upsertedDocs: [fullDoc],
      idKey: 'id',
    });

    return NextResponse.json({ facet: { id: facetId, ...updateData } }, { headers: PRIVATE_HEADERS });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 401, headers: PRIVATE_HEADERS });
    }
    return handleApiError(error, 'Account Facets PUT');
  }
}

export async function DELETE(request) {
  try {
    const decoded = await verifyAuthToken(request);
    const uid = decoded.uid;
    const rawBody = await request.json().catch(() => ({}));
    const body = sanitizeInput(rawBody);

    const facetId = String(
      body.facetId || request.nextUrl?.searchParams?.get('facetId') || ''
    ).trim();
    const elementId = String(
      body.elementId || request.nextUrl?.searchParams?.get('elementId') || ''
    ).trim();

    if (!facetId || facetId === '__moments_gallery__') {
      return NextResponse.json({ error: 'facetId inválido.' }, { status: 400, headers: PRIVATE_HEADERS });
    }

    const docRef = adminDB.collection('users').doc(uid).collection('facetas').doc(facetId);
    const nowMs = Date.now();

    if (elementId) {
      const snap = await docRef.get();
      if (!snap.exists) {
        return NextResponse.json({ error: 'Dimensión no encontrada.' }, { status: 404, headers: PRIVATE_HEADERS });
      }
      const data = snap.data() || {};
      const elements = (Array.isArray(data.elements) ? data.elements : []).filter(
        (el) => el.id !== elementId
      );
      await docRef.update({
        elements,
        updatedAt: Timestamp.now(),
        updatedAtMs: nowMs,
      });
      await recordUserDomainMutation(uid, 'facets', {
        upsertedDocs: [{ id: facetId, ...data, elements, updatedAtMs: nowMs }],
        idKey: 'id',
      });
      return NextResponse.json({ success: true }, { headers: PRIVATE_HEADERS });
    }

    await docRef.delete();
    await recordUserDomainMutation(uid, 'facets', {
      deletedIds: [facetId],
      idKey: 'id',
    });
    return NextResponse.json({ success: true }, { headers: PRIVATE_HEADERS });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 401, headers: PRIVATE_HEADERS });
    }
    return handleApiError(error, 'Account Facets DELETE');
  }
}
