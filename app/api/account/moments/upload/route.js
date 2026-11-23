import { NextResponse } from 'next/server';
import { verifyAuthToken, AuthError } from '@/lib/utils/auth';
import { adminDB, isFirebaseAdminConfigured } from '@/lib/firebase/admin';

export const dynamic = 'force-dynamic';

const MOMENT_ID_REGEX = /^[0-9]{4}-(0[1-9]|1[0-2])_(0[1-9]|1[0-5])$/;
const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB entrada antes de optimizar a WebP
// Tamaño seguro por fragmento (~400 KB de texto plano ASCII base64, muy por debajo del límite de 1 MiB de Firestore)
const CHUNK_CHAR_SIZE = 400_000;

async function convertToWebp(inputBuffer, originalMime) {
  try {
    const sharpMod = await import('sharp');
    const sharp = sharpMod.default || sharpMod;
    const webpBuffer = await sharp(inputBuffer)
      .rotate()
      .resize(1280, 1280, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 80, effort: 5 })
      .toBuffer();
    return { buffer: webpBuffer, contentType: 'image/webp' };
  } catch {
    return {
      buffer: inputBuffer,
      contentType: originalMime && originalMime.startsWith('image/') ? originalMime : 'image/webp',
    };
  }
}

function splitIntoChunks(text, chunkSize = CHUNK_CHAR_SIZE) {
  const chunks = [];
  for (let i = 0; i < text.length; i += chunkSize) {
    chunks.push(text.slice(i, i + chunkSize));
  }
  return chunks;
}

/**
 * POST /api/account/moments/upload
 * Optimiza la foto a WebP y la almacena desfragmentada en texto plano (Base64 por chunks)
 * dentro de Cloud Firestore (`users/{uid}/moments_photos/{momentId}/chunks/{index}`).
 * Compatible 100% con Vercel serverless sin sistema de archivos local ni buckets de Storage.
 */
export async function POST(request) {
  try {
    const decodedToken = await verifyAuthToken(request);
    const uid = decodedToken.uid;
    if (!uid) {
      return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    }

    if (!isFirebaseAdminConfigured() || !adminDB) {
      return NextResponse.json(
        { error: 'Base de datos Firestore no disponible en el servidor.' },
        { status: 503 }
      );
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
      return NextResponse.json({ error: 'La imagen excede el límite permitido (5MB).' }, { status: 413 });
    }

    const bytes = await file.arrayBuffer();
    const rawBuffer = Buffer.from(bytes);
    if (rawBuffer.length === 0) {
      return NextResponse.json({ error: 'El archivo de imagen está vacío.' }, { status: 400 });
    }

    const { buffer: finalBuffer, contentType } = await convertToWebp(rawBuffer, file.type);
    const base64Text = finalBuffer.toString('base64');
    const chunks = splitIntoChunks(base64Text, CHUNK_CHAR_SIZE);
    const photoPath = `users/${uid}/moments/${momentId}.webp`;

    const photoDocRef = adminDB
      .collection('users')
      .doc(uid)
      .collection('moments_photos')
      .doc(momentId);

    const chunksColRef = photoDocRef.collection('chunks');

    // Limpiar fragmentos anteriores si se sobrescribe el mismo slot
    const existingChunksSnap = await chunksColRef.limit(100).get();
    const batch = adminDB.batch();
    existingChunksSnap.docs.forEach((docSnap) => {
      batch.delete(docSnap.ref);
    });

    // Manifiesto de reconstrucción
    batch.set(photoDocRef, {
      uid,
      momentId,
      photoPath,
      contentType,
      encoding: 'base64',
      chunkCount: chunks.length,
      chunkSize: CHUNK_CHAR_SIZE,
      totalChars: base64Text.length,
      sizeBytes: finalBuffer.length,
      updatedAtMs: Date.now(),
    });

    // Guardar cada fragmento como texto plano dentro de la subcolección chunks
    chunks.forEach((chunkData, index) => {
      const chunkId = String(index).padStart(4, '0');
      batch.set(chunksColRef.doc(chunkId), {
        index,
        data: chunkData,
      });
    });

    await batch.commit();

    return NextResponse.json({
      success: true,
      photoPath,
      contentType,
      chunkCount: chunks.length,
      backend: 'firestore-chunks',
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 401 });
    }
    console.error('[Moments Upload API Error]:', error);
    return NextResponse.json({ error: error.message || 'Error al subir la foto' }, { status: 500 });
  }
}
