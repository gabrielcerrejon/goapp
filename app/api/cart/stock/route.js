import { NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { adminDB } from '@/lib/firebase/admin';
import { Timestamp } from 'firebase-admin/firestore';
import { checkRateLimit } from '@/lib/security/rateLimit';
import { handleApiError } from '@/lib/security/validation';
import { CACHE_TAGS, invalidateCacheTags } from '@/lib/cache/serverCache';

export async function POST(request) {
  try {
    const rateLimit = checkRateLimit(request, {
      prefix: 'cart:stock',
      maxRequests: 120,
      windowMs: 60 * 1000,
    });
    if (rateLimit.isBlocked) return rateLimit.response;

    const body = await request.json().catch(() => ({}));
    const { action, productId, optionValue, quantity = 1, variantId } = body;

    if (!productId || !action || !['reserve', 'release'].includes(action)) {
      return NextResponse.json(
        { error: 'Parámetros no válidos (productId, action: reserve|release)' },
        { status: 400 }
      );
    }

    const qty = Math.min(20, Math.max(1, parseInt(quantity, 10) || 1));
    const productRef = adminDB.collection('products').doc(String(productId));

    const result = await adminDB.runTransaction(async (transaction) => {
      const prodDoc = await transaction.get(productRef);
      if (!prodDoc.exists) {
        throw new Error('PRODUCT_NOT_FOUND');
      }

      const prodData = prodDoc.data();
      let variantRef = null;
      let variantDoc = null;

      if (prodData.hasVariants && variantId && String(variantId) !== String(productId)) {
        variantRef = productRef.collection('variants').doc(String(variantId));
        variantDoc = await transaction.get(variantRef);
      }

      if (variantRef && variantDoc && variantDoc.exists) {
        const vData = variantDoc.data();
        const vOptions = Array.isArray(vData.options) ? [...vData.options] : [];
        // Stock real físico inmutable por operaciones de carrito
        const vPhysical = Math.max(0, typeof vData.totalStock === 'number' ? vData.totalStock : (typeof vData.stock === 'number' ? vData.stock : 99));
        let vReserved = Math.max(0, typeof vData.reservedStock === 'number' ? vData.reservedStock : 0);

        if (action === 'reserve') {
          if (vOptions.length > 0 && optionValue) {
            const optIndex = vOptions.findIndex((o) => o.value === optionValue);
            if (optIndex !== -1) {
              const optPhysical = Math.max(0, typeof vOptions[optIndex].totalStock === 'number' ? vOptions[optIndex].totalStock : (typeof vOptions[optIndex].stock === 'number' ? vOptions[optIndex].stock : 99));
              const currentOptReserved = Math.max(0, typeof vOptions[optIndex].reservedStock === 'number' ? vOptions[optIndex].reservedStock : 0);
              const available = Math.max(0, optPhysical - currentOptReserved);
              if (available < qty) {
                throw new Error('INSUFFICIENT_STOCK');
              }
              const newOptReserved = Math.min(optPhysical, currentOptReserved + qty);
              vOptions[optIndex] = {
                ...vOptions[optIndex],
                stock: optPhysical, // EL STOCK REAL NUNCA DECRECE POR AÑADIR A LA CESTA
                totalStock: optPhysical,
                reservedStock: newOptReserved,
              };
              vReserved = vOptions.reduce((sum, o) => sum + (o.reservedStock || 0), 0);
            }
          } else {
            const available = Math.max(0, vPhysical - vReserved);
            if (available < qty) {
              throw new Error('INSUFFICIENT_STOCK');
            }
            vReserved = Math.min(vPhysical, vReserved + qty);
          }
        } else if (action === 'release') {
          if (vOptions.length > 0 && optionValue) {
            const optIndex = vOptions.findIndex((o) => o.value === optionValue);
            if (optIndex !== -1) {
              const optPhysical = Math.max(0, typeof vOptions[optIndex].totalStock === 'number' ? vOptions[optIndex].totalStock : (typeof vOptions[optIndex].stock === 'number' ? vOptions[optIndex].stock : 0));
              const currentOptReserved = Math.max(0, typeof vOptions[optIndex].reservedStock === 'number' ? vOptions[optIndex].reservedStock : 0);
              const newOptReserved = Math.max(0, currentOptReserved - qty);
              vOptions[optIndex] = {
                ...vOptions[optIndex],
                stock: optPhysical, // EL STOCK REAL SE MANTIENE INTACTO
                totalStock: optPhysical,
                reservedStock: newOptReserved,
              };
              vReserved = vOptions.reduce((sum, o) => sum + (o.reservedStock || 0), 0);
            }
          } else {
            vReserved = Math.max(0, vReserved - qty);
          }
        }

        const totalVPhysical = vOptions.length > 0
          ? vOptions.reduce((sum, o) => sum + (o.stock || 0), 0)
          : vPhysical;

        transaction.update(variantRef, {
          stock: totalVPhysical, // Stock real físico inmutable
          reservedStock: vReserved, // Unidades en cestas
          totalStock: totalVPhysical,
          options: vOptions,
          updatedAt: Timestamp.now(),
        });

        return {
          stock: totalVPhysical,
          reservedStock: vReserved,
          totalStock: totalVPhysical,
          availableStock: Math.max(0, totalVPhysical - vReserved),
        };
      }

      const options = Array.isArray(prodData.options) ? [...prodData.options] : [];
      // Stock real físico inmutable por la interacción de carritos
      const physicalStock = Math.max(0, typeof prodData.totalStock === 'number' 
        ? prodData.totalStock 
        : (typeof prodData.stock === 'number' 
            ? (options.length > 0 ? options.reduce((sum, o) => sum + Math.max(0, o.totalStock ?? o.stock ?? 0), 0) : prodData.stock)
            : 99));
      let reservedStock = Math.max(0, typeof prodData.reservedStock === 'number' ? prodData.reservedStock : 0);

      if (action === 'reserve') {
        if (options.length > 0 && optionValue) {
          const optIndex = options.findIndex((o) => o.value === optionValue);
          if (optIndex === -1) {
            throw new Error('OPTION_NOT_FOUND');
          }
          const optPhysical = Math.max(0, typeof options[optIndex].totalStock === 'number' ? options[optIndex].totalStock : (typeof options[optIndex].stock === 'number' ? options[optIndex].stock : 99));
          const currentOptReserved = Math.max(0, typeof options[optIndex].reservedStock === 'number' ? options[optIndex].reservedStock : 0);
          const available = Math.max(0, optPhysical - currentOptReserved);
          if (available < qty) {
            throw new Error('INSUFFICIENT_STOCK');
          }
          const newOptReserved = Math.min(optPhysical, currentOptReserved + qty);

          options[optIndex] = {
            ...options[optIndex],
            stock: optPhysical, // EL STOCK REAL FÍSICO NUNCA SE RESTA AL AÑADIR A CESTA
            totalStock: optPhysical,
            reservedStock: newOptReserved,
          };
          reservedStock = options.reduce((sum, o) => sum + (o.reservedStock || 0), 0);
        } else {
          const available = Math.max(0, physicalStock - reservedStock);
          if (available < qty) {
            throw new Error('INSUFFICIENT_STOCK');
          }
          reservedStock = Math.min(physicalStock, reservedStock + qty);
        }
      } else if (action === 'release') {
        if (options.length > 0 && optionValue) {
          const optIndex = options.findIndex((o) => o.value === optionValue);
          if (optIndex !== -1) {
            const optPhysical = Math.max(0, typeof options[optIndex].totalStock === 'number' ? options[optIndex].totalStock : (typeof options[optIndex].stock === 'number' ? options[optIndex].stock : 0));
            const currentOptReserved = Math.max(0, typeof options[optIndex].reservedStock === 'number' ? options[optIndex].reservedStock : 0);
            const newOptReserved = Math.max(0, currentOptReserved - qty);

            options[optIndex] = {
              ...options[optIndex],
              stock: optPhysical, // EL STOCK REAL FÍSICO PERMANECE INTACTO
              totalStock: optPhysical,
              reservedStock: newOptReserved,
            };
            reservedStock = options.reduce((sum, o) => sum + (o.reservedStock || 0), 0);
          }
        } else {
          reservedStock = Math.max(0, reservedStock - qty);
        }
      }

      const totalPhysicalStock = options.length > 0
        ? options.reduce((sum, o) => sum + (o.stock || 0), 0)
        : physicalStock;

      transaction.update(productRef, {
        stock: totalPhysicalStock, // Stock físico real garantizado
        reservedStock: reservedStock, // Prendas en carritos
        totalStock: totalPhysicalStock,
        options: options,
        updatedAt: Timestamp.now(),
      });

      return {
        stock: totalPhysicalStock,
        reservedStock: reservedStock,
        totalStock: totalPhysicalStock,
        availableStock: Math.max(0, totalPhysicalStock - reservedStock),
        options: options,
      };
    });

    try {
      revalidateTag(CACHE_TAGS.PRODUCTS);
    } catch {}
    invalidateCacheTags([CACHE_TAGS.PRODUCTS]);

    return NextResponse.json({ success: true, ...result });
  } catch (err) {
    if (err.message === 'PRODUCT_NOT_FOUND') {
      return NextResponse.json({ error: 'Producto no encontrado' }, { status: 404 });
    }
    if (err.message === 'OPTION_NOT_FOUND') {
      return NextResponse.json({ error: 'Opción/talla no encontrada' }, { status: 400 });
    }
    if (err.message === 'INSUFFICIENT_STOCK') {
      return NextResponse.json({ error: 'No hay suficiente stock útil disponible' }, { status: 400 });
    }
    return handleApiError(err, 'Cart Stock Reservation');
  }
}
