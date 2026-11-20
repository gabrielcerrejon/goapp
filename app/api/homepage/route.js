import { NextResponse } from 'next/server';
import { createDefaultHomePage } from '@/lib/builder/schema';
import { getServerHomepage } from '@/lib/homepage/store';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const mode = request?.nextUrl?.searchParams?.get('mode') || 'published';
    const page = await getServerHomepage(mode);
    return NextResponse.json(
      { page },
      {
        headers: {
          'Cache-Control': 'no-store, max-age=0, s-maxage=0, must-revalidate',
        },
      }
    );
  } catch (error) {
    console.warn('[GET /api/homepage] Fallback to default homepage:', error?.message);
    return NextResponse.json(
      { page: createDefaultHomePage() },
      {
        headers: {
          'Cache-Control': 'no-store, max-age=0, must-revalidate',
        },
      }
    );
  }
}
