import { NextResponse } from 'next/server';
import { adminDB, adminAuth } from '@/lib/firebase/admin';

export const dynamic = 'force-dynamic';

/**
 * Endpoint del servidor para verificar si un usuario ha comprado un producto específico.
 * Utiliza Firebase Admin SDK y consulta la colección 'orders' de Firestore.
 * 
 * 100% portable entre proyectos Firebase simplemente cambiando el archivo .env.local.
 */
export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const productId = searchParams.get('productId');
    const orderId = searchParams.get('orderId');

    if (!productId) {
      return NextResponse.json({ hasPurchased: false, error: 'productId es requerido' }, { status: 400 });
    }

    if (!adminDB) {
      return NextResponse.json({ hasPurchased: false, error: 'Base de datos no disponible' }, { status: 500 });
    }

    // Verificar identidad del usuario si se proporciona token Bearer
    let uid = null;
    let email = null;

    const authHeader = request.headers.get('authorization');
    if (authHeader && authHeader.startsWith('Bearer ') && adminAuth) {
      try {
        const token = authHeader.split('Bearer ')[1];
        const decoded = await adminAuth.verifyIdToken(token);
        uid = decoded.uid;
        email = decoded.email;
      } catch (err) {
        // Token inválido o expirado
      }
    }

    // Si no hay usuario autenticado ni email, no puede haber compra verificada
    if (!uid && !email) {
      return NextResponse.json({ hasPurchased: false });
    }

    // 1. Si se proporciona un orderId específico (p. ej. desde el modal de un pedido recibido)
    if (orderId) {
      try {
        const orderSnap = await adminDB.collection('orders').doc(orderId).get();
        if (orderSnap.exists) {
          const order = orderSnap.data();
          const matchesUser =
            (uid && order.uid === uid) ||
            (email && (
              order.shippingAddress?.email?.toLowerCase() === email.toLowerCase() ||
              order.customer?.email?.toLowerCase() === email.toLowerCase()
            ));

          if (matchesUser && order.status !== 'cancelled') {
            const hasProduct = Array.isArray(order.items) && order.items.some(
              (item) => item.productId === productId || item.id === productId
            );
            if (hasProduct) {
              return NextResponse.json({ hasPurchased: true });
            }
          }
        }
      } catch (orderErr) {
        console.warn('Error al verificar orderId específico:', orderErr.message);
      }
    }

    // 2. Consulta en la colección 'orders' por UID de usuario
    if (uid) {
      try {
        const ordersByUid = await adminDB.collection('orders').where('uid', '==', uid).get();
        for (const doc of ordersByUid.docs) {
          const order = doc.data();
          if (order.status !== 'cancelled' && Array.isArray(order.items)) {
            const hasProduct = order.items.some(
              (item) => item.productId === productId || item.id === productId
            );
            if (hasProduct) {
              return NextResponse.json({ hasPurchased: true });
            }
          }
        }
      } catch (uidErr) {
        console.warn('Error al verificar pedidos por UID:', uidErr.message);
      }
    }

    // 3. Consulta en la colección 'orders' por Email si existe
    if (email) {
      try {
        const ordersByEmail = await adminDB
          .collection('orders')
          .where('shippingAddress.email', '==', email)
          .get();

        for (const doc of ordersByEmail.docs) {
          const order = doc.data();
          if (order.status !== 'cancelled' && Array.isArray(order.items)) {
            const hasProduct = order.items.some(
              (item) => item.productId === productId || item.id === productId
            );
            if (hasProduct) {
              return NextResponse.json({ hasPurchased: true });
            }
          }
        }
      } catch (emailErr) {
        console.warn('Error al verificar pedidos por email:', emailErr.message);
      }
    }

    return NextResponse.json({ hasPurchased: false });
  } catch (error) {
    console.error('Error general en verify-purchase:', error);
    return NextResponse.json({ hasPurchased: false, error: error.message }, { status: 500 });
  }
}
