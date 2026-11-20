import crypto from 'node:crypto';

export const CONFIDENTIAL_COOKIE_NAME = 'ygt_campus_confidential';
export const CONFIDENTIAL_SESSION_TTL_SECONDS = 4 * 60 * 60;

function getConfiguredConfidentialPassword() {
  return (process.env.CAMPUS_CONFIDENTIAL_PASSWORD || 'orquestador').trim();
}

function getSigningSecret() {
  const raw =
    process.env.CAMPUS_CONFIDENTIAL_SECRET ||
    process.env.FIREBASE_PRIVATE_KEY ||
    process.env.GROQ_API_KEY ||
    'ygt-campus-confidential-dev-secret';
  return crypto.createHash('sha256').update(String(raw)).digest();
}

/**
 * Constant-time verification of the confidential faculty-area password.
 */
export function verifyConfidentialPassword(candidate) {
  if (typeof candidate !== 'string') return false;
  const trimmed = candidate.trim();
  if (!trimmed) return false;

  const expected = getConfiguredConfidentialPassword();
  const a = crypto.createHash('sha256').update(trimmed).digest();
  const b = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

/**
 * Sign an HttpOnly session token scoped to a specific Firebase UID with TTL.
 */
export function createConfidentialSessionToken(uid, nowMs = Date.now()) {
  if (!uid) throw new Error('UID requerido para crear sesión confidencial');
  const expSec = Math.floor(nowMs / 1000) + CONFIDENTIAL_SESSION_TTL_SECONDS;
  const payload = `${String(uid)}.${expSec}`;
  const sig = crypto.createHmac('sha256', getSigningSecret()).update(payload).digest('hex');
  return `${payload}.${sig}`;
}

/**
 * Verify a confidential session token matches the expected UID and is not expired.
 */
export function verifyConfidentialSessionToken(token, expectedUid, nowMs = Date.now()) {
  if (!token || typeof token !== 'string' || !expectedUid) return false;
  const parts = token.split('.');
  if (parts.length !== 3) return false;

  const [uid, expStr, sig] = parts;
  if (uid !== String(expectedUid)) return false;

  const expSec = Number(expStr);
  if (!Number.isFinite(expSec) || expSec <= Math.floor(nowMs / 1000)) return false;

  const expectedSig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(`${uid}.${expStr}`)
    .digest('hex');

  try {
    const sigBuf = Buffer.from(sig, 'hex');
    const expBuf = Buffer.from(expectedSig, 'hex');
    if (sigBuf.length === 0 || sigBuf.length !== expBuf.length) return false;
    return crypto.timingSafeEqual(sigBuf, expBuf);
  } catch {
    return false;
  }
}

/**
 * Check whether the incoming Next.js request carries a valid confidential-area cookie.
 */
export function isConfidentialSessionValid(request, uid, nowMs = Date.now()) {
  const cookieVal = request?.cookies?.get?.(CONFIDENTIAL_COOKIE_NAME)?.value;
  return verifyConfidentialSessionToken(cookieVal, uid, nowMs);
}
