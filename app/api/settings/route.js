import { NextResponse } from 'next/server';
import { unstable_cache, revalidateTag } from 'next/cache';
import { adminDB } from '@/lib/firebase/admin';
import defaultStoreConfig, { sanitizeLegacyFiscalData, isLegacyFiscalValue } from '@/config/store.config';
import { CACHE_TAGS, invalidateCacheTags } from '@/lib/cache/serverCache';

export const dynamic = 'force-dynamic';

function invalidateSettingsCache() {
  try {
    revalidateTag(CACHE_TAGS.STORE_CONFIG);
  } catch {}
  invalidateCacheTags([CACHE_TAGS.STORE_CONFIG]);
}

async function fetchStoreConfigFromFirestore() {
  let hasAdmin = false;
  try {
    hasAdmin = Boolean(adminDB);
  } catch {
    hasAdmin = false;
  }

  if (!hasAdmin) {
    return defaultStoreConfig;
  }

  try {
    const docRef = adminDB.collection('settings').doc('store_config');
    const timeoutPromise = new Promise((resolve) => setTimeout(() => resolve(null), 2500));
    const snap = await Promise.race([docRef.get(), timeoutPromise]);
    if (!snap) {
      return defaultStoreConfig;
    }

    let fullConfig = defaultStoreConfig;
    if (snap.exists) {
    const rawData = snap.data() || {};
    fullConfig = sanitizeLegacyFiscalData({ ...defaultStoreConfig, ...rawData });
    if (
      isLegacyFiscalValue(rawData.legalName) ||
      isLegacyFiscalValue(rawData.cif) ||
      isLegacyFiscalValue(rawData.fiscalAddress) ||
      isLegacyFiscalValue(rawData.registryData) ||
      isLegacyFiscalValue(rawData.returnAddress) ||
      !rawData.returnAddress
    ) {
      docRef
        .set(
          {
            legalName: fullConfig.legalName,
            cif: fullConfig.cif,
            fiscalAddress: fullConfig.fiscalAddress,
            registryData: fullConfig.registryData,
            returnAddress: fullConfig.returnAddress,
          },
          { merge: true }
        )
        .catch(() => {});
    }
  }

    return fullConfig;
  } catch {
    return defaultStoreConfig;
  }
}

const getCachedStoreConfig = unstable_cache(
  async () => fetchStoreConfigFromFirestore(),
  ['public-store-config-v3'],
  {
    tags: [CACHE_TAGS.STORE_CONFIG, 'returns_policy'],
    revalidate: 86400,
  }
);

export async function GET(request) {
  let isLegalScope = false;
  try {
    if (request && typeof request.url === 'string') {
      const url = new URL(request.url);
      isLegalScope = url.searchParams.get('scope') === 'legal';
    } else if (request?.nextUrl?.searchParams) {
      isLegalScope = request.nextUrl.searchParams.get('scope') === 'legal';
    }
  } catch {}

  const sanitizeForPublic = (cfg) => {
    if (isLegalScope) return cfg;
    const clean = { ...cfg };
    delete clean.cif;
    delete clean.fiscalAddress;
    delete clean.returnAddress;
    if (clean.returnsPolicy && typeof clean.returnsPolicy === 'object') {
      clean.returnsPolicy = { ...clean.returnsPolicy };
      delete clean.returnsPolicy.returnAddress;
    }
    return clean;
  };

  try {
    let fullConfig;
    try {
      fullConfig = await getCachedStoreConfig();
    } catch {
      fullConfig = await fetchStoreConfigFromFirestore();
    }

    return NextResponse.json(
      { config: sanitizeForPublic(fullConfig) },
      {
        headers: {
          'Cache-Control': 'public, max-age=0, s-maxage=30, stale-while-revalidate=120',
        },
      }
    );
  } catch {
    return NextResponse.json({ config: sanitizeForPublic(defaultStoreConfig) });
  }
}
