import crypto from 'node:crypto';

const ALLOWED_ICAL_HOSTS = new Set([
  'calendar.google.com',
  'www.google.com',
  'outlook.office365.com',
  'outlook.live.com',
]);

function getFeedSigningSecret() {
  const raw =
    process.env.CALENDAR_FEED_SECRET ||
    process.env.FIREBASE_PRIVATE_KEY ||
    process.env.GROQ_API_KEY ||
    'ygt-calendar-feed-dev-secret';
  return crypto.createHash('sha256').update(String(raw)).digest();
}

export function createCalendarFeedSignature(uid) {
  if (!uid) throw new Error('UID requerido para firmar el feed de calendario');
  return crypto
    .createHmac('sha256', getFeedSigningSecret())
    .update(`cal_feed:${String(uid)}`)
    .digest('hex')
    .slice(0, 32);
}

export function verifyCalendarFeedSignature(uid, candidateSig) {
  if (!uid || !candidateSig || typeof candidateSig !== 'string') return false;
  const expected = createCalendarFeedSignature(uid);
  const a = Buffer.from(candidateSig.trim());
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function validateExternalIcalUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('URL de iCal inválida.');
  }
  if (parsed.protocol !== 'https:') {
    throw new Error('La URL privada de iCal debe usar HTTPS.');
  }
  const host = parsed.hostname.toLowerCase();
  const isAllowed =
    ALLOWED_ICAL_HOSTS.has(host) ||
    host.endsWith('.icloud.com') ||
    host.endsWith('.google.com');
  if (!isAllowed) {
    throw new Error('Solo se permiten enlaces .ics de Google Calendar, Outlook o iCloud.');
  }
  return parsed.toString();
}
