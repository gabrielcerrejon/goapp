import { NextResponse } from 'next/server';
import { adminAuth, adminDB } from '@/lib/firebase/admin';
import { checkRateLimit } from '@/lib/security/rateLimit';
import { secureLogger } from '@/lib/security/sanitize';

export const dynamic = 'force-dynamic';

/**
 * Endpoint ejecutado al pulsar "¿Eres administrador?".
 * Crea o asegura la existencia de un UID (documento) en la colección 'claves'
 * con los campos clave1, clave2, clave3, clave4 vacíos para que el administrador
 * pueda configurarlos en tiempo real desde la consola de Firebase.
 */
export async function POST(request) {
  try {
    const rateLimit = checkRateLimit(request, {
      prefix: 'auth:init-admin-keys',
      maxRequests: 5,
      windowMs: 60 * 1000,
      message: 'Demasiadas solicitudes de inicialización de claves. Intente más tarde.'
    });
    if (rateLimit.isBlocked) return rateLimit.response;

    const authHeader = request.headers.get('Authorization') || request.headers.get('authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      return NextResponse.json({ error: 'No autorizado. Se requiere iniciar sesión.' }, { status: 401 });
    }

    const token = authHeader.split('Bearer ')[1]?.trim();
    if (!adminAuth || !adminDB) {
      return NextResponse.json({ error: 'Servicios de Firebase Admin no disponibles.' }, { status: 503 });
    }

    try {
      await adminAuth.verifyIdToken(token);
    } catch (tokenErr) {
      return NextResponse.json({ error: 'Token de sesión no válido o expirado.' }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const forceCreate = body?.force === true;

    // Consultar la colección 'claves' en tiempo real
    const snapshot = await adminDB.collection('claves').get();

    // Comprobar si ya existe algún documento con campos vacíos disponibles para rellenar
    const hasEmptyDoc = snapshot.docs.some(doc => {
      const data = doc.data() || {};
      const c1 = String(data.clave1 || '').trim();
      const c2 = String(data.clave2 || '').trim();
      const c3 = String(data.clave3 || '').trim();
      const c4 = String(data.clave4 || '').trim();
      return !c1 && !c2 && !c3 && !c4;
    });

    // Si la colección está vacía, no hay plantilla vacía o se fuerza la creación:
    if (snapshot.empty || !hasEmptyDoc || forceCreate) {
      const newDocRef = await adminDB.collection('claves').add({
        clave1: "",
        clave2: "",
        clave3: "",
        clave4: "",
        createdAt: new Date(),
        updatedAt: new Date()
      });

      return NextResponse.json({
        success: true,
        created: true,
        uid: newDocRef.id,
        message: `UID creado en la colección 'claves' preparado para configuración en consola.`
      });
    }

    return NextResponse.json({
      success: true,
      created: false,
      message: "Ya existe un documento en 'claves' listo para configurar o con claves activas."
    });
  } catch (error) {
    secureLogger.error('Error in /api/auth/init-admin-keys', error);
    return NextResponse.json({ error: 'Error del servidor al procesar la solicitud' }, { status: 500 });
  }
}

