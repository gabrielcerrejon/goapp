import { NextResponse } from 'next/server';
import { revalidateTag, revalidatePath } from 'next/cache';
import { verifyAdmin, AuthError } from '@/lib/utils/auth';
import { adminDB, isFirebaseAdminConfigured } from '@/lib/firebase/admin';
import { Timestamp } from 'firebase-admin/firestore';
import { sanitizeInput } from '@/lib/security/sanitize';
import defaultStoreConfig, {
  sanitizeLegacyFiscalData,
  isLegacyFiscalValue,
  SENDCLOUD_HOME_SHIPPING_OPTIONS,
  SENDCLOUD_PICKUP_SHIPPING_OPTIONS,
} from '@/config/store.config';
import { validateReturnsPolicy, getReturnsPolicy } from '@/lib/settings/returnsPolicy';
import { validateAiAssistantConfig } from '@/lib/settings/aiAssistant';
import { validateNIF, validateLegalEmail } from '@/lib/utils/legalValidation';
import { invalidateCacheTags, CACHE_TAGS } from '@/lib/cache/serverCache';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    await verifyAdmin(request);
    if (!isFirebaseAdminConfigured()) {
      return NextResponse.json({ error: 'Firebase Admin no está configurado en el servidor.' }, { status: 503 });
    }
    const docRef = adminDB.collection('settings').doc('store_config');
    const snap = await docRef.get();
    
    const raw = snap.exists ? { ...defaultStoreConfig, ...snap.data() } : defaultStoreConfig;
    const config = sanitizeLegacyFiscalData(raw);
    return NextResponse.json({ config });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 403 });
    }
    console.error('Error in GET /api/admin/settings:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

export async function PUT(request) {
  try {
    await verifyAdmin(request);
    if (!isFirebaseAdminConfigured()) {
      return NextResponse.json({ error: 'Firebase Admin no está configurado en el servidor.' }, { status: 503 });
    }
    const body = await request.json().catch(() => ({}));
    const rawConfig = body.config || body;

    if (!rawConfig || typeof rawConfig !== 'object') {
      return NextResponse.json({ error: 'Configuración no válida' }, { status: 400 });
    }

    const config = sanitizeInput(rawConfig);

    // Prohibir marcadores temporales como "[PENDIENTE]" o "Por establecer"
    const legalTextKeys = ['legalName', 'cif', 'fiscalAddress', 'returnAddress', 'legalEmail', 'registryData', 'footerLocationText'];
    for (const key of legalTextKeys) {
      if (typeof config[key] === 'string' && isLegacyFiscalValue(config[key])) {
        return NextResponse.json(
          { error: `El campo "${key}" no puede contener marcadores temporales como "[PENDIENTE]" o valores de plantilla.` },
          { status: 400 }
        );
      }
    }

    // Validación de NIF/NIE/CIF si se envía con valor
    if (config.cif !== undefined && String(config.cif).trim() !== '') {
      const nifResult = validateNIF(config.cif);
      if (!nifResult.valid) {
        return NextResponse.json({ error: nifResult.error }, { status: 400 });
      }
      config.cif = String(config.cif).trim().toUpperCase();
    }

    // Validación de correo legal/contacto si se envía con valor
    if (config.legalEmail !== undefined && String(config.legalEmail).trim() !== '') {
      const emailResult = validateLegalEmail(config.legalEmail);
      if (!emailResult.valid) {
        return NextResponse.json({ error: emailResult.error }, { status: 400 });
      }
      config.legalEmail = String(config.legalEmail).trim();
      config.contactEmail = config.legalEmail;
    }

    // Validación de umbral de envío gratuito
    if (config.freeShippingThreshold !== undefined && config.freeShippingThreshold !== null && config.freeShippingThreshold !== '') {
      const thresholdNum = Number(config.freeShippingThreshold);
      if (isNaN(thresholdNum) || thresholdNum < 0) {
        return NextResponse.json(
          { error: 'El umbral de envío gratuito debe ser un importe numérico igual o superior a 0.' },
          { status: 400 }
        );
      }
      config.freeShippingThreshold = thresholdNum;
    }

    // Validación de métodos de envío por defecto (Plan Básico de Sendcloud)
    if (config.defaultHomeShippingMethod !== undefined && String(config.defaultHomeShippingMethod).trim() !== '') {
      const homeCode = String(config.defaultHomeShippingMethod).trim();
      const validHomeCodes = SENDCLOUD_HOME_SHIPPING_OPTIONS.map((o) => o.code);
      if (!validHomeCodes.includes(homeCode)) {
        return NextResponse.json(
          { error: `El método de envío a domicilio "${homeCode}" no pertenece a las opciones válidas del plan básico de Sendcloud.` },
          { status: 400 }
        );
      }
      config.defaultHomeShippingMethod = homeCode;
    }

    if (config.defaultPickupShippingMethod !== undefined && String(config.defaultPickupShippingMethod).trim() !== '') {
      const pickupCode = String(config.defaultPickupShippingMethod).trim();
      const validPickupCodes = SENDCLOUD_PICKUP_SHIPPING_OPTIONS.map((o) => o.code);
      if (!validPickupCodes.includes(pickupCode)) {
        return NextResponse.json(
          { error: `El método de envío a punto de recogida "${pickupCode}" no pertenece a las opciones válidas del plan básico de Sendcloud.` },
          { status: 400 }
        );
      }
      config.defaultPickupShippingMethod = pickupCode;
    }

    // Normalizar returnCostPolicy ('free' -> 'store')
    if (config.returnCostPolicy === 'free') {
      config.returnCostPolicy = 'store';
    }
    if (config.returnsPolicy && typeof config.returnsPolicy === 'object' && config.returnsPolicy.returnCostPolicy === 'free') {
      config.returnsPolicy.returnCostPolicy = 'store';
    }

    // Validación estricta de la política de devoluciones (Art. 102 a 108 TRLGDCU)
    const policyCheck = validateReturnsPolicy(config.returnsPolicy || config);
    if (!policyCheck.valid) {
      return NextResponse.json({ error: policyCheck.error }, { status: 400 });
    }

    // Sincronizar objeto returnsPolicy con las propiedades raíz
    if (config.returnsPolicy || config.withdrawalDays !== undefined || config.returnCostPolicy !== undefined || config.returnAddress !== undefined) {
      const normalizedPolicy = getReturnsPolicy(config);
      config.withdrawalDays = normalizedPolicy.withdrawalDays;
      config.returnCostPolicy = normalizedPolicy.returnCostPolicy;
      config.refundTimeframeDays = normalizedPolicy.refundTimeframeDays;
      config.refundMethod = normalizedPolicy.refundMethod;
      config.itemConditions = normalizedPolicy.itemConditions;
      config.customOrdersExcluded = normalizedPolicy.customOrdersExcluded;
      config.returnsRequestProcess = normalizedPolicy.requestProcess;
      config.returnsPolicy = {
        ...normalizedPolicy,
        returnAddress: config.returnAddress !== undefined ? String(config.returnAddress).trim() : normalizedPolicy.returnAddress,
        contactEmail: config.legalEmail || normalizedPolicy.contactEmail,
        contactPhone: config.contactPhone !== undefined ? String(config.contactPhone).trim() : normalizedPolicy.contactPhone,
      };
    }

    // Validación estricta de Asistente IA y Personajes
    if (config.aiAssistant) {
      const aiCheck = validateAiAssistantConfig(config.aiAssistant);
      if (!aiCheck.valid) {
        return NextResponse.json({ error: aiCheck.error }, { status: 400 });
      }
      config.aiAssistant = aiCheck.sanitized;
      if (config.aiAssistant.primary?.name) {
        config.botName = config.aiAssistant.primary.name;
      }
    }

    const docRef = adminDB.collection('settings').doc('store_config');
    const updateData = {
      ...config,
      legalUpdatedAt: config.legalUpdatedAt || new Date().toISOString(),
      updatedAt: Timestamp.now(),
    };

    await docRef.set(updateData, { merge: true });

    // Sincronizar umbral de envío gratuito en promotions/shipping_free para consistencia con Checkout
    if (typeof config.freeShippingThreshold === 'number' && !isNaN(config.freeShippingThreshold)) {
      try {
        await adminDB.collection('promotions').doc('shipping_free').set(
          {
            minAmount: config.freeShippingThreshold,
            minAmountCents: Math.round(config.freeShippingThreshold * 100),
            updatedAt: Timestamp.now(),
          },
          { merge: true }
        );
      } catch (shipErr) {
        console.warn('[Admin Settings] No se pudo sincronizar promotions/shipping_free:', shipErr?.message);
      }
    }

    // Revalidación inmediata de la caché estática de Next.js (ISR)
    try {
      revalidateTag('store_config');
      revalidateTag('promotions');
      revalidateTag('returns_policy');
      invalidateCacheTags([CACHE_TAGS.STORE_CONFIG, CACHE_TAGS.PROMOTIONS]);
      revalidatePath('/', 'layout');

      const locales = ['es-ES', 'en-US', 'fr-FR'];
      const legalPages = ['returns'];
      for (const loc of locales) {
        for (const page of legalPages) {
          revalidatePath(`/${loc}/${page}`);
        }
      }
    } catch (revErr) {
      console.warn('[Admin Settings] Cache revalidation notice:', revErr?.message);
    }

    return NextResponse.json({ success: true, config: updateData });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 403 });
    }
    console.error('Error in PUT /api/admin/settings:', error.message);
    return NextResponse.json({ error: 'Error interno del servidor' }, { status: 500 });
  }
}
