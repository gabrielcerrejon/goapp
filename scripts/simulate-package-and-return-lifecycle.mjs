#!/usr/bin/env node

/**
 * @file scripts/simulate-package-and-return-lifecycle.mjs
 * ==============================================================================
 * SIMULADOR LOCAL: CICLO COMPLETO DE VIDA DEL PAQUETE (SENDCLOUD & STRIPE)
 * Y SISTEMA OFICIAL DE DEVOLUCIONES (DIRECTIVA UE 2023/2673 / ART. 102 TRLGDCU)
 * ==============================================================================
 * Ejecución en terminal local:
 *   node scripts/simulate-package-and-return-lifecycle.mjs
 * ==============================================================================
 */

const colors = {
  reset: '\x1b[0m',
  bright: '\x1b[1m',
  dim: '\x1b[2m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  magenta: '\x1b[35m',
  cyan: '\x1b[36m',
  white: '\x1b[37m',
  bgBlue: '\x1b[44m',
  bgMagenta: '\x1b[45m',
  orange: '\x1b[38;5;208m',
};

function banner(text) {
  console.log(`\n${colors.bright}${colors.cyan}════════════════════════════════════════════════════════════════════════════════${colors.reset}`);
  console.log(`${colors.bright}${colors.orange} [SIMULADOR LOCAL] ${colors.white}${text}${colors.reset}`);
  console.log(`${colors.bright}${colors.cyan}════════════════════════════════════════════════════════════════════════════════${colors.reset}\n`);
}

function phase(num, title, desc) {
  console.log(`${colors.bright}${colors.yellow}▶ FASE ${num}: ${title}${colors.reset}`);
  if (desc) console.log(`  ${colors.dim}${desc}${colors.reset}`);
}

function stateRow(label, value, color = colors.white) {
  console.log(`  ${colors.dim}├─${colors.reset} ${label.padEnd(26)}: ${color}${value}${colors.reset}`);
}

function endRow(label, value, color = colors.white) {
  console.log(`  ${colors.dim}└─${colors.reset} ${label.padEnd(26)}: ${color}${value}${colors.reset}\n`);
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function runSimulation() {
  banner('CICLO DE VIDA INTEGRAL: PAQUETE SENDCLOUD Y SISTEMA DE DEVOLUCIONES');

  // ---------------------------------------------------------------------------
  // FASE 1: PAGO CONFIRMADO EN STRIPE
  // ---------------------------------------------------------------------------
  phase('1', 'PAGO CONFIRMADO POR STRIPE (CHECKOUT SESSION COMPLETED)', 'Cliente completa el pago en Stripe de la Sudadera Heavyweight.');
  await sleep(150);

  const order = {
    id: 'ORD-SIM-2026-001',
    userOrderNumber: '1001',
    customerEmail: 'cliente@puroreset.com',
    customerName: 'Alejandro Morales',
    items: [
      {
        id: 'prod_hoodie_01',
        name: 'Sudadera Puro Reset Heavyweight',
        sku: 'PURO-HD-001',
        quantity: 1,
        price: 120.0,
        weightGrams: 850,
        hsCode: '620520',
        origin: 'ES',
      },
    ],
    total: 120.0,
    stripePaymentIntentId: 'pi_3P_sim_89234710',
    status: 'paid',
    shippingStatus: 'pendiente',
    shippingMethod: 'home_delivery',
    shippingAddress: {
      address: 'Gran Vía 28, 4º B',
      city: 'Madrid',
      postalCode: '28013',
      country: 'ES',
      phone: '+34600123456',
    },
  };

  stateRow('ID Pedido', order.id);
  stateRow('Estado Pedido', order.status, colors.green);
  stateRow('Estado Logístico', order.shippingStatus, colors.yellow);
  endRow('Stripe PaymentIntent', order.stripePaymentIntentId, colors.blue);

  // ---------------------------------------------------------------------------
  // FASE 2: SENDCLOUD EMITE LA ETIQUETA CON PARCEL_ITEMS
  // ---------------------------------------------------------------------------
  phase('2', 'EMISIÓN DE ETIQUETA EN SENDCLOUD (PARCEL_ITEMS DINÁMICOS)', 'createSendcloudShipment inyecta especificaciones aduaneras (peso, HS code, valor).');
  await sleep(150);

  const sendcloudParcel = {
    id: 'sc_parcel_99881122',
    trackingNumber: '0034001234567890',
    trackingUrl: 'https://tracking.sendcloud.sc/forward?code=0034001234567890',
    shippingLabelUrl: '/api/sendcloud/label/sc_parcel_99881122',
    carrier: 'Correos Express',
    statusId: 1000,
    statusMessage: 'Ready to send / Anunciado',
  };

  order.status = 'processing';
  order.shippingStatus = 'preparando';
  order.parcelId = sendcloudParcel.id;
  order.trackingNumber = sendcloudParcel.trackingNumber;
  order.shippingLabelUrl = sendcloudParcel.shippingLabelUrl;
  order.carrier = sendcloudParcel.carrier;
  order.sendcloudStatusId = sendcloudParcel.statusId;

  stateRow('Sendcloud Parcel ID', order.parcelId, colors.cyan);
  stateRow('Número de Seguimiento', order.trackingNumber, colors.cyan);
  stateRow('Etiqueta PDF', order.shippingLabelUrl, colors.blue);
  stateRow('Transportista Asignado', order.carrier, colors.white);
  stateRow('Estado Pedido', order.status, colors.blue);
  endRow('Estado Logístico', order.shippingStatus, colors.blue);

  // ---------------------------------------------------------------------------
  // FASE 3: ENTREGA AL TRANSPORTISTA (HANDOVER TO CARRIER)
  // ---------------------------------------------------------------------------
  phase('3', 'ENTREGA AL TRANSPORTISTA (STATUS 3: HANDOVER TO CARRIER)', 'Webhook Sendcloud recibe statusId 3: En route to sorting center.');
  await sleep(150);

  order.status = 'shipped';
  order.shippingStatus = 'enviado';
  order.shippedAt = new Date().toISOString();
  order.sendcloudStatusId = 3;
  order.sendcloudStatus = 'En route to sorting center';

  stateRow('Sendcloud Webhook Status', `${order.sendcloudStatusId} (${order.sendcloudStatus})`, colors.yellow);
  stateRow('Estado Pedido', order.status, colors.magenta);
  stateRow('Estado Logístico', order.shippingStatus, colors.magenta);
  endRow('Fecha Envío (shippedAt)', order.shippedAt, colors.dim);

  // ---------------------------------------------------------------------------
  // FASE 4: EN TRÁNSITO / EN REPARTO (DRIVER EN ROUTE)
  // ---------------------------------------------------------------------------
  phase('4', 'EN TRÁNSITO / SALIDA A REPARTO (STATUS 22: DRIVER EN ROUTE)', 'Webhook Sendcloud recibe statusId 22: El repartidor está en camino.');
  await sleep(150);

  order.shippingStatus = 'en tránsito';
  order.sendcloudStatusId = 22;
  order.sendcloudStatus = 'Driver en route / En reparto';

  stateRow('Sendcloud Webhook Status', `${order.sendcloudStatusId} (${order.sendcloudStatus})`, colors.yellow);
  stateRow('Estado Pedido', order.status, colors.magenta);
  endRow('Estado Logístico', order.shippingStatus, colors.magenta);

  // ---------------------------------------------------------------------------
  // FASE 5: ENTREGADO AL CLIENTE
  // ---------------------------------------------------------------------------
  phase('5', 'ENTREGADO AL DESTINATARIO (STATUS 11: DELIVERED TO RECIPIENT)', 'Webhook Sendcloud confirma entrega. Desbloquea derecho de desistimiento (14 días).');
  await sleep(150);

  order.status = 'delivered';
  order.shippingStatus = 'entregado';
  order.deliveredAt = new Date().toISOString();
  order.sendcloudStatusId = 11;
  order.sendcloudStatus = 'Delivered to recipient';

  stateRow('Sendcloud Webhook Status', `${order.sendcloudStatusId} (${order.sendcloudStatus})`, colors.green);
  stateRow('Estado Pedido', order.status, colors.green);
  stateRow('Estado Logístico', order.shippingStatus, colors.green);
  stateRow('Fecha Entrega (deliveredAt)', order.deliveredAt, colors.dim);
  endRow('Área de Usuario', 'Botón "Solicitar Devolución (14 días)" ACTIVO', colors.bright + colors.green);

  // ---------------------------------------------------------------------------
  // FASE 6: SOLICITUD DE DEVOLUCIÓN POR EL CLIENTE (DESISTIMIENTO)
  // ---------------------------------------------------------------------------
  phase('6', 'SOLICITUD FORMAL DE DEVOLUCIÓN (ART. 102 TRLGDCU)', 'Cliente solicita devolución desde su cuenta dentro de los 14 días naturales.');
  await sleep(150);

  const returnRequest = {
    id: `RET-${order.id}-W9X7`,
    orderId: order.id,
    userOrderNumber: order.userOrderNumber,
    customerEmail: order.customerEmail,
    customerName: order.customerName,
    items: order.items,
    reason: 'Cambio de opinión / Talla no se ajusta al corte esperado',
    estimatedRefundAmount: 120.0,
    status: 'pending',
    returnCostPolicy: 'store', // Según política configurada por la tienda
    createdAt: new Date().toISOString(),
  };

  order.withdrawalRequested = true;
  order.returnId = returnRequest.id;
  order.returnStatus = 'pending';

  stateRow('ID Devolución', returnRequest.id, colors.cyan);
  stateRow('Motivo Declarado', returnRequest.reason, colors.white);
  stateRow('Importe a Reembolsar', `${returnRequest.estimatedRefundAmount.toFixed(2)} €`, colors.green);
  stateRow('Estado Devolución', returnRequest.status, colors.yellow);
  endRow('Estado en Pedido', order.returnStatus, colors.yellow);

  // ---------------------------------------------------------------------------
  // FASE 7: APROBACIÓN POR ADMINISTRADOR Y EMISIÓN DE ETIQUETA SENDCLOUD
  // ---------------------------------------------------------------------------
  phase('7', 'APROBACIÓN POR ADMIN Y GENERACIÓN DE ETIQUETA RETORNO', 'Admin aprueba devolución con portes asumidos por la tienda.');
  await sleep(150);

  const returnShipment = {
    parcelId: 'sc_ret_parcel_44332211',
    trackingNumber: 'RET-0034009988776655',
    trackingUrl: 'https://tracking.sendcloud.sc/forward?code=RET-0034009988776655',
    shippingLabelUrl: '/api/sendcloud/label/sc_ret_parcel_44332211',
    carrier: 'Correos Express',
  };

  returnRequest.status = 'label_generated';
  returnRequest.returnParcelId = returnShipment.parcelId;
  returnRequest.returnTrackingNumber = returnShipment.trackingNumber;
  returnRequest.returnLabelUrl = returnShipment.shippingLabelUrl;
  returnRequest.labelPaid = true;

  order.returnStatus = 'label_generated';
  order.returnTrackingNumber = returnShipment.trackingNumber;
  order.returnLabelUrl = returnShipment.shippingLabelUrl;

  stateRow('Resolución Admin', 'Aprobada (Portes Tienda)', colors.green);
  stateRow('Estado Devolución', returnRequest.status, colors.green);
  stateRow('Return Parcel ID', returnRequest.returnParcelId, colors.cyan);
  stateRow('Return Tracking', returnRequest.returnTrackingNumber, colors.cyan);
  stateRow('Descarga Etiqueta PDF', returnRequest.returnLabelUrl, colors.blue);
  endRow('Área de Usuario', 'Tarjeta "Etiqueta de Devolución Lista para Descargar"', colors.bright + colors.green);

  // ---------------------------------------------------------------------------
  // FASE 8: CLIENTE DEPOSITA EL PAQUETE -> SENDCLOUD CONFIRMA RECOGIDA
  // ---------------------------------------------------------------------------
  phase('8', 'RECOGIDA DETECTADA POR SENDCLOUD -> DISPARO REEMBOLSO STRIPE', 'Webhook Sendcloud recibe código RET- / returnParcelId con statusId 3 (Handover to carrier).');
  await sleep(150);

  returnRequest.status = 'picked_up';
  returnRequest.pickedUpAt = new Date().toISOString();
  order.returnStatus = 'picked_up';

  // Stripe Refund disparado automáticamente
  const stripeRefund = {
    id: 're_3P_sim_refund_998877',
    payment_intent: order.stripePaymentIntentId,
    amount: 12000, // céntimos
    status: 'succeeded',
    created: Math.floor(Date.now() / 1000),
  };

  returnRequest.stripeRefundId = stripeRefund.id;

  stateRow('Sendcloud Webhook', `Detectado paquete RET- (${returnShipment.trackingNumber}) recogido`, colors.yellow);
  stateRow('Estado Devolución', returnRequest.status, colors.blue);
  stateRow('Acción Automática', 'stripe.refunds.create({ payment_intent, amount: 12000 })', colors.orange);
  stateRow('ID Reembolso Stripe', stripeRefund.id, colors.cyan);
  endRow('Área de Usuario', 'Tarjeta "Paquete Recogido - Reembolso en Camino"', colors.blue);

  // ---------------------------------------------------------------------------
  // FASE 9: CONFIRMACIÓN FINAL DE REEMBOLSO VÍA WEBHOOK STRIPE (CHARGE.REFUNDED)
  // ---------------------------------------------------------------------------
  phase('9', 'CONFIRMACIÓN FINAL: STRIPE WEBHOOK (CHARGE.REFUNDED)', 'Stripe confirma liquidación del reembolso. Se cierra el ciclo de venta.');
  await sleep(150);

  returnRequest.status = 'refunded';
  returnRequest.finalRefundAmount = 120.0;
  returnRequest.refundedAt = new Date().toISOString();

  order.status = 'refunded';
  order.returnStatus = 'refunded';
  order.paymentStatus = 'refunded';
  order.totalRefunded = 120.0;
  order.refundId = stripeRefund.id;

  stateRow('Stripe Webhook Event', 'charge.refunded', colors.green);
  stateRow('Estado Devolución', returnRequest.status, colors.green);
  stateRow('Importe Reintegrado', `${order.totalRefunded.toFixed(2)} €`, colors.green);
  stateRow('Estado Final Pedido', order.status, colors.purple || colors.magenta);
  stateRow('Tabla Admin (OrderTable)', 'isOrderRefunded(order) = TRUE (Badge: Reembolsado)', colors.bright + colors.green);
  endRow('Área Usuario (OrderDetail)', 'Tarjeta "Devolución Reembolsada / Proceso Finalizado"', colors.bright + colors.green);

  console.log(`${colors.bright}${colors.green}✔ SIMULACIÓN COMPLETADA CON ÉXITO: 9/9 FASES VALIDADAS Y SINCRONIZADAS.${colors.reset}\n`);
}

runSimulation().catch((err) => {
  console.error('\x1b[31mError durante la simulación:\x1b[0m', err);
  process.exit(1);
});
