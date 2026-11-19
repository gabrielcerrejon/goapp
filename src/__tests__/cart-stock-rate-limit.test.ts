/**
 * @file src/__tests__/cart-stock-rate-limit.test.ts
 * Tests unitarios para el control estricto de stock y la tolerancia a rate limits en el carrito y checkout.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { addToCart, updateCartItemQuantity } from '@/services/cart';
import { createOrder } from '@/services/orders';

describe('Control de Stock y Tolerancia a Rate Limits', () => {
  let localStore: Record<string, string> = {};

  beforeEach(() => {
    localStore = {};
    const mockLocalStorage = {
      getItem: (key: string) => localStore[key] || null,
      setItem: (key: string, val: string) => { localStore[key] = val; },
      removeItem: (key: string) => { delete localStore[key]; },
      clear: () => { localStore = {}; },
    };
    vi.stubGlobal('localStorage', mockLocalStorage);
    vi.stubGlobal('window', {
      dispatchEvent: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      localStorage: mockLocalStorage,
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('addToCart respeta el stock disponible y no añade más unidades de las existentes', async () => {
    const productId = 'prod_test_suit';
    const variantId = 'prod_test_suit_M';

    // 1. Añadir 1 unidad con stock disponible = 2
    await addToCart('guest', variantId, productId, 1, {
      name: 'Traje Puro Reset',
      price: 120,
      stock: 2,
      availableStock: 2,
      options: [{ name: 'Talla', value: 'M', stock: 2 }],
    });

    let guestCart = JSON.parse(localStore['guest_cart'] || '[]');
    expect(guestCart.length).toBe(1);
    expect(guestCart[0]?.quantity).toBe(1);

    // 2. Intentar añadir 5 unidades más de golpe (debe quedar fijado en el máximo de stock: 2)
    await addToCart('guest', variantId, productId, 5, {
      name: 'Traje Puro Reset',
      price: 120,
      stock: 2,
      availableStock: 2,
      options: [{ name: 'Talla', value: 'M', stock: 2 }],
    });

    guestCart = JSON.parse(localStore['guest_cart'] || '[]');
    expect(guestCart.length).toBe(1);
    expect(guestCart[0]?.quantity).toBe(2);
  });

  it('createOrder rechaza pedidos si la cantidad solicitada supera el stock del producto', async () => {
    const productId = 'prod_scarce';

    const items = [
      {
        id: productId,
        productId,
        name: 'Camisa Exclusiva',
        price: 50,
        quantity: 3, // Supera el stock de 1
        stock: 1,
        availableStock: 1,
        maxStock: 1,
        options: [{ name: 'Talla', value: 'L' }],
        reservedOptionValue: 'L',
      },
    ];

    await expect(
      createOrder('user_123', items, { address: 'Calle Mayor 1' }, 150)
    ).rejects.toThrow(/Stock insuficiente/);
  });

  it('createOrder permite pedidos cuando la cantidad solicitada está dentro del stock', async () => {
    const productId = 'prod_ok';

    const items = [
      {
        id: productId,
        productId,
        name: 'Sudadera Normal',
        price: 80,
        quantity: 2, // Dentro del stock de 10
        stock: 10,
        availableStock: 10,
        maxStock: 10,
        options: [{ name: 'Talla', value: 'M' }],
        reservedOptionValue: 'M',
      },
    ];

    const orderId = await createOrder('user_123', items, { address: 'Calle Mayor 1' }, 160);
    expect(orderId).toBeDefined();
    expect(typeof orderId).toBe('string');
  });

  it('updateCartItemQuantity maneja respuestas 429 (rate limit) sin lanzar excepciones no controladas', async () => {
    // Simular fetch global devolviendo 429
    const originalFetch = global.fetch;
    global.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 429,
      json: async () => ({ error: 'Demasiadas solicitudes. Por favor intente más tarde.' }),
    });

    try {
      const res = await updateCartItemQuantity('guest', 'item_test_1', 2);
      // No debe lanzar unhandled exception, debe retornar un objeto con rateLimited o error
      expect(res).toBeDefined();
    } finally {
      global.fetch = originalFetch;
    }
  });
});
