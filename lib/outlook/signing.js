/**
 * @file lib/outlook/signing.js
 * Firmas HMAC para el `state` OAuth (anti-CSRF, ligado al UID) y para la llamada
 * interna webhook → procesador. Nunca se confía en un UID que no venga firmado.
 */

import crypto from 'node:crypto';
import { requireEncryptionEnv } from '@/lib/config/env';

const STATE_TTL_MS = 10 * 60 * 1000;

function getSecret() {
  const explicit = String(process.env.OUTLOOK_STATE_SECRET || '').trim();
  if (explicit) return explicit;
  return `outlook-signing:${requireEncryptionEnv().masterKey}`;
}

function b64url(input) {
  return Buffer.from(input).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
}

function fromB64url(input) {
  const s = String(input || '').replace(/-/g, '+').replace(/_/g, '/');
  return Buffer.from(s + '='.repeat((4 - (s.length % 4)) % 4), 'base64').toString('utf8');
}

export function hmac(value) {
  return crypto.createHmac('sha256', getSecret()).update(String(value)).digest('base64url');
}

export function safeEqual(a, b) {
  const ab = Buffer.from(String(a || ''));
  const bb = Buffer.from(String(b || ''));
  return ab.length === bb.length && ab.length > 0 && crypto.timingSafeEqual(ab, bb);
}

export function createOAuthState({ uid, locale = 'es-ES' }, nowMs = Date.now()) {
  const payload = b64url(
    JSON.stringify({ u: uid, l: locale, t: nowMs, n: crypto.randomBytes(8).toString('hex') })
  );
  return `${payload}.${hmac(payload)}`;
}

export function verifyOAuthState(state, nowMs = Date.now()) {
  const [payload, sig] = String(state || '').split('.');
  if (!payload || !sig || !safeEqual(sig, hmac(payload))) return null;
  try {
    const data = JSON.parse(fromB64url(payload));
    if (!data?.u || !Number.isFinite(data.t) || nowMs - data.t > STATE_TTL_MS || data.t > nowMs + 60000) {
      return null;
    }
    return { uid: String(data.u), locale: String(data.l || 'es-ES') };
  } catch {
    return null;
  }
}

/** clientState aleatorio por usuario para la suscripción de Microsoft Graph. */
export function generateClientState() {
  return crypto.randomBytes(24).toString('base64url');
}

export function hashClientState(clientState) {
  return crypto.createHash('sha256').update(String(clientState || '')).digest('hex');
}

export function signInternalUid(uid, nowMs = Date.now()) {
  const payload = `${uid}:${nowMs}`;
  return `${payload}:${hmac(`internal:${payload}`)}`;
}

export function verifyInternalUid(token, nowMs = Date.now()) {
  const parts = String(token || '').split(':');
  if (parts.length < 3) return null;
  const sig = parts.pop();
  const ts = Number(parts.pop());
  const uid = parts.join(':');
  if (!uid || !Number.isFinite(ts) || Math.abs(nowMs - ts) > 5 * 60 * 1000) return null;
  return safeEqual(sig, hmac(`internal:${uid}:${ts}`)) ? uid : null;
}
