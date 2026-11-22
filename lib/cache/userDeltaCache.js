/**
 * @file lib/cache/userDeltaCache.js
 * Motor de Caché Incremental por Deltas y Manifiesto de Revisiones (1 documento por usuario).
 *
 * Objetivo:
 * - Eliminar lecturas masivas repetitivas en Firestore desde el Asistente IA, Campus Sync y Calendario.
 * - Compara internamente la versión en caché contra `users/{uid}/_meta/cacheVersions` (1 sola lectura).
 * - Si no hubo cambios -> 0 lecturas de colecciones.
 * - Si hubo cambios -> ejecuta únicamente una consulta delta (`where('updatedAtMs', '>', watermarkMs)`)
 *   para leer exclusivamente los documentos nuevos o modificados y aplicar bajas (`deleted` tombstones).
 * - Aislamiento estricto por `uid` autenticado (Zero-Trust).
 */

import { FieldValue } from 'firebase-admin/firestore';
import { adminDB, isFirebaseAdminConfigured } from '@/lib/firebase/admin';
import { isDevMode } from '@/lib/dev/isDevMode';

const MAX_CACHED_UIDS = 200;
const MANIFEST_SOFT_TTL_MS = 45 * 1000; // 45s sin tocar Firestore si no hubo mutación local
const CLIENT_DELTA_PROBE_MS = 60 * 1000; // Cada 60s, sonda delta (1 lectura o K cambios) para detectar escrituras directas del Client SDK
const CLIENT_FULL_RECONCILE_MS = 30 * 60 * 1000; // Reconciliación completa acotada máx. 1 vez cada 30 min para borrados directos del Client SDK
const TOKEN_CACHE_TTL_MS = 15 * 60 * 1000; // 15 min para resolución O(1) de token de extensión
const MAX_TOMBSTONES_PER_DOMAIN = 60;

const globalStore = globalThis;
if (!globalStore.__YGT_USER_DELTA_CACHE__) {
  globalStore.__YGT_USER_DELTA_CACHE__ = new Map();
}
if (!globalStore.__YGT_CAMPUS_TOKEN_CACHE__) {
  globalStore.__YGT_CAMPUS_TOKEN_CACHE__ = new Map();
}

/** @type {Map<string, any>} */
const userCacheMap = globalStore.__YGT_USER_DELTA_CACHE__;
/** @type {Map<string, { uid: string | null, cachedAtMs: number }>} */
const tokenCacheMap = globalStore.__YGT_CAMPUS_TOKEN_CACHE__;

const EMPTY_MANIFEST = Object.freeze({
  profileVer: 0,
  facetsVer: 0,
  tasksVer: 0,
  momentsVer: 0,
  campusVer: 0,
  campusSummary: null,
  deleted: {
    facets: [],
    tasks: [],
    moments: [],
    campus: [],
  },
  updatedAtMs: 0,
});

function canUseAdminFirestore() {
  return !isDevMode() && isFirebaseAdminConfigured();
}

function getOrCreateUserBucket(uid) {
  let bucket = userCacheMap.get(uid);
  if (bucket) {
    // Refrescar orden LRU
    userCacheMap.delete(uid);
    userCacheMap.set(uid, bucket);
    return bucket;
  }

  if (userCacheMap.size >= MAX_CACHED_UIDS) {
    const oldestKey = userCacheMap.keys().next().value;
    if (oldestKey) userCacheMap.delete(oldestKey);
  }

  const createDomainState = () => ({
    initialized: false,
    version: -1,
    watermarkMs: 0,
    lastDeltaProbeAtMs: 0,
    lastFullLoadAtMs: 0,
    map: new Map(),
  });

  bucket = {
    uid,
    manifest: null,
    manifestFetchedAtMs: 0,
    domains: {
      facets: createDomainState(),
      tasks: createDomainState(),
      moments: createDomainState(),
      campus: createDomainState(),
    },
    docs: {
      profile: { initialized: false, version: -1, data: null },
      campusSyncStatus: { initialized: false, version: -1, data: null },
      campusSnapshot: { initialized: false, version: -1, data: null },
      campusSettings: { initialized: false, version: -1, data: null },
      campusTokenMeta: { initialized: false, version: -1, data: null },
      calendarConfig: { initialized: false, version: -1, data: null },
    },
    stats: {
      firestoreReads: 0,
      cacheHits: 0,
      deltaSyncs: 0,
    },
  };

  userCacheMap.set(uid, bucket);
  return bucket;
}

