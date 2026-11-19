import { NextResponse } from 'next/server';
import { AuthError } from '@/lib/utils/auth';
import { getCampusSyncSettings, saveCampusSyncSettings } from '@/lib/campus/storage';
import { buildCampusCorsHeaders, authenticateCampusRequest } from '@/lib/campus/http';

export const dynamic = 'force-dynamic';

export async function OPTIONS(request) {
  return new NextResponse(null, { status: 204, headers: buildCampusCorsHeaders(request) });
}

export async function GET(request) {
  const corsHeaders = buildCampusCorsHeaders(request);
  try {
    const { uid } = await authenticateCampusRequest(request);
    const settings = await getCampusSyncSettings(uid);
    return NextResponse.json({ ok: true, settings }, { headers: corsHeaders });
  } catch (err) {
    const status = err instanceof AuthError ? err.status : 500;
    return NextResponse.json({ ok: false, error: err.message }, { status, headers: corsHeaders });
  }
}

export async function POST(request) {
  const corsHeaders = buildCampusCorsHeaders(request);
  try {
    const body = await request.json().catch(() => ({}));
    const { uid } = await authenticateCampusRequest(request, body);
    const settings = await saveCampusSyncSettings(uid, {
      autoAddToGoogleCalendar: body.autoAddToGoogleCalendar,
      preferredUniversityId: body.preferredUniversityId,
    });
    return NextResponse.json({ ok: true, settings }, { headers: corsHeaders });
  } catch (err) {
    const status = err instanceof AuthError ? err.status : 500;
    return NextResponse.json({ ok: false, error: err.message }, { status, headers: corsHeaders });
  }
}
