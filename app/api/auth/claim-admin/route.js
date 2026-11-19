import { NextResponse } from 'next/server';
import { adminAuth, adminDB } from '@/lib/firebase/admin';
import { checkRateLimit } from '@/lib/security/rateLimit';
import { sanitizeInput, secureLogger } from '@/lib/security/sanitize';
import { validateAdminWordsRealtime } from '@/lib/firebase/claves';

export const dynamic = 'force-dynamic';

export async function POST(request) {
  try {
    // Protección contra ataques de fuerza bruta (ASVS V2 / V3)
    const rateLimitResult = checkRateLimit(request, {
      prefix: 'auth:claim-admin',
      maxRequests: 5,
      windowMs: 60 * 1000,
      message: 'Demasiados intentos de elevación de privilegios. Espere 1 minuto antes de reintentar.'
    });

    if (rateLimitResult.isBlocked) {
      return rateLimitResult.response;
    }

    const authHeader = request.headers.get('Authorization') || request.headers.get('authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      return NextResponse.json({ error: 'No autorizado. Se requiere iniciar sesión.' }, { status: 401 });
    }

    const token = authHeader.split('Bearer ')[1]?.trim();
    let uid = null;

    try {
      if (!adminAuth) {
        return NextResponse.json({ error: 'Servicio de autenticación no disponible.' }, { status: 503 });
      }
      const decoded = await adminAuth.verifyIdToken(token);
      uid = decoded.uid;
    } catch (err) {
      return NextResponse.json({ error: 'Token de sesión no válido o expirado.' }, { status: 401 });
    }

    if (!uid) {
      return NextResponse.json({ error: 'Usuario no autenticado.' }, { status: 401 });
    }

    const rawBody = await request.json().catch(() => ({}));
    const body = sanitizeInput(rawBody);
    const submitted = body.codes || body.words;

    if (!submitted || !Array.isArray(submitted) || submitted.length !== 4) {
      return NextResponse.json({ error: 'Debes proporcionar las 4 palabras secretas de seguridad.' }, { status: 400 });
    }

    const trimmedWords = submitted.map(s => String(s || '').trim());
    if (trimmedWords.some(w => !w)) {
      return NextResponse.json({ error: 'Las 4 palabras secretas no pueden estar vacías.' }, { status: 400 });
    }

    // Comprobación en tiempo real en la colección 'claves' (UID por UID)
    const isValid = await validateAdminWordsRealtime(trimmedWords);

    if (!isValid) {
      // Retardo constante contra ataques de temporización (Timing Attacks)
      await new Promise(resolve => setTimeout(resolve, 800));
      return NextResponse.json({
        error: 'Las palabras secretas no coinciden con las registradas en el sistema o no hay claves activas.'
      }, { status: 403 });
    }

    // 1. Asignar Custom Claim admin criptográfico en Firebase Auth
    if (adminAuth) {
      await adminAuth.setCustomUserClaims(uid, { admin: true });
    }

    // 2. Asignar rol admin en el documento del usuario en Firestore
    if (adminDB) {
      await adminDB.collection('users').doc(uid).set({
        role: 'admin',
        isAdmin: true,
        updatedAt: new Date()
      }, { merge: true });
    }

    secureLogger.info(`Privilegios de administrador concedidos a usuario UID: ${uid}`);

    return NextResponse.json({
      success: true,
      message: 'Permisos de administrador concedidos con éxito.'
    });
  } catch (error) {
    secureLogger.error('Error en /api/auth/claim-admin', error);
    return NextResponse.json({ error: 'Error interno al procesar la solicitud' }, { status: 500 });
  }
}
