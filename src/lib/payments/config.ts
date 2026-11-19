import 'server-only';
import Stripe from 'stripe';

/**
 * Divisa única de la plataforma (Principio 5: La divisa sale de una única constante).
 */
export const CURRENCY = 'eur' as const;

/**
 * Versión de API de Stripe fijada de acuerdo al SDK instalado.
 */
export const STRIPE_API_VERSION = '2026-08-26.dahlia' as const;

export interface StripeCredentials {
  secretKey: string;
  webhookSecret: string;
  publishableKey?: string;
  isLivemode: boolean;
}

let stripeSingleton: Stripe | null = null;
let lastKeyCached: string | null = null;

/**
 * Obtiene las credenciales validadas del entorno sin exponerlas en logs.
 */
export function getStripeCredentials(): StripeCredentials {
  const secretKey = process.env.STRIPE_SECRET_KEY;
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  const publishableKey = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY;

  if (!secretKey || typeof secretKey !== 'string' || !secretKey.trim()) {
    throw new Error('[Payments Config] STRIPE_SECRET_KEY ausente o inválida en las variables de entorno.');
  }

  // El modo (test o live) se deduce estrictamente del prefijo de la clave
  const isLivemode = secretKey.trim().startsWith('sk_live_');

  return {
    secretKey: secretKey.trim(),
    webhookSecret: webhookSecret?.trim() || '',
    publishableKey: publishableKey?.trim(),
    isLivemode,
  };
}

export function isLivemode(): boolean {
  try {
    return getStripeCredentials().isLivemode;
  } catch {
    return false;
  }
}

/**
 * Singleton del cliente oficial de Stripe con soporte de rotación de credenciales.
 */
export function getStripe(): Stripe {
  const { secretKey } = getStripeCredentials();

  if (!stripeSingleton || lastKeyCached !== secretKey) {
    stripeSingleton = new Stripe(secretKey, {
      apiVersion: STRIPE_API_VERSION,
      typescript: true,
      maxNetworkRetries: 2,
      timeout: 10000,
    });
    lastKeyCached = secretKey;
  }

  return stripeSingleton;
}

/**
 * Obtiene el secreto criptográfico del Webhook.
 */
export function getStripeWebhookSecret(): string {
  const { webhookSecret } = getStripeCredentials();
  if (!webhookSecret) {
    throw new Error('[Payments Config] STRIPE_WEBHOOK_SECRET no está configurada.');
  }
  return webhookSecret;
}

/**
 * Verifica si el modo activo es de producción.
 */
export function isStripeLivemode(): boolean {
  try {
    const { isLivemode } = getStripeCredentials();
    return isLivemode;
  } catch {
    return false;
  }
}
