import { adminDB } from "@/lib/firebase/admin";
import { createDefaultHomePage } from "@/lib/builder/schema";
import { DEFAULT_ABOUT_PAGE } from "@/services/about";
import { DEFAULT_CATALOG_CONFIG } from "@/services/catalogSettings";
import { DEFAULT_BRANDS } from "@/services/brands";
import defaultStoreConfig, { isLegacyFiscalValue, sanitizeLegacyFiscalData } from "@/config/store.config";
import { TRANSLATIONS_MAP } from "@/lib/constants/translationsMap";
import { generateTranslationId } from "@/services/translations";
import { replaceStockImagesDeep, isGenericStockImage, DEFAULT_BRAND_IMAGE } from "@/lib/images/brandImages";

let isSyncing = false;
let hasSynced = false;

/**
 * Sincroniza automáticamente la arquitectura base (páginas, categorías, configuración y traducciones)
 * directamente en Firestore utilizando el SDK Admin de Firebase.
 * 
 * Al ejecutarse desde el servidor con adminDB:
 * - Omite las reglas de cliente de Firestore, por lo que NUNCA falla por "Missing or insufficient permissions".
 * - Se ejecuta de manera transparente y automática al iniciar la tienda o acceder al panel.
 * - Garantiza que si se conecta una nueva base de datos en .env.local, la arquitectura se auto-genera sola.
 */
