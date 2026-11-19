import { NextResponse } from 'next/server';
import { unstable_cache } from 'next/cache';
import { adminDB } from '@/lib/firebase/admin';
import { CACHE_TAGS } from '@/lib/cache/serverCache';
import { DEFAULT_ABOUT_PAGE } from '@/services/about';

export const dynamic = 'force-dynamic';

async function fetchAboutByMode(mode = 'published') {
  if (!adminDB) {
    return DEFAULT_ABOUT_PAGE;
  }

  const colRef = adminDB.collection('pages');
  let data = null;

  if (mode === 'published' && typeof colRef.where === 'function' && typeof colRef.select === 'function') {
    try {
      const qSnap = await colRef
        .where('__name__', '==', 'about')
        .select('published', 'updatedAt')
        .limit(1)
        .get();
      if (!qSnap.empty) {
        data = qSnap.docs[0].data();
      }
    } catch {
      data = null;
    }
  }

  if (!data) {
    try {
      const doc = await colRef.doc('about').get();
      if (doc.exists) {
        data = doc.data();
      }
    } catch {
      data = null;
    }
  }

  if (!data) {
    return DEFAULT_ABOUT_PAGE;
  }

  const page = mode === 'draft'
    ? (data.draft || data.published || data)
    : (data.published || data.draft || data);

  if (page && Array.isArray(page.sections) && page.sections.length > 0) {
    return page;
  }

  return DEFAULT_ABOUT_PAGE;
}

const getCachedPublishedAbout = unstable_cache(
  async () => fetchAboutByMode('published'),
  ['public-about-published-v1'],
  {
    tags: [CACHE_TAGS.PAGES, 'about'],
    revalidate: 86400,
  }
);

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const mode = searchParams.get('mode') === 'draft' ? 'draft' : 'published';

    let page;
    if (mode === 'draft') {
      page = await fetchAboutByMode('draft');
    } else {
      try {
        page = await getCachedPublishedAbout();
      } catch {
        page = await fetchAboutByMode('published');
      }
    }

    return NextResponse.json(
      { success: true, page: page || DEFAULT_ABOUT_PAGE, data: page || DEFAULT_ABOUT_PAGE },
      {
        headers: {
          'Cache-Control':
            mode === 'draft'
              ? 'private, no-store'
              : 'public, max-age=0, s-maxage=0, must-revalidate',
        },
      }
    );
  } catch (error) {
    console.warn('[GET /api/about] Fallback a página por defecto:', error?.message);
    return NextResponse.json({
      success: true,
      page: DEFAULT_ABOUT_PAGE,
      data: DEFAULT_ABOUT_PAGE,
    });
  }
}
