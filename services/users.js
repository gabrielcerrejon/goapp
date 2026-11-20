import { auth } from '@/lib/firebase/client';
import * as devAdapter from '@/lib/dev/adapter';
import { isDevMode } from '@/lib/dev/isDevMode';
import { DEFAULT_AVATAR_ID, DEFAULT_AVATAR_URL, resolveAvatarUrl, resolveAvatarId } from '@/lib/constants/avatars';

export { isDevMode };

const userProfileCacheByUid = new Map();
const userProfileInFlightByUid = new Map();
const userProfileSubscribersByUid = new Map();
const USER_PROFILE_TTL_MS = 60 * 60 * 1000;

function persistProfileSessionCache(uid, profile) {
  if (!uid || !profile || typeof window === 'undefined') return;
  try {
    sessionStorage.setItem(`user_profile_cache_${uid}`, JSON.stringify(profile));
  } catch {}
}

function notifyUserProfileUpdated(uid = null, immediateProfile = null) {
  if (uid) {
    if (immediateProfile) {
      userProfileCacheByUid.set(uid, { data: immediateProfile, timestamp: Date.now() });
      persistProfileSessionCache(uid, immediateProfile);
      const subs = userProfileSubscribersByUid.get(uid);
      if (subs) {
        for (const cb of subs) {
          try {
            cb(immediateProfile);
          } catch {}
        }
      }
      return;
    }
    userProfileCacheByUid.delete(uid);
    userProfileInFlightByUid.delete(uid);
  } else {
    userProfileCacheByUid.clear();
    userProfileInFlightByUid.clear();
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('user_profile_updated'));
  }
}

async function fetchUserProfileShared(uid, authUser, forceRefresh = false) {
  if (!uid) return null;
  const now = Date.now();
  const cached = userProfileCacheByUid.get(uid);
  if (!forceRefresh && cached && now - cached.timestamp < USER_PROFILE_TTL_MS) {
    return cached.data;
  }

  if (!forceRefresh && userProfileInFlightByUid.has(uid)) {
    return userProfileInFlightByUid.get(uid);
  }

  const loader = (async () => {
    try {
      const u = authUser || (typeof window !== 'undefined' ? auth?.currentUser : null);
      if (!u || typeof u.getIdToken !== 'function') {
        const fallback = {
          id: uid,
          uid,
          email: u?.email || '',
          displayName: u?.displayName || (u?.email ? u.email.split('@')[0] : 'Usuario'),
          avatarUrl: resolveAvatarUrl(u?.photoURL),
          avatarId: resolveAvatarId(null, u?.photoURL),
          role: 'user',
          isAdmin: false,
        };
        return fallback;
      }

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 10000);

      const token = await u.getIdToken();
      const res = await fetch('/api/user/profile', {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
        signal: controller.signal,
      }).catch(() => {
        clearTimeout(timeoutId);
        return null;
      });
      clearTimeout(timeoutId);

      if (res && res.ok) {
        const json = await res.json().catch(() => ({}));
        if (json.user) {
          userProfileCacheByUid.set(uid, { data: json.user, timestamp: Date.now() });
          persistProfileSessionCache(uid, json.user);
          return json.user;
        }
      }

      const { db } = await import('@/lib/firebase/client');
      if (db && uid) {
        const { doc, getDoc } = await import('firebase/firestore');
        const snap = await getDoc(doc(db, 'users', uid)).catch(() => null);
        if (snap && snap.exists()) {
          const clientData = { id: snap.id, uid, ...snap.data() };
          userProfileCacheByUid.set(uid, { data: clientData, timestamp: Date.now() });
          persistProfileSessionCache(uid, clientData);
          return clientData;
        }
      }

      const fallbackUser = {
        id: uid,
        uid,
        email: u?.email || '',
        displayName: u?.displayName || (u?.email ? u.email.split('@')[0] : 'Usuario'),
        firstName: u?.displayName?.split(' ')[0] || '',
        lastName: u?.displayName?.split(' ').slice(1).join(' ') || '',
        phone: '',
        country: 'España',
        currency: 'EUR',
        language: 'es-ES',
        avatarUrl: resolveAvatarUrl(u?.photoURL),
        avatarId: resolveAvatarId(null, u?.photoURL),
        role: 'user',
        isAdmin: false,
      };
      userProfileCacheByUid.set(uid, { data: fallbackUser, timestamp: Date.now() });
      return fallbackUser;
    } finally {
      userProfileInFlightByUid.delete(uid);
    }
  })();

  userProfileInFlightByUid.set(uid, loader);
  return loader;
}

