import { NextResponse } from 'next/server';
import { verifyAuthToken, AuthError } from '@/lib/utils/auth';
import { isFirebaseAdminConfigured } from '@/lib/firebase/admin';
import { isDevMode } from '@/lib/dev/isDevMode';
import {
  createEarSession,
  deleteEarSession,
  getEarSessionById,
  listEarSessions,
} from '@/lib/ear/storage';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const PRIVATE_HEADERS = {
  'Cache-Control': 'no-store, private',
};

async function resolveUid(request, body = {}) {
  const authHeader =
    request.headers.get('Authorization') || request.headers.get('authorization');
  if (authHeader?.startsWith('Bearer ')) {
    const decoded = await verifyAuthToken(request);
    return decoded.uid;
  }
  if (isDevMode() && !isFirebaseAdminConfigured()) {
    return body?.uid || 'dev-user1-static-id-12345';
  }
  throw new AuthError('Autenticación requerida para acceder a Ear.', 401);
}

export async function GET(request) {
  try {
    const uid = await resolveUid(request);
    const url = new URL(request.url);
    const id = url.searchParams.get('id');
    if (id) {
      const session = await getEarSessionById(uid, id);
      if (!session) {
        return NextResponse.json({ ok: false, error: 'Sesión no encontrada.' }, { status: 404, headers: PRIVATE_HEADERS });
      }
      return NextResponse.json({ ok: true, session }, { headers: PRIVATE_HEADERS });
    }
    const sessions = await listEarSessions(uid);
    return NextResponse.json({ ok: true, sessions }, { headers: PRIVATE_HEADERS });
  } catch (error) {
    const status = error instanceof AuthError ? error.status : 500;
    return NextResponse.json(
      { ok: false, error: error.message || 'No se pudo cargar el historial de Ear.' },
      { status, headers: PRIVATE_HEADERS }
    );
  }
}

export async function POST(request) {
  try {
    const body = await request.json().catch(() => ({}));
    const uid = await resolveUid(request, body);
    const session = await createEarSession(uid, body);
    return NextResponse.json({ ok: true, session }, { status: 201, headers: PRIVATE_HEADERS });
  } catch (error) {
    const status = error instanceof AuthError ? error.status : 400;
    return NextResponse.json(
      { ok: false, error: error.message || 'No se pudo guardar la sesión de escucha.' },
      { status, headers: PRIVATE_HEADERS }
    );
  }
}

export async function DELETE(request) {
  try {
    const uid = await resolveUid(request);
    const url = new URL(request.url);
    const id = url.searchParams.get('id');
    if (!id) {
      return NextResponse.json({ ok: false, error: 'Falta el ID de la sesión.' }, { status: 400, headers: PRIVATE_HEADERS });
    }
    const deleted = await deleteEarSession(uid, id);
    if (!deleted) {
      return NextResponse.json({ ok: false, error: 'Sesión no encontrada.' }, { status: 404, headers: PRIVATE_HEADERS });
    }
    return NextResponse.json({ ok: true, id }, { headers: PRIVATE_HEADERS });
  } catch (error) {
    const status = error instanceof AuthError ? error.status : 500;
    return NextResponse.json(
      { ok: false, error: error.message || 'No se pudo eliminar la sesión.' },
      { status, headers: PRIVATE_HEADERS }
    );
  }
}
