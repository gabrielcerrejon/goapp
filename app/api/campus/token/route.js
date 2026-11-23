import { NextResponse } from 'next/server';
import { verifyAuthToken, AuthError } from '@/lib/utils/auth';
import { isDevMode } from '@/lib/dev/isDevMode';
import { generateAndStoreSyncToken, getSyncTokenMeta, revealExistingSyncToken } from '@/lib/campus/storage';
import { buildCampusCorsHeaders } from '@/lib/campus/http';

export const dynamic = 'force-dynamic';

async function resolveDashboardUid(request, body = {}) {
  const authHeader = request.headers.get('Authorization') || request.headers.get('authorization');
  if (authHeader?.startsWith('Bearer ')) {
    const decoded = await verifyAuthToken(request);
    return decoded.uid;
  }
  if (isDevMode()) {
    return body?.uid || new URL(request.url).searchParams.get('uid') || 'dev-user1-static-id-12345';
  }
  throw new AuthError('Se requiere sesión iniciada para gestionar el token de Campus Sync.', 401);
}

export async function OPTIONS(request) {
  return new NextResponse(null, { status: 204, headers: buildCampusCorsHeaders(request) });
}

export async function GET(request) {
  const corsHeaders = buildCampusCorsHeaders(request);
  try {
    const uid = await resolveDashboardUid(request);
    const url = new URL(request.url);
    const shouldReveal = url.searchParams.get('reveal') === '1';
    if (shouldReveal) {
      const revealed = await revealExistingSyncToken(uid);
      return NextResponse.json(
        { ok: true, ...revealed },
        { headers: { ...corsHeaders, 'Cache-Control': 'no-store, private' } }
      );
    }
    const meta = await getSyncTokenMeta(uid);
    return NextResponse.json({ ok: true, ...meta }, { headers: corsHeaders });
  } catch (err) {
    const status = err instanceof AuthError ? err.status : 500;
    return NextResponse.json({ ok: false, error: err.message }, { status, headers: corsHeaders });
  }
}

export async function POST(request) {
  const corsHeaders = buildCampusCorsHeaders(request);
  try {
    const body = await request.json().catch(() => ({}));
    const uid = await resolveDashboardUid(request, body);
    const result = await generateAndStoreSyncToken(uid);
    const origin = new URL(request.url).origin;
    return NextResponse.json(
      {
        ok: true,
        token: result.token,
        tokenPrefix: result.tokenPrefix,
        updatedAt: result.updatedAt,
        apiBaseUrl: origin,
      },
      { headers: corsHeaders }
    );
  } catch (err) {
    const status = err instanceof AuthError ? err.status : 500;
    return NextResponse.json({ ok: false, error: err.message }, { status, headers: corsHeaders });
  }
}
