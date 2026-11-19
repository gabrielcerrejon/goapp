import { NextResponse } from 'next/server';
import { verifyAdmin, AuthError } from '@/lib/utils/auth';
import { adminDB } from '@/lib/firebase/admin';
import { Timestamp } from 'firebase-admin/firestore';
import { validateAdminWordsRealtime } from '@/lib/firebase/claves';
import { DEFAULT_PRODUCTS } from '@/services/products';
import {
  syncProductToStripe,
  archiveStripeProduct,
  ensureProductInStripe,
  autoHealAllCatalog,
  getStripeAccountFingerprint,
  getActiveStripeAccountId,
} from '@/lib/stripe/productSync';
import {
  syncProductToSendcloud,
  syncAllProductsToSendcloud,
  resolveImmutableAndUniqueSku,
  resolveHsCodeByCategory,
} from '@/lib/shipping/sendcloudProductSync';
import { handleApiError } from '@/lib/security/validation';
import { slugify, resolveUniqueProductSlug } from '@/lib/utils/slugify';
import { revalidateTag, revalidatePath } from 'next/cache';
import { CACHE_TAGS, invalidateCacheTags } from '@/lib/cache/serverCache';

function revalidateProductsAndStats() {
  try {
    revalidatePath('/', 'layout');
    revalidateTag('homepage');
    revalidateTag(CACHE_TAGS.HOMEPAGE);
    revalidateTag(CACHE_TAGS.PRODUCTS);
    revalidateTag(CACHE_TAGS.STATS);
  } catch {}
  invalidateCacheTags([CACHE_TAGS.HOMEPAGE, CACHE_TAGS.PRODUCTS, CACHE_TAGS.STATS], ['/']);
}

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    await verifyAdmin(request);

    let snapshot;
    try {
      snapshot = await adminDB.collection('products').orderBy('createdAt', 'desc').limit(100).get();
    } catch {
      snapshot = await adminDB.collection('products').limit(100).get();
    }

    const currentStripeFingerprint = getStripeAccountFingerprint();
    const currentStripeAccountId = await getActiveStripeAccountId();

    const products = await Promise.all(
      snapshot.docs.map(async (doc) => {
        let data = { id: doc.id, ...doc.data() };

        // Auto-curación transparente si al producto le falta vínculo o huella de la cuenta de Stripe conectada
        if (
          currentStripeFingerprint &&
          (!data.stripeProductId || !data.stripePriceId || data.stripeAccountFingerprint !== currentStripeFingerprint)
        ) {
          try {
            const healed = await ensureProductInStripe(doc.id, data);
            if (healed?.product) {
              data = { ...data, ...healed.product };
            }
          } catch (healErr) {
            console.warn(`[Admin Products GET] Auto-heal notice for ${doc.id}:`, healErr.message);
          }
        }

        // Solo es Stripe OK si pertenece a la cuenta de Stripe conectada actualmente
        const isStripeSynced = Boolean(
          data.stripeProductId &&
          data.stripePriceId &&
          currentStripeFingerprint &&
          data.stripeAccountFingerprint === currentStripeFingerprint
        );
        data.stripeSyncedInActiveAccount = isStripeSynced;
        data.stripeCurrentFingerprint = currentStripeFingerprint;
        data.stripeCurrentAccountId = currentStripeAccountId;

        return data;
      })
    );

    products.sort((a, b) => {
      const tA = a.createdAt?.toMillis
        ? a.createdAt.toMillis()
        : a.createdAt?._seconds
        ? a.createdAt._seconds * 1000
        : new Date(a.createdAt || 0).getTime() || 0;
      const tB = b.createdAt?.toMillis
        ? b.createdAt.toMillis()
        : b.createdAt?._seconds
        ? b.createdAt._seconds * 1000
        : new Date(b.createdAt || 0).getTime() || 0;
      return tB - tA;
    });

    return NextResponse.json({ products, currentStripeFingerprint, currentStripeAccountId, stripeConnected: Boolean(currentStripeFingerprint) });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 403 });
    }
    return handleApiError(error, 'Admin Products GET');
  }
}

