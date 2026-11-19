import { db } from '@/lib/firebase/client';
import {
  collection,
  query,
  limit,
  doc,
  setDoc as fsSetDoc,
  deleteDoc as fsDeleteDoc,
  getDocs,
  onSnapshot,
} from 'firebase/firestore';
import * as devAdapter from '@/lib/dev/adapter';
import { isDevMode } from '@/lib/dev/isDevMode';

export { isDevMode };

// Generador de clave segura para una cadena de texto
export function generateTranslationId(text) {
  if (!text) return 'empty';
  const clean = text
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 50);
  let hash = 0;
  for (let i = 0; i < text.length; i++) {
    hash = (hash << 5) - hash + text.charCodeAt(i);
    hash |= 0;
  }
  return `${clean}-${Math.abs(hash).toString(36)}`;
}

/**
 * Suscribirse a la lista de traducciones en tiempo real
 */
export function subscribeTranslations(callback) {
  if (isDevMode()) {
    const fetchAndCall = () => {
      const arr = devAdapter.getCollectionArray('translations');
      callback(arr);
    };
    fetchAndCall();
    return devAdapter.subscribe('translations', fetchAndCall);
  }

  if (!db) {
    if (typeof callback === 'function') callback([]);
    return () => {};
  }

  const colRef = collection(db, 'translations');
  return onSnapshot(
    colRef,
    (snapshot) => {
      const items = snapshot.docs.map((docSnap) => ({
        id: docSnap.id,
        ...docSnap.data(),
      }));
      callback(items);
    },
    (error) => {
      console.warn('[Translations Service] Firestore listener error:', error);
      callback([]);
    }
  );
}

let cachedStoredTranslations = null;
let cachedStoredTranslationsTimestamp = 0;
const TRANSLATIONS_TTL_MS = 5 * 60 * 1000; // 5 minutos de caché

/**
 * Obtener todas las traducciones guardadas (con caché en memoria para reducir lecturas masivas)
 */
export async function getStoredTranslations(forceRefresh = false) {
  if (isDevMode()) {
    return devAdapter.getCollectionArray('translations');
  }

  const now = Date.now();
  if (!forceRefresh && cachedStoredTranslations && (now - cachedStoredTranslationsTimestamp < TRANSLATIONS_TTL_MS)) {
    return cachedStoredTranslations;
  }

  if (!db) return cachedStoredTranslations || [];

  try {
    const colRef = collection(db, 'translations');
    const snap = await getDocs(colRef);
    const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    cachedStoredTranslations = items;
    cachedStoredTranslationsTimestamp = now;
    return items;
  } catch (error) {
    console.warn('[Translations Service] getStoredTranslations error:', error);
    return cachedStoredTranslations || [];
  }
}

export function invalidateTranslationsCache() {
  cachedStoredTranslations = null;
  cachedStoredTranslationsTimestamp = 0;
}

/**
 * Guardar o actualizar una traducción individual
 */
export async function saveTranslationItem({ sourceText, translations = {}, id }) {
  invalidateTranslationsCache();
  if (!sourceText || !sourceText.trim()) return null;
  const docId = id || generateTranslationId(sourceText);
  const now = new Date().toISOString();

  const data = {
    id: docId,
    sourceText: sourceText.trim(),
    translations: {
      'en-US': translations['en-US'] || translations.en || '',
      'fr-FR': translations['fr-FR'] || translations.fr || '',
    },
    updatedAt: now,
  };

  if (isDevMode()) {
    devAdapter.setDoc('translations', docId, data);
  } else if (db) {
    const docRef = doc(db, 'translations', docId);
    await fsSetDoc(docRef, data, { merge: true });
  }

  // Notificar al sistema
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('app_translations_updated', {
        detail: { [data.sourceText]: data.translations },
      })
    );
  }

  return data;
}

/**
 * Guardar un lote de traducciones
 */
export async function saveTranslationsBatch(translationsMap) {
  if (!translationsMap || typeof translationsMap !== 'object') return [];

  const savedList = [];
  const entries = Object.entries(translationsMap);

  for (const [sourceText, trans] of entries) {
    if (!sourceText || !sourceText.trim()) continue;
    const docId = generateTranslationId(sourceText);
    const now = new Date().toISOString();

    const data = {
      id: docId,
      sourceText: sourceText.trim(),
      translations: {
        'en-US': trans['en-US'] || trans.en || '',
        'fr-FR': trans['fr-FR'] || trans.fr || '',
      },
      updatedAt: now,
    };

    if (isDevMode()) {
      devAdapter.setDoc('translations', docId, data);
    } else if (db) {
      const docRef = doc(db, 'translations', docId);
      await fsSetDoc(docRef, data, { merge: true });
    }

    savedList.push(data);
  }

  if (typeof window !== 'undefined' && savedList.length > 0) {
    window.dispatchEvent(
      new CustomEvent('app_translations_updated', {
        detail: translationsMap,
      })
    );
  }

  return savedList;
}

