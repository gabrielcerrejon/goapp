/**
 * High-performance client-side image optimizer and universal Firebase Storage uploader.
 *
 * 1. Resizes camera/high-res photos client-side to max 1200x1200px (or 1920x1920px for backgrounds)
 *    and converts to WebP/PNG/JPEG.
 * 2. Uploads directly to Firebase Storage via /api/admin/upload (with automatic fallback to Firebase
 *    Client Storage SDK if needed) and returns the clean public URL, preventing Base64 strings from
 *    bloating Firestore documents.
 */

export const MAX_PRODUCT_IMAGES = 5;
export const MAX_BACKGROUND_IMAGE_SIZE = 10 * 1024 * 1024; // 10MB
export const MAX_BACKGROUND_GIF_SIZE = 5 * 1024 * 1024; // 5MB (límite para GIFs animados tanto en portadas de categorías como en fondos del editor)

/**
 * Sube un Blob/File comprimido a Firebase Storage a través de /api/admin/upload
 * (con respaldo directo al SDK de cliente de Firebase Storage si fuera necesario).
 * @param {Blob|File} blob
 * @param {Object} options
 * @returns {Promise<{url: string, isStorage: boolean, isLocal?: boolean} | null>}
 */
export async function uploadBlobToStorage(blob, options = {}) {
  if (typeof window === 'undefined' || !blob) return null;

  const folder = (options.folder || 'products').toString().replace(/[^a-zA-Z0-9_-]/g, '') || 'products';
  const ext = (options.format || 'webp').replace(/^image\//, '') || 'webp';
  const rawName = (options.slug || options.title || options.name || blob.name || 'imagen')
    .toString()
    .toLowerCase()
    .replace(/\.[^/.]+$/, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 45) || 'imagen';
  const fileName = `${rawName}.${ext}`;

  // 1. Resolver usuario autenticado automáticamente si no se pasó por parámetro
  let authUser = options.user || null;
  if (!authUser && typeof window !== 'undefined') {
    try {
      const clientMod = await import('@/lib/firebase/client');
      if (clientMod?.auth) {
        if (typeof clientMod.auth.authStateReady === 'function') {
          await clientMod.auth.authStateReady().catch(() => {});
        }
        authUser = clientMod.auth.currentUser || null;
      }
    } catch {}
  }

  let token = null;
  if (authUser && typeof authUser.getIdToken === 'function') {
    try {
      token = await authUser.getIdToken();
    } catch {}
  }

  if (!token && typeof window !== 'undefined') {
    try {
      const clientMod = await import('@/lib/firebase/client');
      if (clientMod?.auth?.currentUser && typeof clientMod.auth.currentUser.getIdToken === 'function') {
        token = await clientMod.auth.currentUser.getIdToken().catch(() => null);
      }
    } catch {}
  }

  // 2. Subida principal mediante el endpoint administrativo /api/admin/upload (Firebase Admin Storage)
  try {
    const formData = new FormData();
    formData.append('file', blob, fileName);
    formData.append('folder', folder);
    formData.append('slug', rawName);
    if (options.title) formData.append('title', options.title);
    if (options.previousUrl) formData.append('previousUrl', options.previousUrl);

    const headers = {};
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 12000);

    const res = await fetch('/api/admin/upload', {
      method: 'POST',
      headers,
      body: formData,
      signal: controller.signal,
    }).finally(() => clearTimeout(timeoutId));

    if (res.ok) {
      const data = await res.json();
      if (data?.url && !data.url.startsWith('data:')) {
        return {
          url: data.url,
          isStorage: Boolean(data.isStorage),
          isLocal: Boolean(data.isLocal),
        };
      }
    }
  } catch (apiErr) {
    console.warn('[uploadBlobToStorage] Aviso en /api/admin/upload:', apiErr?.message);
  }

  // 3. Respaldo directo con Firebase Client Storage SDK (si está configurado y autenticado)
  try {
    const { storage } = await import('@/lib/firebase/client');
    if (storage) {
      const { ref, uploadBytes, getDownloadURL } = await import('firebase/storage');
      const storagePath = `${folder}/${rawName}-${Date.now().toString().slice(-6)}_${Math.random().toString(36).substring(2, 6)}.${ext}`;
      const storageRef = ref(storage, storagePath);
      await uploadBytes(storageRef, blob, {
        contentType: blob.type || `image/${ext}`,
        cacheControl: 'public, max-age=31536000, immutable',
      });
      const downloadUrl = await getDownloadURL(storageRef);
      if (downloadUrl) {
        return {
          url: downloadUrl,
          isStorage: true,
          isLocal: false,
        };
      }
    }
  } catch (clientStorageErr) {
    console.warn('[uploadBlobToStorage] Aviso en Firebase Client Storage:', clientStorageErr?.message);
  }

  return null;
}