/**
 * Obtiene el perfil del usuario desde `/api/user/profile` (Admin SDK)
 * deduplicando peticiones concurrentes entre contextos (`CurrencyContext`, `ThemeContext`, `useUser`).
 */
export function getUserRealtime(uid, callback, onError, user) {
  if (isDevMode()) {
    const fetchAndCall = () => {
      const u = devAdapter.getDoc('users', uid);
      callback(u || null);
    };
    fetchAndCall();
    return devAdapter.subscribe('users', fetchAndCall);
  }

  if (!uid) {
    callback(null);
    return () => {};
  }

  let isSubscribed = true;
  if (!userProfileSubscribersByUid.has(uid)) {
    userProfileSubscribersByUid.set(uid, new Set());
  }
  const subs = userProfileSubscribersByUid.get(uid);
  subs.add(callback);

  const cached = userProfileCacheByUid.get(uid);
  if (cached && cached.data) {
    callback(cached.data);
  }

  const load = (force = false) => {
    fetchUserProfileShared(uid, user, force)
      .then((profile) => {
        if (isSubscribed && profile) {
          callback(profile);
        }
      })
      .catch((err) => {
        if (isSubscribed && typeof onError === 'function') {
          onError(err);
        }
      });
  };

  load(false);

  const handler = () => load(true);
  if (typeof window !== 'undefined') {
    window.addEventListener('user_profile_updated', handler);
  }

  return () => {
    isSubscribed = false;
    subs.delete(callback);
    if (typeof window !== 'undefined') {
      window.removeEventListener('user_profile_updated', handler);
    }
  };
}

export async function createUserProfile(uid, data, user = null) {
  const safeAvatarUrl = resolveAvatarUrl(data?.avatarUrl);
  const safeAvatarId = resolveAvatarId(data?.avatarId, safeAvatarUrl);
  const profileData = {
    ...data,
    avatarId: safeAvatarId,
    avatarUrl: safeAvatarUrl,
  };
  if (isDevMode()) {
    const existing = devAdapter.getDoc('users', uid) || {};
    return devAdapter.setDoc('users', uid, {
      role: existing.role || 'user',
      ...existing,
      ...profileData,
      createdAt: existing.createdAt || Date.now(),
    });
  }

  try {
    const u = user || (typeof window !== 'undefined' ? auth?.currentUser : null);
    if (!u || typeof u.getIdToken !== 'function') return;
    const token = await u.getIdToken();
    const effectiveDisplayName =
      data?.displayName || `${data?.firstName || ''} ${data?.lastName || ''}`.trim() || u.displayName || '';

    await fetch('/api/user/profile', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        email: data?.email || u.email || '',
        displayName: effectiveDisplayName,
        data: {
          ...profileData,
          displayName: effectiveDisplayName,
        },
      }),
    });
    notifyUserProfileUpdated(uid);
  } catch (err) {
    console.warn('[Users Service] createUserProfile warning:', err?.message || err);
  }
}

