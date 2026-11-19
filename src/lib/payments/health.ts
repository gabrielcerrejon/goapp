import 'server-only';
import { getStripe, getStripeCredentials } from './config';
import { adminDB } from '@/lib/firebase/admin';
import type { PaymentsHealth } from './types';

export const REQUIRED_STRIPE_WEBHOOK_EVENTS = [
  'checkout.session.completed',
  'checkout.session.async_payment_succeeded',
  'checkout.session.async_payment_failed',
  'checkout.session.expired',
  'charge.refunded',
  'charge.dispute.created',
] as const;

/**
 * Diagnóstico de salud integral del subsistema de pagos.
 * Comprueba:
 * 1. Validez de la clave secreta de Stripe mediante ping a la API.
 * 2. Modo activo (Livemode vs Testmode).
 * 3. Presencia del STRIPE_WEBHOOK_SECRET.
 * 4. Existencia de endpoints de webhook en Stripe con los eventos requeridos.
 * 5. Fecha del último webhook procesado en `stripe_events`.
 */
export async function getPaymentsHealth(siteUrlHint?: string): Promise<PaymentsHealth> {
  const issues: string[] = [];
  let secretKeyValid = false;
  let isLivemode = false;
  let webhookSecretConfigured = false;
  let webhookEndpointConfigured = false;
  let missingEvents: string[] = [];
  let latestWebhookAt: string | null = null;

  // 1. Comprobar credenciales de entorno
  let stripe;
  try {
    const creds = getStripeCredentials();
    isLivemode = creds.isLivemode;
    webhookSecretConfigured = Boolean(creds.webhookSecret);
    if (!webhookSecretConfigured) {
      issues.push('STRIPE_WEBHOOK_SECRET no está configurada en las variables de entorno.');
    }
    stripe = getStripe();
  } catch (err: any) {
    issues.push(`Error de credenciales de Stripe: ${err?.message || err}`);
    return {
      ok: false,
      livemode: false,
      secretKeyValid: false,
      webhookSecretConfigured: false,
      webhookEndpointConfigured: false,
      missingEvents: [...REQUIRED_STRIPE_WEBHOOK_EVENTS],
      latestWebhookAt: null,
      issues,
    };
  }

  // 2. Comprobar conexión activa y validez de la clave con llamada ligera
  try {
    const balance = await stripe.balance.retrieve();
    secretKeyValid = true;
    isLivemode = Boolean(balance.livemode);
  } catch (err: any) {
    issues.push(`La clave STRIPE_SECRET_KEY no es válida o Stripe rechazó la conexión: ${err?.message || err}`);
    return {
      ok: false,
      livemode: isLivemode,
      secretKeyValid: false,
      webhookSecretConfigured,
      webhookEndpointConfigured: false,
      missingEvents: [...REQUIRED_STRIPE_WEBHOOK_EVENTS],
      latestWebhookAt: null,
      issues,
    };
  }

  // 3. Inspeccionar endpoints de Webhook configurados en el proyecto de Stripe
  try {
    const endpointsList = await stripe.webhookEndpoints.list({ limit: 20 });
    const allEnabledEvents = new Set<string>();

    const targetUrl = siteUrlHint || process.env.NEXT_PUBLIC_SITE_URL || '';
    const cleanTargetHost = targetUrl.replace(/^https?:\/\//, '').replace(/\/.*$/, '').toLowerCase();

    const matchingEndpoints = endpointsList.data.filter((ep) => {
      if (ep.status !== 'enabled') return false;
      if (!cleanTargetHost) return true;
      const epHost = ep.url.replace(/^https?:\/\//, '').replace(/\/.*$/, '').toLowerCase();
      return epHost.includes(cleanTargetHost) || cleanTargetHost.includes(epHost);
    });

    const endpointsToInspect = matchingEndpoints.length > 0 ? matchingEndpoints : endpointsList.data;

    for (const ep of endpointsToInspect) {
      if (ep.enabled_events.includes('*')) {
        REQUIRED_STRIPE_WEBHOOK_EVENTS.forEach((ev) => allEnabledEvents.add(ev));
      } else {
        ep.enabled_events.forEach((ev) => allEnabledEvents.add(ev));
      }
    }

    if (endpointsToInspect.length > 0) {
      webhookEndpointConfigured = true;
    } else {
      issues.push('No hay ningún webhook endpoint registrado en Stripe para este despliegue.');
    }

    missingEvents = REQUIRED_STRIPE_WEBHOOK_EVENTS.filter((ev) => !allEnabledEvents.has(ev));
    if (missingEvents.length > 0 && endpointsToInspect.length > 0) {
      issues.push(`Faltan eventos esenciales en el Webhook de Stripe: ${missingEvents.join(', ')}`);
    }
  } catch (err: any) {
    issues.push(`Aviso al listar endpoints de Webhook en Stripe: ${err?.message || err}`);
  }

  // 4. Consultar fecha del último webhook recibido en Firestore
  if (adminDB) {
    try {
      // Consultar en stripe_events y processed_stripe_events
      const [snap1, snap2] = await Promise.all([
        adminDB.collection('stripe_events').orderBy('processedAt', 'desc').limit(1).get().catch(() => null),
        adminDB.collection('processed_stripe_events').orderBy('processedAt', 'desc').limit(1).get().catch(() => null),
      ]);

      let latestDate: Date | null = null;

      const checkSnap = (snap: any) => {
        if (snap && !snap.empty) {
          const docData = snap.docs[0].data();
          const t = docData.processedAt || docData.createdAt;
          if (t) {
            const d = t.toDate ? t.toDate() : new Date(t);
            if (!latestDate || d > latestDate) latestDate = d;
          }
        }
      };

      checkSnap(snap1);
      checkSnap(snap2);

      if (latestDate) {
        latestWebhookAt = (latestDate as Date).toISOString();
      }
    } catch {
      // Ignorar si Firestore aún no tiene la colección
    }
  }

  const ok = secretKeyValid && webhookSecretConfigured && missingEvents.length === 0;

  return {
    ok,
    livemode: isLivemode,
    secretKeyValid,
    webhookSecretConfigured,
    webhookEndpointConfigured,
    missingEvents,
    latestWebhookAt,
    issues,
  };
}
