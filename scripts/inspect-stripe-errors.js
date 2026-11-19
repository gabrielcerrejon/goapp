const fs = require('fs');
const path = require('path');
const envContent = fs.readFileSync(path.resolve('.env.local'), 'utf-8');
const env = {};
envContent.split('\n').forEach(line => {
  const match = line.match(/^([^=]+)=(.*)$/);
  if (match) {
    env[match[1].trim()] = match[2].trim().replace(/^["']|["']$/g, '');
  }
});

const Stripe = require('stripe');
const stripe = new Stripe(env.STRIPE_SECRET_KEY);

async function inspectRecent() {
  const pis = await stripe.paymentIntents.list({ limit: 10 });
  console.log("=== LAST 10 PAYMENT INTENTS ===");
  for (const pi of pis.data) {
    console.log({
      id: pi.id,
      created: new Date(pi.created * 1000).toISOString(),
      amount: pi.amount / 100,
      currency: pi.currency,
      status: pi.status,
      last_payment_error: pi.last_payment_error ? {
        message: pi.last_payment_error.message,
        code: pi.last_payment_error.code,
        decline_code: pi.last_payment_error.decline_code,
      } : null,
      payment_method_types: pi.payment_method_types,
      charges: pi.charges?.data?.map(c => ({
        id: c.id,
        status: c.status,
        paid: c.paid,
        failure_message: c.failure_message,
        refunded: c.refunded,
      })),
    });
  }
}
inspectRecent();
