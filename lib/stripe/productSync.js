/**
 * @file lib/stripe/productSync.js
 * Sincronización Just-In-Time (Auto-Sync & Self-Healing) de Productos y Precios entre Firebase Firestore y Stripe.
 *
 * REGLAS DE ARQUITECTURA:
 * - Los productos, variantes y precios se gobiernan exclusivamente desde Firestore.
 * - Si se cambian las claves de Stripe en el .env por las de una cuenta nueva y el `stripeProductId` o `stripePriceId`
 *   guardado en Firestore no existe en la cuenta activa de Stripe, el backend detecta la discrepancia al vuelo,
 *   crea automáticamente el producto y el precio en la nueva cuenta de Stripe, actualiza el documento en Firestore
 *   con los nuevos IDs y continúa el flujo sin errores.
 */

import { getStripe } from '@/lib/stripe/server';
import { adminDB } from '@/lib/firebase/admin';
import { Timestamp } from 'firebase-admin/firestore';
import crypto from 'crypto';

export function getStripeAccountFingerprint() {
  try {
    const key = process.env.STRIPE_SECRET_KEY || '';
    if (!key) return null;
    return crypto.createHash('sha256').update(key.trim()).digest('hex').slice(0, 16);
  } catch {
    return null;
  }
}

export async function getActiveStripeAccountId() {
  try {
    const stripe = getStripe();
    const acc = await stripe.accounts.retrieve().catch(() => null);
    return acc?.id || null;
  } catch {
    return null;
  }
}

/**
 * Normaliza cualquier importe al formato estándar de céntimos enteros para Stripe.
 * - Si el valor tiene decimales (ej: 29.99) o es menor de 1000 en formato euros habituales,
 *   mantiene la coherencia con el catálogo de Firestore:
 *   En este proyecto, si el precio tiene decimales o es < 100 con decimales se multiplica por 100;
 *   pero si en Firestore el precio está guardado como 29.99 o 45 (euros) frente a 4500 (céntimos),
 *   evaluamos de forma determinista.
 */
export function normalizePriceToCents(price) {
  if (price === undefined || price === null || price === '') return 0;
  const num = Number(price);
  if (isNaN(num) || num <= 0) return 0;
  if (!Number.isInteger(num)) {
    // Ejemplo: 29.99 -> 2999 céntimos; 45 -> 4500 céntimos; 4500 -> 4500 céntimos
    return Math.round(num * 100);
  }
  return Math.round(num);
}

/**
 * Convierte un precio de Firestore a euros con 2 decimales (para almacenamiento legible en pedidos).
 */
export function normalizePriceToEuros(price) {
  const cents = normalizePriceToCents(price);
  return Number((cents / 100).toFixed(2));
}

/**
 * Sincroniza un producto y su precio correspondiente directamente con la cuenta activa de Stripe.
 * Lanza EnvGuardError si falta STRIPE_SECRET_KEY en el .env.
 *
 * @param {Object} productData - Datos del producto (Firestore)
 * @returns {Promise<{ stripeProductId: string, stripePriceId: string|null, stripeAccountFingerprint: string|null }>}
 */
