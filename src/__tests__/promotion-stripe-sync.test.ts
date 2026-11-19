import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  isStripeConfigured,
  syncPromotionToStripe,
  archiveStripePromotion,
  ensurePromotionInStripe,
} from '@/lib/stripe/promotionSync';

describe('Stripe + Firebase Promotions Sync Engine', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('1. isStripeConfigured detecta correctamente claves secretas y restringidas', () => {
    const originalKey = process.env.STRIPE_SECRET_KEY;
    try {
      process.env.STRIPE_SECRET_KEY = 'sk_test_12345';
      expect(isStripeConfigured()).toBe(true);

      process.env.STRIPE_SECRET_KEY = 'rk_live_12345';
      expect(isStripeConfigured()).toBe(true);

      process.env.STRIPE_SECRET_KEY = '';
      expect(isStripeConfigured()).toBe(false);

      delete process.env.STRIPE_SECRET_KEY;
      expect(isStripeConfigured()).toBe(false);
    } finally {
      if (originalKey) process.env.STRIPE_SECRET_KEY = originalKey;
      else delete process.env.STRIPE_SECRET_KEY;
    }
  });

  it('2. syncPromotionToStripe opera de forma segura sin Stripe si la clave no está configurada', async () => {
    const originalKey = process.env.STRIPE_SECRET_KEY;
    try {
      delete process.env.STRIPE_SECRET_KEY;
      const result = await syncPromotionToStripe({
        id: 'promo_local_1',
        code: 'LOCAL10',
        type: 'percentage',
        value: 10,
      });

      expect(result.syncedWithStripe).toBe(false);
      expect(result.stripeCouponId).toBeNull();
      expect(result.stripePromotionCodeId).toBeNull();
    } finally {
      if (originalKey) process.env.STRIPE_SECRET_KEY = originalKey;
      else delete process.env.STRIPE_SECRET_KEY;
    }
  });

  it('3. archiveStripePromotion no lanza excepción con IDs vacíos o sin Stripe configurado', async () => {
    await expect(archiveStripePromotion({})).resolves.not.toThrow();
    await expect(archiveStripePromotion({ stripeCouponId: null, stripePromotionCodeId: null })).resolves.not.toThrow();
  });

  it('4. ensurePromotionInStripe retorna estructura segura cuando no hay conexión', async () => {
    const originalKey = process.env.STRIPE_SECRET_KEY;
    try {
      delete process.env.STRIPE_SECRET_KEY;
      const res = await ensurePromotionInStripe('dummy_id', {
        id: 'dummy_id',
        code: 'PROMO15',
        value: 15,
        type: 'percentage',
      });
      expect(res.promo).toBeTruthy();
      expect(res.stripeCouponId).toBeNull();
      expect(res.stripePromotionCodeId).toBeNull();
    } finally {
      if (originalKey) process.env.STRIPE_SECRET_KEY = originalKey;
      else delete process.env.STRIPE_SECRET_KEY;
    }
  });

  it('5. Valida que el código del cupón sea obligatorio antes de enviar a Stripe', async () => {
    const originalKey = process.env.STRIPE_SECRET_KEY;
    try {
      process.env.STRIPE_SECRET_KEY = 'sk_test_mock_12345';
      await expect(
        syncPromotionToStripe({
          id: 'promo_empty',
          code: '',
          type: 'percentage',
          value: 10,
        })
      ).rejects.toThrow('El código de cupón no puede estar vacío');
    } finally {
      if (originalKey) process.env.STRIPE_SECRET_KEY = originalKey;
      else delete process.env.STRIPE_SECRET_KEY;
    }
  });

  it('6. Sincroniza, actualiza y archiva un cupón real en Stripe si hay credenciales activas', async () => {
    let key = process.env.STRIPE_SECRET_KEY;
    if (!key || key === 'undefined') {
      try {
        const fs = await import('fs');
        const path = await import('path');
        const p = path.resolve(process.cwd(), '.env.local');
        const content = fs.readFileSync(p, 'utf8');
        const m = content.match(/STRIPE_SECRET_KEY\s*=\s*([^\r\n]+)/);
        if (m) key = m[1].trim().replace(/^["']|["']$/g, '');
      } catch {}
    }

    if (!key || key === 'undefined') {
      return;
    }

    const originalKey = process.env.STRIPE_SECRET_KEY;
    process.env.STRIPE_SECRET_KEY = key;

    try {
      const testCode = 'TESTSYNC' + Math.floor(Math.random() * 10000);

      // 1. Crear en Stripe
      const synced = await syncPromotionToStripe({
        id: 'test_doc_1',
        code: testCode,
        type: 'percentage',
        value: 12,
        firstOrderOnly: true,
        minSpend: 25,
        title: 'Test Unitario Sync',
      });

      expect(synced.syncedWithStripe).toBe(true);
      expect(synced.stripeCouponId).toBeTruthy();
      expect(synced.stripePromotionCodeId).toBeTruthy();

      // 2. Modificar estado activo en Stripe
      const updated = await syncPromotionToStripe({
        id: 'test_doc_1',
        code: testCode,
        type: 'percentage',
        value: 12,
        firstOrderOnly: true,
        minSpend: 25,
        title: 'Test Unitario Sync',
        active: false,
        stripeCouponId: synced.stripeCouponId,
        stripePromotionCodeId: synced.stripePromotionCodeId,
      });

      expect(updated.stripeCouponId).toBe(synced.stripeCouponId);

      // 3. Archivar y limpiar en Stripe
      await archiveStripePromotion({
        stripeCouponId: synced.stripeCouponId,
        stripePromotionCodeId: synced.stripePromotionCodeId,
      });
    } finally {
      if (originalKey) process.env.STRIPE_SECRET_KEY = originalKey;
      else delete process.env.STRIPE_SECRET_KEY;
    }
  }, 25000);

  it('7. Sincroniza en Stripe restricciones avanzadas: startDate, oncePerUser, customerEmail y usageLimit', async () => {
    let key = process.env.STRIPE_SECRET_KEY;
    if (!key || key === 'undefined') {
      try {
        const fs = await import('fs');
        const path = await import('path');
        const p = path.resolve(process.cwd(), '.env.local');
        const content = fs.readFileSync(p, 'utf8');
        const m = content.match(/STRIPE_SECRET_KEY\s*=\s*([^\r\n]+)/);
        if (m) key = m[1].trim().replace(/^["']|["']$/g, '');
      } catch {}
    }

    if (!key || key === 'undefined') return;

    const originalKey = process.env.STRIPE_SECRET_KEY;
    process.env.STRIPE_SECRET_KEY = key;

    try {
      const { getStripeSafe } = await import('@/lib/stripe/promotionSync');
      const stripe = getStripeSafe();
      const testCode = 'ADV' + Math.floor(Math.random() * 10000);
      const futureExpiry = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
      const testStartDate = new Date().toISOString();

      const synced = await syncPromotionToStripe({
        id: 'test_adv_promo',
        code: testCode,
        type: 'fixed_amount',
        value: 5,
        minSpend: 30,
        usageLimit: 50,
        expiryDate: futureExpiry,
        startDate: testStartDate,
        oncePerUser: true,
        customerEmail: 'vip@ejemplo.com',
        title: 'Campaña VIP 5 Euros',
      });

      expect(synced.syncedWithStripe).toBe(true);
      expect(synced.stripeCouponId).toBeTruthy();
      expect(synced.stripePromotionCodeId).toBeTruthy();

      // Verificar en la API oficial de Stripe que los metadatos y restricciones están intactos
      const pCode = await stripe.promotionCodes.retrieve(synced.stripePromotionCodeId);
      expect(pCode.code).toBe(testCode);
      expect(pCode.max_redemptions).toBe(50);
      expect(pCode.restrictions.minimum_amount).toBe(3000);
      expect(pCode.metadata.oncePerUser).toBe('true');
      expect(pCode.metadata.customerEmail).toBe('vip@ejemplo.com');

      const coup = await stripe.coupons.retrieve(synced.stripeCouponId);
      expect(coup.amount_off).toBe(500);
      expect(coup.currency).toBe('eur');
      expect(coup.max_redemptions).toBe(50);

      // Limpieza
      await archiveStripePromotion({
        stripeCouponId: synced.stripeCouponId,
        stripePromotionCodeId: synced.stripePromotionCodeId,
      });
    } finally {
      if (originalKey) process.env.STRIPE_SECRET_KEY = originalKey;
      else delete process.env.STRIPE_SECRET_KEY;
    }
  }, 25000);
});