export async function POST(request) {
  try {
    await verifyAdmin(request);
    const body = await request.json().catch(() => ({}));

    // Sincronizar catálogo completo con Sendcloud
    if (body.action === 'sync-sendcloud-all') {
      const res = await syncAllProductsToSendcloud();
      return NextResponse.json(res);
    }

    // Sincronizar un único producto específico con Sendcloud
    if (body.action === 'sync-sendcloud-one') {
      const targetId = body.id || body.productId;
      if (!targetId) {
        return NextResponse.json({ error: 'Falta id del producto a sincronizar con Sendcloud' }, { status: 400 });
      }
      const doc = await adminDB.collection('products').doc(String(targetId)).get();
      if (!doc.exists) {
        return NextResponse.json({ error: 'Producto no encontrado' }, { status: 404 });
      }
      const syncResult = await syncProductToSendcloud({ id: doc.id, ...doc.data() });
      await doc.ref.set(
        {
          ...syncResult,
          sendcloudSyncedAt: Timestamp.now(),
          updatedAt: Timestamp.now(),
        },
        { merge: true }
      );
      return NextResponse.json({ success: true, ...syncResult });
    }

    // Sincronizar un producto con Stripe
    if (body.action === 'sync-one') {
      const targetId = body.id || body.productId;
      if (!targetId) {
        return NextResponse.json({ error: 'Falta id del producto a sincronizar' }, { status: 400 });
      }
      const healed = await ensureProductInStripe(String(targetId));
      return NextResponse.json({
        success: true,
        product: healed.product,
        stripeProductId: healed.stripeProductId,
        stripePriceId: healed.stripePriceId,
      });
    }

    // Migración y Sincronización oficial del catálogo con la cuenta activa de Stripe
    if (body.action === 'sync-stripe') {
      const { results, fingerprint, accountId } = await autoHealAllCatalog();
      revalidateProductsAndStats();
      const syncedCount = results.filter((r) => r.success).length;
      return NextResponse.json({
        success: true,
        count: results.length,
        syncedCount,
        stripeAccountId: accountId,
        currentStripeFingerprint: fingerprint,
        results,
      });
    }

    // Sincronizar todos los productos tanto con Stripe como con Sendcloud
    if (body.action === 'sync-all') {
      const snap = await adminDB.collection('products').get();
      const results = [];
      for (const doc of snap.docs) {
        const data = doc.data();
        try {
          const scRes = await syncProductToSendcloud({
            id: doc.id,
            ...data,
            price: data.price || 0,
          }).catch(() => null);

          const syncRes = await syncProductToStripe({
            id: doc.id,
            ...data,
          });

          await doc.ref.set(
            {
              stripeProductId: syncRes.stripeProductId,
              stripePriceId: syncRes.stripePriceId,
              stripeAccountFingerprint: syncRes.stripeAccountFingerprint || getStripeAccountFingerprint(),
              stripeAccountId: await getActiveStripeAccountId(),
              stripeSyncedAt: Timestamp.now(),
              stripeStatus: 'synced',
              sendcloudProductId: scRes?.sendcloudProductId || `sc_prod_${doc.id}`,
              sendcloudSku: scRes?.sendcloudSku || String(data.sku || doc.id).toUpperCase(),
              sendcloudEan: scRes?.sendcloudEan || data.eanCode || '',
              eanCode: scRes?.eanCode || data.eanCode || '',
              sendcloudName: scRes?.sendcloudName || (data.name || '').slice(0, 50),
              itemLocation: scRes?.itemLocation || data.itemLocation || '',
              weightKg: scRes?.weightKg || 0.35,
              weightGrams: scRes?.weightGrams || 350,
              hsCode: scRes?.hsCode || '620520',
              originCountry: scRes?.originCountry || 'ES',
              valueEur: scRes?.valueEur || 0,
              material: scRes?.material || data.material || '',
              sendcloudMaterial: scRes?.material || data.material || '',
              intendedUse: scRes?.intendedUse || data.intendedUse || '',
              midCode: scRes?.midCode || data.midCode || '',
              manufacturerIdentifier: scRes?.manufacturerIdentifier || data.manufacturerIdentifier || { type: '', value: '' },
              manufacturerIdentifierType: scRes?.manufacturerIdentifierType || data.manufacturerIdentifierType || '',
              manufacturerIdentifierValue: scRes?.manufacturerIdentifierValue || data.manufacturerIdentifierValue || '',
              eudrSubject: Boolean(scRes?.eudrSubject ?? data.eudrSubject),
              cpscSubject: Boolean(scRes?.cpscSubject ?? data.cpscSubject),
              sendcloudSynced: true,
              sendcloudSyncedAt: Timestamp.now(),
              sendcloudStatus: 'synced',
              updatedAt: Timestamp.now(),
            },
            { merge: true }
          );
          results.push({ id: doc.id, name: data.name, ...syncRes, sendcloud: scRes });
        } catch (err) {
          results.push({ id: doc.id, error: err.message });
        }
      }
      return NextResponse.json({ success: true, count: results.length, results });
    }

    // Reseed inicial de productos de prueba
    if (body.action === 'reseed') {
      const batch = adminDB.batch();
      const activeFp = getStripeAccountFingerprint();
      for (const p of DEFAULT_PRODUCTS) {
        const { id, ...data } = p;
        const ref = adminDB.collection('products').doc(id);

        const syncRes = await syncProductToStripe({
          id,
          ...data,
          price: data.price || 0,
          active: true,
        });

        const scRes = await syncProductToSendcloud({
          id,
          ...data,
          price: data.price || 0,
        }).catch(() => null);

        batch.set(
          ref,
          {
            ...data,
            active: true,
            stripeProductId: syncRes.stripeProductId,
            stripePriceId: syncRes.stripePriceId,
            stripeAccountFingerprint: syncRes.stripeAccountFingerprint || activeFp,
            stripeSyncedAt: Timestamp.now(),
            stripeStatus: 'synced',
            sendcloudProductId: scRes?.sendcloudProductId || `sc_prod_${id}`,
            sendcloudSku: scRes?.sendcloudSku || String(data.sku || id).toUpperCase(),
            sendcloudEan: scRes?.sendcloudEan || '',
            eanCode: scRes?.eanCode || '',
            sendcloudName: scRes?.sendcloudName || (data.name || '').slice(0, 50),
            itemLocation: scRes?.itemLocation || '',
            weightKg: scRes?.weightKg || 0.35,
            weightGrams: scRes?.weightGrams || 350,
            hsCode: scRes?.hsCode || '620520',
            originCountry: scRes?.originCountry || 'ES',
            valueEur: scRes?.valueEur || 0,
            material: scRes?.material || '',
            sendcloudMaterial: scRes?.material || '',
            intendedUse: scRes?.intendedUse || '',
            midCode: scRes?.midCode || '',
            manufacturerIdentifier: scRes?.manufacturerIdentifier || { type: '', value: '' },
            manufacturerIdentifierType: scRes?.manufacturerIdentifierType || '',
            manufacturerIdentifierValue: scRes?.manufacturerIdentifierValue || '',
            eudrSubject: Boolean(scRes?.eudrSubject),
            cpscSubject: Boolean(scRes?.cpscSubject),
            sendcloudSynced: true,
            sendcloudSyncedAt: Timestamp.now(),
            sendcloudStatus: 'synced',
            createdAt: Timestamp.now(),
            updatedAt: Timestamp.now(),
          },
          { merge: true }
        );
      }

      await batch.commit();
      return NextResponse.json({ success: true, count: DEFAULT_PRODUCTS.length });
    }

    const {
      id,
      name,
      slug,
      description,
      brand,
      categoryId,
      images,
      active,
      featured,
      isRecurring,
      recurringInterval,
      price,
      metadata,
      ...rest
    } = body;

    // Validación estricta en servidor de los aspectos importantes del producto
    const missingAspects = [];
    if (!name || String(name).trim().length < 2) missingAspects.push('Nombre del producto');
    if (!description || String(description).trim().length < 5) missingAspects.push('Descripción');
    if (!categoryId || !String(categoryId).trim()) missingAspects.push('Categoría');
    if (!Array.isArray(images) || images.filter(Boolean).length === 0) missingAspects.push('Al menos 1 foto del producto');
    if (!body.hasVariants && (price === undefined || price === '' || Number(price) <= 0)) {
      missingAspects.push('Precio válido mayor que 0');
    }

    if (missingAspects.length > 0) {
      return NextResponse.json(
        {
          error: `No se puede guardar el producto. Faltan aspectos importantes: ${missingAspects.join(', ')}.`,
          missingFields: missingAspects,
        },
        { status: 400 }
      );
    }

    // Resolver nombre de categoría para asignación automática del código HS
    let categoryLabelForHs = String(body.categoryName || body.category || categoryId || '');
    if (adminDB && categoryId) {
      try {
        const catDoc = await adminDB.collection('categories').doc(String(categoryId)).get();
        if (catDoc.exists) {
          const catData = catDoc.data() || {};
          categoryLabelForHs = `${catData.name || ''} ${catData.slug || ''} ${categoryId}`;
        }
      } catch {
        // Usar categoryId si falla la lectura
      }
    }
    const autoHsCode = resolveHsCodeByCategory(`${categoryLabelForHs} ${name || ''}`).code;

    const newDocRef = id ? adminDB.collection('products').doc(String(id)) : adminDB.collection('products').doc();

    // Validar unicidad del SKU al crear el producto (o autogenerar uno único si viene vacío)
    let resolvedUniqueSku;
    try {
      resolvedUniqueSku = await resolveImmutableAndUniqueSku({
        requestedSku: rest.sku || body.sku || body.sendcloudSku,
        existingProduct: null,
        productId: newDocRef.id,
        productName: name,
      });
    } catch (skuErr) {
      return NextResponse.json(
        { error: skuErr.message, code: skuErr.code || 'SKU_ERROR' },
        { status: skuErr.status || 409 }
      );
    }

    // Sincronización automática en tiempo real con Sendcloud y con Stripe (Self-Healing JIT)
    const sendcloudSync = await syncProductToSendcloud({
      ...body,
      id: newDocRef.id,
      name,
      description,
      price: price || 0,
      sku: resolvedUniqueSku,
      sendcloudSku: resolvedUniqueSku,
      hsCode: autoHsCode,
      category: categoryLabelForHs,
      weight: rest.weight || body.weight,
    }).catch((scErr) => {
      console.warn('[Admin Products POST] Sendcloud sync notice:', scErr.message);
      return null;
    });

    const { stripeProductId, stripePriceId, stripeAccountFingerprint } = await syncProductToStripe({
      id: newDocRef.id,
      name,
      description,
      price: price || 0,
      sku: resolvedUniqueSku,
      images,
      active: active !== false,
      isRecurring: Boolean(isRecurring),
      recurringInterval: recurringInterval || 'month',
      brand,
      category: categoryId,
      metadata,
    });

    const resolvedFingerprint = stripeAccountFingerprint || getStripeAccountFingerprint();

    // Garantizar que el enlace sea obligatoriamente el SKU del producto (tanto para normales como por encargo)
    const skuSlug = slugify(resolvedUniqueSku);
    let resolvedUniqueSlug = skuSlug;
    try {
      const snap = await adminDB.collection('products').select('slug').get();
      const existingSlugsList = snap.docs.map((d) => ({
        id: d.id,
        slug: d.data()?.slug,
      }));
      resolvedUniqueSlug = resolveUniqueProductSlug({
        candidateSlug: skuSlug,
        sku: resolvedUniqueSku,
        productName: resolvedUniqueSku,
        existingProducts: existingSlugsList,
        currentProductId: newDocRef.id,
      });
    } catch (slugErr) {
      console.warn('[Admin Products POST] Notice resolving unique slug:', slugErr.message);
      resolvedUniqueSlug = skuSlug || newDocRef.id;
    }

    const productData = {
      ...rest,
      sku: resolvedUniqueSku,
      name: name || '',
      slug: resolvedUniqueSlug,
      description: description || '',
      brand: brand || '',
      categoryId: categoryId || '',
      images: Array.isArray(images) ? images : [],
      price: price !== undefined && price !== '' ? Number(price) : 0,
      compareAtPrice: typeof body.originalPrice === 'number' ? body.originalPrice : typeof body.compareAtPrice === 'number' ? body.compareAtPrice : Number(body.originalPrice || body.compareAtPrice) || 0,
      originalPrice: typeof body.originalPrice === 'number' ? body.originalPrice : typeof body.compareAtPrice === 'number' ? body.compareAtPrice : Number(body.originalPrice || body.compareAtPrice) || 0,
      active: active !== false,
      featured: Boolean(featured),
      isRecurring: Boolean(isRecurring),
      recurringInterval: isRecurring ? recurringInterval || 'month' : null,
      metadata: metadata || {},
      stripeProductId,
      stripePriceId,
      stripeAccountFingerprint: resolvedFingerprint,
      stripeSyncedAt: Timestamp.now(),
      stripeStatus: 'synced',
      sendcloudProductId: sendcloudSync?.sendcloudProductId || `sc_prod_${newDocRef.id}`,
      sendcloudSku: resolvedUniqueSku,
      sendcloudEan: sendcloudSync?.sendcloudEan || body.eanCode || body.sendcloudEan || '',
      eanCode: sendcloudSync?.eanCode || body.eanCode || body.sendcloudEan || '',
      sendcloudName: sendcloudSync?.sendcloudName || (name || '').slice(0, 50),
      itemLocation: sendcloudSync?.itemLocation || body.itemLocation || '',
      weightKg: sendcloudSync?.weightKg || (sendcloudSync?.weightGrams ? sendcloudSync.weightGrams / 1000 : 0.35),
      weightGrams: sendcloudSync?.weightGrams || 350,
      hsCode: sendcloudSync?.hsCode || '620520',
      originCountry: sendcloudSync?.originCountry || 'ES',
      valueEur: sendcloudSync?.valueEur || 0,
      material: sendcloudSync?.material || body.material || '',
      sendcloudMaterial: sendcloudSync?.material || body.material || '',
      intendedUse: sendcloudSync?.intendedUse || body.intendedUse || '',
      midCode: sendcloudSync?.midCode || body.midCode || '',
      manufacturerIdentifier: sendcloudSync?.manufacturerIdentifier || body.manufacturerIdentifier || { type: '', value: '' },
      manufacturerIdentifierType: sendcloudSync?.manufacturerIdentifierType || body.manufacturerIdentifierType || '',
      manufacturerIdentifierValue: sendcloudSync?.manufacturerIdentifierValue || body.manufacturerIdentifierValue || '',
      eudrSubject: Boolean(sendcloudSync?.eudrSubject ?? body.eudrSubject),
      cpscSubject: Boolean(sendcloudSync?.cpscSubject ?? body.cpscSubject),
      sendcloudSynced: true,
      sendcloudSyncedAt: Timestamp.now(),
      sendcloudStatus: 'synced',
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    };

    await newDocRef.set(productData, { merge: true });
    revalidateProductsAndStats();

    return NextResponse.json({
      success: true,
      product: {
        id: newDocRef.id,
        ...productData,
        stripeSyncedInActiveAccount: Boolean(stripeProductId && stripePriceId && resolvedFingerprint),
      },
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 403 });
    }
    return handleApiError(error, 'Admin Products POST');
  }
}