/**
 * Optimizes an image File using HTML5 Canvas and transparently uploads it to Firebase Storage
 * so callers receive a clean public URL instead of a heavy Base64 string.
 * @param {File|Blob} file 
 * @param {Object} options 
 * @returns {Promise<{url: string, dataUrl: string, blob: Blob, width: number, height: number, size: number, format: string, isStorage: boolean}>}
 */
export function optimizeImage(file, options = {}) {
  const {
    maxWidth = 1200,
    maxHeight = 1200,
    quality = 0.82,
  } = options;

  return new Promise((resolve, reject) => {
    if (!file || (!file.type?.startsWith('image/') && !file.name?.toLowerCase().endsWith('.svg'))) {
      return reject(new Error('El archivo seleccionado no es una imagen válida.'));
    }

    // Temporizador de seguridad estricto (12s): jamás congelar la UI del panel de administración
    const safetyTimer = setTimeout(() => {
      reject(new Error('Tiempo de espera superado al procesar la imagen (12s).'));
    }, 12000);

    const safeResolve = (payload) => {
      clearTimeout(safetyTimer);
      resolve(payload);
    };

    const safeReject = (err) => {
      clearTimeout(safetyTimer);
      reject(err);
    };

    // 1. Tratamiento vectorial nativo para SVG: no rasterizar con Canvas para no pixelar ni bloquearse por falta de viewBox
    const isSvg = file.type === 'image/svg+xml' || (typeof file.name === 'string' && file.name.toLowerCase().endsWith('.svg'));
    if (isSvg) {
      (async () => {
        try {
          if (!options._skipAutoUpload && options.upload !== false) {
            const uploaded = await uploadBlobToStorage(file, {
              ...options,
              format: 'svg',
              name: options.name || file.name || 'vector-logo',
            });
            if (uploaded?.url) {
              return safeResolve({
                url: uploaded.url,
                dataUrl: uploaded.url,
                blob: file,
                width: 400,
                height: 200,
                size: file.size,
                format: 'svg',
                isStorage: true,
              });
            }
          }

          const reader = new FileReader();
          reader.onerror = () => safeReject(new Error('Error al leer el archivo SVG.'));
          reader.onload = () => {
            const rawUrl = typeof reader.result === 'string' ? reader.result : '';
            safeResolve({
              url: rawUrl,
              dataUrl: rawUrl,
              blob: file,
              width: 400,
              height: 200,
              size: file.size,
              format: 'svg',
              isStorage: false,
            });
          };
          reader.readAsDataURL(file);
        } catch (svgErr) {
          safeReject(svgErr);
        }
      })();
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => safeReject(new Error('Error al leer el archivo de imagen.'));
    reader.onload = (e) => {
      const img = new Image();
      img.onerror = () => safeReject(new Error('Error al decodificar la imagen.'));
      img.onload = () => {
        let width = img.naturalWidth || img.width;
        let height = img.naturalHeight || img.height;

        // Si las dimensiones son inválidas o 0, subir archivo original directamente
        if (!width || !height || width <= 0 || height <= 0) {
          (async () => {
            try {
              if (!options._skipAutoUpload && options.upload !== false) {
                const uploaded = await uploadBlobToStorage(file, options);
                if (uploaded?.url) {
                  return safeResolve({
                    url: uploaded.url,
                    dataUrl: uploaded.url,
                    blob: file,
                    width: 800,
                    height: 400,
                    size: file.size,
                    format: options.format?.replace('image/', '') || 'png',
                    isStorage: true,
                  });
                }
              }
              safeResolve({
                url: String(e.target?.result || ''),
                dataUrl: String(e.target?.result || ''),
                blob: file,
                width: 800,
                height: 400,
                size: file.size,
                format: options.format?.replace('image/', '') || 'png',
                isStorage: false,
              });
            } catch (err) {
              safeReject(err);
            }
          })();
          return;
        }

        // Calculate aspect-ratio preserving dimensions
        if (width > maxWidth || height > maxHeight) {
          const ratio = Math.min(maxWidth / width, maxHeight / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext('2d');
        if (!ctx) {
          return safeReject(new Error('No se pudo inicializar el contexto de imagen.'));
        }

        // High quality downsampling
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';

        // Draw image onto canvas
        ctx.drawImage(img, 0, 0, width, height);

        // Try requested format or WebP first; fallback to png or jpeg
        let format = options.format || 'image/webp';
        let rawDataUrl = canvas.toDataURL(format, quality);
        if (!rawDataUrl.startsWith(`data:${format}`)) {
          format = options.format === 'image/png' ? 'image/png' : 'image/jpeg';
          rawDataUrl = canvas.toDataURL(format, quality);
        }

        const cleanFormat = format.replace('image/', '');

        canvas.toBlob(
          async (blob) => {
            try {
              const finalBlob = blob || file;
              const computedSize = finalBlob.size || Math.round(rawDataUrl.length * 0.75);

              if (!options._skipAutoUpload && options.upload !== false) {
                const uploaded = await uploadBlobToStorage(finalBlob, {
                  ...options,
                  format: cleanFormat,
                  name: options.name || file.name || 'imagen',
                });
                if (uploaded?.url) {
                  return safeResolve({
                    url: uploaded.url,
                    dataUrl: uploaded.url,
                    blob: finalBlob,
                    width,
                    height,
                    size: computedSize,
                    format: cleanFormat,
                    isStorage: true,
                  });
                }
              }

              safeResolve({
                url: rawDataUrl,
                dataUrl: rawDataUrl,
                blob: finalBlob,
                width,
                height,
                size: computedSize,
                format: cleanFormat,
                isStorage: false,
              });
            } catch (blobErr) {
              safeResolve({
                url: rawDataUrl,
                dataUrl: rawDataUrl,
                blob: blob || file,
                width,
                height,
                size: Math.round(rawDataUrl.length * 0.75),
                format: cleanFormat,
                isStorage: false,
              });
            }
          },
          format,
          quality
        );
      };

      img.src = e.target.result;
    };

    reader.readAsDataURL(file);
  });
}

/**
 * Universal product/section/brand/category image uploader to Firebase Storage.
 * @param {File} file 
 * @param {Object} user Firebase Auth User (optional - auto-detected if omitted)
 * @param {Object} options
 * @returns {Promise<{url: string, isStorage: boolean, size: number, format: string}>}
 */
export async function processAndUploadProductImage(file, user = null, options = {}) {
  const isGif = file?.type === 'image/gif' || file?.name?.toLowerCase().endsWith('.gif');
  if (isGif) {
    return processAndUploadBackgroundImage(file, user, options.previousUrl || null, options.folder || 'products');
  }

  // 1. Optimize image locally in client (WebP 82%, max 1200x1200 default)
  const optimized = await optimizeImage(file, {
    maxWidth: options.maxWidth || 1200,
    maxHeight: options.maxHeight || 1200,
    quality: options.quality || 0.82,
    format: options.format,
    _skipAutoUpload: true,
  });

  // 2. Upload to Firebase Storage via /api/admin/upload (or Client Storage SDK fallback)
  const uploaded = await uploadBlobToStorage(optimized.blob, {
    user,
    folder: options.folder || 'products',
    slug: options.slug,
    title: options.title,
    name: options.name || file.name,
    previousUrl: options.previousUrl,
    format: optimized.format,
  });

  if (uploaded?.url) {
    return {
      url: uploaded.url,
      isStorage: Boolean(uploaded.isStorage),
      isLocal: Boolean(uploaded.isLocal),
      size: optimized.size,
      format: optimized.format,
    };
  }

  // 3. Fallback solo en modo dev/offline sin backend de Storage accesible
  return {
    url: optimized.dataUrl,
    isStorage: false,
    size: optimized.size,
    format: optimized.format,
  };
}

/**
 * Elimina un archivo previamente subido a Firebase Storage (por URL pública).
 * Si la URL no es de Firebase (ej. data URL, blob o URL externa como Unsplash), no hace nada.
 * @param {string} url URL del archivo a eliminar
 * @param {Object} user Firebase Auth User (opcional)
 * @returns {Promise<boolean>}
 */
export async function deleteStorageFile(url, user) {
  if (!url || typeof url !== 'string') return false;

  // Evitar llamadas innecesarias para URLs locales o externas
  if (
    url.startsWith('data:') ||
    url.startsWith('blob:') ||
    (!url.includes('storage.googleapis.com') && !url.includes('firebasestorage.googleapis.com') && !url.startsWith('/uploads/'))
  ) {
    return true;
  }

  // 1. Intentar borrado seguro mediante la API de administración
  if (user && typeof user.getIdToken === 'function') {
    try {
      const token = await user.getIdToken();
      const res = await fetch(`/api/admin/upload?url=${encodeURIComponent(url)}`, {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      if (res.ok) {
        return true;
      }
    } catch (err) {
      console.warn('Fallo en borrado mediante API de admin, intentando fallback de cliente:', err.message);
    }
  }

  // 2. Intentar borrado mediante el SDK de cliente de Firebase Storage
  try {
    const { storage } = await import('@/lib/firebase/client');
    const { ref, deleteObject } = await import('firebase/storage');
    if (storage) {
      const storageRef = ref(storage, url);
      await deleteObject(storageRef);
      return true;
    }
  } catch (clientErr) {
    console.warn('Aviso: borrado de cliente omitido o fallido:', clientErr.message);
  }

  return false;
}

/**
 * Lee un archivo GIF directamente como Data URL (hasta 5 MB) preservando todos los fotogramas y la animación.
 * @param {File|Blob} file Archivo GIF
 * @returns {Promise<string>} Data URL del GIF
 */
export function readGifAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    if (!file) return reject(new Error('No se ha seleccionado ningún archivo.'));
    if (file.size > MAX_BACKGROUND_GIF_SIZE) {
      return reject(new Error('El archivo GIF excede el tamaño máximo permitido de 5 MB.'));
    }
    const reader = new FileReader();
    reader.onload = (e) => resolve(e.target?.result);
    reader.onerror = () => reject(new Error('Error al leer el archivo GIF.'));
    reader.readAsDataURL(file);
  });
}

/**
 * Optimizador y subidor universal de imágenes de fondo para secciones.
 * - Soporta imágenes de hasta 10 MB y GIFs de hasta 5 MB.
 * - Para fotos/imágenes estáticas: comprime y reduce a WebP 1920px (máximo ahorro de espacio, hasta 98% de reducción).
 * - Para GIFs animados: conserva la animación intacta sin aplanar frames y sube a almacenamiento seguro.
 * - Funciona 100% de manera autónoma con fallback inmediato a Data URL (cero necesidad de Firebase Storage).
 * 
 * @param {File} file Archivo a subir
 * @param {Object} user Firebase Auth User (opcional)
 * @param {string|null} previousUrl URL de la imagen de fondo anterior a eliminar de Firebase Storage
 * @returns {Promise<{url: string, isStorage: boolean, size: number, format: string}>}
 */
export async function processAndUploadBackgroundImage(
  file,
  user = null,
  previousUrl = null,
  folder = 'backgrounds'
) {
  if (!file) {
    throw new Error('No se ha seleccionado ningún archivo.');
  }

  const isGif = file.type === 'image/gif' || file.name?.toLowerCase().endsWith('.gif');
  const maxAllowedSize = isGif ? MAX_BACKGROUND_GIF_SIZE : MAX_BACKGROUND_IMAGE_SIZE;

  if (file.size > maxAllowedSize) {
    throw new Error(
      isGif
        ? 'El archivo GIF excede el tamaño máximo permitido de 5 MB.'
        : 'El archivo excede el tamaño máximo permitido de 10 MB.'
    );
  }

  let uploadBlob = file;
  let uploadFormat = isGif ? 'gif' : 'webp';
  let finalSize = file.size;
  let fallbackDataUrl = null;

  if (isGif) {
    // Para GIFs animados, preservamos el archivo original sin pasarlo por Canvas para no destruir la animación
    uploadBlob = file;
    uploadFormat = 'gif';
  } else {
    // Para imágenes estáticas (JPG, PNG, WebP), optimizar al máximo con Canvas (WebP 1920x1920 máx, 82% calidad)
    const optimized = await optimizeImage(file, {
      maxWidth: 1920,
      maxHeight: 1920,
      quality: 0.82,
      _skipAutoUpload: true,
    });
    uploadBlob = optimized.blob;
    uploadFormat = optimized.format || 'webp';
    finalSize = optimized.size;
    fallbackDataUrl = optimized.dataUrl;
  }

  // Si había una imagen anterior en Firebase Storage, intentar borrarla en segundo plano
  if (previousUrl && typeof previousUrl === 'string' && previousUrl.trim()) {
    deleteStorageFile(previousUrl, user).catch((err) => {
      console.warn('Aviso: borrado de imagen previa omitido:', err?.message);
    });
  }

  // 1. Subir a Firebase Storage mediante /api/admin/upload (o Client Storage SDK fallback)
  const uploaded = await uploadBlobToStorage(uploadBlob, {
    user,
    folder: folder || 'backgrounds',
    name: file.name || 'fondo',
    previousUrl,
    format: uploadFormat,
  });

  if (uploaded?.url) {
    return {
      url: uploaded.url,
      isStorage: Boolean(uploaded.isStorage),
      size: finalSize,
      format: uploadFormat,
    };
  }

  // 2. Fallback solo en modo dev/offline sin backend de Storage accesible
  if (!fallbackDataUrl && isGif) {
    fallbackDataUrl = await readGifAsDataUrl(file);
  }

  if (fallbackDataUrl) {
    return {
      url: fallbackDataUrl,
      isStorage: false,
      size: finalSize,
      format: uploadFormat,
    };
  }

  throw new Error('No se pudo procesar el archivo seleccionado.');
}

