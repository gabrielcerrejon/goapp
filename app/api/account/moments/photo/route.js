import { NextResponse } from 'next/server';
import { verifyAuthToken, AuthError } from '@/lib/utils/auth';
import { adminStorage } from '@/lib/firebase/admin';

export const dynamic = 'force-dynamic';

/**
 * GET /api/account/moments/photo?path=users/{uid}/moments/{momentId}.jpg
 * Sirve una foto privada de la Galería de Momentos de forma segura y autenticada
 * si la descarga directa cliente de Firebase Storage falla o no está disponible.
 */
export async function GET(request) {
  try {
    const decodedToken = await verifyAuthToken(request);
    const uid = decodedToken.uid;
    if (!uid) {
      return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const photoPath = searchParams.get('path');

    if (!photoPath) {
      return NextResponse.json({ error: 'Ruta no especificada' }, { status: 400 });
    }

    // Validar que la foto pertenezca al usuario solicitante
    if (!photoPath.startsWith(`users/${uid}/moments/`)) {
      return NextResponse.json({ error: 'Acceso denegado a este recurso' }, { status: 403 });
    }

    const bucketName =
      process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET ||
      (process.env.FIREBASE_PROJECT_ID ? `${process.env.FIREBASE_PROJECT_ID}.firebasestorage.app` : null);

    if (adminStorage && bucketName) {
      const bucket = adminStorage.bucket(bucketName);
      const fileRef = bucket.file(photoPath);
      const [exists] = await fileRef.exists();

      if (!exists) {
        return NextResponse.json({ error: 'Foto no encontrada' }, { status: 404 });
      }

      const [buffer] = await fileRef.download();
      return new NextResponse(buffer, {
        status: 200,
        headers: {
          'Content-Type': 'image/jpeg',
          'Cache-Control': 'private, max-age=86400, stale-while-revalidate=3600',
        },
      });
    }

    // Fallback local en desarrollo
    const fs = await import('fs');
    const path = await import('path');
    const momentId = path.basename(photoPath, '.jpg');
    const localFilePath = path.join(process.cwd(), 'public', 'uploads', 'moments', uid, `${momentId}.jpg`);
    if (fs.existsSync(localFilePath)) {
      const buffer = fs.readFileSync(localFilePath);
      return new NextResponse(buffer, {
        status: 200,
        headers: {
          'Content-Type': 'image/jpeg',
          'Cache-Control': 'private, max-age=86400',
        },
      });
    }

    return NextResponse.json({ error: 'Foto no disponible' }, { status: 404 });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 401 });
    }
    console.error('[Moments Photo API Error]:', error);
    return NextResponse.json({ error: error.message || 'Error al obtener la foto' }, { status: 500 });
  }
}