export async function syncProductToStripe(productData) {
  const stripe = getStripe();

  const {
    id,
    name,
    description = '',
    price = 0,
    currency = 'eur',
    images = [],
    active = true,
    isRecurring = false,
    recurringInterval = 'month',
    brand = '',
    category = '',
    metadata = {},
  } = productData;

  const productName = String(name || 'Producto').trim();
  const unitAmountCents = normalizePriceToCents(price);
  const targetCurrency = String(currency || 'eur').toLowerCase();
  const validImages = Array.isArray(images)
    ? images
        .filter(
          (img) =>
            typeof img === 'string' &&
            (img.startsWith('http://') || img.startsWith('https://')) &&
            img.length <= 2000
        )
        .slice(0, 8)
    : [];

  let stripeProductId = productData.stripeProductId || null;
  let stripePriceId = productData.stripePriceId || null;
  let existingStripeProduct = null;

  // 1. Verificar existencia del Producto en la cuenta activa de Stripe
  if (stripeProductId) {
    try {
      const existingProduct = await stripe.products.retrieve(stripeProductId);
      if (existingProduct && !existingProduct.deleted) {
        existingStripeProduct = existingProduct;
        await stripe.products.update(stripeProductId, {
          name: productName,
          description: description ? String(description).slice(0, 500) : undefined,
          active: active !== false,
          images: validImages.length > 0 ? validImages : undefined,
          metadata: {
            firestoreId: String(id || ''),
            sku: String(productData.sku || ''),
            isRecurring: String(Boolean(isRecurring)),
            brand: brand ? String(brand) : '',
            category: category ? String(category) : '',
            ...(metadata || {}),
          },
        });
      } else {
        stripeProductId = null;
        stripePriceId = null;
      }
    } catch {
      // El stripeProductId no existe en la cuenta activa de Stripe (rotación de claves en .env)
      stripeProductId = null;
      stripePriceId = null;
    }
  }

  // 1b. Si stripeProductId no vino en Firestore o no existía en esta cuenta de Stripe,
  // buscar si ya existe en Stripe por su identificador único (firestoreId o SKU). NUNCA por nombre.
  if (!stripeProductId && id) {
    try {
      if (typeof stripe.products?.search === 'function') {
        const searchRes = await stripe.products.search({
          query: `metadata['firestoreId']:'${id}' AND active:'true'`,
          limit: 5,
        });
        if (searchRes?.data?.length > 0) {
          const match = searchRes.data[0];
          existingStripeProduct = match;
          stripeProductId = match.id;
          stripePriceId =
            typeof match.default_price === 'string'
              ? match.default_price
              : match.default_price?.id || null;

          // Deduplicar: Si existen duplicados en Stripe con el mismo firestoreId, archivarlos
          for (let i = 1; i < searchRes.data.length; i++) {
            await stripe.products.update(searchRes.data[i].id, { active: false }).catch(() => {});
          }
        }
      }
    } catch (searchErr) {
      console.warn(`[Stripe ProductSync] Búsqueda por firestoreId:`, searchErr.message);
    }
  }

  // 1c. Búsqueda secundaria por SKU único (si firestoreId no coincidió pero el SKU es idéntico)
  if (!stripeProductId && productData.sku) {
    try {
      if (typeof stripe.products?.search === 'function') {
        const skuSearch = await stripe.products.search({
          query: `metadata['sku']:'${productData.sku}' AND active:'true'`,
          limit: 1,
        });
        if (skuSearch?.data?.length > 0) {
          const match = skuSearch.data[0];
          existingStripeProduct = match;
          stripeProductId = match.id;
          stripePriceId =
            typeof match.default_price === 'string'
              ? match.default_price
              : match.default_price?.id || null;
        }
      }
    } catch {}
  }

  // 2. Si no existe en la cuenta activa de Stripe, crearlo automáticamente (Self-Healing)
  if (!stripeProductId) {
    const createPayload = {
      name: productName,
      description: description ? String(description).slice(0, 500) : undefined,
      active: active !== false,
      images: validImages.length > 0 ? validImages : undefined,
      metadata: {
        firestoreId: String(id || ''),
        sku: String(productData.sku || ''),
        isRecurring: String(Boolean(isRecurring)),
        brand: brand ? String(brand) : '',
        category: category ? String(category) : '',
        ...(metadata || {}),
      },
    };

    if (unitAmountCents > 0) {
      const allowedIntervals = ['day', 'week', 'month', 'year'];
      const safeInterval = allowedIntervals.includes(recurringInterval) ? recurringInterval : 'month';
      createPayload.default_price_data = {
        currency: targetCurrency,
        unit_amount: unitAmountCents,
        ...(isRecurring ? { recurring: { interval: safeInterval } } : {}),
      };
    }

    const createdProduct = await stripe.products.create(createPayload);
    existingStripeProduct = createdProduct;
    stripeProductId = createdProduct.id;
    if (createdProduct.default_price) {
      stripePriceId =
        typeof createdProduct.default_price === 'string'
          ? createdProduct.default_price
          : createdProduct.default_price.id;
    }
  }

  // 3. Verificar existencia y validez del Price en la cuenta activa de Stripe
  // NOTA CRÍTICA STRIPE API: La tarifa predeterminada (`default_price`) de un producto en Stripe
  // SIEMPRE debe tener `active: true` (incluso cuando el producto padre esté archivado con `active: false`).
  // Stripe rechaza con 400 Bad Request asignar una tarifa inactiva como `default_price`.
  let needNewPrice = !stripePriceId;

  if (stripePriceId && stripeProductId) {
    try {
      const existingPrice = await stripe.prices.retrieve(stripePriceId);
      const isPriceRecurring = Boolean(existingPrice.recurring);
      const recurringMatch = isRecurring
        ? isPriceRecurring && existingPrice.recurring?.interval === (recurringInterval || 'month')
        : !isPriceRecurring;

      const productMatch = existingPrice.product === stripeProductId;
      const amountMatch = existingPrice.unit_amount === unitAmountCents;
      const currencyMatch = existingPrice.currency.toLowerCase() === targetCurrency;

      if (!existingPrice || existingPrice.deleted || !productMatch || !amountMatch || !currencyMatch || !recurringMatch) {
        needNewPrice = true;
      } else {
        // El precio coincide en importe, moneda, producto y recurrencia.
        // Si estaba desactivado en Stripe por un estado previo, lo reactivamos primero antes de fijarlo como default_price.
        let repairedPrice = false;
        if (!existingPrice.active) {
          await stripe.prices.update(stripePriceId, { active: true }).catch(() => {});
          repairedPrice = true;
        }
        const currentDefaultPriceId =
          typeof existingStripeProduct?.default_price === 'string'
            ? existingStripeProduct.default_price
            : existingStripeProduct?.default_price?.id || null;
        if (currentDefaultPriceId && currentDefaultPriceId !== stripePriceId) {
          await stripe.products.update(stripeProductId, { default_price: stripePriceId }).catch(() => {});
          repairedPrice = true;
        }
        if (repairedPrice) {
          try {
            const allProductPrices = await stripe.prices.list({ product: stripeProductId, limit: 50 });
            for (const p of allProductPrices.data) {
              if (p.id !== stripePriceId && p.active) {
                await stripe.prices.update(p.id, { active: false }).catch(() => {});
              }
            }
          } catch {}
        }
      }
    } catch {
      needNewPrice = true;
    }
  }

  // REGLA DE ORO: Si cambia el precio, Stripe prohíbe modificar unit_amount:
  // a) Crear nuevo objeto Price en Stripe SIEMPRE con active: true
  // b) Asignar nuevo precio como default_price del producto (200 OK garantizado al estar activo)
  // c) Archivar precios antiguos o secundarios en Stripe (active: false)
  // d) Devolver nuevo stripePriceId para actualizar Firebase
  if (needNewPrice && stripeProductId && unitAmountCents > 0) {
    const priceParams = {
      product: stripeProductId,
      unit_amount: unitAmountCents,
      currency: targetCurrency,
      active: true,
      metadata: {
        firestoreId: String(id || ''),
        sku: String(productData.sku || ''),
        isRecurring: String(Boolean(isRecurring)),
      },
    };

    if (isRecurring) {
      const allowedIntervals = ['day', 'week', 'month', 'year'];
      const safeInterval = allowedIntervals.includes(recurringInterval) ? recurringInterval : 'month';
      priceParams.recurring = { interval: safeInterval };
    }

    const createdPrice = await stripe.prices.create(priceParams);
    const newPriceId = createdPrice.id;

    // Actualizar default_price del producto en Stripe
    await stripe.products
      .update(stripeProductId, {
        default_price: newPriceId,
      })
      .catch((err) => {
        console.warn(`[Stripe ProductSync] No se pudo actualizar default_price en producto ${stripeProductId}:`, err.message);
      });

    // Archivar todos los precios antiguos o secundarios en Stripe para que solo quede 1 precio activo
    try {
      const allProductPrices = await stripe.prices.list({ product: stripeProductId, limit: 50 });
      for (const p of allProductPrices.data) {
        if (p.id !== newPriceId && p.active) {
          await stripe.prices.update(p.id, { active: false }).catch(() => {});
        }
      }
    } catch (archErr) {
      console.warn("[Stripe ProductSync] No se pudieron archivar precios secundarios:", archErr.message);
    }

    stripePriceId = newPriceId;
  }

  return { stripeProductId, stripePriceId, stripeAccountFingerprint: getStripeAccountFingerprint() };
}

