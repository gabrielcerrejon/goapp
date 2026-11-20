import crypto from 'node:crypto';

function base64UrlEncode(buf) {
  return Buffer.from(buf)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function base64UrlDecode(str) {
  const norm = String(str || '')
    .replace(/-/g, '+')
    .replace(/_/g, '/');
  const pad = (4 - (norm.length % 4)) % 4;
  return Buffer.from(norm + '='.repeat(pad), 'base64');
}

function hmacSha256(key, data) {
  return crypto.createHmac('sha256', key).update(data).digest();
}

function hkdfExpand(prk, info, length) {
  const hash = crypto
    .createHmac('sha256', prk)
    .update(Buffer.concat([info, Buffer.from([0x01])]))
    .digest();
  return hash.subarray(0, length);
}

/**
 * Generates an ephemeral or persisted P-256 VAPID keypair in URL-safe base64 format
 * compatible with Web Push (PushManager.subscribe applicationServerKey).
 */
export function generateVapidKeyPair() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', {
    namedCurve: 'P-256',
  });
  const jwk = privateKey.export({ format: 'jwk' });
  const x = base64UrlDecode(jwk.x);
  const y = base64UrlDecode(jwk.y);
  const d = base64UrlDecode(jwk.d);

  // Uncompressed SEC1 point: 0x04 || X (32) || Y (32)
  const rawPublic = Buffer.concat([Buffer.from([0x04]), x, y]);
  return {
    publicKey: base64UrlEncode(rawPublic),
    privateKey: base64UrlEncode(d),
    publicKeyObj: publicKey,
  };
}

function buildPrivateKeyFromVapid(publicKeyB64, privateKeyB64) {
  const rawPub = base64UrlDecode(publicKeyB64);
  if (rawPub.length !== 65 || rawPub[0] !== 0x04) {
    throw new Error('Clave pública VAPID inválida (debe ser punto P-256 sin comprimir).');
  }
  const x = rawPub.subarray(1, 33);
  const y = rawPub.subarray(33, 65);
  const d = base64UrlDecode(privateKeyB64);
  if (d.length !== 32) {
    throw new Error('Clave privada VAPID inválida (debe tener 32 bytes P-256).');
  }

  return crypto.createPrivateKey({
    key: {
      kty: 'EC',
      crv: 'P-256',
      x: base64UrlEncode(x),
      y: base64UrlEncode(y),
      d: base64UrlEncode(d),
    },
    format: 'jwk',
  });
}

/**
 * Builds an RFC 8292 VAPID Authorization JWT (ES256 / P-256).
 */
export function signVapidJwt({
  endpoint,
  subject = 'mailto:notificaciones@yougotthis.app',
  publicKey,
  privateKey,
  ttlSeconds = 12 * 3600,
}) {
  const origin = new URL(endpoint).origin;
  const header = base64UrlEncode(JSON.stringify({ typ: 'JWT', alg: 'ES256' }));
  const payload = base64UrlEncode(
    JSON.stringify({
      aud: origin,
      exp: Math.floor(Date.now() / 1000) + ttlSeconds,
      sub: subject,
    })
  );
  const signingInput = `${header}.${payload}`;
  const keyObj = buildPrivateKeyFromVapid(publicKey, privateKey);
  const signature = crypto.sign('sha256', Buffer.from(signingInput), {
    key: keyObj,
    dsaEncoding: 'ieee-p1363',
  });
  return `${signingInput}.${base64UrlEncode(signature)}`;
}

/**
 * Encrypts a JSON/UTF-8 push payload per RFC 8291 (`aes128gcm`) using Node's native crypto.
 */
export function encryptWebPushPayload(subscription, payloadString) {
  const p256dhRaw = base64UrlDecode(subscription?.keys?.p256dh);
  const authRaw = base64UrlDecode(subscription?.keys?.auth);

  if (p256dhRaw.length !== 65 || authRaw.length < 12) {
    throw new Error('La suscripción Push no contiene claves p256dh/auth válidas.');
  }

  const ecdh = crypto.createECDH('prime256v1');
  ecdh.generateKeys();
  const asPublic = ecdh.getPublicKey(); // 65 bytes uncompressed
  const sharedSecret = ecdh.computeSecret(p256dhRaw);

  const salt = crypto.randomBytes(16);

  // RFC 8291 key derivation
  const prkKey = hmacSha256(authRaw, sharedSecret);
  const keyInfo = Buffer.concat([
    Buffer.from('WebPush: info\x00', 'utf8'),
    p256dhRaw,
    asPublic,
  ]);
  const ikm = hkdfExpand(prkKey, keyInfo, 32);

  const prk = hmacSha256(salt, ikm);
  const cek = hkdfExpand(prk, Buffer.from('Content-Encoding: aes128gcm\x00', 'utf8'), 16);
  const nonce = hkdfExpand(prk, Buffer.from('Content-Encoding: nonce\x00', 'utf8'), 12);

  // Append 0x02 final record delimiter byte
  const plaintext = Buffer.concat([
    Buffer.from(String(payloadString || ''), 'utf8'),
    Buffer.from([0x02]),
  ]);

  const cipher = crypto.createCipheriv('aes-128-gcm', cek, nonce);
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const authTag = cipher.getAuthTag();

  // RFC 8188 header: salt(16) || rs(4 BE) || idlen(1) || keyid(65)
  const header = Buffer.alloc(16 + 4 + 1 + asPublic.length);
  salt.copy(header, 0);
  header.writeUInt32BE(4096, 16);
  header.writeUInt8(asPublic.length, 20);
  asPublic.copy(header, 21);

  return Buffer.concat([header, ciphertext, authTag]);
}