/**
 * Eliminar una traducción
 */
export async function deleteTranslationItem(id) {
  invalidateTranslationsCache();
  if (!id) return;
  if (isDevMode()) {
    devAdapter.deleteDoc('translations', id);
  } else if (db) {
    const docRef = doc(db, 'translations', id);
    await fsDeleteDoc(docRef);
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('app_translations_updated'));
  }
}

/**
 * Llamar a la API para traducir un texto individual
 */
export async function translateTextOnline(text, from = 'es', targets = ['en-US', 'fr-FR']) {
  if (!text || !text.trim()) return { 'en-US': '', 'fr-FR': '' };

  try {
    const res = await fetch('/api/translate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text,
        from,
        targets,
      }),
    });

    if (!res.ok) throw new Error(`Translate API error: ${res.status}`);
    const data = await res.json();
    const result = data?.translations?.[text.trim()] || {};

    // Guardar en la base de datos
    await saveTranslationItem({
      sourceText: text,
      translations: result,
    });

    return result;
  } catch (error) {
    console.error('[Translations Service] translateTextOnline error:', error);
    return { 'en-US': text, 'fr-FR': text };
  }
}

/**
 * Traducir un lote de textos online con progreso
 */
export async function translateTextsBatchOnline(
  texts,
  from = 'es',
  targets = ['en-US', 'fr-FR'],
  onProgress = null
) {
  if (!Array.isArray(texts) || texts.length === 0) return {};

  const cleanTexts = Array.from(
    new Set(texts.map((t) => (typeof t === 'string' ? t.trim() : '')).filter(Boolean))
  );

  const CHUNK_SIZE = 8;
  const total = cleanTexts.length;
  let processed = 0;
  const allTranslations = {};

  for (let i = 0; i < cleanTexts.length; i += CHUNK_SIZE) {
    const chunk = cleanTexts.slice(i, i + CHUNK_SIZE);

    try {
      const res = await fetch('/api/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          texts: chunk,
          from,
          targets,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        const chunkResults = data?.translations || {};
        Object.assign(allTranslations, chunkResults);
      }
    } catch (e) {
      console.warn('[Translations Service] Batch chunk error:', e);
    }

    processed += chunk.length;
    if (typeof onProgress === 'function') {
      onProgress(Math.min(processed, total), total);
    }
  }

  // Guardar todo en la base de datos
  await saveTranslationsBatch(allTranslations);

  return allTranslations;
}

/**
 * Extraer todos los textos editables de una página genérica (Página de Inicio)
 */
