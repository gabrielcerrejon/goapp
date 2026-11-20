import { adminDB, isFirebaseAdminConfigured } from '@/lib/firebase/admin';
import * as devAdapter from '@/lib/dev/adapter';
import { isDevMode } from '@/lib/dev/isDevMode';
import { encryptField, decryptField } from '@/lib/security/crypto';

const DEFAULT_EXPIRY_MS = 55 * 60 * 1000;

function safeEncrypt(value) {
  const str = String(value || '').trim();
  if (!str) return '';
  try {
    return encryptField(str);
  } catch {
    return str;
  }
}

function safeDecrypt(value) {
  const str = String(value || '').trim();
  if (!str) return '';
  try {
    return decryptField(str);
  } catch {
    return str;
  }
}

function getOAuthClientCredentials() {
  const clientId = (
    process.env.GOOGLE_OAUTH_CLIENT_ID ||
    process.env.GOOGLE_CLIENT_ID ||
    ''
  ).trim();
  const clientSecret = (
    process.env.GOOGLE_OAUTH_CLIENT_SECRET ||
    process.env.GOOGLE_CLIENT_SECRET ||
    ''
  ).trim();
  return clientId && clientSecret ? { clientId, clientSecret } : null;
}

async function readIntegrationDoc(uid) {
  if (!uid) return null;
  if (isDevMode() || !isFirebaseAdminConfigured() || !adminDB) {
    return devAdapter.getDoc(`integrations_${uid}`, 'googleCalendar') || null;
  }
  const snap = await adminDB
    .collection('users')
    .doc(uid)
    .collection('integrations')
    .doc('googleCalendar')
    .get()
    .catch(() => null);
  return snap?.exists ? snap.data() || null : null;
}

async function writeIntegrationDoc(uid, data) {
  if (!uid) return;
  if (isDevMode() || !isFirebaseAdminConfigured() || !adminDB) {
    const existing = devAdapter.getDoc(`integrations_${uid}`, 'googleCalendar') || {};
    devAdapter.setDoc(`integrations_${uid}`, 'googleCalendar', {
      ...existing,
      ...data,
      uid,
    });
    return;
  }
  await adminDB
    .collection('users')
    .doc(uid)
    .collection('integrations')
    .doc('googleCalendar')
    .set(
      {
        ...data,
        uid,
      },
      { merge: true }
    );
}

/**
 * Persists a user's Google Calendar OAuth tokens strictly under `users/{uid}/integrations/googleCalendar`,
 * encrypted with AES-256-GCM when ENCRYPTION_MASTER_KEY is available.
 */
export async function saveUserGoogleCalendarTokens(
  uid,
  { accessToken = '', refreshToken = '', expiresInSec = 3500, email = '', hasWriteScope = true } = {}
) {
  if (!uid) return null;
  const nowMs = Date.now();
  const cleanAccess = String(accessToken || '').trim();
  const cleanRefresh = String(refreshToken || '').trim();
  const ttlMs =
    Number.isFinite(Number(expiresInSec)) && Number(expiresInSec) > 60
      ? Number(expiresInSec) * 1000
      : DEFAULT_EXPIRY_MS;

  const patch = {
    uid,
    connected: true,
    hasWriteScope: Boolean(hasWriteScope),
    updatedAtMs: nowMs,
    updatedAt: new Date(nowMs).toISOString(),
  };

  if (email) {
    patch.providerEmail = String(email).trim().slice(0, 200);
  }
  if (cleanAccess) {
    patch.encryptedAccessToken = safeEncrypt(cleanAccess);
    patch.grantedAtMs = nowMs;
    patch.expiresAtMs = nowMs + ttlMs;
  }
  if (cleanRefresh) {
    patch.encryptedRefreshToken = safeEncrypt(cleanRefresh);
  }

  await writeIntegrationDoc(uid, patch);
  return {
    connected: true,
    hasWriteScope: patch.hasWriteScope,
    expiresAtMs: patch.expiresAtMs || null,
    hasRefreshToken: Boolean(cleanRefresh),
  };
}

