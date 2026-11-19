/**
 * @file src/__tests__/product-stripe-sync-lifecycle.test.ts
 * Suite de Verificación del Ciclo de Vida de Productos y Sincronización con Stripe:
 * - Creación de nuevos productos con tarifa única.
 * - Modificación de producto y auto-archivado de tarifas secundarias.
 * - Eliminación de productos y archivado en Stripe.
 * - No sobreescritura de productos ya existentes en Stripe.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  syncProductToStripe,
  archiveStripeProduct,
  ensureProductInStripe,
} from '@/lib/stripe/productSync';

// Mock de Stripe
const mockRetrieveProduct = vi.fn();
const mockCreateProduct = vi.fn();
const mockUpdateProduct = vi.fn().mockResolvedValue({});
const mockRetrievePrice = vi.fn();
const mockCreatePrice = vi.fn().mockResolvedValue({ id: 'price_mock_default' });
const mockUpdatePrice = vi.fn().mockResolvedValue({});
const mockListPrices = vi.fn().mockResolvedValue({ data: [] });

vi.mock('@/lib/stripe/server', () => ({
  getStripe: () => ({
    products: {
      retrieve: mockRetrieveProduct,
      create: mockCreateProduct,
      update: mockUpdateProduct,
    },
    prices: {
      retrieve: mockRetrievePrice,
      create: mockCreatePrice,
      update: mockUpdatePrice,
      list: mockListPrices,
    },
  }),
}));

// Mock de Firestore
const mockDocSet = vi.fn().mockResolvedValue(true);
const mockDocDelete = vi.fn().mockResolvedValue(true);
const mockDocGet = vi.fn();

vi.mock('@/lib/firebase/admin', () => ({
  adminDB: {
    collection: vi.fn(() => ({
      doc: vi.fn(() => ({
        get: mockDocGet,
        set: mockDocSet,
        delete: mockDocDelete,
      })),
    })),
  },
}));

describe('Ciclo de Vida de Productos y Sincronización con Stripe', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUpdateProduct.mockResolvedValue({});
    mockUpdatePrice.mockResolvedValue({});
    mockCreatePrice.mockResolvedValue({ id: 'price_mock_default' });
    mockListPrices.mockResolvedValue({ data: [] });
  });

  it('1. Creación de un nuevo producto: crea producto y precio en Stripe sin duplicados', async () => {
    mockCreateProduct.mockResolvedValueOnce({
      id: 'prod_stripe_new_1',
      default_price: 'price_stripe_new_1',
    });
    mockRetrievePrice.mockResolvedValueOnce({
      id: 'price_stripe_new_1',
      active: true,
      product: 'prod_stripe_new_1',
      unit_amount: 2500,
      currency: 'eur',
      recurring: null,
    });

    const res = await syncProductToStripe({
      id: 'prod_fs_1',
      name: 'Nueva Camiseta',
      price: 2500, // 25.00 €
      active: true,
    });

    expect(mockCreateProduct).toHaveBeenCalledTimes(1);
    expect(mockCreateProduct).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Nueva Camiseta',
        active: true,
        default_price_data: {
          currency: 'eur',
          unit_amount: 2500,
        },
      })
    );
    expect(res.stripeProductId).toBe('prod_stripe_new_1');
    expect(res.stripePriceId).toBe('price_stripe_new_1');
  });

  it('2. Producto ya existente en Stripe con precio correcto: NO se sobreescribe ni se crea nuevo precio', async () => {
    mockRetrieveProduct.mockResolvedValueOnce({
      id: 'prod_existing_1',
      deleted: false,
    });
    mockRetrievePrice.mockResolvedValueOnce({
      id: 'price_existing_1',
      active: true,
      product: 'prod_existing_1',
      unit_amount: 3000,
      currency: 'eur',
      recurring: null,
    });

    const res = await syncProductToStripe({
      id: 'prod_fs_2',
      name: 'Pantalón Existente',
      price: 3000,
      stripeProductId: 'prod_existing_1',
      stripePriceId: 'price_existing_1',
    });

    expect(mockCreateProduct).not.toHaveBeenCalled();
    expect(mockCreatePrice).not.toHaveBeenCalled();
    expect(res.stripeProductId).toBe('prod_existing_1');
    expect(res.stripePriceId).toBe('price_existing_1');
  });

  it('3. Cambio de precio en producto existente: crea nuevo precio y archiva precios secundarios', async () => {
    mockRetrieveProduct.mockResolvedValueOnce({
      id: 'prod_existing_1',
      deleted: false,
    });
    mockRetrievePrice.mockResolvedValueOnce({
      id: 'price_old_1',
      active: true,
      product: 'prod_existing_1',
      unit_amount: 3000,
      currency: 'eur',
      recurring: null,
    });
    mockCreatePrice.mockResolvedValueOnce({
      id: 'price_new_2',
    });
    mockListPrices.mockResolvedValueOnce({
      data: [
        { id: 'price_old_1', active: true },
        { id: 'price_old_secondary', active: true },
        { id: 'price_new_2', active: true },
      ],
    });

    const res = await syncProductToStripe({
      id: 'prod_fs_2',
      name: 'Pantalón con cambio de precio',
      price: 3500,
      stripeProductId: 'prod_existing_1',
      stripePriceId: 'price_old_1',
    });

    expect(mockCreatePrice).toHaveBeenCalledWith(
      expect.objectContaining({
        product: 'prod_existing_1',
        unit_amount: 3500,
        currency: 'eur',
      })
    );
    expect(mockUpdatePrice).toHaveBeenCalledWith('price_old_1', { active: false });
    expect(mockUpdatePrice).toHaveBeenCalledWith('price_old_secondary', { active: false });
    expect(res.stripePriceId).toBe('price_new_2');
  });

  it('4. Eliminación de producto: desactiva / archiva el producto en Stripe', async () => {
    mockUpdateProduct.mockResolvedValueOnce({
      id: 'prod_to_delete',
      active: false,
    });

    await archiveStripeProduct('prod_to_delete');

    expect(mockUpdateProduct).toHaveBeenCalledWith('prod_to_delete', { active: false });
  });

  it('5. ensureProductInStripe: auto-cura si el producto no existe en la cuenta activa de Stripe', async () => {
    mockDocGet.mockResolvedValueOnce({
      exists: true,
      id: 'prod_fs_stale',
      data: () => ({
        name: 'Producto con ID de cuenta antigua',
        price: 4000,
        stripeProductId: 'prod_stale_old_account',
        stripePriceId: 'price_stale_old_account',
      }),
    });

    // Stripe falla al recuperar porque pertenece a la cuenta antigua (rotación)
    mockRetrieveProduct.mockRejectedValueOnce(new Error('No such product: prod_stale_old_account'));
    mockCreateProduct.mockResolvedValueOnce({
      id: 'prod_fresh_active',
      default_price: 'price_fresh_active',
    });
    mockRetrievePrice.mockResolvedValueOnce({
      id: 'price_fresh_active',
      active: true,
      product: 'prod_fresh_active',
      unit_amount: 4000,
      currency: 'eur',
      recurring: null,
    });

    const res = await ensureProductInStripe('prod_fs_stale');

    expect(res.stripeProductId).toBe('prod_fresh_active');
    expect(res.stripePriceId).toBe('price_fresh_active');
    expect(mockDocSet).toHaveBeenCalledWith(
      expect.objectContaining({
        stripeProductId: 'prod_fresh_active',
        stripePriceId: 'price_fresh_active',
      }),
      { merge: true }
    );
  });

  it('6. Desactivar un producto (active: false) NO crea precios duplicados ni lanza 400 ERR en Stripe', async () => {
    mockRetrieveProduct.mockResolvedValueOnce({
      id: 'prod_VamWfgVaPB2EVh',
      deleted: false,
      active: true,
      default_price: 'price_existing_1000',
    });
    mockRetrievePrice.mockResolvedValueOnce({
      id: 'price_existing_1000',
      active: true,
      product: 'prod_VamWfgVaPB2EVh',
      unit_amount: 1000,
      currency: 'eur',
      recurring: null,
    });

    const res = await syncProductToStripe({
      id: '3brJFvMTpyG2OnGRxlMY',
      name: 'Camisa Harmont & Blaine',
      sku: 'CAMI-9K1T',
      price: 1000,
      active: false,
      stripeProductId: 'prod_VamWfgVaPB2EVh',
      stripePriceId: 'price_existing_1000',
    });

    // El producto se marca como active: false en Stripe
    expect(mockUpdateProduct).toHaveBeenCalledWith(
      'prod_VamWfgVaPB2EVh',
      expect.objectContaining({ active: false })
    );
    // NO se crea ningún precio duplicado ni inactivo
    expect(mockCreatePrice).not.toHaveBeenCalled();
    expect(res.stripePriceId).toBe('price_existing_1000');
  });

  it('7. Cambiar el precio de un producto inactivo (active: false) crea el Price con active: true para que Stripe permita asignarlo como default_price sin 400 ERR', async () => {
    mockRetrieveProduct.mockResolvedValueOnce({
      id: 'prod_VamWfgVaPB2EVh',
      deleted: false,
      active: false,
      default_price: 'price_old_10cents',
    });
    mockRetrievePrice.mockResolvedValueOnce({
      id: 'price_old_10cents',
      active: true,
      product: 'prod_VamWfgVaPB2EVh',
      unit_amount: 10,
      currency: 'eur',
      recurring: null,
    });
    mockCreatePrice.mockResolvedValueOnce({
      id: 'price_new_10euros',
      active: true,
    });
    mockListPrices.mockResolvedValueOnce({
      data: [
        { id: 'price_old_10cents', active: true },
        { id: 'price_new_10euros', active: true },
      ],
    });

    const res = await syncProductToStripe({
      id: '3brJFvMTpyG2OnGRxlMY',
      name: 'Camisa Harmont & Blaine',
      sku: 'CAMI-9K1T',
      price: 1000,
      active: false,
      stripeProductId: 'prod_VamWfgVaPB2EVh',
      stripePriceId: 'price_old_10cents',
    });

    // El nuevo precio SIEMPRE se crea con active: true para que default_price no falle con 400 ERR
    expect(mockCreatePrice).toHaveBeenCalledWith(
      expect.objectContaining({
        product: 'prod_VamWfgVaPB2EVh',
        unit_amount: 1000,
        currency: 'eur',
        active: true,
      })
    );
    expect(mockUpdateProduct).toHaveBeenCalledWith('prod_VamWfgVaPB2EVh', {
      default_price: 'price_new_10euros',
    });
    expect(mockUpdatePrice).toHaveBeenCalledWith('price_old_10cents', { active: false });
    expect(res.stripePriceId).toBe('price_new_10euros');
  });
});
