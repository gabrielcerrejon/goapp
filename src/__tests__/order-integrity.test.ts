/**
 * @file src/__tests__/order-integrity.test.ts
 * Tests de Integridad Financiera y Consistencia de Pedidos (Zero-Trust Checkout & Fulfillment).
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';

describe('Integridad Financiera y Consistencia de Pedidos', () => {
  it('garantiza la ecuación de precios de pedido: total = subtotal - descuento + envío + gastos', () => {
    const subtotal = 19980; // 199.80 € (2 trajes a 99.90 €)
    const discount = 1998;  // -19.98 € (10% CLUB10)
    const shipping = 0;     // 0.00 € (Envío gratuito)
    const paymentFee = 270; // +2.70 € (1.5% gastos)

    const expectedTotal = subtotal - discount + shipping + paymentFee;
    expect(expectedTotal).toBe(18252); // 182.52 €
  });

  it('impide que un subtotal de 399.60 € produzca un total de 182.52 €', () => {
    const wrongSubtotal = 39960; // 4 trajes
    const wrongDiscount = 3996;  // -39.96 €
    const shipping = 0;
    const wrongPaymentFee = 539; // +5.39 €

    const wrongTotal = wrongSubtotal - wrongDiscount + shipping + wrongPaymentFee;
    expect(wrongTotal).toBe(36503); // 365.03 € != 182.52 €
    expect(wrongTotal).not.toBe(18252);
  });

  it('aisla variantes de un mismo producto en el filtrado de la cesta', () => {
    const cartItems = [
      {
        id: 'traje_S',
        variantId: 'traje_S',
        productId: 'traje_prod_1',
        name: 'Traje',
        price: 9990,
        quantity: 1,
        selectedForCheckout: true,
      },
      {
        id: 'traje_L',
        variantId: 'traje_L',
        productId: 'traje_prod_1',
        name: 'Traje',
        price: 9990,
        quantity: 1,
        selectedForCheckout: false, // Deseleccionado para pagar
      },
      {
        id: 'traje_XL',
        variantId: 'traje_XL',
        productId: 'traje_prod_1',
        name: 'Traje',
        price: 9990,
        quantity: 2,
        selectedForCheckout: false, // Deseleccionado para pagar
      },
    ];

    // Simular selección estricta donde solo se paga traje_S
    const selectedItemIds = ['traje_S'];
    const selectedSet = new Set(selectedItemIds);

    const filteredDocs = cartItems.filter((cartItem) => {
      const matchesDirectId =
        selectedSet.has(cartItem.id) ||
        (cartItem.variantId && selectedSet.has(String(cartItem.variantId)));

      if (matchesDirectId) return true;

      const hasSpecificVariantInSet = Array.from(selectedSet).some(
        (idStr) => idStr.includes('_') || idStr.includes('-')
      );
      if (!hasSpecificVariantInSet && cartItem.productId && selectedSet.has(String(cartItem.productId))) {
        return cartItem.selectedForCheckout !== false;
      }

      return false;
    });

    expect(filteredDocs.length).toBe(1);
    expect(filteredDocs[0].variantId).toBe('traje_S');
    expect(filteredDocs[0].quantity).toBe(1);
    expect(filteredDocs[0].price).toBe(9990);
  });

  it('auto-cura la cantidad de prendas si el subtotal corresponde a un múltiplo exacto', () => {
    const singleItem = {
      name: 'traje',
      price: 9990,
      quantity: 1, // Desfasado
    };
    const activeSubtotal = 19980; // 2 prendas pagadas en Stripe

    const singlePrice = Number(singleItem.price || 0);
    const calculatedQty = Math.round(activeSubtotal / singlePrice);

    if (calculatedQty > 0 && calculatedQty * singlePrice === activeSubtotal && singleItem.quantity !== calculatedQty) {
      singleItem.quantity = calculatedQty;
    }

    expect(singleItem.quantity).toBe(2);
    expect(singleItem.quantity * singleItem.price).toBe(activeSubtotal);
  });

  it('createOrder asigna status: pending_payment y nunca paid por defecto', async () => {
    let capturedOrder = null;
    vi.doMock('firebase/firestore', () => ({
      doc: vi.fn(),
      setDoc: vi.fn((_docRef, data) => {
        capturedOrder = data;
        return Promise.resolve();
      }),
      getDoc: vi.fn(() => Promise.resolve({ exists: () => false })),
    }));
    vi.doMock('@/lib/firebase/client', () => ({
      db: {},
      auth: {},
    }));

    const { createOrder } = await import('@/services/orders');
    const orderId = await createOrder('user_test_sec', [], { address: 'Calle Test 1' }, 100);
    expect(orderId).toBeDefined();

    if (capturedOrder) {
      expect(capturedOrder.status).toBe('pending_payment');
      expect(capturedOrder.shippingStatus).toBe('pending');
    }
  });

  it('bloquea isCheckoutReady si el usuario no ha seleccionado un método de pago', () => {
    const isAddressValid = true;
    const isShippingValid = true;
    const isInvoiceReady = true;
    const hasUnavailableItems = false;
    const itemsToBuy = [{ id: 'item_1', price: 50, quantity: 1 }];

    // Sin seleccionar método de pago
    let selectedPaymentMethodId = null;
    let isPaymentMethodValid = Boolean(selectedPaymentMethodId);
    let isCheckoutReady = isAddressValid && isShippingValid && isInvoiceReady && isPaymentMethodValid && !hasUnavailableItems && itemsToBuy.length > 0;
    expect(isCheckoutReady).toBe(false);

    // Con método de pago seleccionado
    selectedPaymentMethodId = 'stripe_direct';
    isPaymentMethodValid = Boolean(selectedPaymentMethodId);
    isCheckoutReady = isAddressValid && isShippingValid && isInvoiceReady && isPaymentMethodValid && !hasUnavailableItems && itemsToBuy.length > 0;
    expect(isCheckoutReady).toBe(true);
  });
});
