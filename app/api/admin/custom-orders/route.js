/**
 * @file app/api/admin/custom-orders/route.js
 * Endpoint de Administración para Listar y Filtrar Solicitudes de Encargos.
 *
 * Protegido exclusivamente para administradores mediante verifyAdmin (401/403).
 */

import { NextResponse } from 'next/server';
import { adminDB } from '@/lib/firebase/admin';
import { verifyAdmin, AuthError } from '@/lib/utils/auth';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request) {
  try {
    await verifyAdmin(request);

    const { searchParams } = new URL(request.url);
    const statusFilter = searchParams.get('status');
    const typeFilter = searchParams.get('type');
    const search = searchParams.get('search')?.toLowerCase().trim();

    let query = adminDB.collection('custom_orders');

    if (statusFilter && statusFilter !== 'all' && statusFilter !== 'todas') {
      query = query.where('status', '==', statusFilter);
    }
    if (typeFilter && typeFilter !== 'all' && typeFilter !== 'todas') {
      query = query.where('type', '==', typeFilter);
    }

    const snapshot = await query.get();

    // Auto-resolución del precio oficial de catálogo para cada prenda
    let productPriceMap = new Map();
    let productNameMap = new Map();
    try {
      const productsSnap = await adminDB.collection('products').get();
      productsSnap.docs.forEach((d) => {
        const p = d.data();
        const rawPrice = Number(p.price);
        if (!isNaN(rawPrice) && rawPrice > 0) {
          const eurPrice = rawPrice > 500 ? rawPrice / 100 : rawPrice;
          productPriceMap.set(d.id, eurPrice);
          if (p.name) productNameMap.set(String(p.name).toLowerCase().trim(), eurPrice);
          if (p.title) productNameMap.set(String(p.title).toLowerCase().trim(), eurPrice);
        }
      });
    } catch (pErr) {
      console.warn('[Admin CustomOrders] Warning prefetching product prices:', pErr.message);
    }

    let orders = snapshot.docs.map((doc) => {
      const data = doc.data();
      let resolvedPrice = data.productPrice || null;
      if (!resolvedPrice) {
        if (data.productId && productPriceMap.has(data.productId)) {
          resolvedPrice = productPriceMap.get(data.productId);
        } else if (data.productTitle && productNameMap.has(String(data.productTitle).toLowerCase().trim())) {
          resolvedPrice = productNameMap.get(String(data.productTitle).toLowerCase().trim());
        }
      }

      return {
        ...data,
        productPrice: resolvedPrice,
        createdAt: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : data.createdAt,
        updatedAt: data.updatedAt?.toDate ? data.updatedAt.toDate().toISOString() : data.updatedAt,
        paidAt: data.paidAt?.toDate ? data.paidAt.toDate().toISOString() : data.paidAt,
      };
    });

    // Ordenación por fecha más reciente
    orders.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());

    // Búsqueda de texto en memoria si se especifica término
    if (search) {
      orders = orders.filter((o) => {
        const idMatch = o.id?.toLowerCase().includes(search);
        const nameMatch = o.customerName?.toLowerCase().includes(search);
        const emailMatch = o.customerEmail?.toLowerCase().includes(search);
        const prodMatch = o.productTitle?.toLowerCase().includes(search);
        return idMatch || nameMatch || emailMatch || prodMatch;
      });
    }

    return NextResponse.json({
      success: true,
      count: orders.length,
      orders,
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 403 });
    }
    console.error('[Admin CustomOrders API] Error en GET:', error);
    return NextResponse.json(
      { error: 'Error interno del servidor al obtener encargos.' },
      { status: 500 }
    );
  }
}