export async function PUT(request) {
  try {
    await verifyAdmin(request);
    const body = await request.json().catch(() => ({}));
    const { id, name, ...updates } = body;
    if (!id) return NextResponse.json({ error: 'Missing product ID' }, { status: 400 });

    if (updates.originalPrice !== undefined || updates.compareAtPrice !== undefined) {
      const orig = updates.originalPrice !== undefined ? updates.originalPrice : updates.compareAtPrice;
      const finalOrig = typeof orig === 'number' ? orig : (orig !== null && orig !== '') ? Number(orig) || 0 : 0;
      updates.originalPrice = finalOrig;
      updates.compareAtPrice = finalOrig;
    }

    const docRef = adminDB.collection('products').doc(String(id));
    const docSnap = await docRef.get();
    const existing = docSnap.exists ? docSnap.data() : {};

    // Garantizar inmutabilidad del SKU una vez creado el producto
    let immutableSku;
    try {
      immutableSku = await resolveImmutableAndUniqueSku({
        requestedSku: updates.sku || updates.sendcloudSku,
        existingProduct: existing,
        productId: String(id),
        productName: name || existing.name,
      });
    } catch (skuErr) {
      return NextResponse.json(
        { error: skuErr.message, code: skuErr.code || 'SKU_IMMUTABLE' },
        { status: skuErr.status || 400 }
      );
    }

    // Garantizar que el enlace sea obligatoriamente el SKU del producto (tanto para normales como por encargo)
    const finalSku = immutableSku || existing.sku;
    const skuSlug = slugify(finalSku);
    let resolvedUniqueSlug = skuSlug;
    if (skuSlug) {
      try {
        const snap = await adminDB.collection('products').select('slug').get();
        const existingSlugsList = snap.docs.map((d) => ({
          id: d.id,
          slug: d.data()?.slug,
        }));
        resolvedUniqueSlug = resolveUniqueProductSlug({
          candidateSlug: skuSlug,
          sku: finalSku,
          productName: finalSku,
          existingProducts: existingSlugsList,
          currentProductId: String(id),
        });
      } catch (slugErr) {
        console.warn('[Admin Products PUT] Notice resolving unique slug:', slugErr.message);
        resolvedUniqueSlug = skuSlug || existing.slug;
      }
    } else {
      resolvedUniqueSlug = existing.slug;
    }

    const mergedData = {
      ...existing,
      ...updates,
      ...(name ? { name } : {}),
      ...(resolvedUniqueSlug ? { slug: resolvedUniqueSlug } : {}),
      id: String(id),
      sku: immutableSku,
      sendcloudSku: immutableSku,
    };

    // Asignación automática de Código HS según la categoría asignada al producto
    const effectiveCategoryId = mergedData.categoryId || mergedData.category || '';
    let categoryLabelForHs = String(mergedData.categoryName || effectiveCategoryId || '');
    if (adminDB && effectiveCategoryId) {
      try {
        const catDoc = await adminDB.collection('categories').doc(String(effectiveCategoryId)).get();
        if (catDoc.exists) {
          const catData = catDoc.data() || {};
          categoryLabelForHs = `${catData.name || ''} ${catData.slug || ''} ${effectiveCategoryId}`;
        }
      } catch {
        // Ignorar fallo de lectura de categoría
      }
    }
    const autoHsCode = resolveHsCodeByCategory(`${categoryLabelForHs} ${mergedData.name || ''}`).code;
    mergedData.hsCode = autoHsCode;

    const { stripeProductId, stripePriceId, stripeAccountFingerprint } = await syncProductToStripe(mergedData);
    const resolvedFingerprint = stripeAccountFingerprint || getStripeAccountFingerprint();
    const sendcloudSync = await syncProductToSendcloud(mergedData).catch((err) => {
      console.warn(`[Admin Products PUT] Error sincronizando ${id} con Sendcloud:`, err.message);
      return null;
    });

    const finalStripeProductId = stripeProductId || existing.stripeProductId || null;
    const finalStripePriceId = stripePriceId || existing.stripePriceId || null;

    const updatedData = {
      ...updates,
      ...(name ? { name } : {}),
      ...(resolvedUniqueSlug ? { slug: resolvedUniqueSlug } : {}),
      sku: immutableSku,
      stripeProductId: finalStripeProductId,
      stripePriceId: finalStripePriceId,
      stripeAccountFingerprint: resolvedFingerprint,
      stripeSyncedAt: Timestamp.now(),
      stripeStatus: 'synced',
      sendcloudProductId: sendcloudSync?.sendcloudProductId || existing.sendcloudProductId || `sc_prod_${id}`,
      sendcloudSku: immutableSku,
      sendcloudEan: sendcloudSync?.sendcloudEan || updates.sendcloudEan || updates.eanCode || existing.sendcloudEan || '',
      eanCode: sendcloudSync?.eanCode || updates.eanCode || updates.sendcloudEan || existing.eanCode || '',
      sendcloudName: sendcloudSync?.sendcloudName || updates.sendcloudName || (name || existing.name || '').slice(0, 50),
      itemLocation: sendcloudSync?.itemLocation || updates.itemLocation || existing.itemLocation || '',
      weightKg: sendcloudSync?.weightKg || updates.weightKg || existing.weightKg || 0.35,
      weightGrams: sendcloudSync?.weightGrams || existing.weightGrams || 350,
      hsCode: autoHsCode,
      originCountry: sendcloudSync?.originCountry || updates.originCountry || existing.originCountry || 'ES',
      valueEur: sendcloudSync?.valueEur ?? updates.valueEur ?? existing.valueEur ?? 0,
      material: sendcloudSync?.material || updates.material || existing.material || '',
      sendcloudMaterial: sendcloudSync?.material || updates.sendcloudMaterial || existing.sendcloudMaterial || '',
      intendedUse: sendcloudSync?.intendedUse || updates.intendedUse || existing.intendedUse || '',
      midCode: sendcloudSync?.midCode || updates.midCode || existing.midCode || '',
      manufacturerIdentifier: sendcloudSync?.manufacturerIdentifier || updates.manufacturerIdentifier || existing.manufacturerIdentifier || { type: '', value: '' },
      manufacturerIdentifierType: sendcloudSync?.manufacturerIdentifierType || updates.manufacturerIdentifierType || existing.manufacturerIdentifierType || '',
      manufacturerIdentifierValue: sendcloudSync?.manufacturerIdentifierValue || updates.manufacturerIdentifierValue || existing.manufacturerIdentifierValue || '',
      eudrSubject: Boolean(sendcloudSync?.eudrSubject ?? updates.eudrSubject ?? existing.eudrSubject),
      cpscSubject: Boolean(sendcloudSync?.cpscSubject ?? updates.cpscSubject ?? existing.cpscSubject),
      sendcloudSynced: true,
      sendcloudSyncedAt: Timestamp.now(),
      sendcloudStatus: 'synced',
      updatedAt: Timestamp.now(),
    };

    await docRef.set(updatedData, { merge: true });
    revalidateProductsAndStats();

    const freshSnap = await docRef.get();
    const freshData = freshSnap.data() || {};
    return NextResponse.json({
      success: true,
      product: {
        id: String(id),
        ...freshData,
        stripeSyncedInActiveAccount: Boolean(
          freshData.stripeProductId &&
          freshData.stripePriceId &&
          resolvedFingerprint &&
          freshData.stripeAccountFingerprint === resolvedFingerprint
        ),
      },
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 403 });
    }
    return handleApiError(error, 'Admin Products PUT');
  }
}

