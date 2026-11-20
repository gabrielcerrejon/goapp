import { verifyAuthToken, AuthError } from '@/lib/utils/auth';
import { resolveUidFromSyncToken } from '@/lib/campus/storage';
import { isDevMode } from '@/lib/dev/isDevMode';

export function buildCampusCorsHeaders(request) {
  const origin = request?.headers?.get('origin') || '';
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || '').replace(/\/+$/, '');
  const isAllowed =
    !origin ||
    origin.startsWith('chrome-extension://') ||
    origin.startsWith('extension://') ||
    origin === 'http://localhost:3000' ||
    origin === 'http://127.0.0.1:3000' ||
    origin.endsWith('.vercel.app') ||
    (siteUrl && origin === siteUrl);

  return {
    'Access-Control-Allow-Origin': isAllowed && origin ? origin : '*',
    'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Campus-Sync-Token',
    'Access-Control-Max-Age': '86400',
  };
}

/**
 * Authenticate a Campus Sync request via either X-Campus-Sync-Token (extension)
 * or Firebase ID Token (web dashboard), with dev-mode fallback.
 */
export async function authenticateCampusRequest(request, body = {}) {
  const syncToken = request.headers.get('x-campus-sync-token') || request.headers.get('X-Campus-Sync-Token');
  if (syncToken) {
    const uid = await resolveUidFromSyncToken(syncToken);
    if (!uid) {
      throw new AuthError('Token de vinculación inválido o revocado', 401);
    }
    return { uid, authMethod: 'sync_token' };
  }

  const authHeader = request.headers.get('Authorization') || request.headers.get('authorization');
  if (authHeader?.startsWith('Bearer ')) {
    const decoded = await verifyAuthToken(request);
    return { uid: decoded.uid, authMethod: 'firebase_jwt' };
  }

  if (isDevMode()) {
    const fallbackUid =
      body?.uid ||
      new URL(request.url).searchParams.get('uid') ||
      'dev-user1-static-id-12345';
    return { uid: fallbackUid, authMethod: 'dev_mode' };
  }

  throw new AuthError('Autenticación requerida (X-Campus-Sync-Token o Bearer JWT)', 401);
}
