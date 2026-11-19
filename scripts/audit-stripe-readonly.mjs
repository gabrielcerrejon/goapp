import Stripe from 'stripe';

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY, {
  apiVersion: '2024-06-20',
});

async function main() {
  console.log('--- AUDITORÍA READ-ONLY EN STRIPE API ---');
  
  // 1. Balance
  const balance = await stripe.balance.retrieve();
  console.log('Stripe Livemode:', balance.livemode);
  console.log('Stripe Balance Available:', balance.available);
  console.log('Stripe Balance Pending:', balance.pending);

  // 2. Consultar los 2 PaymentIntents
  const pis = ['pi_3USALc0R72HX0c9V1K6xbWTx', 'pi_3US02o0NjxaFEUUd0X9ZvieG'];
  for (const id of pis) {
    try {
      const pi = await stripe.paymentIntents.retrieve(id, {
        expand: ['latest_charge.balance_transaction'],
      });
      console.log(`\nPI: ${id}`);
      console.log(`  Status: ${pi.status}`);
      console.log(`  Amount: ${pi.amount} ${pi.currency}`);
      console.log(`  Livemode: ${pi.livemode}`);
      console.log(`  Metadata:`, pi.metadata);
      const charge = pi.latest_charge;
      if (charge && typeof charge === 'object') {
        console.log(`  Charge: ${charge.id}, Paid: ${charge.paid}, Refunded: ${charge.refunded}, Amount Refunded: ${charge.amount_refunded}`);
        const bt = charge.balance_transaction;
        if (bt && typeof bt === 'object') {
          console.log(`  Fee: ${bt.fee}, Net: ${bt.net}`);
        }
      }
    } catch (e) {
      console.log(`\nPI ${id} ERROR:`, e.message);
    }
  }

  // 3. List recent charges in Stripe to see what actually transacted
  console.log('\n--- ÚLTIMOS CARGOS EN STRIPE (Últimos 10) ---');
  const charges = await stripe.charges.list({ limit: 10, expand: ['data.balance_transaction'] });
  for (const c of charges.data) {
    console.log(`Charge ${c.id}: ${c.amount} ${c.currency} | Status: ${c.status} | Paid: ${c.paid} | Refunded: ${c.refunded} | Fee: ${c.balance_transaction?.fee} | Net: ${c.balance_transaction?.net} | Description: ${c.description}`);
  }
}

main().catch(err => {
  console.error('Error:', err);
  process.exit(1);
});