/**
 * Sends a single encrypted Web Push notification to a browser/mobile PushSubscription endpoint.
 */
export async function sendWebPushNotification({
  subscription,
  payload,
  vapidPublicKey,
  vapidPrivateKey,
  vapidSubject = 'mailto:notificaciones@yougotthis.app',
  ttlSeconds = 86400,
  topic = '',
  fetchImpl = fetch,
}) {
  if (!subscription?.endpoint) {
    return { ok: false, gone: true, status: 400, error: 'Missing endpoint' };
  }

  const jwt = signVapidJwt({
    endpoint: subscription.endpoint,
    subject: vapidSubject,
    publicKey: vapidPublicKey,
    privateKey: vapidPrivateKey,
  });

  const jsonBody = typeof payload === 'string' ? payload : JSON.stringify(payload || {});
  const encryptedBody = encryptWebPushPayload(subscription, jsonBody);
  const safeTopic = String(topic || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 32);

  const res = await fetchImpl(subscription.endpoint, {
    method: 'POST',
    headers: {
      Authorization: `vapid t=${jwt}, k=${vapidPublicKey}`,
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      TTL: String(ttlSeconds),
      Urgency: 'high',
      ...(safeTopic ? { Topic: safeTopic } : {}),
    },
    body: encryptedBody,
  });

  const gone = res.status === 404 || res.status === 410;
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    return {
      ok: false,
      gone,
      status: res.status,
      error: errText || `Push endpoint HTTP ${res.status}`,
    };
  }

  return { ok: true, gone: false, status: res.status };
}

export function getDateStrInMadrid(now = new Date()) {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Europe/Madrid',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(now);
  } catch {
    return now.toISOString().slice(0, 10);
  }
}

/**
 * Selects pending important tasks that need mobile alert notification.
 */
export function isTaskWithoutSubfacet(task = {}) {
  if (!task || typeof task !== 'object') return false;
  if (task.needsFacetInbox || task.readState === 'por_leer') return true;
  if ('elementId' in task || 'subfacetId' in task || 'facetId' in task) {
    return !String(task.elementId || task.subfacetId || '').trim();
  }
  return false;
}

export function selectImportantTasksForNotification(tasks = [], now = new Date()) {
  const todayStr = getDateStrInMadrid(now);
  const nowMs = now instanceof Date ? now.getTime() : Date.now();
  const horizonMs = nowMs + 48 * 60 * 60 * 1000;

  return (Array.isArray(tasks) ? tasks : [])
    .filter((t) => {
      if (!t || t.isFacultyInternal || t.audience === 'faculty_internal') return false;
      if (t.status === 'completed' || t.status === 'missed') return false;
      if (isTaskWithoutSubfacet(t)) return false;
      if (!t.isImportant) return false;

      const rawDate = t.dueDate || t.date || '';
      const dateStr = String(rawDate).slice(0, 10);
      if (dateStr && dateStr <= todayStr) return true;

      const parsedMs = rawDate ? new Date(rawDate).getTime() : NaN;
      if (Number.isFinite(parsedMs) && parsedMs <= horizonMs) return true;

      // Important undated task still needs attention
      return !rawDate;
    })
    .sort((a, b) =>
      String(a.dueDate || a.date || '9999').localeCompare(String(b.dueDate || b.date || '9999'))
    );
}

/**
 * Selects all active tasks/events scheduled for TODAY plus urgent important tasks.
 */
