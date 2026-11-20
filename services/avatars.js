import { db, auth, storage } from '@/lib/firebase/client';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import * as devAdapter from '@/lib/dev/adapter';
import { isDevMode } from '@/lib/dev/isDevMode';
import { uploadFile } from '@/services/storage';

export {
  PRESET_AVATARS,
  DEFAULT_AVATAR_ID,
  DEFAULT_AVATAR,
  DEFAULT_AVATAR_URL,
  resolveAvatarUrl,
  resolveAvatarId,
} from '@/lib/constants/avatars';

// Valores por defecto de configuración de avatares en Firestore: settings/avatars
export const DEFAULT_AVATAR_SETTINGS = {
  allowCustomUpload: true,  // Subida directa de foto de perfil propia habilitada para todos los usuarios
  customAvatars: [],        // Hasta 30 avatares 1:1 adicionales subidos por el admin
  deletedPresetIds: [],     // IDs de avatares predeterminados eliminados/ocultos por el admin
  presetNames: {},          // Mapeo { 'preset-1': 'Nuevo Nombre' } para nombres personalizados
};

/**
 * Comprime y recorta una imagen subida a formato cuadrado 1:1 ultra-ligero (WebP/JPEG, ~15-25KB)
 * @param {File} file 
 * @param {number} maxSize Tamaño máximo en píxeles (ancho y alto, e.g. 256px)
 * @param {number} quality Calidad de compresión (0.80 - 0.88)
 * @returns {Promise<string>} Data URL en base64 de la imagen comprimida
 */