export async function DELETE(request) {
  try {
    await verifyAdmin(request);
    const body = await request.json().catch(() => ({}));

    if (body.clearAll === true) {
      // Exigir validación en tiempo real de las 4 claves secretas de administrador
      const adminWords = body.adminWords || body.codes;
      const isValid = await validateAdminWordsRealtime(adminWords);
      if (!isValid) {
        return NextResponse.json(
          { error: 'Las 4 claves de administrador son incorrectas o no coinciden con la configuración de seguridad.' },
          { status: 403 }
        );
      }

      const snap = await adminDB.collection('products').get();
      const batch = adminDB.batch();
      for (const doc of snap.docs) {
        const pData = doc.data();
        if (pData.stripeProductId) {
          await archiveStripeProduct(pData.stripeProductId).catch(() => {});
        }
        batch.delete(doc.ref);
      }
      await batch.commit();
      revalidateProductsAndStats();
      return NextResponse.json({ success: true, message: 'Catálogo vaciado por completo' });
    }

    const { id } = body;
    if (!id) return NextResponse.json({ error: 'Missing product ID' }, { status: 400 });

    const docRef = adminDB.collection('products').doc(String(id));
    const docSnap = await docRef.get();
    if (!docSnap.exists) return NextResponse.json({ error: 'Product not found' }, { status: 404 });
    const product = docSnap.data();

    if (product.stripeProductId) {
      await archiveStripeProduct(product.stripeProductId);
    }

    await docRef.delete();
    revalidateProductsAndStats();

    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 403 });
    }
    return handleApiError(error, 'Admin Products DELETE');
  }
}