/**
 * Silently exchanges a stored per-user refresh_token for a fresh access_token when configured.
 */
export async function refreshGoogleAccessTokenWithRefreshToken(refreshToken, fetchImpl = fetch) {
  const creds = getOAuthClientCredentials();
  const cleanRefresh = String(refreshToken || '').trim();
  if (!creds || !cleanRefresh) return null;

  const params = new URLSearchParams({
    client_id: creds.clientId,
    client_secret: creds.clientSecret,
    refresh_token: cleanRefresh,
    grant_type: 'refresh_token',
  });

  const res = await fetchImpl('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: params.toString(),
  }).catch(() => null);

  if (!res?.ok) return null;
  const data = await res.json().catch(() => null);
  if (!data?.access_token) return null;

  return {
    accessToken: String(data.access_token),
    expiresInSec: Number(data.expires_in) || 3500,
    refreshToken: data.refresh_token ? String(data.refresh_token) : '',
  };
}

/**
 * Resolves the active Google Calendar accessToken strictly for `uid`.
 * - If client passes a non-empty `clientAccessToken`, persists it encrypted for `uid` and returns it.
 * - Otherwise inspects `users/{uid}/integrations/googleCalendar` (and silently refreshes via refresh_token if expired).
 */
export async function getUserGoogleCalendarAccessToken(
  uid,
  { clientAccessToken = '', forceRefresh = false, fetchImpl = fetch } = {}
) {
  if (!uid) return '';
  const direct = String(clientAccessToken || '').trim();
  if (direct) {
    await saveUserGoogleCalendarTokens(uid, {
      accessToken: direct,
      hasWriteScope: true,
    }).catch(() => {});
    return direct;
  }

  const docData = await readIntegrationDoc(uid);
  if (!docData || docData.connected === false) {
    return '';
  }

  const storedAccess = safeDecrypt(docData.encryptedAccessToken);
  const storedRefresh = safeDecrypt(docData.encryptedRefreshToken);
  const expiresAtMs = Number(docData.expiresAtMs || 0);
  const isFresh = Boolean(storedAccess) && (!expiresAtMs || Date.now() < expiresAtMs - 60 * 1000);

  if (!forceRefresh && isFresh) {
    return storedAccess;
  }

  if (storedRefresh) {
    const refreshed = await refreshGoogleAccessTokenWithRefreshToken(storedRefresh, fetchImpl);
    if (refreshed?.accessToken) {
      await saveUserGoogleCalendarTokens(uid, {
        accessToken: refreshed.accessToken,
        refreshToken: refreshed.refreshToken || storedRefresh,
        expiresInSec: refreshed.expiresInSec,
        hasWriteScope: true,
      }).catch(() => {});
      return refreshed.accessToken;
    }
  }

  return forceRefresh ? '' : storedAccess;
}

export async function getUserGoogleCalendarStatus(uid) {
  if (!uid) return { connected: false };
  const docData = await readIntegrationDoc(uid);
  if (!docData || docData.connected === false) {
    return { connected: false };
  }
  const hasAccess = Boolean(docData.encryptedAccessToken);
  const hasRefresh = Boolean(docData.encryptedRefreshToken);
  return {
    connected: hasAccess || hasRefresh,
    hasWriteScope: Boolean(docData.hasWriteScope),
    hasRefreshToken: hasRefresh,
    expiresAtMs: Number(docData.expiresAtMs || 0) || null,
    providerEmail: docData.providerEmail || '',
  };
}

export async function clearUserGoogleCalendarTokens(uid) {
  if (!uid) return;
  await writeIntegrationDoc(uid, {
    connected: false,
    encryptedAccessToken: '',
    encryptedRefreshToken: '',
    expiresAtMs: 0,
    updatedAtMs: Date.now(),
    updatedAt: new Date().toISOString(),
  }).catch(() => {});
}