export async function compressImageToSquare(file, maxSize = 256, quality = 0.84) {
  return new Promise((resolve, reject) => {
    if (!file || !file.type.startsWith('image/')) {
      return reject(new Error('El archivo seleccionado debe ser una imagen'));
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Error al leer el archivo de imagen'));
    reader.onload = (e) => {
      const img = new Image();
      img.onerror = () => reject(new Error('Error al procesar la imagen'));
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          const minDim = Math.min(img.width, img.height);
          
          // Recorte centrado 1:1
          const sx = (img.width - minDim) / 2;
          const sy = (img.height - minDim) / 2;

          const targetSize = Math.min(maxSize, Math.max(minDim, 128));
          canvas.width = targetSize;
          canvas.height = targetSize;

          const ctx = canvas.getContext('2d');
          if (!ctx) {
            return reject(new Error('No se pudo inicializar el contexto de imagen'));
          }

          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';

          // Dibujar el cuadrado centrado
          ctx.drawImage(img, sx, sy, minDim, minDim, 0, 0, targetSize, targetSize);

          // Probar compresión WebP; si el navegador no lo soporta, fallback a JPEG
          let dataUrl = canvas.toDataURL('image/webp', quality);
          if (!dataUrl.startsWith('data:image/webp')) {
            dataUrl = canvas.toDataURL('image/jpeg', quality);
          }
          resolve(dataUrl);
        } catch (err) {
          reject(err);
        }
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Comprime y recorta una imagen subida a formato cuadrado 1:1 retornando un Blob WebP para Firebase Storage
 * @param {File} file 
 * @param {number} maxSize Tamaño máximo en píxeles
 * @param {number} quality Calidad de compresión
 * @returns {Promise<Blob>}
 */
export async function compressImageToSquareBlob(file, maxSize = 256, quality = 0.84) {
  return new Promise((resolve, reject) => {
    if (!file || !file.type.startsWith('image/')) {
      return reject(new Error('El archivo seleccionado debe ser una imagen'));
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Error al leer el archivo de imagen'));
    reader.onload = (e) => {
      const img = new Image();
      img.onerror = () => reject(new Error('Error al procesar la imagen'));
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          const minDim = Math.min(img.width, img.height);
          const sx = (img.width - minDim) / 2;
          const sy = (img.height - minDim) / 2;
          const targetSize = Math.min(maxSize, Math.max(minDim, 128));
          canvas.width = targetSize;
          canvas.height = targetSize;

          const ctx = canvas.getContext('2d');
          if (!ctx) return reject(new Error('No se pudo inicializar el contexto de imagen'));
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(img, sx, sy, minDim, minDim, 0, 0, targetSize, targetSize);

          canvas.toBlob((blob) => {
            if (blob) resolve(blob);
            else reject(new Error('No se pudo generar el archivo comprimido del avatar'));
          }, 'image/webp', quality);
        } catch (err) {
          reject(err);
        }
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Sube una imagen de avatar a Firebase Storage y retorna la URL pública HTTPS.
 * Rechaza la subida si Firebase Storage no está disponible para evitar almacenar Base64 data: URLs en Firestore.
 */
export async function uploadAvatarImage(file, folder = 'avatars', user = null) {
  const blob = await compressImageToSquareBlob(file, 256, 0.84);
  const filename = `avatar-${Date.now()}-${Math.random().toString(36).substring(2, 7)}.webp`;

  // 1. Vía Admin API /api/admin/upload si el usuario tiene sesión
  const authUser = user || (typeof window !== 'undefined' && auth?.currentUser);
  if (authUser && typeof authUser.getIdToken === 'function') {
    try {
      const token = await authUser.getIdToken();
      const formData = new FormData();
      formData.append('file', blob, filename);
      formData.append('folder', folder);

      const res = await fetch('/api/admin/upload', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      });

      if (res.ok) {
        const json = await res.json();
        if (json?.url) return json.url;
      } else {
        const errJson = await res.json().catch(() => ({}));
        if (res.status === 503) {
          throw new Error('Firebase Storage no está configurado en el servidor.');
        }
        if (errJson.error) {
          throw new Error(errJson.error);
        }
      }
    } catch (apiErr) {
      if (apiErr.message?.includes('Storage')) throw apiErr;
      console.warn('[Avatar Service] API upload notice:', apiErr.message);
    }
  }

  // 2. Vía Client Storage SDK si está disponible
  if (storage) {
    const storagePath = `settings/${folder}/${filename}`;
    const url = await uploadFile(storagePath, blob);
    if (url) return url;
  }

  throw new Error('Firebase Storage no está disponible ni configurado. No se pueden subir imágenes sin almacenamiento en la nube.');
}

/**
 * Obtener configuración de avatares en tiempo real desde Firestore (settings/avatars)
 */
export function getAvatarSettingsRealtime(callback, onError) {
  if (isDevMode()) {
    const fetchAndCall = () => {
      const d = devAdapter.getDoc('settings', 'avatars');
      callback(d ? { ...DEFAULT_AVATAR_SETTINGS, ...d } : DEFAULT_AVATAR_SETTINGS);
    };
    fetchAndCall();
    return devAdapter.subscribe('settings', fetchAndCall);
  }

  let active = true;
  fetchAvatarSettings()
    .then((settings) => {
      if (active && settings) callback(settings);
    })
    .catch((err) => {
      if (active) {
        callback(DEFAULT_AVATAR_SETTINGS);
        if (typeof onError === 'function') onError(err);
      }
    });

  return () => {
    active = false;
  };
}

/**
 * Consulta puntual de configuración de avatares
 */
export async function fetchAvatarSettings() {
  if (isDevMode()) {
    const saved = devAdapter.getDoc('settings', 'avatars');
    return saved ? { ...DEFAULT_AVATAR_SETTINGS, ...saved } : DEFAULT_AVATAR_SETTINGS;
  }

  if (db) {
    try {
      const snap = await getDoc(doc(db, 'settings', 'avatars'));
      if (snap.exists()) {
        return { ...DEFAULT_AVATAR_SETTINGS, ...snap.data() };
      }
    } catch (e) {
      console.warn('[Avatar Service] Direct Firestore getDoc error:', e);
    }
  }

  try {
    const res = await fetch('/api/settings/avatars');
    if (res.ok) {
      const json = await res.json();
      return json.settings || DEFAULT_AVATAR_SETTINGS;
    }
  } catch (apiErr) {
    console.warn('[Avatar Service] API fetch error:', apiErr);
  }

  return DEFAULT_AVATAR_SETTINGS;
}

/**
 * Actualizar la configuración de avatares (Solo Admin)
 * @param {Object} newSettings { allowCustomUpload, customAvatars }
 * @param {Object} user Firebase Auth user
 */
export const fetchPublicAvatarSettings = fetchAvatarSettings;

export async function updateAvatarSettings(newSettings, user) {
  const currentDev = typeof window !== 'undefined' ? devAdapter.getDevUser() : null;
  const effectiveUser = user || currentDev;

  const sanitized = {
    allowCustomUpload: Boolean(newSettings.allowCustomUpload),
    customAvatars: (newSettings.customAvatars || []).slice(0, 30).map((a) => ({
      id: String(a.id),
      name: String(a.name || 'Avatar').trim().slice(0, 40),
      url: a.url,
      createdAt: a.createdAt || Date.now(),
    })),
    deletedPresetIds: Array.isArray(newSettings.deletedPresetIds)
      ? newSettings.deletedPresetIds.map(String)
      : [],
    presetNames:
      typeof newSettings.presetNames === 'object' && newSettings.presetNames !== null
        ? Object.fromEntries(
            Object.entries(newSettings.presetNames).map(([k, v]) => [
              String(k),
              String(v).trim().slice(0, 40),
            ])
          )
        : {},
  };

  if (isDevMode(effectiveUser)) {
    devAdapter.setDoc('settings', 'avatars', { ...sanitized, updatedAt: Date.now() });
    return sanitized;
  }

  let savedToServer = false;
  let serverError = null;

  // 1. Guardado prioritario con Admin SDK en el servidor
  const authUser = user || (typeof window !== 'undefined' && auth?.currentUser);
  if (authUser && typeof authUser.getIdToken === 'function') {
    try {
      const token = await authUser.getIdToken();
      const res = await fetch('/api/admin/settings/avatars', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ settings: sanitized }),
      });
      if (res.ok) {
        savedToServer = true;
      } else {
        const errJson = await res.json().catch(() => ({}));
        serverError = new Error(errJson.error || 'Error al guardar configuración de avatares');
      }
    } catch (err) {
      console.warn('[Avatar Service] PUT /api/admin/settings/avatars notice:', err);
      serverError = err;
    }
  }

  // 2. Sincronización directa en cliente si Firestore está disponible
  if (!savedToServer && db) {
    try {
      const docRef = doc(db, 'settings', 'avatars');
      await setDoc(docRef, { ...sanitized, updatedAt: new Date().toISOString() }, { merge: true });
      savedToServer = true;
    } catch (fsErr) {
      console.warn('[Avatar Service] Client setDoc notice:', fsErr.message);
      if (!savedToServer) throw fsErr;
    }
  }

  if (savedToServer) return sanitized;
  if (serverError) throw serverError;
  throw new Error('No se pudo guardar la configuración de avatares en Firestore');
}
