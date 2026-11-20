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

export const dynamic = 'force-dynamic';

const PRIVATE_HEADERS = {
  'Cache-Control': 'no-store, private',
};

const VALID_STATUSES = ['pending', 'completed', 'half', 'missed'];
const VALID_SOURCES = ['calendar', 'manual', 'google_calendar'];

function generateId(prefix = 'task') {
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

    const rawTasks = await syncUserCollectionDelta(uid, 'tasks', {
      collectionName: 'tasks',
      idKey: 'id',
      limitCount: 100,
      deltaField: 'updatedAtMs',
      clientWritable: true,
    });

    const tasks = rawTasks.map(serializePlainDoc);
    tasks.sort(
      (a, b) => new Date(b.date || b.createdAt || 0) - new Date(a.date || a.createdAt || 0)
    );

    return NextResponse.json({ tasks }, { headers: PRIVATE_HEADERS });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 401, headers: PRIVATE_HEADERS });
    }
    return handleApiError(error, 'Account Tasks GET');
  }
}

export async function POST(request) {
  try {
    const decoded = await verifyAuthToken(request);
    const uid = decoded.uid;
    const rawBody = await request.json().catch(() => ({}));
    const body = sanitizeInput(rawBody);

    const title = String(body.title || '').trim().slice(0, 200);
    if (!title) {
      return NextResponse.json(
        { error: 'El título de la tarea es obligatorio.' },
        { status: 400, headers: PRIVATE_HEADERS }
      );
    }

    const taskId = String(body.id || '').trim() || generateId('task');
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const safeSource = VALID_SOURCES.includes(body.source) ? body.source : 'manual';
    const safeStatus = VALID_STATUSES.includes(body.status) ? body.status : 'pending';

    const taskDoc = {
      id: taskId,
      userId: uid,
      title,
      description: body.description ? String(body.description).trim().slice(0, 2000) : '',
      status: safeStatus,
      date: body.date || body.dueDate || nowIso,
      dueDate: body.dueDate || (body.date ? String(body.date).slice(0, 10) : nowIso.slice(0, 10)),
      ...(body.startIso ? { startIso: String(body.startIso).slice(0, 64) } : {}),
      ...(body.endIso ? { endIso: String(body.endIso).slice(0, 64) } : {}),
      facetId: body.facetId ? String(body.facetId).slice(0, 100) : '',
      facetName: body.facetName ? String(body.facetName).slice(0, 150) : '',
      elementId: body.elementId ? String(body.elementId).slice(0, 100) : '',
      elementName: body.elementName ? String(body.elementName).slice(0, 150) : '',
      ...(body.colorId ? { colorId: String(body.colorId).slice(0, 12) } : {}),
      ...(body.colorHex ? { colorHex: String(body.colorHex).slice(0, 20) } : {}),
      isImportant: Boolean(body.isImportant),
      source: safeSource,
      groqStatus: body.groqStatus || 'pending',
      groqMessage: body.groqMessage || '',
      groqOutputRaw: body.groqOutputRaw || '',
      appliedDelta: Number(body.appliedDelta) || 0,
      createdAt: nowIso,
      updatedAt: nowIso,
      updatedAtMs: nowMs,
    };

    await adminDB
      .collection('users')
      .doc(uid)
      .collection('tasks')
      .doc(taskId)
      .set({
        ...taskDoc,
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
        updatedAtMs: nowMs,
      });

    await recordUserDomainMutation(uid, 'tasks', {
      upsertedDocs: [taskDoc],
      idKey: 'id',
    });

    return NextResponse.json({ task: taskDoc }, { status: 201, headers: PRIVATE_HEADERS });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 401, headers: PRIVATE_HEADERS });
    }
    return handleApiError(error, 'Account Tasks POST');
  }
}

export async function PUT(request) {
  try {
    const decoded = await verifyAuthToken(request);
    const uid = decoded.uid;
    const rawBody = await request.json().catch(() => ({}));
    const body = sanitizeInput(rawBody);

    const taskId = String(body.taskId || '').trim();
    if (!taskId) {
      return NextResponse.json({ error: 'taskId es obligatorio.' }, { status: 400, headers: PRIVATE_HEADERS });
    }

    const cleanUpdate =
      body.updateData && typeof body.updateData === 'object' ? { ...body.updateData } : {};
    delete cleanUpdate.id;
    delete cleanUpdate.userId;

    if ('title' in cleanUpdate && cleanUpdate.title) {
      cleanUpdate.title = String(cleanUpdate.title).trim().slice(0, 200);
    }
    if ('description' in cleanUpdate) {
      cleanUpdate.description = cleanUpdate.description ? String(cleanUpdate.description).slice(0, 2000) : '';
    }
    if ('status' in cleanUpdate && !VALID_STATUSES.includes(cleanUpdate.status)) {
      return NextResponse.json({ error: 'Estado de tarea inválido.' }, { status: 400, headers: PRIVATE_HEADERS });
    }
    if ('facetId' in cleanUpdate) cleanUpdate.facetId = cleanUpdate.facetId ? String(cleanUpdate.facetId).slice(0, 100) : '';
    if ('facetName' in cleanUpdate) cleanUpdate.facetName = cleanUpdate.facetName ? String(cleanUpdate.facetName).slice(0, 150) : '';
    if ('elementId' in cleanUpdate) cleanUpdate.elementId = cleanUpdate.elementId ? String(cleanUpdate.elementId).slice(0, 100) : '';
    if ('elementName' in cleanUpdate) cleanUpdate.elementName = cleanUpdate.elementName ? String(cleanUpdate.elementName).slice(0, 150) : '';
    if ('source' in cleanUpdate && !VALID_SOURCES.includes(cleanUpdate.source)) {
      cleanUpdate.source = 'manual';
    }

    const nowMs = Date.now();
    const docRef = adminDB.collection('users').doc(uid).collection('tasks').doc(taskId);
    await docRef.update({
      ...cleanUpdate,
      updatedAt: Timestamp.now(),
      updatedAtMs: nowMs,
    });

    const updatedSnap = await docRef.get().catch(() => null);
    const fullDoc = updatedSnap?.exists
      ? { id: taskId, ...updatedSnap.data(), updatedAtMs: nowMs }
      : { id: taskId, ...cleanUpdate, updatedAtMs: nowMs };

    await recordUserDomainMutation(uid, 'tasks', {
      upsertedDocs: [fullDoc],
      idKey: 'id',
    });

    return NextResponse.json({ task: { id: taskId, ...cleanUpdate } }, { headers: PRIVATE_HEADERS });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 401, headers: PRIVATE_HEADERS });
    }
    return handleApiError(error, 'Account Tasks PUT');
  }
}

export async function DELETE(request) {
  try {
    const decoded = await verifyAuthToken(request);
    const uid = decoded.uid;
    const rawBody = await request.json().catch(() => ({}));
    const body = sanitizeInput(rawBody);
    const taskId = String(
      body.taskId || request.nextUrl?.searchParams?.get('taskId') || ''
    ).trim();

    if (!taskId) {
      return NextResponse.json({ error: 'taskId es obligatorio.' }, { status: 400, headers: PRIVATE_HEADERS });
    }

    await adminDB.collection('users').doc(uid).collection('tasks').doc(taskId).delete();
    await recordUserDomainMutation(uid, 'tasks', {
      deletedIds: [taskId],
      idKey: 'id',
    });
    return NextResponse.json({ success: true }, { headers: PRIVATE_HEADERS });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 401, headers: PRIVATE_HEADERS });
    }
    return handleApiError(error, 'Account Tasks DELETE');
  }
}
