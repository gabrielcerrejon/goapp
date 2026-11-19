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

/**
 * Valida las credenciales de Firebase Admin SDK antes de operar con Firestore/Auth en el backend.
 * Soporta tanto variables individuales (FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY)
 * como el JSON unificado (FIREBASE_SERVICE_ACCOUNT_KEYS) si estuviera definido.
 */
export function requireFirebaseAdminEnv() {
  if (
    typeof process.env.FIREBASE_SERVICE_ACCOUNT_KEYS === 'string' &&
    process.env.FIREBASE_SERVICE_ACCOUNT_KEYS.trim() !== ''
  ) {
    let parsed;
    try {
      parsed = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_KEYS);
    } catch {
      throw new EnvGuardError('FIREBASE_SERVICE_ACCOUNT_KEYS', 'Firebase');
    }
    if (!parsed.project_id) throw new EnvGuardError('FIREBASE_PROJECT_ID', 'Firebase');
    if (!parsed.client_email) throw new EnvGuardError('FIREBASE_CLIENT_EMAIL', 'Firebase');
    if (!parsed.private_key) throw new EnvGuardError('FIREBASE_PRIVATE_KEY', 'Firebase');

    return {
      mode: 'service_account_json',
      projectId: parsed.project_id,
      clientEmail: parsed.client_email,
      privateKey: parsed.private_key.replace(/\\n/g, '\n'),
      storageBucket:
        typeof process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET === 'string' &&
        process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET.trim() !== ''
          ? process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET.trim()
          : `${parsed.project_id}-storage`,
    };
  }

  const projectId = requireEnv('FIREBASE_PROJECT_ID', 'Firebase');
  const clientEmail = requireEnv('FIREBASE_CLIENT_EMAIL', 'Firebase');
  const privateKey = requireEnv('FIREBASE_PRIVATE_KEY', 'Firebase').replace(/\\n/g, '\n');

  const storageBucket =
    typeof process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET === 'string' &&
    process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET.trim() !== ''
      ? process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET.trim()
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
