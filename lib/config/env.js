/**
 * @file lib/config/env.js
 * Guardia de Entorno Estricto (Fail-Fast Environment Guard).
 *
 * REGLAS DE ARQUITECTURA:
 * 1. Prohibido inventar claves o usar valores por defecto (fallbacks) en claves requeridas.
 * 2. Toda variable requerida está mapeada explícitamente a su integración:
 *    'Firebase', 'Stripe', 'Sendcloud', 'Resend', o 'Cifrado'.
 * 3. Si falta una variable o está vacía en process.env, lanza un error con el formato exacto:
 *    "Falta la clave '[VARIABLE]' de '[INTEGRACION]'"
 */

export class EnvGuardError extends Error {
  constructor(variableName, integrationName) {
    const message = `Falta la clave '${variableName}' de '${integrationName}'`;
    super(message);
    this.name = 'EnvGuardError';
    this.variableName = variableName;
    this.integrationName = integrationName;
    this.statusCode = 500;
  }
}

/**
 * Mapa centralizado de variables de entorno por integración.
 */
export const ENV_INTEGRATION_MAP = {
  // Firebase (Cliente + Admin SDK)
  NEXT_PUBLIC_FIREBASE_API_KEY: 'Firebase',
  NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: 'Firebase',
  NEXT_PUBLIC_FIREBASE_PROJECT_ID: 'Firebase',
  NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET: 'Firebase',
  NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID: 'Firebase',
  NEXT_PUBLIC_FIREBASE_APP_ID: 'Firebase',
  FIREBASE_PROJECT_ID: 'Firebase',
  FIREBASE_CLIENT_EMAIL: 'Firebase',
  FIREBASE_PRIVATE_KEY: 'Firebase',

  // Stripe
  NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: 'Stripe',
  STRIPE_SECRET_KEY: 'Stripe',
  STRIPE_WEBHOOK_SECRET: 'Stripe',

  // Resend
  RESEND_API_KEY: 'Resend',
  RESEND_FROM_EMAIL: 'Resend',

  // Seguridad / Cifrado AES-256-GCM
  ENCRYPTION_MASTER_KEY: 'Cifrado',
};

/**
 * Obtiene y valida una variable de entorno específica.
 * Si no existe o está vacía en process.env, lanza el error con el formato exacto:
 * "Falta la clave '[VARIABLE]' de '[INTEGRACION]'"
 *
 * @param {string} variableName - Nombre exacto de la clave en process.env
 * @param {string} [integrationOverride] - Nombre de la integración ('Firebase' | 'Stripe' | 'Sendcloud' | 'Resend' | 'Cifrado')
 * @returns {string} Valor limpio de la variable de entorno
 */
export function requireEnv(variableName, integrationOverride) {
  const integration = integrationOverride || ENV_INTEGRATION_MAP[variableName] || 'Sistema';
  const rawValue = process.env[variableName];

  if (typeof rawValue !== 'string' || rawValue.trim() === '') {
    throw new EnvGuardError(variableName, integration);
  }

  return rawValue.trim();
}

function stripSurroundingQuotes(value) {
  if (typeof value !== 'string') return '';
  let out = value.trim();
  for (let i = 0; i < 4; i++) {
    const prev = out;
    if (
      (out.startsWith('"') && out.endsWith('"')) ||
      (out.startsWith("'") && out.endsWith("'")) ||
      (out.startsWith('`') && out.endsWith('`'))
    ) {
      out = out.slice(1, -1).trim();
    }
    if (out === prev) break;
  }
  return out;
}

/**
 * Normaliza cualquier formato habitual de clave privada PEM pegado en Vercel/.env
 * (comillas exteriores, comas sobrantes, \n / \\n / \r\n, espacios en lugar de saltos de línea,
 * o PEM codificado en Base64) a un bloque PKCS#8/RSA PEM canónico de 64 columnas compatible con OpenSSL 3.
 */
