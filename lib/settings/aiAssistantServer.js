/**
 * ==============================================================================
 * AI ASSISTANT SERVER CONFIG LOADER (aiAssistantServer.js)
 * ==============================================================================
 * Módulo exclusivo de servidor (Node.js / Cloud Functions / Next.js Server Components)
 * para leer la configuración del Asistente IA desde Firestore sin contaminar
 * los bundles de cliente.
 * ==============================================================================
 */

import { adminDB } from '@/lib/firebase/admin';
import { DEFAULT_AI_ASSISTANT_CONFIG, validateAiAssistantConfig } from './aiAssistant';

/**
 * Obtiene la configuración del Asistente IA desde el servidor de Firestore.
 */
export async function getAiAssistantConfigServer() {
  try {
    if (!adminDB) return DEFAULT_AI_ASSISTANT_CONFIG;
    const docRef = adminDB.collection('settings').doc('store_config');
    const snap = await docRef.get();
    if (!snap.exists) return DEFAULT_AI_ASSISTANT_CONFIG;

    const data = snap.data() || {};
    if (data.aiAssistant && typeof data.aiAssistant === 'object') {
      const check = validateAiAssistantConfig(data.aiAssistant);
      if (check.valid) return check.sanitized;
    }

    // Compatibilidad si solo existía data.botName
    if (data.botName) {
      return {
        ...DEFAULT_AI_ASSISTANT_CONFIG,
        primary: {
          ...DEFAULT_AI_ASSISTANT_CONFIG.primary,
          name: data.botName,
        },
      };
    }
  } catch (err) {
    console.warn('[AiAssistantServer] Error loading server config:', err?.message);
  }

  return DEFAULT_AI_ASSISTANT_CONFIG;
}

/**
 * Obtiene el contexto institucional y comercial de la tienda para el Chatbot desde Firestore.
 */
export async function getStoreContextServer() {
  const defaultContext = {
    storeName: 'PURO RESET',
    legalName: 'SILVIA DE VEGA ARRIAGA',
    contactEmail: 'info@puroreset.com',
    contactPhone: '+34 910 000 000',
    useAlternativeWhatsApp: false,
    alternativeWhatsApp: '',
    freeShippingThreshold: 95,
    deliveryTimeframe: '24-48 horas laborables',
    withdrawalDays: 14,
    returnCostPolicy: 'customer',
    refundTimeframeDays: 14,
  };
  try {
    if (!adminDB) return defaultContext;
    const snap = await adminDB.collection('settings').doc('store_config').get();
    if (!snap.exists) return defaultContext;
    const data = snap.data() || {};
    return {
      storeName: data.storeName || defaultContext.storeName,
      legalName: data.legalName || defaultContext.legalName,
      contactEmail: data.legalEmail || data.contactEmail || defaultContext.contactEmail,
      contactPhone: data.contactPhone || defaultContext.contactPhone,
      useAlternativeWhatsApp: typeof data.useAlternativeWhatsApp === 'boolean' ? data.useAlternativeWhatsApp : defaultContext.useAlternativeWhatsApp,
      alternativeWhatsApp: typeof data.alternativeWhatsApp === 'string' ? data.alternativeWhatsApp : defaultContext.alternativeWhatsApp,
      freeShippingThreshold: Number(data.freeShippingThreshold ?? defaultContext.freeShippingThreshold),
      deliveryTimeframe: data.deliveryTimeframe || defaultContext.deliveryTimeframe,
      withdrawalDays: Number(data.withdrawalDays || data.returnsPolicy?.withdrawalDays || defaultContext.withdrawalDays),
      returnCostPolicy: data.returnCostPolicy || data.returnsPolicy?.returnCostPolicy || defaultContext.returnCostPolicy,
      refundTimeframeDays: Number(data.refundTimeframeDays || data.returnsPolicy?.refundTimeframeDays || defaultContext.refundTimeframeDays),
    };
  } catch {
    return defaultContext;
  }
}