export async function ensureArchitectureSynced(force = false) {
  if (!adminDB) {
    return { skipped: true, reason: "Firebase Admin no disponible" };
  }

  if (hasSynced && !force) {
    return { success: true, cached: true };
  }

  if (isSyncing) {
    return { inProgress: true };
  }

  isSyncing = true;

  try {
    const now = new Date().toISOString();

    // 1. PÁGINAS CMS (home, about, catalog)
    const homeRef = adminDB.collection("pages").doc("home");
    const homeDoc = await homeRef.get();
    if (!homeDoc.exists || force) {
      const defaultHome = createDefaultHomePage();
      await homeRef.set({
        id: "home",
        published: defaultHome,
        draft: defaultHome,
        status: "published",
        updatedAt: now,
      });
      console.log("⚡ [AutoSync Firestore] Colección 'pages/home' sincronizada con éxito.");
    } else {
      const data = homeDoc.data() || {};
      const serialized = JSON.stringify(data);
      if (serialized.includes("unsplash.com") || serialized.includes("photo-1515886657613")) {
        const sanitized = replaceStockImagesDeep(data);
        await homeRef.set(sanitized, { merge: true });
        console.log("⚡ [AutoSync Firestore] Imágenes de stock en 'pages/home' purgadas.");
      }
    }

    const aboutRef = adminDB.collection("pages").doc("about");
    const aboutDoc = await aboutRef.get();
    if (!aboutDoc.exists || force) {
      await aboutRef.set({
        ...DEFAULT_ABOUT_PAGE,
        updatedAt: now,
        publishedAt: now,
      });
      console.log("⚡ [AutoSync Firestore] Colección 'pages/about' sincronizada con éxito.");
    } else {
      const data = aboutDoc.data() || {};
      const serialized = JSON.stringify(data);
      if (serialized.includes("unsplash.com") || serialized.includes("photo-1515886657613")) {
        const sanitized = replaceStockImagesDeep(data);
        await aboutRef.set(sanitized, { merge: true });
        console.log("⚡ [AutoSync Firestore] Imágenes de stock en 'pages/about' purgadas.");
      }
    }

    const catalogRef = adminDB.collection("pages").doc("catalog");
    const catalogDoc = await catalogRef.get();
    if (!catalogDoc.exists || force) {
      await catalogRef.set({
        id: "catalog",
        ...DEFAULT_CATALOG_CONFIG,
        updatedAt: now,
      });
      console.log("⚡ [AutoSync Firestore] Colección 'pages/catalog' sincronizada con éxito.");
    }

    // 2. AJUSTES GLOBALES DE LA TIENDA (settings/store_config y settings/catalog_config)
    const storeConfigRef = adminDB.collection("settings").doc("store_config");
    const storeConfigDoc = await storeConfigRef.get();
    if (!storeConfigDoc.exists || force) {
      await storeConfigRef.set(defaultStoreConfig, { merge: true });
      console.log("⚡ [AutoSync Firestore] Colección 'settings/store_config' sincronizada con éxito.");
    } else {
      const existingData = storeConfigDoc.data() || {};
      if (
        isLegacyFiscalValue(existingData.legalName) ||
        isLegacyFiscalValue(existingData.cif) ||
        isLegacyFiscalValue(existingData.fiscalAddress) ||
        isLegacyFiscalValue(existingData.registryData) ||
        isLegacyFiscalValue(existingData.returnAddress) ||
        !existingData.returnAddress
      ) {
        const sanitized = sanitizeLegacyFiscalData(existingData);
        await storeConfigRef.set({
          legalName: sanitized.legalName,
          cif: sanitized.cif,
          fiscalAddress: sanitized.fiscalAddress,
          registryData: sanitized.registryData,
          returnAddress: sanitized.returnAddress,
          updatedAt: now,
        }, { merge: true });
        console.log("⚡ [AutoSync Firestore] Datos fiscales heredados actualizados con exito.");
      }
    }

    const catConfigRef = adminDB.collection("settings").doc("catalog_config");
    const catConfigDoc = await catConfigRef.get();
    if (!catConfigDoc.exists || force) {
      await catConfigRef.set(DEFAULT_CATALOG_CONFIG, { merge: true });
      console.log("⚡ [AutoSync Firestore] Colección 'settings/catalog_config' sincronizada con éxito.");
    }

    // 3b. MARCAS MAESTRAS (solo si la colección está vacía o force=true)
    const brandsSnap = await adminDB.collection("brands").limit(1).get();
    if ((brandsSnap.empty || force) && Array.isArray(DEFAULT_BRANDS) && DEFAULT_BRANDS.length > 0) {
      const batch = adminDB.batch();
      DEFAULT_BRANDS.forEach((brand) => {
        const { id, ...data } = brand;
        const ref = adminDB.collection("brands").doc(id);
        batch.set(ref, {
          ...data,
          active: data.active !== false,
          createdAt: now,
          updatedAt: now,
        }, { merge: true });
      });
      await batch.commit();
      console.log("⚡ [AutoSync Firestore] Marcas maestras sincronizadas con éxito.");
    }

    // 3. CATEGORÍAS: Se gestionan 100% de forma dinámica en Firestore desde el panel de admin

    // 4. TRADUCCIONES E IDIOMAS (i18n)
    const transSnap = await adminDB.collection("translations").limit(1).get();
    if ((transSnap.empty || force) && TRANSLATIONS_MAP) {
      const entries = Object.entries(TRANSLATIONS_MAP);
      for (let i = 0; i < entries.length; i += 400) {
        const chunk = entries.slice(i, i + 400);
        const batch = adminDB.batch();
        chunk.forEach(([sourceText, targets]) => {
          const docId = generateTranslationId(sourceText);
          const ref = adminDB.collection("translations").doc(docId);
          batch.set(ref, {
            sourceText,
            translations: {
              "es-ES": sourceText,
              "en-US": targets["en-US"] || "",
              "fr-FR": targets["fr-FR"] || "",
            },
            updatedAt: now,
          }, { merge: true });
        });
        await batch.commit();
      }
      console.log("⚡ [AutoSync Firestore] Diccionario de traducciones sincronizado con éxito.");
    }

    // 5. PRODUCTOS DEL CATÁLOGO: Exclusivamente gestionados en la base de datos (sin auto-creación)

    // 6. PROMOCIONES: Exclusivamente gestionadas vía Stripe + Firestore (sin auto-creación ni promociones ficticias)

    hasSynced = true;
    return { success: true, message: "Arquitectura sincronizada automáticamente en Firestore." };
  } catch (err) {
    console.error("❌ [AutoSync Firestore] Error durante sincronización automática:", err);
    return { success: false, error: err.message };
  } finally {
    isSyncing = false;
  }
}
