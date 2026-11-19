import { describe, it, expect } from 'vitest';
import { computeAdminStatsFromData, isOrderPaymentVerified, getOrderVerifiedCents } from '@/services/stats';
import { getOrderStatusKey } from '@/components/admin/OrderTable';

describe('Admin Dashboard Stats & Reviews Processing', () => {
  it('procesa y enriquece correctamente las reseñas de clientes en las estadísticas del panel', () => {
    const mockReviews = [
      {
        id: 'rev_1',
        productId: 'prod_1',
        productName: 'Camiseta Oversized',
        authorName: 'Opino',
        rating: 4,
        comment: 'Guay',
        deliveryExperience: 'Taquilla InPost rápida y cómoda',
        verifiedPurchase: true,
        createdAt: 1792354182000,
      },
      {
        id: 'rev_2',
        productId: 'prod_2',
        productName: 'Hoodie Core',
        authorName: 'Ana',
        rating: 5,
        comment: 'Excelente calidad',
        verifiedPurchase: true,
        createdAt: 1792354200000,
      },
    ];

    const stats = computeAdminStatsFromData([], [], [], mockReviews);

    expect(stats.totalReviews).toBe(2);
    expect(stats.averageRating).toBe(4.5);
    expect(stats.reviews).toHaveLength(2);
    expect(stats.recentReviews).toHaveLength(2);
    expect(stats.recentReviews[0].comment).toBe('Guay');
  });

  it('devuelve valores por defecto elegantes si no hay reseñas', () => {
    const stats = computeAdminStatsFromData([], [], [], []);
    expect(stats.totalReviews).toBe(0);
    expect(stats.averageRating).toBe(0);
    expect(stats.recentReviews).toEqual([]);
  });

  describe('Blindaje Económico de Pedidos y Gráfica Pedidos/Fecha', () => {
    it('getOrderStatusKey clasifica todos los formatos de cancelación como cancelled (nunca processing)', () => {
      // 1. Ortografía estándar 'canceled' (1 'l')
      expect(getOrderStatusKey({ status: 'canceled' })).toBe('cancelled');
      // 2. Ortografía británica 'cancelled' (2 'l')
      expect(getOrderStatusKey({ status: 'cancelled' })).toBe('cancelled');
      // 3. Castellano 'cancelado'
      expect(getOrderStatusKey({ status: 'cancelado' })).toBe('cancelled');
      // 4. shippingStatus cancelado
      expect(getOrderStatusKey({ status: 'processing', shippingStatus: 'cancelado' })).toBe('cancelled');
      // 5. payment.status refunded
      expect(getOrderStatusKey({ status: 'processing', payment: { status: 'refunded' } })).toBe('refunded');
      // 6. Pedido fantasma con payment unpaid y status canceled
      expect(getOrderStatusKey({ status: 'canceled', payment: { status: 'unpaid' } })).toBe('cancelled');
      // 7. Pedido legítimo por enviar
      expect(getOrderStatusKey({ status: 'paid' })).toBe('processing');
    });

    it('isOrderPaymentVerified rechaza de raíz cancelados, no confirmados y discrepancias de livemode', () => {
      // Pedido fantasma no cobrado de 71,40 €
      expect(isOrderPaymentVerified({
        id: 'ORD-543492',
        status: 'canceled',
        total: 71.40,
        payment: { status: 'unpaid', capturedCents: 0 },
      })).toBe(false);

      // Pedido cancelado con ortografía 'cancelled'
      expect(isOrderPaymentVerified({
        id: 'ORD-CANCELLED',
        status: 'cancelled',
        total: 50.00,
        payment: { status: 'paid', capturedCents: 5000 },
      })).toBe(false);

      // Pedido pendiente de pago
      expect(isOrderPaymentVerified({
        id: 'ORD-PENDING',
        status: 'pending_payment',
        total: 25.00,
      })).toBe(false);

      // Pedido sin confirmación de Stripe que quedó en 'processing'
      expect(isOrderPaymentVerified({
        id: 'ORD-UNVERIFIED',
        status: 'processing',
        total: 80.00,
      })).toBe(false);

      // Pedido con livemode mismatch (pedido test en stripe live)
      expect(isOrderPaymentVerified({
        id: 'ORD-TEST',
        status: 'paid',
        payment: { status: 'paid', capturedCents: 3553, livemode: false },
      }, true)).toBe(false);

      // Único pedido legítimo y verificado por Stripe (35,53 €)
      expect(isOrderPaymentVerified({
        id: 'sXKgPgkJMNNuOtWlZheU',
        status: 'paid',
        payment: { status: 'paid', capturedCents: 3553, feeCents: 137, livemode: false },
      }, false)).toBe(true);
    });

    it('la gráfica de pedidos/fecha y KPIs registra ÚNICAMENTE el pedido legítimo no cancelado (exactamente 1 pedido)', () => {
      const mixedOrders = [
        // 1. Pedido fantasma cancelado de 71,40 € (NO debe computar)
        {
          id: 'ORD-GHOST-7140',
          status: 'canceled',
          shippingStatus: 'cancelado',
          total: 71.40,
          totalCents: 7140,
          payment: { status: 'unpaid', capturedCents: 0, livemode: false },
          createdAt: Date.now() - 86400000 * 2,
        },
        // 2. Pedido abandonado sin pagar (NO debe computar)
        {
          id: 'ORD-ABANDONED',
          status: 'pending_payment',
          total: 45.00,
          totalCents: 4500,
          createdAt: Date.now() - 86400000 * 3,
        },
        // 3. Pedido con error o no verificado en Stripe (NO debe computar)
        {
          id: 'ORD-UNCONFIRMED',
          status: 'processing',
          total: 60.00,
          totalCents: 6000,
          createdAt: Date.now() - 86400000 * 4,
        },
        // 4. Único pedido verificado por Stripe de 35,53 € (DEBE computar)
        {
          id: 'sXKgPgkJMNNuOtWlZheU',
          status: 'paid',
          shippingStatus: 'processing',
          total: 35.53,
          totalCents: 3553,
          payment: { status: 'paid', capturedCents: 3553, feeCents: 137, livemode: false },
          createdAt: Date.now() - 86400000,
        },
      ];

      const stripeData = {
        isConnected: true,
        isLivemode: false,
        totalRevenueCents: 3553,
        totalOrdersCount: 1,
      };

      const stats = computeAdminStatsFromData(mixedOrders, [], [], [], stripeData);

      // KPI Total Orders debe ser exactamente 1
      expect(stats.totalOrders).toBe(1);

      // KPI Total Revenue debe ser exactamente 3553 céntimos
      expect(stats.totalRevenue).toBe(3553);

      // Gráfica de 30 días: totalOrders cronológico debe ser exactamente 1
      const timeline30d = stats.timelines['30d'];
      expect(timeline30d.orders.totalOrders).toBe(1);

      // La suma de daily debe ser exactamente 1
      const totalDailyOrders = timeline30d.orders.daily.reduce((sum, val) => sum + val, 0);
      expect(totalDailyOrders).toBe(1);

      // El acumulado al final debe ser exactamente 1
      const lastCumulative = timeline30d.orders.cumulative[timeline30d.orders.cumulative.length - 1];
      expect(lastCumulative).toBe(1);

      // Ingresos en la gráfica deben reflejar 35.53 €
      expect(timeline30d.revenue.totalCents).toBe(3553);
      expect(timeline30d.revenue.totalUnits).toBe(35.53);
    });
  });
});
