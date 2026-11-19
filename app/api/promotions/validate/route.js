import { NextResponse } from 'next/server';
import { adminDB } from '@/lib/firebase/admin';

export const dynamic = 'force-dynamic';

export async function POST(request) {
  try {
    const body = await request.json();
    const rawCode = body.code;
    const subtotalCents = Number(body.subtotalCents ?? body.cartTotalCents ?? 0);
    const uid = body.uid || null;
    const userOrderCount =
      typeof body.userOrderCount === 'number'
        ? body.userOrderCount
        : typeof body.isFirstOrder === 'boolean'
        ? body.isFirstOrder
          ? 0
          : 1
        : null;
    const code = String(rawCode || '').trim().toUpperCase();

    if (!code) {
      return NextResponse.json({ valid: false, error: 'Por favor introduce un código de descuento.' });
    }

    if (!adminDB) {
      return NextResponse.json({ valid: false, error: 'Servicio de validación no disponible.' });
    }

    // Determinar el número real de pedidos previos del usuario si se proporciona uid
    let effectiveOrderCount = userOrderCount;
    if (uid) {
      try {
        const userOrdersSnap = await adminDB.collection('orders').where('uid', '==', uid).get();
        const validPriorOrders = userOrdersSnap.docs.filter((d) => {
          const st = String(d.data()?.status || '').toLowerCase();
          return st && st !== 'pending_payment' && st !== 'cancelled' && st !== 'expired' && st !== 'stock_reserved' && st !== 'payment_failed' && st !== 'superseded';
        });
        effectiveOrderCount = validPriorOrders.length;
      } catch {
        // Fallback a userOrderCount enviado
      }
    }

    // 1. Comprobar Descuento de Primer Pedido (exclusivamente si existe y está activo en Firestore)
    const firstOrderSnap = await adminDB.collection('promotions').doc('first_order_discount').get();
    const fo = firstOrderSnap.exists ? firstOrderSnap.data() : { enabled: false, code: '' };
    const targetFirstOrderCode = String(fo.code || '').trim().toUpperCase();
    if (code === targetFirstOrderCode) {
      if (fo.enabled === false || fo.active === false) {
        return NextResponse.json({ valid: false, error: 'Esta promoción de primer pedido está desactivada actualmente.' });
      }
      if (effectiveOrderCount !== null && effectiveOrderCount > 0) {
        return NextResponse.json({
          valid: false,
          error: `El código ${code} es exclusivo para el primer pedido (#1) de nuevos clientes.`,
        });
      }
      const percentage = Math.min(100, Math.max(1, Number(fo.percentage || fo.value || 10)));
      const discountAmount = Math.round((Number(subtotalCents || 0) * percentage) / 100);
      return NextResponse.json({
        valid: true,
        coupon: {
          id: 'first_order_discount',
          code,
          type: 'percentage',
          value: percentage,
          percentage,
          minSpend: 0,
          minSpendCents: 0,
          title: fo.title || 'Descuento de Primer Pedido',
          description: fo.description || '',
          firstOrderOnly: true,
          isFirstOrderOnly: true,
          discountAmount,
          freeShipping: false,
        },
        message: `¡Cupón ${code} aplicado! -${percentage}% de descuento en tu primer pedido.`,
      });
    }

    // 2. Consulta en la colección general de promociones (búsqueda case-insensitive sobre todos los cupones)
    const promosSnap = await adminDB.collection('promotions').get();
    let promo = null;
    for (const docSnap of promosSnap.docs) {
      if (docSnap.id === 'first_order_discount' || docSnap.id === 'shipping_free' || docSnap.id === 'shipping_promo') {
        continue;
      }
      const data = docSnap.data();
      const docCode = String(data.code || docSnap.id || '').trim().toUpperCase();
      if (docCode === code) {
        promo = { id: docSnap.id, ...data };
        break;
      }
    }

    if (!promo) {
      return NextResponse.json({ valid: false, error: `El código promocional "${code}" no es válido o no existe.` });
    }

    if (promo.active === false || promo.enabled === false) {
      return NextResponse.json({ valid: false, error: 'Este código promocional está desactivado actualmente.' });
    }

    // Regla 0: Fecha de inicio programada (startDate)
    if (promo.startDate) {
      const start = new Date(promo.startDate);
      if (!isNaN(start.getTime()) && start.getTime() > Date.now()) {
        const startFormatted = start.toLocaleDateString('es-ES');
        return NextResponse.json({
          valid: false,
          error: `El cupón ${code} aún no está activo (válido a partir del ${startFormatted}).`,
        });
      }
    }

    // Regla 1: Exclusivo para el primer pedido (firstOrderOnly o isFirstOrderOnly)
    const isFirstOrderRestricted = Boolean(promo.firstOrderOnly || promo.isFirstOrderOnly);
    if (isFirstOrderRestricted && effectiveOrderCount !== null && effectiveOrderCount > 0) {
      return NextResponse.json({
        valid: false,
        error: `El cupón ${code} es exclusivo para el primer pedido (#1) del cliente.`,
      });
    }

    // Regla 1.1: Restricción por email de cliente específico (customerEmail)
    if (promo.customerEmail) {
      const candidateEmail = String(body.email || body.customerEmail || '').trim().toLowerCase();
      const targetEmail = String(promo.customerEmail).trim().toLowerCase();
      if (!candidateEmail || candidateEmail !== targetEmail) {
        return NextResponse.json({
          valid: false,
          error: `El cupón ${code} está asignado exclusivamente al email ${targetEmail}.`,
        });
      }
    }

    // Regla 1.2: 1 solo uso por cliente (oncePerUser)
    if (promo.oncePerUser === true) {
      let alreadyUsed = false;
      const candidateEmail = String(body.email || body.customerEmail || '').trim().toLowerCase();
      if (uid) {
        try {
          const userOrdersSnap = await adminDB.collection('orders')
            .where('uid', '==', uid)
            .where('discountCode', '==', code)
            .get();
          alreadyUsed = userOrdersSnap.docs.some((d) => {
            const st = String(d.data()?.status || '').toLowerCase();
            return st && st !== 'pending_payment' && st !== 'cancelled' && st !== 'expired' && st !== 'payment_failed';
          });
        } catch {}
      }
      if (!alreadyUsed && candidateEmail) {
        try {
          const emailOrdersSnap = await adminDB.collection('orders')
            .where('customerEmail', '==', candidateEmail)
            .where('discountCode', '==', code)
            .get();
          alreadyUsed = emailOrdersSnap.docs.some((d) => {
            const st = String(d.data()?.status || '').toLowerCase();
            return st && st !== 'pending_payment' && st !== 'cancelled' && st !== 'expired' && st !== 'payment_failed';
          });
        } catch {}
      }
      if (alreadyUsed) {
        return NextResponse.json({
          valid: false,
          error: `Ya has utilizado el cupón ${code} en una compra anterior. Solo se permite 1 uso por cliente.`,
        });
      }
    }

    // Regla 2: Importe mínimo de compra (minSpend / minSpendCents)
    const minSpendCents =
      typeof promo.minSpendCents === 'number' && promo.minSpendCents > 0
        ? Math.round(promo.minSpendCents)
        : Math.round(Number(promo.minSpend || 0) * 100);

    if (minSpendCents > 0 && Number(subtotalCents || 0) < minSpendCents) {
      const minAmountFormatted = (minSpendCents / 100).toFixed(2);
      const currentFormatted = (Number(subtotalCents || 0) / 100).toFixed(2);
      return NextResponse.json({
        valid: false,
        error: `El cupón ${code} requiere una compra mínima de ${minAmountFormatted} € (subtotal actual: ${currentFormatted} €).`,
      });
    }

    // Regla 3: Fecha de caducidad (expiryDate / endDate / expiresAt)
    const rawExpiry = promo.expiryDate || promo.endDate || promo.expiresAt;
    if (rawExpiry) {
      const expiry = new Date(rawExpiry);
      if (!isNaN(expiry.getTime())) {
        // Si es fecha sin hora específica (00:00), permitir hasta las 23:59:59.999 de ese día
        if (expiry.getUTCHours() === 0 && expiry.getUTCMinutes() === 0) {
          expiry.setUTCHours(23, 59, 59, 999);
        }
        if (expiry.getTime() < Date.now()) {
          return NextResponse.json({ valid: false, error: `El cupón ${code} ha caducado.` });
        }
      }
    }

    // Regla 4: Límite máximo de usos (usageLimit)
    const usageLimit = Number(promo.usageLimit || 0);
    if (usageLimit > 0) {
      let usedCount = Number(promo.usageCount || 0);
      try {
        const usedOrdersSnap = await adminDB.collection('orders').where('discountCode', '==', code).get();
        const confirmedUses = usedOrdersSnap.docs.filter((d) => {
          const st = String(d.data()?.status || '').toLowerCase();
          return st && st !== 'pending_payment' && st !== 'cancelled' && st !== 'expired' && st !== 'payment_failed';
        }).length;
        usedCount = Math.max(usedCount, confirmedUses);
      } catch {
        // Usa promo.usageCount
      }
      if (usedCount >= usageLimit) {
        return NextResponse.json({
          valid: false,
          error: `El cupón ${code} ha alcanzado su límite máximo de usos (${usageLimit}).`,
        });
      }
    }

    // Cálculo del beneficio según tipo (percentage | fixed_amount | free_shipping)
    const promoType =
      promo.type ||
      (promo.freeShipping ? 'free_shipping' : promo.percentage || promo.discount ? 'percentage' : 'fixed_amount');

    let discountAmount = 0;
    let freeShipping = false;
    let numericValue = Number(promo.value ?? promo.percentage ?? promo.discount ?? 0);

    if (promoType === 'percentage') {
      const pct = Math.min(100, Math.max(0, numericValue));
      numericValue = pct;
      discountAmount = Math.round((Number(subtotalCents || 0) * pct) / 100);
    } else if (promoType === 'fixed_amount') {
      const fixedCents =
        typeof promo.valueCents === 'number' && promo.valueCents > 0
          ? Math.round(promo.valueCents)
          : Math.round(numericValue * 100);
      discountAmount = Math.min(Number(subtotalCents || 0), fixedCents);
    } else if (promoType === 'free_shipping') {
      discountAmount = 0;
      freeShipping = true;
    }

    return NextResponse.json({
      valid: true,
      coupon: {
        id: promo.id,
        code,
        type: promoType,
        value: numericValue,
        valueCents: promoType === 'fixed_amount' ? discountAmount : undefined,
        percentage: promoType === 'percentage' ? numericValue : undefined,
        minSpend: minSpendCents / 100,
        minSpendCents,
        title: promo.title || `Cupón ${code}`,
        description: promo.description || '',
        firstOrderOnly: isFirstOrderRestricted,
        isFirstOrderOnly: isFirstOrderRestricted,
        discountAmount,
        freeShipping,
      },
      message:
        promoType === 'free_shipping'
          ? `¡Cupón ${code} aplicado! Disfrutas de Envío Gratis en tu pedido.`
          : promoType === 'percentage'
          ? `¡Cupón ${code} aplicado! -${numericValue}% de descuento.`
          : `¡Cupón ${code} aplicado! -${(discountAmount / 100).toFixed(2)} € de descuento.`,
    });
  } catch (error) {
    console.error('Error validating coupon:', error);
    return NextResponse.json({ valid: false, error: 'Error al verificar el cupón. Inténtalo de nuevo.' }, { status: 500 });
  }
}
