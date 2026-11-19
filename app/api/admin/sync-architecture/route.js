import { NextResponse } from 'next/server';
import { ensureArchitectureSynced } from '@/lib/firebase/autoSync';
import { verifyAdmin, AuthError } from '@/lib/utils/auth';

export const dynamic = 'force-dynamic';

async function authorizeSync(request) {
  // 1. Permitir vía clave secreta interna del sistema (para crons/CI) si está configurada
  const internalKey = request.headers.get('x-internal-admin-key');
  if (process.env.INTERNAL_ADMIN_KEY && internalKey && internalKey === process.env.INTERNAL_ADMIN_KEY) {
    return true;
  }
  // 2. O requerir sesión autenticada con rol admin
  await verifyAdmin(request);
  return true;
}

export async function POST(request) {
  try {
    await authorizeSync(request);
    const body = await request.json().catch(() => ({}));
    const force = body.force === true;
    const result = await ensureArchitectureSynced(force);
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 403 });
    }
    console.error('Error in /api/admin/sync-architecture:', error);
    return NextResponse.json({ success: false, error: 'Error interno en sincronización' }, { status: 500 });
  }
}

export async function GET(request) {
  try {
    await authorizeSync(request);
    const result = await ensureArchitectureSynced(false);
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 403 });
    }
    return NextResponse.json({ success: false, error: 'Error interno en sincronización' }, { status: 500 });
  }
}