function normalizeManifest(raw = {}) {
  const deleted = raw?.deleted && typeof raw.deleted === 'object' ? raw.deleted : {};
  return {
    profileVer: Number(raw?.profileVer) || 0,
    facetsVer: Number(raw?.facetsVer) || 0,
    tasksVer: Number(raw?.tasksVer) || 0,
    momentsVer: Number(raw?.momentsVer) || 0,
    campusVer: Number(raw?.campusVer) || 0,
    campusSummary: raw?.campusSummary && typeof raw.campusSummary === 'object' ? raw.campusSummary : null,
    deleted: {
      facets: Array.isArray(deleted.facets) ? deleted.facets : [],
      tasks: Array.isArray(deleted.tasks) ? deleted.tasks : [],
      moments: Array.isArray(deleted.moments) ? deleted.moments : [],
      campus: Array.isArray(deleted.campus) ? deleted.campus : [],
    },
    updatedAtMs: Number(raw?.updatedAtMs) || 0,
  };
}

/**
 * Pure helper: aplica documentos añadidos/modificados y bajas (tombstones) sobre un Map en caché.
 * Exportado para pruebas unitarias deterministas.
 */
export function applyDeltaToCachedMap(
  currentMap,
  { upsertedDocs = [], deletedTombstones = [], watermarkMs = 0, idKey = 'id' } = {}
) {
  const nextMap = new Map(currentMap);
  let maxWatermarkMs = Number(watermarkMs) || 0;
  let appliedUpserts = 0;
  let appliedDeletes = 0;

  for (const docItem of upsertedDocs) {
    if (!docItem || typeof docItem !== 'object') continue;
    const key = docItem[idKey] || docItem.id || docItem.taskKey;
    if (!key) continue;
    nextMap.set(String(key), docItem);
    appliedUpserts++;
    const ts = Number(docItem.updatedAtMs || docItem.createdAtMs || 0);
    if (ts > maxWatermarkMs) maxWatermarkMs = ts;
  }

  for (const tomb of deletedTombstones) {
    const id = typeof tomb === 'string' ? tomb : tomb?.id;
    const atMs = typeof tomb === 'object' ? Number(tomb?.atMs) || 0 : Date.now();
    if (!id) continue;
    if (atMs === 0 || atMs >= watermarkMs) {
      if (nextMap.delete(String(id))) {
        appliedDeletes++;
      }
      if (atMs > maxWatermarkMs) maxWatermarkMs = atMs;
    }
  }

  return {
    map: nextMap,
    watermarkMs: maxWatermarkMs,
    appliedUpserts,
    appliedDeletes,
  };
}

/**
 * Pure helper: decide si una colección puede servirse desde caché (0 lecturas),
 * vía consulta delta incremental (solo cambios), o carga inicial acotada.
 */
export function decideCacheSyncStrategy({
  initialized = false,
  cachedVersion = -1,
  remoteVersion = 0,
  watermarkMs = 0,
  supportsDeltaQuery = true,
  needsClientDeltaProbe = false,
  needsFullReconcile = false,
}) {
  if (!initialized || needsFullReconcile) {
    return 'initial_load';
  }
  if (cachedVersion === remoteVersion) {
    if (needsClientDeltaProbe && supportsDeltaQuery && watermarkMs > 0) {
      return 'delta_query';
    }
    return 'cache_hit';
  }
  if (supportsDeltaQuery && watermarkMs > 0 && remoteVersion > cachedVersion) {
    return 'delta_query';
  }
  return 'initial_load';
}

function getManifestRef(uid) {
  return adminDB.collection('users').doc(uid).collection('_meta').doc('cacheVersions');
}

/**
 * Lee el manifiesto de versiones del usuario (1 lectura como máximo; 0 dentro del soft TTL).
 */
