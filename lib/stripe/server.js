/**
 * @file lib/stripe/server.js
 * Conector oficial de Stripe en el backend con Fail-Fast Env Guard y soporte de rotación en caliente.
 */

import Stripe from 'stripe';
import { requireStripeEnv, requireStripeWebhookEnv } from '@/lib/config/env';

let stripeInstance = null;
let cachedKey = null;

/**
 * Obtiene la instancia activa de Stripe validando STRIPE_SECRET_KEY mediante el Env Guard.
 * Si se rota la clave en el .env, regenera automáticamente el cliente de Stripe.
 * @returns {Stripe}
 */
export const getStripe = () => {
  const { secretKey } = requireStripeEnv();

  if (!stripeInstance || cachedKey !== secretKey) {
    stripeInstance = new Stripe(secretKey);
    cachedKey = secretKey;
  }

  return stripeInstance;
};

/**
 * Obtiene el secreto del webhook de Stripe validando STRIPE_WEBHOOK_SECRET mediante el Env Guard.
 * @returns {string}
 */
export const getStripeWebhookSecret = () => {
  const { webhookSecret } = requireStripeWebhookEnv();
  return webhookSecret;
};
