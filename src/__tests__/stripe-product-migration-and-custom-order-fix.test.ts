/**
 * @file src/__tests__/stripe-product-migration-and-custom-order-fix.test.ts
 * Suite de Verificación de Migración de Productos a Stripe, Deduplicación por ID/SKU (nunca por nombre)
 * y Blindaje del Formulario de Encargo de Prendas Bajo Pedido.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  syncProductToStripe,
  ensureProductInStripe,
  autoHealAllCatalog,
  getStripeAccountFingerprint,
} from '@/lib/stripe/productSync';
import { validateCustomOrderInput } from '@/lib/validations/customOrders';

const mockSearchProducts = vi.fn();
const mockRetrieveProduct = vi.fn();
const mockCreateProduct = vi.fn();
const mockUpdateProduct = vi.fn().mockResolvedValue({});
const mockRetrievePrice = vi.fn();
const mockCreatePrice = vi.fn().mockResolvedValue({ id: 'price_new_123' });
const mockUpdatePrice = vi.fn().mockResolvedValue({});
const mockListPrices = vi.fn().mockResolvedValue({ data: [] });
const mockAccountsRetrieve = vi.fn().mockResolvedValue({ id: 'acct_test_project_1' });

vi.mock('@/lib/stripe/server', () => ({
  getStripe: () => ({
    products: {
      search: mockSearchProducts,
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
    accounts: {
      retrieve: mockAccountsRetrieve,
    },
  }),
}));

const mockDocSet = vi.fn().mockResolvedValue(true);
const mockDocGet = vi.fn();

vi.mock('@/lib/firebase/admin', () => ({
  adminDB: {
    collection: vi.fn(() => ({
      doc: vi.fn(() => ({
        get: mockDocGet,
        set: mockDocSet,
      })),
      get: vi.fn().mockResolvedValue({
        docs: [
          {
            id: 'fs_prod_1',
            data: () => ({
              name: 'Zapatillas Converse',
              sku: 'ZAPA-VYY9',
              price: 39.9,
            }),
          },
        ],
      }),
    })),
  },
}));

describe('1. Identificación y Deduplicación en Stripe (Por firestoreId o SKU, NUNCA por nombre)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('si ya existe un producto en Stripe con el mismo firestoreId, lo reutiliza y NO crea uno nuevo', async () => {
    // Simulamos que en Stripe ya existe un producto para este firestoreId
    mockSearchProducts.mockResolvedValueOnce({
      data: [
        {
          id: 'prod_stripe_existing_amy',
          name: 'Camiseta Amy París',
          default_price: 'price_existing_amy',
          metadata: { firestoreId: 'SaCBxMv3u4cm0tzVTx6W' },
        },
      ],
    });
    mockRetrievePrice.mockResolvedValueOnce({
      id: 'price_existing_amy',
      product: 'prod_stripe_existing_amy',
      unit_amount: 2490,
      currency: 'eur',
      active: true,
      recurring: null,
    });

    const res = await syncProductToStripe({
      id: 'SaCBxMv3u4cm0tzVTx6W',
      name: 'Camiseta Amy París',
      sku: 'CAMI-AMY-01',
      price: 24.9,
    });

    // Debe reutilizar el ID existente
    expect(res.stripeProductId).toBe('prod_stripe_existing_amy');
    expect(res.stripePriceId).toBe('price_existing_amy');
    // NO debe haber llamado a createProduct
    expect(mockCreateProduct).not.toHaveBeenCalled();
  });

  it('si existen duplicados en Stripe con el mismo firestoreId, archiva los duplicados redundantes', async () => {
    mockSearchProducts.mockResolvedValueOnce({
      data: [
        {
          id: 'prod_canonical',
          name: 'Camiseta Amy París',
          default_price: 'price_canonical',
        },
        {
          id: 'prod_duplicate_older',
          name: 'Camiseta Amy París',
        },
      ],
    });
    mockRetrievePrice.mockResolvedValueOnce({
      id: 'price_canonical',
      product: 'prod_canonical',
      unit_amount: 2490,
      currency: 'eur',
      active: true,
    });

    const res = await syncProductToStripe({
      id: 'SaCBxMv3u4cm0tzVTx6W',
      name: 'Camiseta Amy París',
      price: 24.9,
    });

    expect(res.stripeProductId).toBe('prod_canonical');
    // El duplicado redundante debe ser archivado
    expect(mockUpdateProduct).toHaveBeenCalledWith('prod_duplicate_older', { active: false });
  });

  it('permite productos con nombres duplicados ("Zapatillas Converse") porque se diferencian por firestoreId / SKU', async () => {
    mockSearchProducts.mockResolvedValueOnce({ data: [] });
    mockCreateProduct.mockResolvedValueOnce({
      id: 'prod_stripe_converse_black',
      default_price: 'price_converse_black',
    });

    const res = await syncProductToStripe({
      id: 'fs_converse_1',
      name: 'Zapatillas Converse',
      sku: 'ZAPA-VYY9',
      price: 39.9,
    });

    expect(mockCreateProduct).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Zapatillas Converse',
        metadata: expect.objectContaining({
          firestoreId: 'fs_converse_1',
          sku: 'ZAPA-VYY9',
        }),
      })
    );
    expect(res.stripeProductId).toBe('prod_stripe_converse_black');
  });
});

describe('2. Verificación de Huella de Cuenta Stripe (Stripe OK solo en la cuenta conectada)', () => {
  it('genera un fingerprint determinista no nulo cuando STRIPE_SECRET_KEY está presente', () => {
    process.env.STRIPE_SECRET_KEY = 'sk_test_mock_secret_key_12345';
    const fp = getStripeAccountFingerprint();
    expect(fp).toBeDefined();
    expect(typeof fp).toBe('string');
    expect(fp?.length).toBeGreaterThan(5);
  });

  it('autoHealAllCatalog sincroniza los productos y los estampa con el fingerprint activo', async () => {
    mockSearchProducts.mockResolvedValue({ data: [] });
    mockCreateProduct.mockResolvedValue({
      id: 'prod_auto_healed',
      default_price: 'price_auto_healed',
    });
    mockDocGet.mockResolvedValue({
      exists: true,
      id: 'fs_prod_1',
      data: () => ({
        name: 'Zapatillas Converse',
        sku: 'ZAPA-VYY9',
        price: 39.9,
      }),
    });

    const summary = await autoHealAllCatalog();
    expect(summary.results.length).toBeGreaterThan(0);
    expect(summary.fingerprint).toBeDefined();

    // Verificamos que se guarda el fingerprint en el documento de Firestore
    expect(mockDocSet).toHaveBeenCalledWith(
      expect.objectContaining({
        stripeAccountFingerprint: summary.fingerprint,
        stripeStatus: 'synced',
      }),
      { merge: true }
    );
  });
});

describe('3. Blindaje del Formulario de Encargo de Prendas (datos de solicitud incompletos)', () => {
  it('rechaza solicitudes custom_tailored si consentDesistimiento es false', () => {
    const res = validateCustomOrderInput({
      type: 'custom_tailored',
      customerName: 'Gabriel',
      customerEmail: 'gabriel@example.com',
      productTitle: 'Prenda Bajo Pedido',
      size: 'M',
      consentPrivacy: true,
      consentDesistimiento: false,
    });

    expect(res.valid).toBe(false);
    expect(res.errors.some((e) => e.includes('desistimiento'))).toBe(true);
  });

  it('acepta la solicitud cuando consentDesistimiento es true', () => {
    const res = validateCustomOrderInput({
      type: 'custom_tailored',
      customerName: 'Gabriel',
      customerEmail: 'gabriel@example.com',
      productTitle: 'Prenda Bajo Pedido',
      size: 'M',
      consentPrivacy: true,
      consentDesistimiento: true,
    });

    expect(res.valid).toBe(true);
    expect(res.sanitized.consentDesistimiento).toBe(true);
  });
});
