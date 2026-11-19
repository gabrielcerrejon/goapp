/**
 * @file services/shipping.js
 * Adaptador de Entrega Digital Instantánea para YOU GOT THIS.
 * El sistema de envíos físicos (Sendcloud / InPost / Correos) ha sido retirado.
 */

export const SENDCLOUD_HOME_SHIPPING_OPTIONS = [];
export const SENDCLOUD_PICKUP_SHIPPING_OPTIONS = [];

export const FREE_SHIPPING_THRESHOLD = 0;

export const SHIPPING_RATES = {
  digital_access: {
    id: 'digital_access',
    name: 'Activación Digital Instantánea',
    carrier: 'YOU GOT THIS',
    carrierCode: 'digital',
    price: 0,
    estimatedDays: 'Inmediato',
    badge: '100% Digital',
    isPickupPoint: false,
  },
};

export function hasSendcloudTakenControl() {
  return false;
}

export function canCustomerCancelOrder(order) {
  const st = String(order?.status || '').toLowerCase();
  return st === 'pending' || st === 'pending_payment' || st === 'stock_reserved';
}

export function canAdminCancelOrder(order) {
  const st = String(order?.status || '').toLowerCase();
  return st !== 'cancelled' && st !== 'canceled' && st !== 'refunded';
}

export function isOrderDelivered(order) {
  const st = String(order?.status || '').toLowerCase();
  return st === 'paid' || st === 'paid_verified' || st === 'completed' || st === 'delivered';
}

export function isUnstampedPost() {
  return true;
}

export function getCarrierTrackingUrl() {
  return null;
}

export function isOrderInReturn() {
  return false;
}

export function isProcessedWithOtherSendcloudApi() {
  return false;
}

export function calculateShippingCost() {
  return 0;
}

export async function getAvailableShippingMethods() {
  return [];
}

export async function getPickupPoints() {
  return [];
}

export async function getShipmentTracking() {
  return null;
}

export function calculateEstimatedDeliveryDate(createdAt) {
  const baseDate = createdAt
    ? new Date(createdAt?.seconds ? createdAt.seconds * 1000 : createdAt)
    : new Date();
  return {
    iso: baseDate.toISOString(),
    formattedText: 'Activación inmediata',
    dateObj: baseDate,
  };
}