export async function getUserCacheManifest(uid, { forceRefresh = false, softTtlMs = MANIFEST_SOFT_TTL_MS } = {}) {
  if (!uid) return { ...EMPTY_MANIFEST };
  const bucket = getOrCreateUserBucket(uid);
  const nowMs = Date.now();

  if (
    !forceRefresh &&
    bucket.manifest &&
    nowMs - bucket.manifestFetchedAtMs < softTtlMs
  ) {
    bucket.stats.cacheHits++;
    return bucket.manifest;
  }

  if (!canUseAdminFirestore()) {
    return bucket.manifest || { ...EMPTY_MANIFEST };
  }

  const snap = await getManifestRef(uid).get();
  bucket.stats.firestoreReads += 1;
  const normalized = snap.exists ? normalizeManifest(snap.data()) : { ...EMPTY_MANIFEST };
  bucket.manifest = normalized;
  bucket.manifestFetchedAtMs = nowMs;
  return normalized;
}

/**
 * Sincroniza una subcolección del usuario leyendo SOLO los documentos añadidos/modificados
 * desde la última marca de agua (`updatedAtMs > watermarkMs`), o 0 lecturas si la versión coincide.
 */
export async function syncUserCollectionDelta(
  uid,
  domain,
  {
    collectionName,
    idKey = 'id',
    limitCount = 100,
    deltaField = 'updatedAtMs',
    supportsDeltaQuery = true,
    clientWritable = false,
    manifest = null,
    forceManifestCheck = false,
  }
) {
  if (!uid || !canUseAdminFirestore()) return [];
  const bucket = getOrCreateUserBucket(uid);
  const entry = bucket.domains[domain];
  if (!entry) throw new Error(`Dominio de caché desconocido: ${domain}`);

  const activeManifest =
    manifest || (await getUserCacheManifest(uid, { forceRefresh: forceManifestCheck }));
  const versionKey = `${domain}Ver`;
  const remoteVersion = Number(activeManifest?.[versionKey]) || 0;
  const nowMs = Date.now();

  const needsFullReconcile =
    clientWritable &&
    entry.initialized &&
    entry.lastFullLoadAtMs > 0 &&
    nowMs - entry.lastFullLoadAtMs >= CLIENT_FULL_RECONCILE_MS;

  const needsClientDeltaProbe =
    clientWritable &&
    entry.initialized &&
    !needsFullReconcile &&
    nowMs - (entry.lastDeltaProbeAtMs || 0) >= CLIENT_DELTA_PROBE_MS;

  const strategy = decideCacheSyncStrategy({
    initialized: entry.initialized,
    cachedVersion: entry.version,
    remoteVersion,
    watermarkMs: entry.watermarkMs,
    supportsDeltaQuery,
    needsClientDeltaProbe,
    needsFullReconcile,
  });

  if (strategy === 'cache_hit') {
    bucket.stats.cacheHits++;
    return Array.from(entry.map.values());
  }

  const colRef = adminDB.collection('users').doc(uid).collection(collectionName);
  const readPages = async query => {
    const docs = [];
    let page = query.limit(limitCount);
    for (;;) {
      const snapshot = await page.get();
      bucket.stats.firestoreReads += Math.max(1, snapshot.size);
      docs.push(...snapshot.docs);
      if (!['campus', 'tasks', 'facets'].includes(domain) || snapshot.size < limitCount) return docs;
      page = query.startAfter(snapshot.docs[snapshot.docs.length - 1]).limit(limitCount);
    }
  };

  if (strategy === 'delta_query') {
    try {
      // Consulta incremental: SOLO lee documentos añadidos o modificados desde el último watermark
      const changed = await readPages(colRef.where(deltaField, '>', entry.watermarkMs));
      bucket.stats.deltaSyncs += 1;

      const deltaDocs = changed.map((d) => ({ [idKey]: d.id, id: d.id, ...d.data() }));
      const tombstones = activeManifest?.deleted?.[domain] || [];

      const merged = applyDeltaToCachedMap(entry.map, {
        upsertedDocs: deltaDocs,
        deletedTombstones: tombstones,
        watermarkMs: entry.watermarkMs,
        idKey,
      });

      entry.map = merged.map;
      entry.version = remoteVersion;
      entry.watermarkMs = Math.max(merged.watermarkMs, activeManifest.updatedAtMs || entry.watermarkMs);
      entry.lastDeltaProbeAtMs = nowMs;
      entry.initialized = true;
      return Array.from(entry.map.values());
    } catch (deltaErr) {
      // Fallback seguro a carga inicial acotada si hubiera cualquier problema con el campo delta
      console.warn(`[userDeltaCache] Delta query fallback (${domain}):`, deltaErr?.message);
    }
  }

  // Carga inicial acotada (1 sola vez por instancia fría o reconciliación periódica)
  const documents = await readPages(colRef);

  const nextMap = new Map();
  let maxTs = activeManifest.updatedAtMs || 0;
  for (const d of documents) {
    const item = { [idKey]: d.id, id: d.id, ...d.data() };
    nextMap.set(d.id, item);
    const ts = Number(item[deltaField] || item.updatedAtMs || item.createdAtMs || 0);
    if (ts > maxTs) maxTs = ts;
  }

  entry.map = nextMap;
  entry.version = remoteVersion;
  entry.watermarkMs = Math.max(maxTs, nowMs);
  entry.lastDeltaProbeAtMs = nowMs;
  entry.lastFullLoadAtMs = nowMs;
  entry.initialized = true;
  return Array.from(entry.map.values());
}

