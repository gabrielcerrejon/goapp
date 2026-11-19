import { NextResponse } from 'next/server';
import { checkRateLimit } from '@/lib/security/rateLimit';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const rateLimit = checkRateLimit(request, {
      prefix: 'address:details',
      maxRequests: 30,
      windowMs: 60 * 1000
    });
    if (rateLimit.isBlocked) return rateLimit.response;

    const { searchParams } = new URL(request.url);
    const rawPlaceId = searchParams.get('placeId') || '';
    const placeId = rawPlaceId.replace(/[^a-zA-Z0-9_\-]/g, '').trim().slice(0, 100);

    if (!placeId) {
      return NextResponse.json({ error: 'Falta identificador placeId válido' }, { status: 400 });
    }


    const googleKey = process.env.GOOGLE_MAPS_API_KEY || process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
    if (!googleKey) {
      return NextResponse.json({ error: 'Google key not configured' }, { status: 501 });
    }

    const url = `https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}?languageCode=es`;
    const res = await fetch(url, {
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': googleKey,
        'X-Goog-FieldMask': 'id,displayName,formattedAddress,addressComponents',
        'X-Goog-Maps-Solution-ID': 'gmp_git_agentskills_v1',
      },
    });

    if (!res.ok) {
      return NextResponse.json({ error: 'Failed to fetch place details' }, { status: res.status });
    }

    const data = await res.json();
    const comps = data.addressComponents || [];

    const getComp = (type) => comps.find(c => c.types?.includes(type))?.longText || '';

    const streetNumber = getComp('street_number');
    const route = getComp('route');
    const street = [route, streetNumber].filter(Boolean).join(', ');
    const city = getComp('locality') || getComp('postal_town') || getComp('sublocality');
    const postalCode = getComp('postal_code');
    const province = getComp('administrative_area_level_2') || getComp('administrative_area_level_1');
    const country = getComp('country');

    return NextResponse.json({
      details: {
        street: street || data.formattedAddress,
        city,
        postalCode,
        province,
        country: country || 'España',
      }
    });
  } catch (error) {
    console.error('Error in GET /api/address/details:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
