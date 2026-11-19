/**
 * @file lib/sendcloud/fulfillment.ts
 * Servicio de Fulfillment y Reconciliación de Envíos con Sendcloud (Módulo 4).
 */

import { adminDB } from '@/lib/firebase/admin';
import {
  canFulfillOrder,
  createSendcloudParcel,
  fulfillOrderWithSendcloud,
  type CreateSendcloudParcelOptions,
  type FulfillOrderSagaResult,
} from './client';

export {
  canFulfillOrder,
  createSendcloudParcel,
  fulfillOrderWithSendcloud,
  type CreateSendcloudParcelOptions,
  type FulfillOrderSagaResult,
};

/**
 * Reintenta todos los pedidos que quedaron en `PAID_VERIFIED` con `needsFulfillmentRetry === true`
 * tras un fallo temporal o caída de la API de Sendcloud, sin volver a cobrar jamás al cliente.
 */
export async function retryPendingSendcloudFulfillments(
  limitCount = 25,
  options: CreateSendcloudParcelOptions = {}
): Promise<FulfillOrderSagaResult[]> {
  const pendingSnap = await adminDB
    .collection('orders')
    .where('status', '==', 'PAID_VERIFIED')
    .where('needsFulfillmentRetry', '==', true)
    .limit(limitCount)
    .get();

  if (pendingSnap.empty) {
    return [];
  }

  const results: FulfillOrderSagaResult[] = [];
  for (const docSnap of pendingSnap.docs) {
    const res = await fulfillOrderWithSendcloud(docSnap.id, options);
    results.push(res);
  }

  return results;
}
