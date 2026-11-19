#!/usr/bin/env node
/**
 * @file scripts/clean-firestore-base64.js
 * Script de migración y saneamiento de imágenes Base64 (`data:image/...`) en Cloud Firestore.
 *
 * Recorre las colecciones y documentos críticos de la tienda:
 * - `products`
 * - `pages` (incluyendo `pages/home`, `pages/about`, `pages/catalog`, tanto `draft` como `published`)
 * - `brands`
 * - `categories`
 * - `settings` (incluyendo `settings/store_config` y `settings/catalog_config`)
 * - `orders` (sanea `items[].images` y migra o reemplaza miniaturas Base64)
 *
 * Detecta cualquier string en formato `data:image/...;base64,...`, sube los bytes reales
 * a Firebase Storage (deduplicando por hash SHA-256 para no subir dos veces la misma foto
 * entre `draft` y `published`), y reemplaza el Base64 por la URL pública limpia sin perder
 * ninguna imagen de la tienda.
 *
 * Uso:
 *   node scripts/clean-firestore-base64.js            # Ejecución real
 *   node scripts/clean-firestore-base64.js --dry-run  # Simulación sin modificar Firestore
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

function loadEnvFiles() {
  const envFiles = ['.env.local', '.env'];
  for (const fileName of envFiles) {
    const fullPath = path.resolve(process.cwd(), fileName);
    if (!fs.existsSync(fullPath)) continue;
    const content = fs.readFileSync(fullPath, 'utf8');
    for (const rawLine of content.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const eqIdx = line.indexOf('=');
      if (eqIdx === -1) continue;
      const key = line.slice(0, eqIdx).trim();
      let val = line.slice(eqIdx + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      if (!process.env[key]) {
        process.env[key] = val;
      }
    }
  }
}

/**
 * Parsea un Data URL de imagen (`data:image/webp;base64,...`) y devuelve su Buffer, MIME y extensión.
 * @param {string} str
 * @returns {{ buffer: Buffer, mimeType: string, ext: string, originalBytes: number } | null}
 */
function parseDataImageUrl(str) {
  if (typeof str !== 'string' || !str.startsWith('data:image/')) {
    return null;
  }
  const match = str.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,([\s\S]+)$/);
  if (!match) return null;

  const mimeType = match[1].toLowerCase();
  const base64Payload = match[2].trim();
  const buffer = Buffer.from(base64Payload, 'base64');
  if (!buffer || buffer.length === 0) return null;

  const ext =
    mimeType === 'image/webp'
      ? 'webp'
      : mimeType === 'image/png'
      ? 'png'
      : mimeType === 'image/gif'
      ? 'gif'
      : mimeType === 'image/svg+xml'
      ? 'svg'
      : mimeType === 'image/avif'
      ? 'avif'
      : 'jpg';

  return {
    buffer,
    mimeType,
    ext,
    originalBytes: Buffer.byteLength(str, 'utf8'),
  };
}

/**
 * Recorre recursivamente un objeto o array de Firestore y reemplaza cualquier string
 * `data:image/...;base64,...` invocando `uploadFn(parsed, fieldPath)`.
 */
async function deepReplaceBase64Strings(node, uploadFn, currentPath = '') {
  if (typeof node === 'string') {
    const parsed = parseDataImageUrl(node);
    if (parsed) {
      const cleanUrl = await uploadFn(parsed, currentPath);
      return { value: cleanUrl, replacedCount: 1, savedBytes: parsed.originalBytes - Buffer.byteLength(cleanUrl, 'utf8') };
    }
    return { value: node, replacedCount: 0, savedBytes: 0 };
  }

  if (Array.isArray(node)) {
    let totalReplaced = 0;
    let totalSaved = 0;
    const nextArr = [];
    for (let i = 0; i < node.length; i++) {
      const res = await deepReplaceBase64Strings(
        node[i],
        uploadFn,
        `${currentPath}[${i}]`
      );
      nextArr.push(res.value);
      totalReplaced += res.replacedCount;
      totalSaved += res.savedBytes;
    }
    return { value: nextArr, replacedCount: totalReplaced, savedBytes: totalSaved };
  }

  // Preservar Timestamps, GeoPoints, DocumentReferences u objetos especiales de Firestore
  if (
    !node ||
    typeof node !== 'object' ||
    node instanceof Date ||
    Buffer.isBuffer(node) ||
    typeof node.toDate === 'function' ||
    typeof node.toMillis === 'function' ||
    (node._seconds !== undefined && node._nanoseconds !== undefined && Object.keys(node).length === 2)
  ) {
    return { value: node, replacedCount: 0, savedBytes: 0 };
  }

  let totalReplaced = 0;
  let totalSaved = 0;
  const nextObj = {};
  for (const [key, val] of Object.entries(node)) {
    const fieldPath = currentPath ? `${currentPath}.${key}` : key;
    const res = await deepReplaceBase64Strings(val, uploadFn, fieldPath);
    nextObj[key] = res.value;
    totalReplaced += res.replacedCount;
    totalSaved += res.savedBytes;
  }

  return { value: nextObj, replacedCount: totalReplaced, savedBytes: totalSaved };
}

