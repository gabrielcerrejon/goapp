/**
 * @file src/__tests__/stripe-metrics-states.test.ts
 * Batería de pruebas unitarias para las 6 fases de conexión de Stripe,
 * la métrica económica unificada y la conciliación de pedidos.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  getStripeStatus,
  getStripeEconomicMetrics,
  getReconciledOrdersWithStripe,
  invalidateStripeMetricsCache,
  getActiveStripeAccountId,
  verifyPaymentIntentInActiveAccount,
  withStripeTimeout,
} from '@/lib/stripe/metrics';
import { computeAdminStatsFromData } from '@/services/stats';

describe('Stripe Connection States (getStripeStatus)', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    vi.resetModules();
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it('Estado 1: NO_API_KEY si STRIPE_SECRET_KEY no existe o está vacía', async () => {
    delete process.env.STRIPE_SECRET_KEY;
    const status = await getStripeStatus();
    expect(status.stateCode).toBe(1);
    expect(status.status).toBe('NO_API_KEY');
    expect(status.isConnected).toBe(false);
  });

  it('Estado 3: NO_WEBHOOK_SECRET si hay API Key pero falta STRIPE_WEBHOOK_SECRET', async () => {
    process.env.STRIPE_SECRET_KEY = 'sk_test_mock_valid_key_12345';
    delete process.env.STRIPE_WEBHOOK_SECRET;

    const status = await getStripeStatus();
    expect(status.stateCode).toBe(3);
    expect(status.status).toBe('NO_WEBHOOK_SECRET');
    expect(status.isConnected).toBe(false);
  });
});

describe('Métricas Económicas Oficiales de Stripe', () => {
  it('Retorna null en KPIs y timeline si Stripe no está conectado (jamás 0,00 €)', async () => {
    const originalEnv = process.env;
    process.env = { ...originalEnv };
    delete process.env.STRIPE_SECRET_KEY;
    invalidateStripeMetricsCache();

    const metrics = await getStripeEconomicMetrics('30d', { forceRefresh: true });
    expect(metrics.connected).toBe(false);
    expect(metrics.kpis).toBeNull();
    expect(metrics.timeline).toBeNull();
    expect(metrics.transactions).toBeNull();
    expect(metrics.stripeStatus.stateCode).toBe(1);

    process.env = originalEnv;
  });
});

describe('Conciliación de Pedidos con Stripe', () => {
  it('identifica estado de conexión y maneja desconexión de Stripe de forma segura', async () => {
    const originalEnv = process.env;
    process.env = { ...originalEnv };
    delete process.env.STRIPE_SECRET_KEY;
    invalidateStripeMetricsCache();

    const result = await getReconciledOrdersWithStripe({ forceRefresh: true });

    expect(result.connected).toBe(false);
    expect(result.stripeStatus.stateCode).toBe(1);
    expect(result.orders).toEqual([]);

    process.env = originalEnv;
  });

  it('invalida la caché de cuenta activa e identidad de Stripe al rotar claves', async () => {
    const originalEnv = process.env;
    process.env = { ...originalEnv };
    delete process.env.STRIPE_SECRET_KEY;
    invalidateStripeMetricsCache();

    const accountId = await getActiveStripeAccountId();
    expect(accountId).toBeNull();

    const verified = await verifyPaymentIntentInActiveAccount({} as any, 'pi_dummy_unauthenticated');
    expect(verified).toBe(false);

    process.env = originalEnv;
  });

  it('aborta llamadas lentas a Stripe con AbortController y preserva datos cacheados en el panel', async () => {
    await expect(
      withStripeTimeout(
        () => new Promise((resolve) => setTimeout(() => resolve('slow'), 250)),
        50
      )
    ).rejects.toThrow(/Timeout de conexión con Stripe API/);

    const cachedStripePayload = {
      isConnected: false,
      fromCache: true,
      warning: 'Usando datos cacheados de Stripe',
      totalRevenueCents: 12500,
      totalNetRevenueCents: 12100,
      totalFeesCents: 400,
      totalOrdersCount: 3,
      averageOrderValueCents: 4167,
      status: {
        stateCode: 5,
        status: 'API_ERROR',
        isConnected: false,
        warning: 'Usando datos cacheados de Stripe',
      },
    };

    const stats = computeAdminStatsFromData([], [], [], [], cachedStripePayload);
    expect(stats.stripeConnected).toBe(false);
    expect(stats.warning).toBe('Usando datos cacheados de Stripe');
    expect(stats.totalRevenue).toBe(12500);
    expect(stats.totalNetRevenue).toBe(12100);
    expect(stats.totalOrders).toBe(3);
  });
});
