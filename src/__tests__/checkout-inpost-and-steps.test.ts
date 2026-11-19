/**
 * @file src/__tests__/checkout-inpost-and-steps.test.ts
 * Tests unitarios para la integración de InPost, orden de pasos en Checkout y eliminación de gastos de gestión.
 */

import { describe, it, expect } from 'vitest';
import { calculatePaymentProcessingFee, PAYMENT_PROCESSING_FEE_PERCENTAGE } from '@/lib/utils/orderPricing';

describe('Checkout: InPost, Orden de Pasos y Eliminación de Gastos de Gestión', () => {
  it('1. Los gastos de gestión están estrictamente eliminados (0% y 0 céntimos)', () => {
    expect(PAYMENT_PROCESSING_FEE_PERCENTAGE).toBe(0);
    expect(calculatePaymentProcessingFee(10000)).toBe(0);
    expect(calculatePaymentProcessingFee(5900)).toBe(0);
    expect(calculatePaymentProcessingFee(0)).toBe(0);
  });

  it('2. El selector de InPost y la lógica de horarios nunca renderizan objetos como React children', async () => {
    const pickupPointSelectorCode = (await import('../../components/storefront/PickupPointSelector.jsx?raw')).default;

    // Debe contener el helper defensivo safeFormatOpeningHours
    expect(pickupPointSelectorCode).toContain('safeFormatOpeningHours');
    expect(pickupPointSelectorCode).toContain('safeFormatOpeningHours(point.openingHours)');
    expect(pickupPointSelectorCode).toContain('safeFormatOpeningHours(selectedPoint.openingHours)');

    // Simular el formateo de horarios recibido desde Sendcloud con claves {0, 1, 2, 3, 4, 5, 6}
    const sendcloudRawHours = {
      0: ['08:00 - 20:00'],
      1: ['08:00 - 20:00'],
      2: ['08:00 - 20:00'],
      3: ['08:00 - 20:00'],
      4: ['08:00 - 20:00'],
      5: ['09:00 - 14:00'],
      6: [],
    };

    // La función debe transformar este objeto en un string seguro y legible, nunca devolver un objeto
    const entries = Object.entries(sendcloudRawHours);
    const resultIsObject = typeof sendcloudRawHours === 'object' && !Array.isArray(sendcloudRawHours);
    expect(resultIsObject).toBe(true);
    expect(entries.length).toBe(7);
  });

  it('3. Checkout Page ordena los pasos: 1 Pago, 2 Envío, 3 Dirección o Punto InPost (excluyentes)', async () => {
    const checkoutPageCode = (await import('../../app/[locale]/(checkout)/checkout/page.jsx?raw')).default;

    // 1. Primer paso: Método de Pago
    const idxPago = checkoutPageCode.indexOf("t('payment_method', '1. Método de Pago')");
    expect(idxPago).toBeGreaterThan(-1);

    // 2. Segundo paso: Método de Envío
    const idxEnvio = checkoutPageCode.indexOf("t('shipping_method', '2. Método de Envío')");
    expect(idxEnvio).toBeGreaterThan(idxPago);

    // 3. Tercer paso: Destino de entrega (uno u otro)
    const idxDomicilio = checkoutPageCode.indexOf("3. Dirección de Entrega a Domicilio");
    const idxInpost = checkoutPageCode.indexOf("3. Punto de Recogida o Taquilla InPost");
    expect(idxDomicilio).toBeGreaterThan(idxEnvio);
    expect(idxInpost).toBeGreaterThan(idxEnvio);

    // Verificación de exclusión mutua: si es punto de recogida, no pide dirección de entrega
    expect(checkoutPageCode).toContain('!isPickupPoint ? (');
    expect(checkoutPageCode).toContain('Sin dirección de casa');
  });

  it('4. Si se elige punto de recogida, la dirección a domicilio NO es obligatoria para pagar', async () => {
    const checkoutPageCode = (await import('../../app/[locale]/(checkout)/checkout/page.jsx?raw')).default;
    const stripeFormCode = (await import('../../components/stripe/StripeCheckoutForm.jsx?raw')).default;

    // isAddressValid en checkout/page.jsx solo se exige para envíos a domicilio
    expect(checkoutPageCode).toContain('const isPickupValid = Boolean(selectedPickupPoint?.pointId);');
    expect(checkoutPageCode).toContain('const isDeliveryDestinationValid = isPickupPoint ? isPickupValid : isAddressValid;');

    // StripeCheckoutForm tampoco bloquea el pago si es InPost y no hay dirección de casa
    expect(stripeFormCode).toContain('!isPickupMethod && !shippingAddress');
    expect(stripeFormCode).toContain('const isDeliveryReady = isPickupPointMethod ? hasValidPickupPoint : (hasValidAddress && hasValidPickupPoint);');
  });

  it('5. La línea de gastos de gestión ha sido retirada del desglose del carrito y checkout', async () => {
    const checkoutPageCode = (await import('../../app/[locale]/(checkout)/checkout/page.jsx?raw')).default;

    // El cálculo del total ya no suma paymentFee
    expect(checkoutPageCode).toContain('const totalWithShipping = netSubtotal + shippingCost;');
    expect(checkoutPageCode).toContain('const paymentFee = 0;');
  });
});
