/**
 * @file lib/orders/reserve-stock.ts
 * Creación Transaccional de Pedido y Reserva Atómica de Stock en Firestore (Módulo 1).
 *
 * GARANTÍAS DE SEGURIDAD Y CONSISTENCIA:
 * 1. Zero-Trust Pricing: Ignora cualquier precio proveniente del cliente; calcula `unitPriceCents`
 *    y `totalCents` leyendo exclusivamente los documentos de `products` (y `variants`) en Firestore.
 * 2. Atomicidad ACID: Ejecuta todas las lecturas antes de las escrituras dentro de `adminDB.runTransaction`.
 *    Si el stock de cualquier ítem es insuficiente, toda la transacción hace rollback automático.
 * 3. Consolidación de líneas duplicadas: Agrupa ítems con el mismo `productId + variantId + optionValue`
 *    antes de evaluar el stock disponible para impedir bypass por fragmentación de líneas.
 * 4. TTL Determinista: Fija `reservationExpiresAt` (y `expiresAt`) exactamente a +15 minutos.
 */

import {
  Timestamp,
  type DocumentReference,
  type DocumentSnapshot,
} from 'firebase-admin/firestore';
import { adminDB } from '@/lib/firebase/admin';
import {
  type CartItemInput,
  type OrderAddress,
  type OrderCustomerInput,
  type OrderDocument,
  type OrderLineItem,
  type OrderPricingBreakdown,
  type OrderStateHistoryEntry,
} from '@/types/order';

/** Duración estricta de la reserva temporal de stock: 15 minutos en milisegundos */
export const RESERVATION_TTL_MS = 15 * 60 * 1000;

export class InsufficientStockError extends Error {
  public readonly statusCode = 409;
  public readonly code = 'INSUFFICIENT_STOCK';
  public readonly productId: string;
  public readonly variantId: string | null;
  public readonly requested: number;
  public readonly available: number;

  constructor(params: {
    productId: string;
    productName?: string;
    variantId?: string | null;
    requested: number;
    available: number;
  }) {
    const label = params.productName ? `'${params.productName}' (${params.productId})` : `'${params.productId}'`;
    super(
      `Stock insuficiente para el producto ${label}${
        params.variantId ? ` [variante: ${params.variantId}]` : ''
      }. Solicitado: ${params.requested}, disponible: ${params.available}.`
    );
    this.name = 'InsufficientStockError';
    this.productId = params.productId;
    this.variantId = params.variantId ?? null;
    this.requested = params.requested;
    this.available = params.available;
  }
}

export class InvalidOrderPayloadError extends Error {
  public readonly statusCode = 400;
  public readonly code: string;

  constructor(message: string, code = 'INVALID_ORDER_PAYLOAD') {
    super(message);
    this.name = 'InvalidOrderPayloadError';
    this.code = code;
  }
}

interface FirestoreProductOption {
  value?: string;
  id?: string;
  label?: string;
  price?: number;
  priceCents?: number;
  stock?: number;
  reservedStock?: number;
  sku?: string;
  [key: string]: unknown;
}

interface FirestoreProductData {
  name?: string;
  title?: string;
  sku?: string;
  price?: number | string;
  salePrice?: number | string | null;
  priceCents?: number;
  currency?: string;
  stock?: number;
  reservedStock?: number;
  active?: boolean;
  published?: boolean;
  image?: string;
  images?: string[];
  weightGrams?: number;
  weight?: number;
  options?: FirestoreProductOption[];
  [key: string]: unknown;
}

interface ConsolidatedCartItem {
  productId: string;
  variantId: string | null;
  optionValue: string | null;
  quantity: number;
}

export interface CreateOrderAndReserveStockResult {
  orderId: string;
  order: OrderDocument;
  reservationExpiresAt: Date;
}

/**
 * Normaliza y agrupa los ítems del carrito por clave compuesta (`productId::variantId::optionValue`)
 * para evitar que múltiples líneas del mismo SKU eludan la validación de stock en la misma transacción.
 */