/**
 * Lee un documento individual del usuario gateado por la versión de su dominio.
 * 0 lecturas si la versión del dominio no cambió.
 */
export async function syncUserSingleDocCached(
  uid,
  docSlotKey,
  domain,
  fetchFn,
  { manifest = null, forceManifestCheck = false } = {}
) {
  if (!uid || !canUseAdminFirestore()) return null;
  const bucket = getOrCreateUserBucket(uid);
  const slot = bucket.docs[docSlotKey];
  if (!slot) throw new Error(`Slot de caché desconocido: ${docSlotKey}`);

  const activeManifest =
    manifest || (await getUserCacheManifest(uid, { forceRefresh: forceManifestCheck }));
  const remoteVersion = Number(activeManifest?.[`${domain}Ver`]) || 0;

  if (slot.initialized && slot.version === remoteVersion) {
    bucket.stats.cacheHits++;
    return slot.data;
  }

  const freshData = await fetchFn();
  bucket.stats.firestoreReads += 1;
  slot.data = freshData;
  slot.version = remoteVersion;
  slot.initialized = true;
  return freshData;
}

/**
 * Registra una mutación de dominio:
 * 1) Actualiza la caché L1 en memoria inmediatamente (0 lecturas posteriores en esta instancia).
 * 2) Incrementa el contador `versions.<domain>Ver` y guarda tombstones de borrados en
 *    `users/{uid}/_meta/cacheVersions` para que otras instancias serverless solo lean deltas.
 */
