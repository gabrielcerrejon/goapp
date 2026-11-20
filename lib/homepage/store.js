import fs from 'node:fs';
import path from 'node:path';
import { Timestamp } from 'firebase-admin/firestore';
import { adminDB, isFirebaseAdminConfigured } from '@/lib/firebase/admin';
import * as devAdapter from '@/lib/dev/adapter';
import { isDevMode } from '@/lib/dev/isDevMode';
import { createDefaultHomePage } from '@/lib/builder/schema';
import { normalizePageData } from '@/lib/builder/viewport';

const HOMEPAGE_FILE_PATH = path.join(process.cwd(), 'config', 'homepage.json');
const MEMORY_CACHE_TTL_MS = 60 * 1000;

let memoryCache = {
  doc: null,
  fetchedAt: 0,
};

export function invalidateServerHomepageCache() {
  memoryCache = { doc: null, fetchedAt: 0 };
}

export function readSeedHomepageFile() {
  try {
    if (fs.existsSync(HOMEPAGE_FILE_PATH)) {
      const content = fs.readFileSync(HOMEPAGE_FILE_PATH, 'utf-8');
      const parsed = JSON.parse(content);
      if (parsed && Array.isArray(parsed.sections) && parsed.sections.length > 0) {
        return normalizePageData(parsed);
      }
    }
  } catch (err) {
    console.warn('[Homepage Store] Error reading seed config/homepage.json:', err?.message);
  }
  return createDefaultHomePage();
}

function tryWriteLocalHomepageFile(pageData) {
  try {
    fs.writeFileSync(HOMEPAGE_FILE_PATH, JSON.stringify(pageData, null, 2), 'utf-8');
    return true;
  } catch {
    // In serverless production (e.g. Vercel /var/task), filesystem is read-only.
    // Persistence is handled by Firestore `pages/home`, so local file failure is harmless.
    return false;
  }
}

export async function getServerHomepage(mode = 'published') {
  const normalizedMode = mode === 'draft' ? 'draft' : 'published';

  if (isDevMode() || !isFirebaseAdminConfigured() || !adminDB) {
    const devDoc = devAdapter.getDoc('pages', 'home');
    if (devDoc) {
      const target =
        normalizedMode === 'draft'
          ? devDoc.draft || devDoc.published
          : devDoc.published || devDoc.draft;
      if (target && Array.isArray(target.sections) && target.sections.length > 0) {
        return normalizePageData(target);
      }
    }
    return readSeedHomepageFile();
  }

  const now = Date.now();
  let docData =
    memoryCache.doc && now - memoryCache.fetchedAt < MEMORY_CACHE_TTL_MS
      ? memoryCache.doc
      : null;

  if (!docData) {
    try {
      const snap = await adminDB.collection('pages').doc('home').get();
      if (snap.exists) {
        docData = snap.data() || null;
        memoryCache = { doc: docData, fetchedAt: Date.now() };
      }
    } catch (err) {
      console.warn('[Homepage Store] Error reading Firestore pages/home:', err?.message);
    }
  }

  if (docData) {
    const rawPage =
      normalizedMode === 'draft'
        ? docData.draft || docData.published || docData
        : docData.published || docData.draft || docData;
    if (rawPage && Array.isArray(rawPage.sections) && rawPage.sections.length > 0) {
      return normalizePageData(rawPage);
    }
  }

  return readSeedHomepageFile();
}

export async function saveServerHomepage({ action = 'draft', pageData }) {
  if (!pageData || !Array.isArray(pageData.sections)) {
    throw new Error('Datos de portada inválidos (faltan secciones).');
  }

  const isPublish = action === 'publish';
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const safePageData = normalizePageData(pageData);

  const finalPage = {
    ...safePageData,
    status: isPublish ? 'published' : 'draft',
    updatedAt: nowIso,
    updatedAtMs: nowMs,
    ...(isPublish ? { publishedAt: nowIso } : {}),
  };

  if (isDevMode() || !isFirebaseAdminConfigured() || !adminDB) {
    const existing = devAdapter.getDoc('pages', 'home') || {};
    const nextDoc = {
      ...existing,
      id: 'home',
      draft: finalPage,
      ...(isPublish ? { published: finalPage } : {}),
      updatedAt: nowIso,
      updatedAtMs: nowMs,
    };
    devAdapter.setDoc('pages', 'home', nextDoc);
    tryWriteLocalHomepageFile(finalPage);
    return finalPage;
  }

  const docRef = adminDB.collection('pages').doc('home');
  const existingSnap = await docRef.get().catch(() => null);
  const existingData = existingSnap?.exists ? existingSnap.data() || {} : {};

  const nextDoc = {
    id: 'home',
    draft: finalPage,
    published: isPublish
      ? finalPage
      : existingData.published || finalPage,
    updatedAt: nowIso,
    updatedAtMs: nowMs,
  };

  await docRef.set(
    {
      ...nextDoc,
      serverUpdatedAt: Timestamp.now(),
    },
    { merge: true }
  );

  memoryCache = { doc: nextDoc, fetchedAt: Date.now() };
  tryWriteLocalHomepageFile(finalPage);

  return finalPage;
}