export async function updateUserProfile(uid, data, user) {
  const currentDev = typeof window !== 'undefined' ? devAdapter.getDevUser() : null;
  const effectiveUser = user || currentDev;

  if (isDevMode(effectiveUser)) {
    const existing = devAdapter.getDoc('users', uid) || {};
    const updated = devAdapter.setDoc('users', uid, { ...existing, ...data, updatedAt: Date.now() });
    if (typeof window !== 'undefined') {
      if (currentDev && currentDev.uid === uid) {
        localStorage.setItem('dev_user', JSON.stringify({ ...currentDev, ...updated }));
        window.dispatchEvent(new Event('dev_user_changed'));
      }
    }
    return updated;
  }

  const safeData = { ...data };
  delete safeData.role;
  delete safeData.admin;
  delete safeData.isAdmin;
  delete safeData.stripeCustomerId;
  delete safeData.storeName;
  delete safeData.mainBgColor;

  const authUser = user || (typeof window !== 'undefined' && auth?.currentUser);
  if (!authUser || typeof authUser.getIdToken !== 'function') {
    throw new Error('Debes iniciar sesión para actualizar tu perfil');
  }

  const token = await authUser.getIdToken();
  const res = await fetch('/api/user/profile', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    cache: 'no-store',
    body: JSON.stringify({ uid, data: safeData }),
  }).catch(() => null);

  const nextDisplayName =
    safeData.displayName ||
    (safeData.firstName || safeData.lastName
      ? `${safeData.firstName || ''} ${safeData.lastName || ''}`.trim()
      : '');

  if (nextDisplayName && auth?.currentUser && auth.currentUser.uid === uid) {
    import('firebase/auth')
      .then(({ updateProfile }) => updateProfile(auth.currentUser, { displayName: nextDisplayName }))
      .catch(() => {});
  }

  if (!res || !res.ok) {
    const errJson = res ? await res.json().catch(() => ({})) : {};
    const status = res?.status || 500;
    // Si el servidor devuelve 5xx o hay fallo transitorio, intentar guardado directo como propietario en Firestore cliente
    if (status >= 500 && authUser.uid === uid) {
      try {
        const { db } = await import('@/lib/firebase/client');
        if (db) {
          const { doc, setDoc, serverTimestamp } = await import('firebase/firestore');
          const clientSafe = { ...safeData };
          delete clientSafe.permissions;
          delete clientSafe.customClaims;
          delete clientSafe.currency;
          delete clientSafe.language;
          delete clientSafe.accentColor;
          delete clientSafe.avatarId;
          delete clientSafe.notificaciones_email;
          delete clientSafe.preferences;
          if (nextDisplayName) {
            clientSafe.displayName = nextDisplayName;
          }
          await setDoc(
            doc(db, 'users', uid),
            { ...clientSafe, updatedAtMs: Date.now(), updatedAt: serverTimestamp() },
            { merge: true }
          );
          const existingCached = userProfileCacheByUid.get(uid)?.data || {};
          const merged = { ...existingCached, ...safeData, ...(nextDisplayName ? { displayName: nextDisplayName } : {}), updatedAtMs: Date.now() };
          notifyUserProfileUpdated(uid, merged);
          return merged;
        }
      } catch (clientFallbackErr) {
        console.warn('[Users Service] Client Firestore fallback failed:', clientFallbackErr?.message);
      }
    }
    throw new Error(errJson.error || 'Error al guardar el perfil en el servidor');
  }

  const resJson = await res.json().catch(() => ({}));
  const existingCached = userProfileCacheByUid.get(uid)?.data || {};
  const mergedProfile = resJson.user || {
    ...existingCached,
    ...safeData,
    ...(nextDisplayName ? { displayName: nextDisplayName } : {}),
    updatedAtMs: Date.now(),
  };
  notifyUserProfileUpdated(uid, mergedProfile);
  return mergedProfile;
}

let cachedAdminUsers = null;

export function getAllUsersRealtime(callback, onError, user) {
  if (isDevMode()) {
    const fetchAndCall = () => {
      callback(devAdapter.getCollectionArray('users'));
    };
    fetchAndCall();
    return devAdapter.subscribe('users', fetchAndCall);
  }

  if (cachedAdminUsers && Array.isArray(cachedAdminUsers)) {
    callback(cachedAdminUsers);
  }

  const authUser = user || (typeof window !== 'undefined' && auth?.currentUser);
  let isSubscribed = true;

  const fetchViaApi = async () => {
    try {
      const u = authUser || auth?.currentUser;
      if (!u) return false;
      const token = await u.getIdToken();
      const res = await fetch('/api/admin/users', {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      if (res.ok) {
        const json = await res.json();
        if (isSubscribed && Array.isArray(json.users)) {
          cachedAdminUsers = json.users;
          callback(json.users);
          return true;
        }
      }
    } catch (e) {
      if (isSubscribed && typeof onError === 'function') {
        onError(e);
      }
    }
    return false;
  };

  fetchViaApi();

  return () => {
    isSubscribed = false;
  };
}

export async function setAdminRole(currentUser, uid, isAdmin) {
  if (isDevMode(currentUser)) {
    const existing = devAdapter.getDoc('users', uid) || {};
    return devAdapter.setDoc('users', uid, { ...existing, role: isAdmin ? 'admin' : 'user' });
  }
  const token = await currentUser.getIdToken();
  const res = await fetch('/api/admin/set-admin', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ uid, isAdmin }),
  });
  if (!res.ok) throw new Error('Failed to update role');
}
