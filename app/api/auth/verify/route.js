import { NextResponse } from 'next/server';
import { adminAuth } from '@/lib/firebase/admin';
import { checkRateLimit } from '@/lib/security/rateLimit';

export async function POST(request) {
  try {
    const rateLimit = checkRateLimit(request, {
      prefix: 'auth:verify',
      maxRequests: 30,
      windowMs: 60 * 1000,
    });
    if (rateLimit.isBlocked) return rateLimit.response;

    const body = await request.json().catch(() => ({}));
    const { token } = body;

    if (!token || typeof token !== 'string') {
      return NextResponse.json({ error: 'Falta token de autenticación requerido' }, { status: 400 });
    }

    if (!adminAuth) {
      return NextResponse.json({ error: 'Servicio de autenticación no disponible' }, { status: 503 });
    }

    const decoded = await adminAuth.verifyIdToken(token.trim());
    
    return NextResponse.json({ 
      uid: decoded.uid,
      admin: decoded.admin === true 
    });
  } catch (error) {
    return NextResponse.json({ error: 'Token no válido o expirado' }, { status: 401 });
  }
}

