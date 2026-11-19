import { NextResponse } from 'next/server';
import { checkRateLimit } from '@/lib/security/rateLimit';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const rateLimit = checkRateLimit(request, {
      prefix: 'address:autocomplete',
      maxRequests: 30,
      windowMs: 60 * 1000
    });
    if (rateLimit.isBlocked) return rateLimit.response;

    const { searchParams } = new URL(request.url);
    const query = searchParams.get('q') || '';
    const cleanQuery = query.replace(/[<>'"]/g, '').trim().slice(0, 100);

    if (cleanQuery.length < 3) {
      return NextResponse.json({ predictions: [] });
    }


    const ALLOWED_COUNTRIES = ['es', 'fr', 'gb'];

    const googleKey = process.env.GOOGLE_MAPS_API_KEY || process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;

    // 1. Intentar con Google Places API (New) si hay clave configurada
    if (googleKey) {
      try {
        const googleRes = await fetch('https://places.googleapis.com/v1/places:autocomplete', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Goog-Api-Key': googleKey,
            'X-Goog-Maps-Solution-ID': 'gmp_git_agentskills_v1',
          },
          body: JSON.stringify({
            input: cleanQuery,
            languageCode: 'es',
            includedPrimaryTypes: ['street_address', 'route', 'premise', 'subpremise'],
            includedRegionCodes: ALLOWED_COUNTRIES, // Solo España, Francia e Inglaterra/Reino Unido
            locationBias: {
              circle: {
                center: { latitude: 40.4168, longitude: -3.7038 }, // Coordenadas de Madrid
                radius: 65000.0, // Prioridad radio Madrid
              },
            },
          }),
        });

        if (googleRes.ok) {
          const googleData = await googleRes.json();
          let suggestions = (googleData.suggestions || []).map((s, idx) => {
            const pred = s.placePrediction;
            return {
              id: pred.placeId || `g-${idx}`,
              mainText: pred.structuredFormat?.mainText?.text || pred.text?.text || cleanQuery,
              secondaryText: pred.structuredFormat?.secondaryText?.text || '',
              description: pred.text?.text || '',
              source: 'google',
              placeId: pred.placeId,
            };
          });

          // Priorizar Madrid en Google Places
          suggestions.sort((a, b) => {
            const aM = (a.description + ' ' + (a.secondaryText || '')).toLowerCase().includes('madrid');
            const bM = (b.description + ' ' + (b.secondaryText || '')).toLowerCase().includes('madrid');
            if (aM && !bM) return -1;
            if (!aM && bM) return 1;
            return 0;
          });

          // Deduplicar sugerencias repetidas
          const seen = new Set();
          suggestions = suggestions.filter((item) => {
            const key = `${item.mainText.toLowerCase().trim()}|${item.secondaryText.toLowerCase().trim()}`;
            if (seen.has(key)) return false;
            seen.add(key);
            return true;
          });

          if (suggestions.length > 0) {
            return NextResponse.json({ predictions: suggestions.slice(0, 6), provider: 'google' });
          }
        }
      } catch (gErr) {
        console.warn('[Address Autocomplete] Google Places attempt error:', gErr.message);
      }
    }

    // 2. Motor de búsqueda universal (OpenStreetMap / Nominatim)
    // Filtro estricto: solo España, Francia e Inglaterra/Reino Unido (es,fr,gb)
    // viewbox con coordenadas de Madrid para priorizar resultados de la capital
    const nominatimUrl = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(
      cleanQuery
    )}&format=json&addressdetails=1&limit=12&countrycodes=es,fr,gb&viewbox=-4.25,40.85,-3.20,40.15&bounded=0`;

    const nomRes = await fetch(nominatimUrl, {
      headers: {
        'User-Agent': 'EcommerceAddressAutocomplete/1.0 (store-assistant@ecommerce.internal)',
        'Accept-Language': 'es,fr,en;q=0.9',
      },
      next: { revalidate: 60 },
    });

    if (!nomRes.ok) {
      return NextResponse.json({ predictions: [], error: 'Search failed' });
    }

    const items = await nomRes.json();
    let predictions = (items || []).map((item, idx) => {
      const addr = item.address || {};
      const road = addr.road || addr.pedestrian || addr.street || addr.neighbourhood || addr.suburb || item.name || '';
      const houseNumber = addr.house_number || '';
      const streetFull = [road, houseNumber].filter(Boolean).join(', ');
      
      const city = addr.city || addr.town || addr.village || addr.municipality || addr.county || '';
      const state = addr.state || addr.province || addr.region || '';
      const postcode = addr.postcode || '';
      const country = addr.country || '';
      const countryCode = (addr.country_code || '').toLowerCase();

      const secondaryParts = [city, postcode, state, country].filter(Boolean);

      return {
        id: `osm-${item.place_id || idx}`,
        mainText: streetFull || item.display_name.split(',')[0],
        secondaryText: secondaryParts.join(', '),
        description: item.display_name,
        source: 'osm',
        countryCode,
        details: {
          street: streetFull || item.display_name.split(',')[0],
          city: city || state,
          postalCode: postcode,
          province: state,
          country: country || (countryCode === 'fr' ? 'Francia' : countryCode === 'gb' ? 'Reino Unido' : 'España'),
        },
      };
    });

    // Filtrar estrictamente solo países permitidos
    predictions = predictions.filter((p) => {
      if (!p.countryCode) return true;
      return ALLOWED_COUNTRIES.includes(p.countryCode);
    });

    // Priorizar Madrid en la ordenación
    predictions.sort((a, b) => {
      const textA = (a.description + ' ' + (a.secondaryText || '') + ' ' + (a.details?.city || '') + ' ' + (a.details?.province || '')).toLowerCase();
      const textB = (b.description + ' ' + (b.secondaryText || '') + ' ' + (b.details?.city || '') + ' ' + (b.details?.province || '')).toLowerCase();
      const aMadrid = textA.includes('madrid');
      const bMadrid = textB.includes('madrid');
      if (aMadrid && !bMadrid) return -1;
      if (!aMadrid && bMadrid) return 1;
      return 0;
    });

    // Eliminar direcciones repetidas
    const seen = new Set();
    const uniquePredictions = [];
    for (const pred of predictions) {
      const normStreet = (pred.mainText || '').toLowerCase().replace(/[,.-]/g, ' ').replace(/\s+/g, ' ').trim();
      const normLoc = (pred.details?.postalCode || pred.details?.city || pred.secondaryText || '').toLowerCase().replace(/[,.-]/g, ' ').replace(/\s+/g, ' ').trim();
      const key = `${normStreet}|${normLoc}`;
      if (!seen.has(key)) {
        seen.add(key);
        uniquePredictions.push(pred);
      }
    }

    return NextResponse.json({ predictions: uniquePredictions.slice(0, 6), provider: 'osm' });
  } catch (error) {
    console.error('Error in GET /api/address/autocomplete:', error);
    return NextResponse.json({ predictions: [], error: error.message }, { status: 500 });
  }
}
