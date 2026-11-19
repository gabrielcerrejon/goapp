import {
  POST as canonicalStripeWebhookPost,
  GET as canonicalStripeWebhookGet,
  HEAD as canonicalStripeWebhookHead,
} from '@/app/api/webhooks/stripe/route';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 60;

/**
 * Reenvío unificado hacia el receptor canónico de Webhooks de Stripe.
 */
export async function POST(request) {
  return canonicalStripeWebhookPost(request);
}

export async function GET(request) {
  return canonicalStripeWebhookGet(request);
}

export async function HEAD(request) {
  return canonicalStripeWebhookHead(request);
}
