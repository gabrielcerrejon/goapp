import { call_email } from '../lib/email/resend.js';

async function main() {
  console.log('--- ENVIANDO CORREO 1: ALTA DE USUARIO (BIENVENIDA) ---');
  const resAlta = await call_email({
    event: 'user_registered',
    toEmail: 'gabriel.cerrejon06@gmail.com',
    data: {
      customerName: 'Gabriel Cerrejón',
    },
  });
  console.log('Resultado Alta:', resAlta.sent, '| Resend ID:', resAlta.id);

  console.log('\n--- ENVIANDO CORREO 2: PEDIDO RECIBIDO (CONFIRMACIÓN) ---');
  const resPedido = await call_email({
    event: 'order_placed',
    toEmail: 'gabriel.cerrejon06@gmail.com',
    data: {
      customerName: 'Gabriel Cerrejón',
      orderId: 'PR-2026-84920',
      items: [
        { name: 'Hoodie Boxy Heavyweight Noir', quantity: 1, price: 85.00, size: 'L' },
        { name: 'Pants Cargo Motorsport Tactical', quantity: 1, price: 75.00, size: 'M' },
      ],
      subtotal: 160.00,
      shippingCost: 0.00,
      discount: 0.00,
      total: 160.00,
      shippingInfo: {
        carrier: 'Correos Express 24h',
        trackingNumber: 'PR-ES-98421449',
        trackingUrl: 'https://puroreset-ty.vercel.app/es-ES/account/orders?orderId=PR-2026-84920',
      },
    },
  });
  console.log('Resultado Pedido:', resPedido.sent, '| Resend ID:', resPedido.id);

  console.log('\n--- AMBOS CORREOS HAN SIDO ENVIADOS CORRECTAMENTE MEDIANTE RESEND ---');
}

main().catch((err) => {
  console.error('Error al enviar los correos:', err);
  process.exit(1);
});