function consolidateCartItems(cartItems: CartItemInput[]): ConsolidatedCartItem[] {
  if (!Array.isArray(cartItems) || cartItems.length === 0) {
    throw new InvalidOrderPayloadError('El carrito no puede estar vacío.', 'EMPTY_CART');
  }

  const map = new Map<string, ConsolidatedCartItem>();

  for (const rawItem of cartItems) {
    const productId = typeof rawItem?.productId === 'string' ? rawItem.productId.trim() : '';
    if (!productId) {
      throw new InvalidOrderPayloadError(
        'Cada artículo del carrito debe incluir un productId válido.',
        'MISSING_PRODUCT_ID'
      );
    }

    const quantity = Number(rawItem.quantity);
    if (!Number.isInteger(quantity) || quantity <= 0) {
      throw new InvalidOrderPayloadError(
        `Cantidad inválida (${String(rawItem.quantity)}) para el producto '${productId}'. Debe ser un entero positivo.`,
        'INVALID_ITEM_QUANTITY'
      );
    }

    const variantId =
      typeof rawItem.variantId === 'string' && rawItem.variantId.trim()
        ? rawItem.variantId.trim()
        : null;
    const optionValue =
      typeof rawItem.optionValue === 'string' && rawItem.optionValue.trim()
        ? rawItem.optionValue.trim()
        : null;

    const compositeKey = `${productId}::${variantId ?? ''}::${optionValue ?? ''}`;
    const existing = map.get(compositeKey);

    if (existing) {
      existing.quantity += quantity;
    } else {
      map.set(compositeKey, {
        productId,
        variantId,
        optionValue,
        quantity,
      });
    }
  }

  return Array.from(map.values());
}

/**
 * Valida los datos del comprador y normaliza las direcciones de envío y facturación.
 */
function normalizeCustomerData(customerData: OrderCustomerInput): {
  uid: string | null;
  email: string;
  fullName: string;
  phone: string | null;
  shippingAddress: OrderAddress;
  billingAddress: OrderAddress;
  shippingMethod: 'home_delivery' | 'service_point' | 'express';
  currency: string;
} {
  if (!customerData || typeof customerData !== 'object') {
    throw new InvalidOrderPayloadError('Los datos del cliente son obligatorios.', 'MISSING_CUSTOMER_DATA');
  }

  const email = typeof customerData.email === 'string' ? customerData.email.trim().toLowerCase() : '';
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new InvalidOrderPayloadError('El email del cliente no es válido.', 'INVALID_CUSTOMER_EMAIL');
  }

  const fullName = typeof customerData.fullName === 'string' ? customerData.fullName.trim() : '';
  if (!fullName) {
    throw new InvalidOrderPayloadError('El nombre completo del cliente es obligatorio.', 'MISSING_CUSTOMER_NAME');
  }

  const addr = customerData.shippingAddress;
  if (!addr || typeof addr !== 'object') {
    throw new InvalidOrderPayloadError('La dirección de envío es obligatoria.', 'MISSING_SHIPPING_ADDRESS');
  }

  const line1 = typeof addr.line1 === 'string' ? addr.line1.trim() : '';
  const city = typeof addr.city === 'string' ? addr.city.trim() : '';
  const postalCode = typeof addr.postalCode === 'string' ? addr.postalCode.trim() : '';
  const countryCode =
    typeof addr.countryCode === 'string' && addr.countryCode.trim()
      ? addr.countryCode.trim().toUpperCase()
      : 'ES';

  if (!line1 || !city || !postalCode) {
    throw new InvalidOrderPayloadError(
      'La dirección de envío debe incluir calle (line1), ciudad (city) y código postal (postalCode).',
      'INCOMPLETE_SHIPPING_ADDRESS'
    );
  }

  const normalizedShipping: OrderAddress = {
    recipientName: (typeof addr.recipientName === 'string' && addr.recipientName.trim()) || fullName,
    line1,
    line2: typeof addr.line2 === 'string' && addr.line2.trim() ? addr.line2.trim() : null,
    city,
    stateOrProvince:
      typeof addr.stateOrProvince === 'string' && addr.stateOrProvince.trim()
        ? addr.stateOrProvince.trim()
        : null,
    postalCode,
    countryCode,
    phone:
      (typeof addr.phone === 'string' && addr.phone.trim()) ||
      (typeof customerData.phone === 'string' && customerData.phone.trim()) ||
      null,
  };

  const billingInput = customerData.billingAddress;
  const normalizedBilling: OrderAddress =
    billingInput && typeof billingInput === 'object' && billingInput.line1
      ? {
          recipientName:
            (typeof billingInput.recipientName === 'string' && billingInput.recipientName.trim()) || fullName,
          line1: billingInput.line1.trim(),
          line2:
            typeof billingInput.line2 === 'string' && billingInput.line2.trim()
              ? billingInput.line2.trim()
              : null,
          city: billingInput.city?.trim() || city,
          stateOrProvince:
            typeof billingInput.stateOrProvince === 'string' && billingInput.stateOrProvince.trim()
              ? billingInput.stateOrProvince.trim()
              : null,
          postalCode: billingInput.postalCode?.trim() || postalCode,
          countryCode: billingInput.countryCode?.trim().toUpperCase() || countryCode,
          phone:
            (typeof billingInput.phone === 'string' && billingInput.phone.trim()) ||
            normalizedShipping.phone,
        }
      : normalizedShipping;

  const shippingMethod = customerData.shippingMethod ?? 'home_delivery';
  const currency =
    typeof customerData.currency === 'string' && customerData.currency.trim()
      ? customerData.currency.trim().toUpperCase()
      : 'EUR';

  return {
    uid: typeof customerData.uid === 'string' && customerData.uid.trim() ? customerData.uid.trim() : null,
    email,
    fullName,
    phone: normalizedShipping.phone ?? null,
    shippingAddress: normalizedShipping,
    billingAddress: normalizedBilling,
    shippingMethod,
    currency,
  };
}