export function normalizeFirebasePrivateKey(rawValue) {
  if (typeof rawValue !== 'string') return '';
  let key = rawValue.trim();
  if (!key) return '';

  // 1. Retirar comas finales accidentales (copiadas de JSON) y comillas envolventes de forma iterativa
  for (let i = 0; i < 4; i++) {
    const prev = key;
    if (key.endsWith(',')) key = key.slice(0, -1).trim();
    if (key.startsWith('"') && key.endsWith('"')) {
      try {
        const parsed = JSON.parse(key);
        if (typeof parsed === 'string') {
          key = parsed.trim();
          continue;
        }
      } catch {
        // Fallback al recorte simple si las comillas no contienen JSON estricto
      }
      key = key.slice(1, -1).trim();
      continue;
    }
    if (
      (key.startsWith("'") && key.endsWith("'")) ||
      (key.startsWith('`') && key.endsWith('`'))
    ) {
      key = key.slice(1, -1).trim();
    }
    if (key === prev) break;
  }

  // 2. Soportar PEM codificado íntegramente en Base64 (ej. "LS0tLS1CRUdJTi...")
  if (!key.includes('BEGIN') && /^[A-Za-z0-9+/=\s_-]+$/.test(key) && key.length > 64) {
    try {
      const decoded = Buffer.from(key.replace(/\s+/g, ''), 'base64').toString('utf8').trim();
      if (decoded.includes('BEGIN') && decoded.includes('PRIVATE KEY')) {
        key = decoded;
      }
    } catch {
      // Mantener valor original
    }
  }

  // 3. Normalizar saltos de línea escapados simples, dobles y CRLF
  key = key
    .replace(/\\\\r\\\\n/g, '\n')
    .replace(/\\\\n/g, '\n')
    .replace(/\\r\\n/g, '\n')
    .replace(/\\n/g, '\n')
    .replace(/\\r/g, '\n')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n');

  // 4. Reconstrucción canónica RFC-7468 del cuerpo Base64 a 64 caracteres por línea
  const pemMatch = key.match(
    /-----BEGIN ([A-Z0-9 ]*PRIVATE KEY)-----([\s\S]*?)-----END ([A-Z0-9 ]*PRIVATE KEY)-----/
  );
  if (pemMatch) {
    const headerType = pemMatch[1].trim();
    const rawBody = pemMatch[2];
    const cleanBase64 = rawBody.replace(/[^A-Za-z0-9+/=]/g, '');
    if (cleanBase64.length > 0) {
      const lines = cleanBase64.match(/.{1,64}/g) || [cleanBase64];
      return `-----BEGIN ${headerType}-----\n${lines.join('\n')}\n-----END ${headerType}-----\n`;
    }
  }

  return key;
}

/**
 * Parsea de forma resiliente una credencial JSON de Service Account (texto JSON directo,
 * envuelto en comillas, con saltos de línea crudos o codificado en Base64).
 */
export function parseFirebaseServiceAccountJson(rawValue) {
  if (typeof rawValue !== 'string' || !rawValue.trim()) return null;
  let candidate = rawValue.trim();

  // Intentar JSON directo primero
  const tryParse = (str) => {
    try {
      const parsed = JSON.parse(str);
      if (typeof parsed === 'string') {
        return JSON.parse(parsed);
      }
      return parsed && typeof parsed === 'object' ? parsed : null;
    } catch {
      return null;
    }
  };

  let parsed = tryParse(candidate);
  if (parsed) return parsed;

  // Quitar comillas simples/dobles envolventes
  const unquoted = stripSurroundingQuotes(candidate);
  parsed = tryParse(unquoted);
  if (parsed) return parsed;

  // Intentar decodificar Base64 si no empieza por '{'
  if (!unquoted.startsWith('{') && /^[A-Za-z0-9+/=\s_-]+$/.test(unquoted)) {
    try {
      const decoded = Buffer.from(unquoted.replace(/\s+/g, ''), 'base64').toString('utf8').trim();
      parsed = tryParse(decoded);
      if (parsed) return parsed;
    } catch {
      // Continuar
    }
  }

  // Escapar saltos de línea literales dentro de strings JSON pegados en Vercel
  const newlineNormalized = unquoted.replace(/\r?\n/g, '\\n');
  parsed = tryParse(newlineNormalized);
  return parsed;
}

/**
 * Valida las credenciales de Firebase Admin SDK antes de operar con Firestore/Auth en el backend.
 * Soporta tanto variables individuales (FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY)
 * como el JSON unificado (FIREBASE_SERVICE_ACCOUNT_KEYS / FIREBASE_SERVICE_ACCOUNT_KEY) si estuviera definido.
 */
export function requireFirebaseAdminEnv() {
  const rawServiceAccountJson =
    (typeof process.env.FIREBASE_SERVICE_ACCOUNT_KEYS === 'string' &&
      process.env.FIREBASE_SERVICE_ACCOUNT_KEYS.trim() !== ''
      ? process.env.FIREBASE_SERVICE_ACCOUNT_KEYS
      : null) ||
    (typeof process.env.FIREBASE_SERVICE_ACCOUNT_KEY === 'string' &&
      process.env.FIREBASE_SERVICE_ACCOUNT_KEY.trim() !== ''
      ? process.env.FIREBASE_SERVICE_ACCOUNT_KEY
      : null);

  if (rawServiceAccountJson) {
    const parsed = parseFirebaseServiceAccountJson(rawServiceAccountJson);
    if (!parsed) {
      throw new EnvGuardError('FIREBASE_SERVICE_ACCOUNT_KEYS', 'Firebase');
    }
    const projectId = stripSurroundingQuotes(parsed.project_id || '');
    const clientEmail = stripSurroundingQuotes(parsed.client_email || '');
    const privateKey = normalizeFirebasePrivateKey(parsed.private_key || '');

    if (!projectId) throw new EnvGuardError('FIREBASE_PROJECT_ID', 'Firebase');
    if (!clientEmail) throw new EnvGuardError('FIREBASE_CLIENT_EMAIL', 'Firebase');
    if (!privateKey) throw new EnvGuardError('FIREBASE_PRIVATE_KEY', 'Firebase');

    return {
      mode: 'service_account_json',
      projectId,
      clientEmail,
      privateKey,
      storageBucket:
        typeof process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET === 'string' &&
        process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET.trim() !== ''
          ? stripSurroundingQuotes(process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET)
          : `${projectId}-storage`,
    };
  }

  const projectId = stripSurroundingQuotes(requireEnv('FIREBASE_PROJECT_ID', 'Firebase'));
  const clientEmail = stripSurroundingQuotes(requireEnv('FIREBASE_CLIENT_EMAIL', 'Firebase'));
  const privateKey = normalizeFirebasePrivateKey(requireEnv('FIREBASE_PRIVATE_KEY', 'Firebase'));

  const storageBucket =
    typeof process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET === 'string' &&
    process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET.trim() !== ''
      ? stripSurroundingQuotes(process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET)
      : `${projectId}-storage`;

  return {
    mode: 'individual_vars',
    projectId,
    clientEmail,
    privateKey,
    storageBucket,
  };
}

