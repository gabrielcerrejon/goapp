import { NextResponse } from 'next/server';
import { verifyAuthToken, AuthError } from '@/lib/utils/auth';
import { adminStorage } from '@/lib/firebase/admin';

export const dynamic = 'force-dynamic';

const MOMENT_ID_REGEX = /^[0-9]{4}-(0[1-9]|1[0-2])_(0[1-9]|1[0-5])$/;
const MAX_FILE_SIZE = 3 * 1024 * 1024; // 3MB

/**
 * POST /api/account/moments/upload
 * Sube una foto privada de la Galería de Momentos a Firebase Storage desde el servidor
 * (evitando bloqueos de CORS o credenciales cliente en el navegador).
 */
export async function POST(request) {
  try {
    const decodedToken = await verifyAuthToken(request);
    const uid = decodedToken.uid;
    if (!uid) {
      return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    }

    const formData = await request.formData();
    const file = formData.get('file');
    const momentId = String(formData.get('momentId') || '').trim();

    if (!momentId || !MOMENT_ID_REGEX.test(momentId)) {
      return NextResponse.json({ error: 'ID de momento no válido.' }, { status: 400 });
    }

    if (!file || typeof file === 'string') {
      return NextResponse.json({ error: 'No se ha proporcionado un archivo de imagen válido.' }, { status: 400 });
    }

    if (file.size && file.size > MAX_FILE_SIZE) {
      return NextResponse.json({ error: 'La imagen excede el límite de 3MB.' }, { status: 413 });
    }

    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);
    const photoPath = `users/${uid}/moments/${momentId}.jpg`;

    const bucketName =
      process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET ||
      (process.env.FIREBASE_PROJECT_ID ? `${process.env.FIREBASE_PROJECT_ID}.firebasestorage.app` : null);

    if (adminStorage && bucketName) {
      const bucket = adminStorage.bucket(bucketName);
      const fileRef = bucket.file(photoPath);

      await fileRef.save(buffer, {
        metadata: {
          contentType: 'image/jpeg',
          cacheControl: 'private, max-age=0, no-store',
        },
      });

      return NextResponse.json({ success: true, photoPath });
    }

    // Fallback en desarrollo si adminStorage no estuviera configurado
    const fs = await import('fs');
    const path = await import('path');
    const uploadsDir = path.join(process.cwd(), 'public', 'uploads', 'moments', uid);
    if (!fs.existsSync(uploadsDir)) {
      fs.mkdirSync(uploadsDir, { recursive: true });
    }
    const localFilePath = path.join(uploadsDir, `${momentId}.jpg`);
    fs.writeFileSync(localFilePath, buffer);

    return NextResponse.json({ success: true, photoPath: `/uploads/moments/${uid}/${momentId}.jpg` });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 401 });
    }
    console.error('[Moments Upload API Error]:', error);
    return NextResponse.json({ error: error.message || 'Error al subir la foto' }, { status: 500 });
  }
}
