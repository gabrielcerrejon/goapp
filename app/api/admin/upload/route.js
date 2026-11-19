import { NextResponse } from 'next/server';
import { verifyAdmin, AuthError } from '@/lib/utils/auth';
import { adminStorage } from '@/lib/firebase/admin';
import crypto from 'crypto';
import path from 'path';

function getBucketCandidates() {
  const projectId =
    process.env.FIREBASE_PROJECT_ID || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || '';
  return Array.from(
    new Set(
      [
        process.env.FIREBASE_STORAGE_BUCKET,
        projectId ? `${projectId}-storage` : null,
        process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
        projectId ? `${projectId}.firebasestorage.app` : null,
        projectId ? `${projectId}.appspot.com` : null,
      ]
        .filter(Boolean)
        .map((b) => String(b).replace(/^gs:\/\//, '').trim())
        .filter(Boolean)
    )
  );
}

export async function POST(request) {
  try {
    await verifyAdmin(request);

    const formData = await request.formData();
    const file = formData.get('file');

    if (!file || typeof file === 'string') {
      return NextResponse.json({ error: 'No se ha proporcionado un archivo válido' }, { status: 400 });
    }

    // Validación de tipo MIME permitida (Anti Unrestricted File Upload - OWASP Top 10)
    const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/svg+xml', 'image/avif'];
    if (!ALLOWED_MIME_TYPES.includes(file.type)) {
      return NextResponse.json({
        error: 'Tipo de archivo no permitido. Solo se admiten imágenes (WEBP, PNG, JPEG, GIF, SVG, AVIF).'
      }, { status: 415 });
    }

    // Validación de tamaño máximo (10MB)
    const MAX_FILE_SIZE = 10 * 1024 * 1024;
    if (file.size && file.size > MAX_FILE_SIZE) {
      return NextResponse.json({
        error: 'El archivo excede el tamaño máximo permitido (10MB).'
      }, { status: 413 });
    }

    const folder = (formData.get('folder') || 'products').toString().replace(/[^a-zA-Z0-9_-]/g, '') || 'products';
    const previousUrl = formData.get('previousUrl');

    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);

    // Nombre semántico y limpio para SEO en Google Images
    const rawSlug = (formData.get('slug') || formData.get('title') || file.name || 'foto')
      .toString()
      .toLowerCase()
      .replace(/\.[^/.]+$/, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 45);
    const safeSlug = rawSlug || 'foto';

    const ext =
      file.type === 'image/webp'
        ? 'webp'
        : file.type === 'image/png'
        ? 'png'
        : file.type === 'image/gif'
        ? 'gif'
        : file.type === 'image/svg+xml'
        ? 'svg'
        : file.type === 'image/avif'
        ? 'avif'
        : 'jpg';
    const filename = `${folder}/${safeSlug}-${Date.now().toString().slice(-6)}_${Math.random().toString(36).substring(2, 6)}.${ext}`;

    const bucketCandidates = getBucketCandidates();
    let publicUrl = null;
    let isStorage = false;
    let lastStorageError = null;

    // 1. Subida a Google Cloud Storage (Firebase Storage) probando los buckets candidatos del proyecto
    if (adminStorage && bucketCandidates.length > 0) {
      for (const candidateName of bucketCandidates) {
        try {
          const bucket = adminStorage.bucket(candidateName);
          const fileRef = bucket.file(filename);
          const downloadToken = crypto.randomUUID();

          await fileRef.save(buffer, {
            resumable: false,
            metadata: {
              contentType: file.type || 'image/webp',
              cacheControl: 'public, max-age=31536000, immutable',
              metadata: {
                firebaseStorageDownloadTokens: downloadToken,
              },
            },
          });

          // Intentar hacer público el objeto si el bucket permite ACLs legacy;
          // en cualquier caso la URL con token de Firebase Storage funciona también con Uniform Bucket-Level Access.
          let isLegacyPublic = false;
          try {
            await fileRef.makePublic();
            isLegacyPublic = true;
          } catch {
            isLegacyPublic = false;
          }

          publicUrl = isLegacyPublic
            ? `https://storage.googleapis.com/${bucket.name}/${filename}`
            : `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodeURIComponent(filename)}?alt=media&token=${downloadToken}`;
          isStorage = true;

          // Eliminación asíncrona de imagen anterior si aplica
          if (
            previousUrl &&
            typeof previousUrl === 'string' &&
            (previousUrl.includes('storage.googleapis.com') || previousUrl.includes('firebasestorage.googleapis.com'))
          ) {
            try {
              let prevPath = null;
              if (previousUrl.includes(`storage.googleapis.com/${bucket.name}/`)) {
                prevPath = previousUrl.split(`storage.googleapis.com/${bucket.name}/`)[1];
              } else if (previousUrl.includes('storage.googleapis.com/')) {
                const parts = previousUrl.split('storage.googleapis.com/')[1].split('/');
                parts.shift();
                prevPath = parts.join('/');
              } else if (previousUrl.includes('/o/')) {
                prevPath = decodeURIComponent(previousUrl.split('/o/')[1].split('?')[0]);
              }

              if (prevPath) {
                prevPath = prevPath.split('?')[0];
                const oldFile = bucket.file(prevPath);
                const [exists] = await oldFile.exists().catch(() => [false]);
                if (exists) {
                  await oldFile.delete().catch(() => {});
                }
              }
            } catch (delErr) {
              console.warn('Aviso: no se pudo eliminar la imagen anterior de Firebase Storage:', delErr.message);
            }
          }

          break;
        } catch (storageErr) {
          lastStorageError = storageErr;
          const errMsg = String(storageErr?.message || '');
          // Si el bucket aún no existe y es el bucket sin puntos (${projectId}-storage), auto-crearlo en EUROPE-SOUTHWEST1 (Madrid)
          if (
            (errMsg.includes('does not exist') || errMsg.includes('not found') || storageErr?.code === 404) &&
            !candidateName.includes('.')
          ) {
            try {
              const newBucket = adminStorage.bucket(candidateName);
              await newBucket.create({ location: 'EUROPE-SOUTHWEST1', standard: true });
              try {
                await newBucket.makePublic();
              } catch {}
              try {
                if (newBucket.iam && typeof newBucket.iam.getPolicy === 'function') {
                  const [policy] = await newBucket.iam.getPolicy({ requestedPolicyVersion: 3 });
                  policy.bindings = policy.bindings || [];
                  if (
                    !policy.bindings.some(
                      (bind) => bind.role === 'roles/storage.objectViewer' && bind.members?.includes('allUsers')
                    )
                  ) {
                    policy.bindings.push({
                      role: 'roles/storage.objectViewer',
                      members: ['allUsers'],
                    });
                    await newBucket.iam.setPolicy(policy);
                  }
                }
              } catch {}
              const fileRef = newBucket.file(filename);
              const downloadToken = crypto.randomUUID();
              await fileRef.save(buffer, {
                resumable: false,
                metadata: {
                  contentType: file.type || 'image/webp',
                  cacheControl: 'public, max-age=31536000, immutable',
                  metadata: {
                    firebaseStorageDownloadTokens: downloadToken,
                  },
                },
              });
              await fileRef.makePublic().catch(() => {});
              publicUrl = `https://storage.googleapis.com/${newBucket.name}/${filename}`;
              isStorage = true;
              break;
            } catch (provisionErr) {
              console.warn(`[Upload] No se pudo auto-provisionar ${candidateName}:`, provisionErr.message);
            }
          }
          console.warn(`[Upload] Intento en bucket ${candidateName} falló:`, storageErr.message);
        }
      }
    }

    // 2. Solo en entorno local de desarrollo (fuera de Vercel) permitir guardado en public/uploads/
    if (!publicUrl && !process.env.VERCEL) {
      try {
        const fsMod = await import('fs');
        const uploadsDir = path.join(process.cwd(), 'public', 'uploads', folder);
        if (!fsMod.existsSync(uploadsDir)) {
          fsMod.mkdirSync(uploadsDir, { recursive: true });
        }
        const baseName = path.basename(filename);
        const localFilePath = path.join(uploadsDir, baseName);
        await fsMod.promises.writeFile(localFilePath, buffer);
        publicUrl = `/uploads/${folder}/${baseName}`;
        isStorage = false;
      } catch (fsErr) {
        console.error('Error guardando archivo en public/uploads:', fsErr);
      }
    }

    if (!publicUrl) {
      return NextResponse.json(
        {
          error:
            lastStorageError?.message ||
            'No se pudo subir la imagen a Firebase Storage. Verifica el bucket configurado en las variables de entorno.',
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      url: publicUrl,
      isStorage,
      filename: path.basename(filename),
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 403 });
    }

    console.error('Error in /api/admin/upload:', error);
    return NextResponse.json({
      error: error.message || 'Error interno del servidor al procesar el archivo'
    }, { status: 500 });
  }
}

export async function DELETE(request) {
  try {
    await verifyAdmin(request);

    const { searchParams } = new URL(request.url);
    let targetUrl = searchParams.get('url');

    if (!targetUrl) {
      try {
        const body = await request.json();
        targetUrl = body?.url;
      } catch (e) {}
    }

    if (!targetUrl || typeof targetUrl !== 'string') {
      return NextResponse.json({ error: 'URL del archivo requerida' }, { status: 400 });
    }

    // Si es un archivo local en /uploads/
    if (targetUrl.startsWith('/uploads/')) {
      try {
        const fsMod = await import('fs');
        const relativePath = targetUrl.replace(/^\/uploads\//, '');
        const localPath = path.join(process.cwd(), 'public', 'uploads', relativePath);
        if (fsMod.existsSync(localPath)) {
          await fsMod.promises.unlink(localPath);
        }
        return NextResponse.json({ success: true, deleted: targetUrl });
      } catch (localErr) {
        console.warn('Aviso: no se pudo borrar archivo local de uploads:', localErr.message);
        return NextResponse.json({ success: false, error: localErr.message }, { status: 200 });
      }
    }

    // Si es un data URL, blob o URL externa, omitir borrado
    if (
      targetUrl.startsWith('data:') ||
      targetUrl.startsWith('blob:') ||
      (!targetUrl.includes('storage.googleapis.com') && !targetUrl.includes('firebasestorage.googleapis.com'))
    ) {
      return NextResponse.json({ success: true, message: 'URL externa o data URL omitida' });
    }

    if (!adminStorage) {
      return NextResponse.json(
        { error: 'Firebase Storage SDK no disponible en el servidor' },
        { status: 503 }
      );
    }

    const bucketCandidates = getBucketCandidates();
    if (bucketCandidates.length === 0) {
      return NextResponse.json(
        { error: 'No hay bucket de Firebase Storage configurado' },
        { status: 400 }
      );
    }

    let resolvedBucketName = bucketCandidates[0];
    let filePath = null;

    if (targetUrl.includes('storage.googleapis.com/')) {
      const parts = targetUrl.split('storage.googleapis.com/')[1].split('/');
      resolvedBucketName = parts.shift() || resolvedBucketName;
      filePath = parts.join('/');
    } else if (targetUrl.includes('/b/') && targetUrl.includes('/o/')) {
      resolvedBucketName = targetUrl.split('/b/')[1].split('/o/')[0] || resolvedBucketName;
      filePath = decodeURIComponent(targetUrl.split('/o/')[1].split('?')[0]);
    } else if (targetUrl.includes('/o/')) {
      filePath = decodeURIComponent(targetUrl.split('/o/')[1].split('?')[0]);
    }

    if (filePath) {
      filePath = filePath.split('?')[0];
      const bucket = adminStorage.bucket(resolvedBucketName);
      const fileRef = bucket.file(filePath);
      const [exists] = await fileRef.exists().catch(() => [false]);
      if (exists) {
        await fileRef.delete().catch(() => {});
      }
    }

    return NextResponse.json({ success: true, deleted: filePath });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 403 });
    }

    console.warn('Error al eliminar archivo de Firebase Storage:', error.message);
    return NextResponse.json({ success: false, error: error.message }, { status: 200 });
  }
}