export function selectDailyAgendaTasksForNotification(tasks = [], now = new Date()) {
  const todayStr = getDateStrInMadrid(now);
  const nowMs = now instanceof Date ? now.getTime() : Date.now();
  const horizonMs = nowMs + 48 * 60 * 60 * 1000;

  return (Array.isArray(tasks) ? tasks : [])
    .filter((t) => {
      if (!t || t.isFacultyInternal || t.audience === 'faculty_internal') return false;
      if (t.status === 'completed' || t.status === 'missed') return false;
      if (isTaskWithoutSubfacet(t)) return false;

      const rawDate = t.dueDate || t.startIso || t.date || '';
      const dateStr = String(rawDate).slice(0, 10);
      if (dateStr === todayStr) return true;

      if (!t.isImportant) return false;
      if (dateStr && dateStr <= todayStr) return true;
      const parsedMs = rawDate ? new Date(rawDate).getTime() : NaN;
      if (Number.isFinite(parsedMs) && parsedMs <= horizonMs) return true;
      return !rawDate;
    })
    .sort((a, b) => {
      const impDiff = Number(Boolean(b.isImportant)) - Number(Boolean(a.isImportant));
      if (impDiff !== 0) return impDiff;
      return String(a.startIso || a.date || a.dueDate || '9999').localeCompare(
        String(b.startIso || b.date || b.dueDate || '9999')
      );
    });
}

function formatTaskTimeForPush(task) {
  const raw = task?.startIso || task?.date || '';
  if (!raw || !String(raw).includes('T')) return '';
  const dt = new Date(raw);
  if (Number.isNaN(dt.getTime())) return '';
  return dt.toLocaleTimeString('es-ES', {
    timeZone: 'Europe/Madrid',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * Formats a push notification payload for today's tasks & events (and any urgent important items).
 */
export function buildDailyAgendaNotificationPayload(dailyTasks = [], locale = 'es-ES') {
  const list = Array.isArray(dailyTasks) ? dailyTasks : [];
  const agendaUrl = `/${locale}/account/calendar?view=agenda`;

  if (list.length === 0) {
    return {
      title: 'Agenda de hoy al día · YOU GOT THIS',
      body: 'No tienes tareas ni bloques pendientes para hoy.',
      url: agendaUrl,
      tag: 'ygt-daily-agenda-empty',
    };
  }

  if (list.length === 1) {
    const t = list[0];
    const timeStr = formatTaskTimeForPush(t);
    const timePart = timeStr ? ` · ${timeStr}` : '';
    const facetPart = t.facetName ? ` [${t.facetName}]` : '';
    return {
      title: t.isImportant ? `⭐ Hoy: ${t.title}` : `📅 Hoy: ${t.title}`,
      body: `${t.dueDate || 'Hoy'}${timePart}${facetPart}`.trim(),
      url: agendaUrl,
      tag: `ygt-daily-${t.id || 'single'}`,
    };
  }

  const previewLines = list.slice(0, 3).map((t) => {
    const timeStr = formatTaskTimeForPush(t);
    const prefix = t.isImportant ? '⭐ ' : '• ';
    return `${prefix}${timeStr ? `${timeStr} ` : ''}${t.title}`;
  });
  const extraCount = list.length - Math.min(3, list.length);

  return {
    title: `📅 Hoy tienes ${list.length} tareas en tu agenda`,
    body: extraCount > 0 ? `${previewLines.join('\n')}\n+${extraCount} más para hoy` : previewLines.join('\n'),
    url: agendaUrl,
    tag: 'ygt-daily-agenda-digest',
  };
}

/**
 * Formats a concise push notification payload from a user's important tasks.
 */
export function buildImportantTasksNotificationPayload(importantTasks = [], locale = 'es-ES') {
  const list = Array.isArray(importantTasks) ? importantTasks : [];
  const agendaUrl = `/${locale}/account/calendar?view=agenda&filter=important`;

  if (list.length === 0) {
    return {
      title: 'Agenda al día · YOU GOT THIS',
      body: 'No tienes tareas importantes pendientes urgentes en este momento.',
      url: `/${locale}/account/calendar?view=agenda`,
      tag: 'ygt-important-check',
    };
  }

  if (list.length === 1) {
    const t = list[0];
    const timePart =
      t.date && String(t.date).includes('T')
        ? ` · ${new Date(t.date).toLocaleTimeString('es-ES', {
            timeZone: 'Europe/Madrid',
            hour: '2-digit',
            minute: '2-digit',
          })}`
        : '';
    const facetPart = t.facetName ? ` [${t.facetName}]` : '';
    return {
      title: `⭐ Importante: ${t.title}`,
      body: `${t.dueDate || 'Hoy'}${timePart}${facetPart}`.trim(),
      url: agendaUrl,
      tag: `ygt-important-${t.id || 'single'}`,
    };
  }

  const previewTitles = list
    .slice(0, 3)
    .map((t) => `• ${t.title}`)
    .join('\n');
  const extraCount = list.length - Math.min(3, list.length);

  return {
    title: `⭐ ${list.length} tareas importantes pendientes`,
    body: extraCount > 0 ? `${previewTitles}\n+${extraCount} más en tu agenda` : previewTitles,
    url: agendaUrl,
    tag: 'ygt-important-digest',
  };
}