/**
 * Extrae el precio autoritativo en céntimos desde el documento de Firestore (variante, opción o producto base).
 */
function resolveAuthoritativeUnitPriceCents(
  productId: string,
  productData: FirestoreProductData,
  variantData: FirestoreProductData | null,
  matchedOption: FirestoreProductOption | null
): number {
  if (matchedOption) {
    if (typeof matchedOption.priceCents === 'number' && Number.isFinite(matchedOption.priceCents) && matchedOption.priceCents > 0) {
      return Math.round(matchedOption.priceCents);
    }
    if (typeof matchedOption.price === 'number' && Number.isFinite(matchedOption.price) && matchedOption.price > 0) {
      return Math.round(matchedOption.price * 100);
    }
  }

  if (variantData) {
    if (typeof variantData.priceCents === 'number' && Number.isFinite(variantData.priceCents) && variantData.priceCents > 0) {
      return Math.round(variantData.priceCents);
    }
    const rawVariantPrice =
      variantData.salePrice !== undefined && variantData.salePrice !== null && Number(variantData.salePrice) > 0
        ? Number(variantData.salePrice)
        : Number(variantData.price);
    if (Number.isFinite(rawVariantPrice) && rawVariantPrice > 0) {
      return Math.round(rawVariantPrice * 100);
    }
  }

  if (typeof productData.priceCents === 'number' && Number.isFinite(productData.priceCents) && productData.priceCents > 0) {
    return Math.round(productData.priceCents);
  }

  const rawProductPrice =
    productData.salePrice !== undefined && productData.salePrice !== null && Number(productData.salePrice) > 0
      ? Number(productData.salePrice)
      : Number(productData.price);

  if (!Number.isFinite(rawProductPrice) || rawProductPrice <= 0) {
    throw new InvalidOrderPayloadError(
      `El producto '${productId}' no tiene un precio válido configurado en Firestore.`,
      'INVALID_FIRESTORE_PRODUCT_PRICE'
    );
  }

  return Math.round(rawProductPrice * 100);
}

/**
 * Crea un pedido en estado `STOCK_RESERVED` y descuenta atómicamente el stock disponible
 * de cada producto en una única transacción de Firestore (`adminDB.runTransaction`).
 *
 * - Lee los precios exclusivamente desde Firestore (jamás confía en el cliente).
 * - Fija `reservationExpiresAt` a 15 minutos en el futuro.
 * - Registra la entrada inicial auditable en `orders/{orderId}/state_history`.
 */
