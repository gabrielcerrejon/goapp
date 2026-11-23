import { NextResponse } from 'next/server';
import { verifyAuthToken, AuthError } from '@/lib/utils/auth';
import { adminDB, isFirebaseAdminConfigured } from '@/lib/firebase/admin';

export const dynamic = 'force-dynamic';

const MOMENT_ID_REGEX = /^[0-9]{4}-(0[1-9]|1[0-2])_(0[1-9]|1[0-5])$/;

function parseAuthorizedMomentPath(uid, photoPath) {
  if (!photoPath || typeof photoPath !== 'string') {
    return { error: 'Ruta no especificada', status: 400 };
  }
  const expectedPrefix = `users/${uid}/moments/`;
  if (!photoPath.startsWith(expectedPrefix)) {
    return { error: 'Acceso denegado a este recurso', status: 403 };
  }
  const fileName = photoPath.slice(expectedPrefix.length);
  if (fileName.includes('/') || fileName.includes('..')) {
    return { error: 'Ruta de foto no válida', status: 400 };
  }
  const extMatch = fileName.match(/\.(webp|jpg)$/);
  if (!extMatch) {
    return { error: 'Ruta de foto no válida', status: 400 };
  }
  const momentId = fileName.slice(0, -extMatch[0].length);
  if (!MOMENT_ID_REGEX.test(momentId)) {
    return { error: 'ID de momento no válido', status: 400 };
  }
  return { momentId };
}

/**
 * GET /api/account/moments/photo?path=users/{uid}/moments/{momentId}.webp
 * Reconstruye la imagen WebP desde los fragmentos de texto plano en Cloud Firestore
 * (`users/{uid}/moments_photos/{momentId}/chunks/*`) de forma autenticada.
 */
export async function GET(request) {
  try {
    const decodedToken = await verifyAuthToken(request);
    const uid = decodedToken.uid;
    if (!uid) {
      return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    }

    if (!isFirebaseAdminConfigured() || !adminDB) {
      return NextResponse.json({ error: 'Firestore no disponible' }, { status: 503 });
    }

    const { searchParams } = new URL(request.url);
    const photoPath = searchParams.get('path');
    const parsed = parseAuthorizedMomentPath(uid, photoPath);
    if (parsed.error) {
      return NextResponse.json({ error: parsed.error }, { status: parsed.status });
    }
    const { momentId } = parsed;

    const photoDocRef = adminDB
      .collection('users')
      .doc(uid)
      .collection('moments_photos')
      .doc(momentId);

    const photoDoc = await photoDocRef.get();
    if (!photoDoc.exists) {
      return NextResponse.json({ error: 'Foto no disponible' }, { status: 404 });
    }

    const data = photoDoc.data() || {};
    const contentType = data.contentType || 'image/webp';
    let fullBase64 = '';

    if (typeof data.chunkCount === 'number' && data.chunkCount > 0) {
      const chunksSnap = await photoDocRef
        .collection('chunks')
        .orderBy('index', 'asc')
        .limit(100)
        .get();

      if (chunksSnap.size !== data.chunkCount) {
        return NextResponse.json({ error: 'Imagen incompleta en Firestore' }, { status: 404 });
      }

      fullBase64 = chunksSnap.docs
        .map((d) => d.data())
        .sort((a, b) => (a.index ?? 0) - (b.index ?? 0))
        .map((d) => String(d.data || ''))
        .join('');
    } else if (typeof data.dataBase64 === 'string' && data.dataBase64.length > 0) {
      fullBase64 = data.dataBase64;
    }

    if (!fullBase64) {
      return NextResponse.json({ error: 'Foto no disponible' }, { status: 404 });
    }

    const buffer = Buffer.from(fullBase64, 'base64');
    return new NextResponse(buffer, {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'private, max-age=86400, stale-while-revalidate=3600',
      },
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 401 });
    }
    console.error('[Moments Photo API Error]:', error);
    return NextResponse.json({ error: error.message || 'Error al obtener la foto' }, { status: 500 });
  }
}

/**
 * DELETE /api/account/moments/photo?path=users/{uid}/moments/{momentId}.jpg
 * Elimina el manifiesto y todos los fragmentos de texto plano en Cloud Firestore.
 */
export async function DELETE(request) {
  try {
    const decodedToken = await verifyAuthToken(request);
    const uid = decodedToken.uid;
    if (!uid) {
      return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    }

    if (!isFirebaseAdminConfigured() || !adminDB) {
      return NextResponse.json({ success: true });
    }

    const { searchParams } = new URL(request.url);
    const photoPath = searchParams.get('path');
    const parsed = parseAuthorizedMomentPath(uid, photoPath);
    if (parsed.error) {
      return NextResponse.json({ error: parsed.error }, { status: parsed.status });
    }
    const { momentId } = parsed;

    const photoDocRef = adminDB
      .collection('users')
      .doc(uid)
      .collection('moments_photos')
      .doc(momentId);

    const chunksSnap = await photoDocRef.collection('chunks').limit(100).get();
    const batch = adminDB.batch();
    chunksSnap.docs.forEach((docSnap) => {
      batch.delete(docSnap.ref);
    });
    batch.delete(photoDocRef);
    await batch.commit();

    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 401 });
    }
    console.error('[Moments Photo Delete API Error]:', error);
    return NextResponse.json({ error: error.message || 'Error al eliminar la foto' }, { status: 500 });
  }
}