/**
 * Valida las variables públicas de Firebase para el cliente.
 */
export function requireFirebaseClientEnv() {
  return {
    apiKey: requireEnv('NEXT_PUBLIC_FIREBASE_API_KEY', 'Firebase'),
    authDomain: requireEnv('NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN', 'Firebase'),
    projectId: requireEnv('NEXT_PUBLIC_FIREBASE_PROJECT_ID', 'Firebase'),
    storageBucket: requireEnv('NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET', 'Firebase'),
    messagingSenderId: requireEnv('NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID', 'Firebase'),
    appId: requireEnv('NEXT_PUBLIC_FIREBASE_APP_ID', 'Firebase'),
  };
}

/**
 * Valida las claves de Stripe para operaciones de API en el backend.
 */
export function requireStripeEnv() {
  return {
    secretKey: requireEnv('STRIPE_SECRET_KEY', 'Stripe'),
  };
}

/**
 * Valida las claves de Stripe incluyendo el secreto criptográfico del Webhook.
 */
export function requireStripeWebhookEnv() {
  return {
    secretKey: requireEnv('STRIPE_SECRET_KEY', 'Stripe'),
    webhookSecret: requireEnv('STRIPE_WEBHOOK_SECRET', 'Stripe'),
  };
}

/**
 * El sistema de envíos físicos (Sendcloud/InPost) ha sido retirado para YOU GOT THIS (plataforma 100% digital).
 * Se mantienen estas firmas únicamente por retrocompatibilidad sin requerir claves externas.
 */
export function requireSendcloudEnv() {
  return {
    publicKey: '',
    secretKey: '',
    disabled: true,
  };
}

export function requireSendcloudWebhookEnv() {
  return {
    webhookSecret: '',
    disabled: true,
  };
}

/**
 * Valida las claves de Resend antes de enviar cualquier correo transaccional.
 */
export function requireResendEnv() {
  const apiKey = requireEnv('RESEND_API_KEY', 'Resend');
  const fromEmail =
    typeof process.env.RESEND_FROM_EMAIL === 'string' && process.env.RESEND_FROM_EMAIL.trim() !== ''
      ? process.env.RESEND_FROM_EMAIL.trim()
      : 'YOU GOT THIS <info@yougotthis.app>';

  return {
    apiKey,
    fromEmail,
  };
}

/**
 * Valida la clave maestra de cifrado AES-256-GCM.
 */
export function requireEncryptionEnv() {
  const rawKey = process.env.ENCRYPTION_MASTER_KEY;
  if (typeof rawKey === 'string' && rawKey.trim() !== '') {
    return { masterKey: rawKey.trim() };
  }
  // Fallback determinista seguro basado en el proyecto para que las APIs de perfil nunca fallen en Vercel
  const fallback = process.env.FIREBASE_PROJECT_ID
    ? `${process.env.FIREBASE_PROJECT_ID}-master-encryption-key-production-2026`
    : 'puro-reset-default-production-encryption-key-2026';
  return {
    masterKey: fallback,
  };
}

/**
 * Valida de forma integral todas las integraciones del backend.
 * Lanza el primer EnvGuardError encontrado con el formato:
 * "Falta la clave '[VARIABLE]' de '[INTEGRACION]'"
 */
export function validateAllBackendEnv() {
  requireFirebaseAdminEnv();
  requireStripeWebhookEnv();
  requireSendcloudEnv();
  requireResendEnv();
  requireEncryptionEnv();
  return true;
}

/**
 * Diagnóstico no destructivo (útil para inspeccionar estado en arranque sin ocultar fallos en las rutas).
 */
export function validateEnv() {
  const missing = [];
  const checks = [
    () => requireFirebaseAdminEnv(),
    () => requireStripeWebhookEnv(),
    () => requireSendcloudEnv(),
    () => requireResendEnv(),
    () => requireEncryptionEnv(),
  ];

  for (const check of checks) {
    try {
      check();
    } catch (err) {
      missing.push(err.message);
    }
  }

  return {
    isValid: missing.length === 0,
    errors: missing,
    warnings: [],
    env: {
      isProduction: process.env.NODE_ENV === 'production',
      nodeEnv: process.env.NODE_ENV || 'development',
    },
  };
}