export async function recordUserDomainMutation(
  uid,
  domain,
  {
    upsertedDocs = [],
    deletedIds = [],
    idKey = 'id',
    docPatches = null,
    campusSummary = undefined,
    persistManifest = true,
  } = {}
) {
  if (!uid) return;
  const nowMs = Date.now();
  const bucket = getOrCreateUserBucket(uid);
  const versionKey = `${domain}Ver`;

  // 1. Actualizar manifiesto local en memoria
  const currentManifest = bucket.manifest ? { ...bucket.manifest } : normalizeManifest({});
  const nextVersion = (Number(currentManifest[versionKey]) || 0) + 1;
  currentManifest[versionKey] = nextVersion;
  currentManifest.updatedAtMs = nowMs;
  if (campusSummary !== undefined) {
    currentManifest.campusSummary = campusSummary;
  }

  const prevDeleted = Array.isArray(currentManifest.deleted?.[domain])
    ? currentManifest.deleted[domain]
    : [];
  const addedTombstones = deletedIds.filter(Boolean).map((id) => ({ id: String(id), atMs: nowMs }));
  const nextDeleted = [...prevDeleted, ...addedTombstones].slice(-MAX_TOMBSTONES_PER_DOMAIN);
  currentManifest.deleted = {
    ...(currentManifest.deleted || {}),
    [domain]: nextDeleted,
  };

  bucket.manifest = currentManifest;
  bucket.manifestFetchedAtMs = nowMs;

  // 2. Actualizar colección L1 si ya estaba inicializada (o si no, invalidar para futura carga)
  const domainEntry = bucket.domains[domain];
  if (domainEntry && domainEntry.initialized) {
    const stampedUpserts = upsertedDocs.map((d) => ({
      ...d,
      updatedAtMs: Number(d?.updatedAtMs) || nowMs,
    }));
    const merged = applyDeltaToCachedMap(domainEntry.map, {
      upsertedDocs: stampedUpserts,
      deletedTombstones: addedTombstones,
      watermarkMs: domainEntry.watermarkMs,
      idKey,
    });
    domainEntry.map = merged.map;
    domainEntry.version = nextVersion;
    domainEntry.watermarkMs = Math.max(merged.watermarkMs, nowMs);
  }

  // 3. Actualizar slots de documentos individuales si se facilitaron
  if (docPatches && typeof docPatches === 'object') {
    for (const [slotKey, value] of Object.entries(docPatches)) {
      if (bucket.docs[slotKey]) {
        bucket.docs[slotKey] = {
          initialized: true,
          version: nextVersion,
          data: value,
        };
      }
    }
  } else if (domain === 'profile' && bucket.docs.profile) {
    bucket.docs.profile.version = -1;
  } else if (domain === 'campus') {
    // Si no se pasaron docPatches explícitos, forzar relectura puntual solo de los metadatos campus
    for (const key of ['campusSyncStatus', 'campusSnapshot', 'campusSettings', 'campusTokenMeta']) {
      if (bucket.docs[key]) bucket.docs[key].version = -1;
    }
  }

  // 4. Persistir el bump de versión en `users/{uid}/_meta/cacheVersions` (1 escritura mínima)
  if (persistManifest && canUseAdminFirestore()) {
    try {
      const payload = {
        [versionKey]: FieldValue.increment(1),
        updatedAtMs: nowMs,
      };
      if (campusSummary !== undefined) {
        payload.campusSummary = campusSummary;
      }
      if (addedTombstones.length > 0) {
        payload[`deleted.${domain}`] = nextDeleted;
      }
      await getManifestRef(uid).set(payload, { merge: true });
    } catch (err) {
      console.warn('[userDeltaCache] Manifest bump warning:', err?.message);
    }
  }
}

/**
 * Invalida selectivamente la caché en memoria para un usuario (útil en tests o rotación).
 */
export function invalidateUserDeltaCache(uid) {
  if (!uid) {
    userCacheMap.clear();
    return;
  }
  userCacheMap.delete(uid);
}

/**
 * Resolución cacheada O(1) de token de extensión -> UID (15 min TTL, 0 lecturas repetidas).
 */
export async function resolveCachedSyncTokenUid(tokenHash, loaderFn) {
  if (!tokenHash) return null;
  const cached = tokenCacheMap.get(tokenHash);
  const nowMs = Date.now();
  if (cached && nowMs - cached.cachedAtMs < TOKEN_CACHE_TTL_MS) {
    return cached.uid;
  }

  const uid = await loaderFn();
  if (tokenCacheMap.size >= 500) {
    const oldest = tokenCacheMap.keys().next().value;
    if (oldest) tokenCacheMap.delete(oldest);
  }
  tokenCacheMap.set(tokenHash, { uid: uid || null, cachedAtMs: nowMs });
  return uid || null;
}

export function invalidateCachedSyncToken(tokenHash) {
  if (!tokenHash) return;
  tokenCacheMap.delete(tokenHash);
}

/**
 * Helper de diagnóstico para pruebas y auditoría de lecturas.
 */
export function getUserDeltaCacheStats(uid) {
  const bucket = userCacheMap.get(uid);
  return bucket ? { ...bucket.stats } : { firestoreReads: 0, cacheHits: 0, deltaSyncs: 0 };
}
