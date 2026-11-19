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

async function listAll() {
  const customers = await stripe.customers.list({ limit: 10 });
  for (const c of customers.data) {
    const pms = await stripe.paymentMethods.list({ customer: c.id, type: 'card' });
    console.log(`Customer: ${c.id} (${c.email || 'no email'}) - PMs: ${pms.data.length}`);
    for (const pm of pms.data) {
      console.log(`   -> PM: ${pm.id} brand: ${pm.card.brand} last4: ${pm.card.last4}`);
    }
  }
}
listAll();