export function extractTextsFromPage(pageData) {
  const texts = new Set();
  if (!pageData) return [];

  // Metadatos de la página
  if (pageData.title) texts.add(pageData.title);
  if (pageData.seo?.metaTitle) texts.add(pageData.seo.metaTitle);
  if (pageData.seo?.metaDescription) texts.add(pageData.seo.metaDescription);

  const sections = Array.isArray(pageData.sections) ? pageData.sections : [];

  for (const section of sections) {
    if (!section) continue;

    // Secciones complejas (Bento Grid, About, Interactive Complex, etc.)
    if (section.title) texts.add(section.title);
    if (section.subtitle) texts.add(section.subtitle);
    if (section.eyebrow) texts.add(section.eyebrow);
    if (section.description) texts.add(section.description);
    if (section.tag) texts.add(section.tag);

    if (section.content && typeof section.content === 'object') {
      const c = section.content;
      if (c.title) texts.add(c.title);
      if (c.subtitle) texts.add(c.subtitle);
      if (c.eyebrow) texts.add(c.eyebrow);
      if (c.description) texts.add(c.description);
      if (c.ctaText) texts.add(c.ctaText);
      if (c.tag) texts.add(c.tag);
      if (c.manifesto) texts.add(c.manifesto);
      if (c.manifestoBadge) texts.add(c.manifestoBadge);
      if (c.ctaPrimaryText) texts.add(c.ctaPrimaryText);
      if (c.ctaSecondaryText) texts.add(c.ctaSecondaryText);
      if (c.note1) texts.add(c.note1);
      if (c.note2) texts.add(c.note2);
      if (c.badge) texts.add(c.badge);
      if (c.commitment) texts.add(c.commitment);
      if (c.buttonText) texts.add(c.buttonText);

      if (Array.isArray(c.facets)) {
        for (const f of c.facets) {
          if (f.name) texts.add(f.name);
          if (f.desc) texts.add(f.desc);
        }
      }

      if (Array.isArray(c.pillars)) {
        for (const p of c.pillars) {
          if (p.title) texts.add(p.title);
          if (p.desc) texts.add(p.desc);
          if (p.tag) texts.add(p.tag);
        }
      }
    }

    if (Array.isArray(section.cards)) {
      for (const card of section.cards) {
        if (card.title) texts.add(card.title);
        if (card.description) texts.add(card.description);
        if (card.button?.text) texts.add(card.button.text);
      }
    }

    // Secciones con contenedores y elementos
    const containers = Array.isArray(section.containers) ? section.containers : [];
    for (const container of containers) {
      const elements = Array.isArray(container?.elements) ? container.elements : [];
      for (const el of elements) {
        if (!el) continue;
        const c = el.content || {};

        if (c.text) texts.add(c.text);
        if (c.title) texts.add(c.title);
        if (c.subtitle) texts.add(c.subtitle);
        if (c.eyebrow) texts.add(c.eyebrow);
        if (c.description) texts.add(c.description);
        if (c.buttonText) texts.add(c.buttonText);
        if (c.badgeText) texts.add(c.badgeText);
        if (c.quote) texts.add(c.quote);
        if (c.author) texts.add(c.author);

        // Ítems de listas o acordeones
        if (Array.isArray(c.items)) {
          for (const item of c.items) {
            if (typeof item === 'string') texts.add(item);
            else if (item && typeof item === 'object') {
              if (item.title) texts.add(item.title);
              if (item.text) texts.add(item.text);
              if (item.description) texts.add(item.description);
            }
          }
        }
      }
    }
  }

  return Array.from(texts).filter((t) => typeof t === 'string' && t.trim().length > 0);
}

/**
 * Extraer todos los textos de la página "Sobre Nosotros"
 */
export function extractTextsFromAbout(aboutData) {
  const texts = new Set();
  if (!aboutData) return [];

  const hero = aboutData.hero || {};
  if (hero.eyebrow) texts.add(hero.eyebrow);
  if (hero.title) texts.add(hero.title);
  if (hero.description) texts.add(hero.description);

  const sections = Array.isArray(aboutData.sections) ? aboutData.sections : [];
  for (const s of sections) {
    if (s.title) texts.add(s.title);
    if (s.subtitle) texts.add(s.subtitle);
    if (s.eyebrow) texts.add(s.eyebrow);
    if (s.description) texts.add(s.description);

    if (Array.isArray(s.cards)) {
      for (const card of s.cards) {
        if (card.title) texts.add(card.title);
        if (card.description) texts.add(card.description);
        if (card.button?.text) texts.add(card.button.text);
      }
    }
  }

  return Array.from(texts).filter((t) => typeof t === 'string' && t.trim().length > 0);
}

/**
 * Extraer todos los textos de Catálogo, Categorías y Productos
 */
export function extractTextsFromCatalog(catalogSettings, products = [], categories = []) {
  const texts = new Set();

  if (catalogSettings) {
    if (catalogSettings.title) texts.add(catalogSettings.title);
    if (catalogSettings.subtitle) texts.add(catalogSettings.subtitle);
    if (catalogSettings.banner?.text) texts.add(catalogSettings.banner.text);
    if (catalogSettings.banner?.title) texts.add(catalogSettings.banner.title);
    if (catalogSettings.banner?.subtitle) texts.add(catalogSettings.banner.subtitle);
    if (catalogSettings.banner?.buttonText) texts.add(catalogSettings.banner.buttonText);
  }

  if (Array.isArray(categories)) {
    for (const cat of categories) {
      if (cat.name) texts.add(cat.name);
      if (cat.description) texts.add(cat.description);
    }
  }

  if (Array.isArray(products)) {
    for (const prod of products) {
      if (prod.name) texts.add(prod.name);
      if (prod.description) texts.add(prod.description);
      if (prod.category) texts.add(prod.category);
    }
  }

  return Array.from(texts).filter((t) => typeof t === 'string' && t.trim().length > 0);
}