/**
 * Desactiva / archiva un producto en la cuenta activa de Stripe cuando se borra o desactiva en Firestore.
 */
export async function archiveStripeProduct(stripeProductId) {
  if (!stripeProductId) return;
  const stripe = getStripe();

  try {
    await stripe.products.update(stripeProductId, { active: false });
  } catch (err) {
    console.warn(`[Stripe ProductSync] Producto ${stripeProductId} no encontrado en la cuenta actual al archivar:`, err.message);
  }
}

/**
 * Garantiza Just-In-Time (JIT) que un producto de Firestore exista y tenga IDs sincronizados
 * en la cuenta activa de Stripe antes de procesar cualquier Checkout, PaymentIntent o Variante.
 *
 * @param {string} productId - ID del documento en Firestore (`products/{productId}`)
 * @param {Object|null} [fallbackData] - Datos ya leídos de Firestore
 * @returns {Promise<{ product: Object, stripeProductId: string, stripePriceId: string|null }>}
 */
export async function ensureProductInStripe(productId, fallbackData = null) {
  if (!productId) {
    throw new Error('Identificador de producto no especificado.');
  }

  const stripe = getStripe();
  const docRef = adminDB.collection('products').doc(String(productId));

  let product = fallbackData;
  if (!product) {
    const snap = await docRef.get();
    if (!snap.exists) {
      throw new Error(`El producto con ID "${productId}" no existe en Firebase Firestore.`);
    }
    product = { id: snap.id, ...snap.data() };
  }

  const currentFingerprint = getStripeAccountFingerprint();
  let validStripeProduct = false;
  let validStripePrice = false;
  let stripeDefaultPriceId = null;
  let stripeProductActive = undefined;

  if (product.stripeProductId) {
    try {
      const sp = await stripe.products.retrieve(product.stripeProductId);
      if (sp && !sp.deleted) {
        validStripeProduct = true;
        stripeDefaultPriceId =
          typeof sp.default_price === 'string' ? sp.default_price : sp.default_price?.id || null;
        stripeProductActive = sp.active;
      }
    } catch {
      validStripeProduct = false;
    }
  }

  if (product.stripePriceId && validStripeProduct) {
    try {
      const expectedCents = normalizePriceToCents(product.price);
      const spp = await stripe.prices.retrieve(product.stripePriceId);
      const defaultPriceMatches = !stripeDefaultPriceId || stripeDefaultPriceId === product.stripePriceId;
      const productActiveMatches =
        stripeProductActive === undefined || stripeProductActive === (product.active !== false);
      if (
        spp &&
        spp.active &&
        spp.product === product.stripeProductId &&
        spp.unit_amount === expectedCents &&
        defaultPriceMatches &&
        productActiveMatches
      ) {
        validStripePrice = true;
      }
    } catch {
      validStripePrice = false;
    }
  }

  if (!validStripeProduct || !validStripePrice) {
    const syncRes = await syncProductToStripe({
      ...product,
      id: String(productId),
    });

    product = {
      ...product,
      stripeProductId: syncRes.stripeProductId,
      stripePriceId: syncRes.stripePriceId,
      stripeAccountFingerprint: currentFingerprint,
      stripeStatus: 'synced',
    };

    await docRef.set(
      {
        stripeProductId: syncRes.stripeProductId,
        stripePriceId: syncRes.stripePriceId,
        stripeAccountFingerprint: currentFingerprint,
        stripeSyncedAt: Timestamp.now(),
        stripeStatus: 'synced',
        updatedAt: Timestamp.now(),
      },
      { merge: true }
    );
  } else if (
    (currentFingerprint && product.stripeAccountFingerprint !== currentFingerprint) ||
    product.stripeStatus !== 'synced'
  ) {
    product = {
      ...product,
      stripeAccountFingerprint: currentFingerprint,
      stripeStatus: 'synced',
    };

    await docRef.set(
      {
        stripeAccountFingerprint: currentFingerprint,
        stripeSyncedAt: Timestamp.now(),
        stripeStatus: 'synced',
        updatedAt: Timestamp.now(),
      },
      { merge: true }
    );
  }

  return {
    product,
    stripeProductId: product.stripeProductId,
    stripePriceId: product.stripePriceId,
  };
}

