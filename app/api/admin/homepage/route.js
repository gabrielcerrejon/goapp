import { NextResponse } from 'next/server';
import { verifyAdmin, AuthError } from '@/lib/utils/auth';
import { isFirebaseAdminConfigured } from '@/lib/firebase/admin';
import { isDevMode } from '@/lib/dev/isDevMode';
import { getServerHomepage, saveServerHomepage } from '@/lib/homepage/store';
import { revalidatePath } from 'next/cache';

export const dynamic = 'force-dynamic';

const PRIVATE_NO_STORE = {
  'Cache-Control': 'no-store, private',
};

export async function GET(request) {
  try {
    if (!isDevMode() && isFirebaseAdminConfigured()) {
      await verifyAdmin(request);
    }

    const mode = request.nextUrl?.searchParams?.get('mode') || 'draft';
    const page = await getServerHomepage(mode);
    return NextResponse.json({ page }, { headers: PRIVATE_NO_STORE });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status || 403, headers: PRIVATE_NO_STORE }
      );
    }
    return NextResponse.json(
      { error: error.message || 'Error al cargar la portada' },
      { status: 500, headers: PRIVATE_NO_STORE }
    );
  }
}

export async function PUT(request) {
  try {
    if (!isDevMode() && isFirebaseAdminConfigured()) {
      await verifyAdmin(request);
    }

    const body = await request.json().catch(() => ({}));
    const { action = 'draft', pageData } = body;

    if (!pageData) {
      return NextResponse.json(
        { error: 'Faltan los datos de la página (pageData).' },
        { status: 400, headers: PRIVATE_NO_STORE }
      );
    }

    const finalPage = await saveServerHomepage({ action, pageData });

    try {
      revalidatePath('/', 'layout');
      revalidatePath('/api/homepage');
    } catch {}

    return NextResponse.json(
      { success: true, page: finalPage },
      { headers: PRIVATE_NO_STORE }
    );
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status || 403, headers: PRIVATE_NO_STORE }
      );
    }
    console.error('[Admin Homepage PUT] Error saving homepage:', error);
    return NextResponse.json(
      { error: error.message || 'No se pudo guardar la portada en la base de datos.' },
      { status: 500, headers: PRIVATE_NO_STORE }
    );
  }
}