function resolveBucketCandidates(projectId) {
  return Array.from(
    new Set(
      [
        process.env.FIREBASE_STORAGE_BUCKET,
        process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
        projectId ? `${projectId}.firebasestorage.app` : null,
        projectId ? `${projectId}.appspot.com` : null,
        projectId ? `${projectId}-storage` : null,
      ]
        .filter(Boolean)
        .map((b) => String(b).replace(/^gs:\/\//, '').trim())
        .filter(Boolean)
    )
  );
}

async function ensureStorageBucket(adminStorage, bucketCandidates, logger = console) {
  if (!adminStorage || bucketCandidates.length === 0) return bucketCandidates;
  try {
    const firstBucket = adminStorage.bucket(bucketCandidates[0]);
    if (firstBucket.storage && typeof firstBucket.storage.getBuckets === 'function') {
      const [existingBuckets] = await firstBucket.storage.getBuckets();
      if (Array.isArray(existingBuckets) && existingBuckets.length > 0) {
        const existingNames = existingBuckets.map((b) => b.name).filter(Boolean);
        logger.log(`[Storage] Buckets detectados en Google Cloud: ${existingNames.join(', ')}`);
        return Array.from(new Set([...existingNames, ...bucketCandidates]));
      }
    }
  } catch (listErr) {
    // Si la cuenta de servicio no tiene storage.buckets.list, probamos existencia individual o creación
  }

  // Comprobar si alguno de los candidatos existe
  for (const candidate of bucketCandidates) {
    try {
      const b = adminStorage.bucket(candidate);
      const [exists] = await b.exists();
      if (exists) {
        return [candidate, ...bucketCandidates.filter((c) => c !== candidate)];
      }
    } catch {}
  }

  // Intentar provisionar el bucket automáticamente en Europa (EUROPE-SOUTHWEST1 Madrid / EUROPE-WEST1) si estamos en plan Blaze
  const creatableCandidates = bucketCandidates.filter((c) => !c.includes('.'));
  for (const candidate of [...creatableCandidates, ...bucketCandidates.filter((c) => c.includes('.'))]) {
    try {
      const b = adminStorage.bucket(candidate);
      if (typeof b.create === 'function') {
        await b.create({ location: 'EUROPE-SOUTHWEST1', standard: true });
        logger.log(`[Storage] Bucket '${candidate}' creado automáticamente en EUROPE-SOUTHWEST1 (Madrid).`);
        try {
          await b.makePublic();
        } catch {}
        try {
          if (b.iam && typeof b.iam.getPolicy === 'function') {
            const [policy] = await b.iam.getPolicy({ requestedPolicyVersion: 3 });
            policy.bindings = policy.bindings || [];
            if (!policy.bindings.some((bind) => bind.role === 'roles/storage.objectViewer' && bind.members?.includes('allUsers'))) {
              policy.bindings.push({
                role: 'roles/storage.objectViewer',
                members: ['allUsers'],
              });
              await b.iam.setPolicy(policy);
            }
          }
        } catch {}
        return [candidate];
      }
    } catch (createErr) {
      logger.warn(`[Storage] Aviso al intentar auto-crear bucket '${candidate}': ${createErr.message}`);
    }
  }

  return bucketCandidates;
}

async function createStorageUploader(adminStorage, bucketCandidates, options = {}) {
  const { dryRun = false } = options;
  const uploadedByHash = new Map();
  const resolvedCandidates = dryRun
    ? bucketCandidates
    : await ensureStorageBucket(adminStorage, bucketCandidates);

  return async function uploadParsedBase64(parsed, contextInfo = {}) {
    const hash = crypto.createHash('sha256').update(parsed.buffer).digest('hex').slice(0, 16);
    if (uploadedByHash.has(hash)) {
      return uploadedByHash.get(hash);
    }

    const folder = (contextInfo.folder || 'migrated').replace(/[^a-zA-Z0-9_-]/g, '') || 'migrated';
    const docIdSafe = String(contextInfo.docId || 'doc')
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 32) || 'doc';
    const filename = `${folder}/${docIdSafe}-${hash}.${parsed.ext}`;

    if (dryRun) {
      const simulatedUrl = `https://firebasestorage.googleapis.com/v0/b/${bucketCandidates[0] || 'bucket'}/o/${encodeURIComponent(filename)}?alt=media`;
      uploadedByHash.set(hash, simulatedUrl);
      return simulatedUrl;
    }

    let lastErr = null;
    for (const candidateName of resolvedCandidates) {
      try {
        const bucket = adminStorage.bucket(candidateName);
        const fileRef = bucket.file(filename);
        const downloadToken = crypto.randomUUID();

        await fileRef.save(parsed.buffer, {
          resumable: false,
          metadata: {
            contentType: parsed.mimeType,
            cacheControl: 'public, max-age=31536000, immutable',
            metadata: {
              firebaseStorageDownloadTokens: downloadToken,
            },
          },
        });

        let isLegacyPublic = false;
        try {
          await fileRef.makePublic();
          isLegacyPublic = true;
        } catch {
          isLegacyPublic = false;
        }

        const publicUrl = isLegacyPublic
          ? `https://storage.googleapis.com/${bucket.name}/${filename}`
          : `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodeURIComponent(filename)}?alt=media&token=${downloadToken}`;

        uploadedByHash.set(hash, publicUrl);
        return publicUrl;
      } catch (err) {
        lastErr = err;
      }
    }

    throw new Error(
      `No se pudo subir ${filename} a Firebase Storage: ${lastErr?.message || 'Sin bucket accesible'}`
    );
  };
}

/**
 * Ejecuta la limpieza y migración de imágenes Base64 en Firestore.
 */
async function cleanFirestoreBase64({
  db,
  storage,
  bucketCandidates = [],
  dryRun = false,
  logger = console,
}) {
  const uploadParsed = await createStorageUploader(storage, bucketCandidates, { dryRun });

  const targets = [
    { collection: 'products', folder: 'products' },
    { collection: 'pages', folder: 'backgrounds' },
    { collection: 'brands', folder: 'brands' },
    { collection: 'categories', folder: 'categories' },
    { collection: 'settings', folder: 'settings' },
    { collection: 'orders', folder: 'orders' },
  ];

  const summary = {
    scannedDocs: 0,
    updatedDocs: 0,
    migratedImages: 0,
    savedBytes: 0,
    details: [],
  };

  for (const target of targets) {
    const snap = await db.collection(target.collection).get();
    for (const docSnap of snap.docs) {
      summary.scannedDocs += 1;
      const rawData = docSnap.data();
      let workingData = rawData;
      let orderExtraSavedBytes = 0;

      // En pedidos (`orders`), además de migrar Base64, eliminar arrays pesados `items[].images` heredados
      if (target.collection === 'orders' && Array.isArray(rawData.items)) {
        let modifiedOrderItems = false;
        const cleanedItems = rawData.items.map((item) => {
          if (!item || typeof item !== 'object') return item;
          if (Array.isArray(item.images) || typeof item.description === 'string') {
            modifiedOrderItems = true;
            const beforeLen = Buffer.byteLength(JSON.stringify(item), 'utf8');
            const { images, description, ...rest } = item;
            const primaryImage =
              typeof rest.image === 'string' && rest.image
                ? rest.image
                : Array.isArray(images) && typeof images[0] === 'string'
                ? images[0]
                : '';
            const nextItem = { ...rest, image: primaryImage };
            const afterLen = Buffer.byteLength(JSON.stringify(nextItem), 'utf8');
            orderExtraSavedBytes += Math.max(0, beforeLen - afterLen);
            return nextItem;
          }
          return item;
        });
        if (modifiedOrderItems) {
          workingData = { ...rawData, items: cleanedItems };
        }
      }

      const { value: cleanedData, replacedCount, savedBytes } = await deepReplaceBase64Strings(
        workingData,
        (parsed, fieldPath) =>
          uploadParsed(parsed, {
            folder: target.folder,
            collection: target.collection,
            docId: docSnap.id,
            fieldPath,
          })
      );

      const totalDocSavedBytes = savedBytes + orderExtraSavedBytes;
      if (replacedCount > 0 || orderExtraSavedBytes > 0) {
        if (!dryRun) {
          await docSnap.ref.set(cleanedData, { merge: false });
        }
        summary.updatedDocs += 1;
        summary.migratedImages += replacedCount;
        summary.savedBytes += totalDocSavedBytes;
        const kbSaved = (totalDocSavedBytes / 1024).toFixed(1);
        logger.log(
          `${dryRun ? '[DRY-RUN]' : '[MIGRADO]'} ${target.collection}/${docSnap.id} -> ${replacedCount} imagen(es) Base64 migradas a Storage (${kbSaved} KiB liberados)`
        );
        summary.details.push({
          path: `${target.collection}/${docSnap.id}`,
          replacedCount,
          savedBytes: totalDocSavedBytes,
        });
      }
    }
  }

  return summary;
}

async function main() {
  loadEnvFiles();
  const dryRun = process.argv.includes('--dry-run');
  const verifyOnly = process.argv.includes('--verify');

  const admin = require('firebase-admin');
  const projectId =
    process.env.FIREBASE_PROJECT_ID || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY
    ? process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n')
    : undefined;

  if (!projectId || !clientEmail || !privateKey) {
    console.error(
      'Error: Faltan credenciales de Firebase Admin (FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY) en .env.local o .env.'
    );
    process.exit(1);
  }

  const bucketCandidates = resolveBucketCandidates(projectId);
  if (!admin.apps || admin.apps.length === 0) {
    admin.initializeApp({
      credential: admin.credential.cert({
        projectId,
        clientEmail,
        privateKey,
      }),
      storageBucket: bucketCandidates[0],
    });
  }

  const db = admin.firestore();
  const storage = admin.storage();

  if (verifyOnly) {
    const doc = await db.collection('brands').doc('adidas').get();
    const url = doc.data()?.logoCarrusel || doc.data()?.heroImage;
    console.log('Sample URL in Firestore:', url);
    if (url) {
      const res = await fetch(url);
      console.log('HTTP Status:', res.status, 'Content-Type:', res.headers.get('content-type'));
    }
    return;
  }

  console.log(
    `\nIniciando auditoría y limpieza de imágenes Base64 en Firestore (${dryRun ? 'MODO SIMULACIÓN --dry-run' : 'EJECUCIÓN REAL'})...`
  );

  const summary = await cleanFirestoreBase64({
    db,
    storage,
    bucketCandidates,
    dryRun,
  });

  console.log('\n============================================================');
  console.log(`Documentos escaneados : ${summary.scannedDocs}`);
  console.log(`Documentos saneados   : ${summary.updatedDocs}`);
  console.log(`Imágenes migradas     : ${summary.migratedImages}`);
  console.log(`Peso liberado en BD   : ${(summary.savedBytes / 1024).toFixed(2)} KiB (${(summary.savedBytes / (1024 * 1024)).toFixed(2)} MiB)`);
  console.log('============================================================\n');
}

if (require.main === module) {
  main().catch((err) => {
    console.error('Error ejecutando clean-firestore-base64:', err);
    process.exit(1);
  });
}

module.exports = {
  parseDataImageUrl,
  deepReplaceBase64Strings,
  cleanFirestoreBase64,
};