/**
 * Auto-cura un producto individual en Firestore y Stripe si le faltan identificadores
 * o si están desfasados con la cuenta activa de Stripe.
 */
export async function autoHealProduct(productId, fallbackData = null) {
  return ensureProductInStripe(productId, fallbackData);
}

/**
 * Escanea y auto-cura todo el catálogo de Firestore con Stripe.
 * Detecta cualquier producto que no tenga `stripeProductId` o `stripePriceId` o que no exista
 * en la cuenta activa de Stripe, lo crea/actualiza y guarda los IDs en Firestore.
 */
export async function autoHealAllCatalog() {
  const snapshot = await adminDB.collection('products').get();
  const results = [];
  const fingerprint = getStripeAccountFingerprint();
  const accountId = await getActiveStripeAccountId();

  for (const doc of snapshot.docs) {
    const data = doc.data();
    try {
      const healed = await ensureProductInStripe(doc.id, { id: doc.id, ...data });
      results.push({
        id: doc.id,
        name: data.name,
        success: true,
        stripeProductId: healed.stripeProductId,
        stripePriceId: healed.stripePriceId,
      });
    } catch (err) {
      console.error(`[Auto-Healing] Error auto-curando producto ${doc.id} (${data.name}):`, err.message);
      results.push({
        id: doc.id,
        name: data.name,
        success: false,
        error: err.message,
      });
    }
  }

  return { results, fingerprint, accountId };
}
