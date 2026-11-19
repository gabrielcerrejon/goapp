import { NextResponse } from 'next/server';
import { verifyAuthToken, AuthError } from '@/lib/utils/auth';
import { adminStorage } from '@/lib/firebase/admin';

export const dynamic = 'force-dynamic';

/**
 * POST /api/user/upload
 * Permite a un usuario autenticado subir fotos de las prendas para una solicitud de devolución.
 * Aplica validación estricta de tipo MIME (OWASP) y tamaño máximo de 10MB.
 */
export async function POST(request) {
  try {
    await verifyAuthToken(request);

    const formData = await request.formData();
    const file = formData.get('file');

    if (!file || typeof file === 'string') {
      return NextResponse.json({ error: 'No se ha proporcionado un archivo válido' }, { status: 400 });
    }

    const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
    if (!ALLOWED_MIME_TYPES.includes(file.type)) {
      return NextResponse.json({
        error: 'Tipo de archivo no permitido. Solo se admiten imágenes (WEBP, PNG, JPEG).'
      }, { status: 415 });
    }

    const MAX_FILE_SIZE = 10 * 1024 * 1024;
    if (file.size && file.size > MAX_FILE_SIZE) {
      return NextResponse.json({
        error: 'El archivo excede el tamaño máximo permitido (10MB).'
      }, { status: 413 });
    }

    const folder = 'returns';
    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);

    const ext = file.type === 'image/webp' ? 'webp' : file.type === 'image/png' ? 'png' : 'jpg';
    const filename = `${folder}/${Date.now()}_${Math.random().toString(36).substring(2, 9)}.${ext}`;

    const bucketName =
      process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET ||
      (process.env.FIREBASE_PROJECT_ID ? `${process.env.FIREBASE_PROJECT_ID}.firebasestorage.app` : null);

    if (adminStorage && bucketName) {
      try {
        const bucket = adminStorage.bucket(bucketName);
        const fileRef = bucket.file(filename);

        await fileRef.save(buffer, {
          metadata: {
            contentType: file.type || 'image/webp',
            cacheControl: 'public, max-age=31536000',
          },
        });

        await fileRef.makePublic().catch(() => {});
        const publicUrl = `https://storage.googleapis.com/${bucket.name}/${filename}`;
        return NextResponse.json({ success: true, url: publicUrl });
      } catch (storageErr) {
        console.warn('Firebase Storage no disponible, guardando localmente:', storageErr.message);
      }
    }

    // Fallback de guardado local en public/uploads/returns
    const fs = await import('fs');
    const path = await import('path');
    const uploadsDir = path.join(process.cwd(), 'public', 'uploads', folder);
    if (!fs.existsSync(uploadsDir)) {
      fs.mkdirSync(uploadsDir, { recursive: true });
    }
    const baseName = path.basename(filename);
    const localFilePath = path.join(uploadsDir, baseName);
    fs.writeFileSync(localFilePath, buffer);

    const publicUrl = `/uploads/${folder}/${baseName}`;
    return NextResponse.json({ success: true, url: publicUrl });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 401 });
    }
    console.error('Error en /api/user/upload:', error);
    return NextResponse.json({ error: error.message || 'Error al procesar la imagen' }, { status: 500 });
  }
}