export async function createOrderAndReserveStock(
  cartItems: CartItemInput[],
  customerData: OrderCustomerInput
): Promise<CreateOrderAndReserveStockResult> {
  const consolidatedItems = consolidateCartItems(cartItems);
  const normalizedCustomer = normalizeCustomerData(customerData);

  const ordersCol = adminDB.collection('orders');
  const orderRef = ordersCol.doc() as DocumentReference;

  const createdOrder = await adminDB.runTransaction(async (tx) => {
    // =========================================================================
    // FASE 1: LECTURAS TRANSACCIONALES (Todas las lecturas antes de escribir)
    // =========================================================================
    const uniqueProductIds = Array.from(new Set(consolidatedItems.map((i) => i.productId)));
    const productRefs = new Map<string, DocumentReference>();
    const productSnaps = new Map<string, DocumentSnapshot>();

    for (const productId of uniqueProductIds) {
      const ref = adminDB.collection('products').doc(productId) as DocumentReference;
      productRefs.set(productId, ref);
      const snap = await tx.get(ref);
      productSnaps.set(productId, snap);
    }

    const variantRefs = new Map<string, DocumentReference>();
    const variantSnaps = new Map<string, DocumentSnapshot>();

    for (const item of consolidatedItems) {
      if (item.variantId) {
        const vKey = `${item.productId}::${item.variantId}`;
        if (!variantRefs.has(vKey)) {
          const prodRef = productRefs.get(item.productId)!;
          const vRef = prodRef.collection('variants').doc(item.variantId);
          variantRefs.set(vKey, vRef);
          const vSnap = await tx.get(vRef);
          variantSnaps.set(vKey, vSnap);
        }
      }
    }

    // =========================================================================
    // FASE 2: VERIFICACIÓN DE EXISTENCIA, STOCK Y CÁLCULO DE PRECIOS EN SERVIDOR
    // =========================================================================
    const stagedProductUpdates = new Map<
      string,
      {
        ref: DocumentReference;
        stock: number;
        reservedStock: number;
        options?: FirestoreProductOption[];
      }
    >();

    const stagedVariantUpdates = new Map<
      string,
      {
        ref: DocumentReference;
        stock: number;
        reservedStock: number;
      }
    >();

    const orderLineItems: OrderLineItem[] = [];
    let subtotalCents = 0;

    for (const item of consolidatedItems) {
      const prodSnap = productSnaps.get(item.productId);
      if (!prodSnap || !prodSnap.exists) {
        throw new InvalidOrderPayloadError(
          `El producto '${item.productId}' no existe en el catálogo.`,
          'PRODUCT_NOT_FOUND'
        );
      }

      const prodData = (prodSnap.data() ?? {}) as FirestoreProductData;
      if (prodData.active === false || prodData.published === false) {
        throw new InvalidOrderPayloadError(
          `El producto '${prodData.name || item.productId}' no se encuentra disponible para la venta.`,
          'PRODUCT_INACTIVE'
        );
      }

      const prodName = String(prodData.name || prodData.title || item.productId);
      const prodRef = productRefs.get(item.productId)!;

      if (!stagedProductUpdates.has(item.productId)) {
        const initialStock = Math.max(0, Math.trunc(Number(prodData.stock) || 0));
        const initialReserved = Math.max(0, Math.trunc(Number(prodData.reservedStock) || 0));
        const clonedOptions = Array.isArray(prodData.options)
          ? prodData.options.map((opt) => ({ ...opt }))
          : undefined;

        stagedProductUpdates.set(item.productId, {
          ref: prodRef,
          stock: initialStock,
          reservedStock: initialReserved,
          options: clonedOptions,
        });
      }

      const stagedProd = stagedProductUpdates.get(item.productId)!;

      const prodAvail = Math.max(0, stagedProd.stock - stagedProd.reservedStock);
      if (prodAvail < item.quantity) {
        throw new InsufficientStockError({
          productId: item.productId,
          productName: prodName,
          variantId: item.variantId,
          requested: item.quantity,
          available: prodAvail,
        });
      }

      let matchedOption: FirestoreProductOption | null = null;
      const targetOptionKey = item.optionValue ?? item.variantId;
      if (stagedProd.options && stagedProd.options.length > 0 && targetOptionKey) {
        const optIndex = stagedProd.options.findIndex(
          (opt) => opt.value === targetOptionKey || opt.id === targetOptionKey
        );
        if (optIndex !== -1) {
          matchedOption = stagedProd.options[optIndex];
          if (typeof matchedOption.stock === 'number') {
            const optPhysical = Math.max(0, Math.trunc(matchedOption.stock));
            const optReserved = Math.max(0, Math.trunc(Number(matchedOption.reservedStock) || 0));
            const availOptStock = Math.max(0, optPhysical - optReserved);
            if (availOptStock < item.quantity) {
              throw new InsufficientStockError({
                productId: item.productId,
                productName: prodName,
                variantId: targetOptionKey,
                requested: item.quantity,
                available: availOptStock,
              });
            }
            // El stock físico real NO varía por una reserva temporal; sólo se incrementa el reservado
            matchedOption.reservedStock = optReserved + item.quantity;
          }
        }
      }

      let variantData: FirestoreProductData | null = null;
      if (item.variantId) {
        const vKey = `${item.productId}::${item.variantId}`;
        const vSnap = variantSnaps.get(vKey);
        const vRef = variantRefs.get(vKey)!;

        if (vSnap && vSnap.exists) {
          variantData = (vSnap.data() ?? {}) as FirestoreProductData;
          if (!stagedVariantUpdates.has(vKey)) {
            stagedVariantUpdates.set(vKey, {
              ref: vRef,
              stock: Math.max(0, Math.trunc(Number(variantData.stock) || 0)),
              reservedStock: Math.max(0, Math.trunc(Number(variantData.reservedStock) || 0)),
            });
          }

          const stagedVar = stagedVariantUpdates.get(vKey)!;
          const varAvail = Math.max(0, stagedVar.stock - stagedVar.reservedStock);
          if (varAvail < item.quantity) {
            throw new InsufficientStockError({
              productId: item.productId,
              productName: prodName,
              variantId: item.variantId,
              requested: item.quantity,
              available: varAvail,
            });
          }

          // El stock físico real de la variante NO varía por una reserva; sólo se incrementa el reservado
          stagedVar.reservedStock += item.quantity;
        } else if (!matchedOption) {
          throw new InvalidOrderPayloadError(
            `La variante '${item.variantId}' del producto '${prodName}' no existe.`,
            'VARIANT_NOT_FOUND'
          );
        }
      }

      // El stock físico real del producto NO varía por una reserva; sólo se incrementa el reservado
      stagedProd.reservedStock += item.quantity;

      const unitPriceCents = resolveAuthoritativeUnitPriceCents(
        item.productId,
        prodData,
        variantData,
        matchedOption
      );
      const lineSubtotalCents = unitPriceCents * item.quantity;
      subtotalCents += lineSubtotalCents;

      const primaryImage =
        (typeof variantData?.image === 'string' && variantData.image) ||
        (typeof prodData.image === 'string' && prodData.image) ||
        (Array.isArray(prodData.images) && typeof prodData.images[0] === 'string' ? prodData.images[0] : null);

      const resolvedSku =
        (typeof matchedOption?.sku === 'string' && matchedOption.sku) ||
        (typeof variantData?.sku === 'string' && variantData.sku) ||
        (typeof prodData.sku === 'string' && prodData.sku) ||
        null;

      const weightGrams =
        typeof variantData?.weightGrams === 'number'
          ? variantData.weightGrams
          : typeof prodData.weightGrams === 'number'
          ? prodData.weightGrams
          : typeof prodData.weight === 'number'
          ? Math.round(prodData.weight * 1000)
          : undefined;

      orderLineItems.push({
        productId: item.productId,
        variantId: item.variantId,
        optionValue: item.optionValue,
        sku: resolvedSku,
        name: prodName,
        image: primaryImage,
        quantity: item.quantity,
        unitPriceCents,
        unitPrice: Number((unitPriceCents / 100).toFixed(2)),
        subtotalCents: lineSubtotalCents,
        subtotal: Number((lineSubtotalCents / 100).toFixed(2)),
        currency: normalizedCustomer.currency,
        ...(weightGrams !== undefined ? { weightGrams } : {}),
      });
    }

    // =========================================================================
    // FASE 3: ESCRITURAS ATÓMICAS (Descuento de Stock + Pedido + Historial)
    // =========================================================================
    const now = Timestamp.now();
    const expiresAtMillis = now.toMillis() + RESERVATION_TTL_MS;
    const reservationExpiresAt = Timestamp.fromMillis(expiresAtMillis);

    for (const [, prodState] of stagedProductUpdates) {
      const updatePayload: Record<string, unknown> = {
        stock: prodState.stock,
        reservedStock: prodState.reservedStock,
        updatedAt: now,
      };
      if (prodState.options !== undefined) {
        updatePayload.options = prodState.options;
      }
      tx.update(prodState.ref, updatePayload);
    }

    for (const [, varState] of stagedVariantUpdates) {
      tx.update(varState.ref, {
        stock: varState.stock,
        reservedStock: varState.reservedStock,
        updatedAt: now,
      });
    }

    const shippingCostCents = 0;
    const discountCents = 0;
    const taxCents = 0;
    const totalCents = subtotalCents + shippingCostCents - discountCents;
    const total = Number((totalCents / 100).toFixed(2));

    const pricing: OrderPricingBreakdown = {
      currency: normalizedCustomer.currency,
      subtotalCents,
      shippingCostCents,
      discountCents,
      taxCents,
      totalCents,
      subtotal: Number((subtotalCents / 100).toFixed(2)),
      shippingCost: 0,
      discount: 0,
      tax: 0,
      total,
    };

    const orderDoc: OrderDocument = {
      id: orderRef.id,
      status: 'STOCK_RESERVED',
      uid: normalizedCustomer.uid,
      userId: normalizedCustomer.uid,
      customer: {
        email: normalizedCustomer.email,
        fullName: normalizedCustomer.fullName,
        phone: normalizedCustomer.phone,
      },
      shippingAddress: normalizedCustomer.shippingAddress,
      billingAddress: normalizedCustomer.billingAddress,
      shippingMethod: normalizedCustomer.shippingMethod,
      pickupPoint: customerData.pickupPoint ?? null,
      items: orderLineItems,
      pricing,
      totalCents,
      total,
      totalAmount: total,
      currency: normalizedCustomer.currency,

      stockReserved: true,
      stockDeducted: true,
      reservationExpiresAt,
      expiresAt: reservationExpiresAt,

      lastStripeEventCreated: null,
      lastStripeEventId: null,
      lastStripeEventType: null,
      stripePaymentIntentId: null,
      stripeCheckoutSessionId: null,
      stripeRefundId: null,
      stripeDisputeId: null,

      sendcloudParcelId: null,
      trackingNumber: null,
      trackingUrl: null,
      carrier: null,

      createdAt: now,
      updatedAt: now,
      paidAt: null,
      shippedAt: null,
      expiredAt: null,
      refundedAt: null,
      disputedAt: null,

      lastError: null,
      notes: typeof customerData.notes === 'string' && customerData.notes.trim() ? customerData.notes.trim() : null,
      metadata: customerData.metadata ? { ...customerData.metadata } : {},
    };

    const initialHistoryRef = orderRef.collection('state_history').doc();
    const initialHistoryEntry: OrderStateHistoryEntry = {
      orderId: orderRef.id,
      fromStatus: 'DRAFT',
      toStatus: 'STOCK_RESERVED',
      actor: 'checkout_service',
      reason: `Stock reservado atómicamente hasta ${new Date(expiresAtMillis).toISOString()} (+15 min).`,
      stripeEventId: null,
      stripeEventType: null,
      stripeEventCreated: null,
      sendcloudParcelId: null,
      trackingNumber: null,
      errorCode: null,
      errorMessage: null,
      extra: {
        totalCents,
        currency: normalizedCustomer.currency,
        itemCount: orderLineItems.reduce((acc, i) => acc + i.quantity, 0),
        reservationExpiresAtIso: new Date(expiresAtMillis).toISOString(),
      },
      createdAt: now,
    };

    tx.set(orderRef, orderDoc);
    tx.set(initialHistoryRef, initialHistoryEntry);

    return {
      order: orderDoc,
      expiresAtDate: new Date(expiresAtMillis),
    };
  });

  return {
    orderId: createdOrder.order.id,
    order: createdOrder.order,
    reservationExpiresAt: createdOrder.expiresAtDate,
  };
}
