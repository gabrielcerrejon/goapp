import { NextResponse } from 'next/server';
import { verifyAuthToken, AuthError } from '@/lib/utils/auth';
import { isFirebaseAdminConfigured } from '@/lib/firebase/admin';
import { isDevMode } from '@/lib/dev/isDevMode';
import { isConfidentialSessionValid } from '@/lib/campus/confidentialAuth';
import { askDashboardAssistant } from '@/lib/groq/dashboardAssistant';

export const dynamic = 'force-dynamic';

const PRIVATE_NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, private',
};

async function authenticateAssistantUser(request) {
  const authHeader =
    request.headers.get('Authorization') || request.headers.get('authorization');

  if (authHeader?.startsWith('Bearer ')) {
    const decoded = await verifyAuthToken(request);
    return {
      uid: decoded.uid,
      authFallbackName: decoded.name || decoded.email?.split('@')[0] || '',
    };
  }

  if (isDevMode() && !isFirebaseAdminConfigured()) {
    return {
      uid: 'dev-user1-static-id-12345',
      authFallbackName: 'Gabriel',
    };
  }

  throw new AuthError('Autenticación requerida para acceder al asistente privado.', 401);
}

export async function POST(request) {
  try {
    const { uid, authFallbackName } = await authenticateAssistantUser(request);
    const body = await request.json().catch(() => ({}));

    const message = typeof body?.message === 'string' ? body.message : '';
    const history = Array.isArray(body?.history) ? body.history : [];
    const locale = typeof body?.locale === 'string' ? body.locale : 'es-ES';

    // Strictly derive confidentiality permission from the HMAC cookie bound to THIS verified UID.
    const includeConfidential = isConfidentialSessionValid(request, uid);

    const result = await askDashboardAssistant({
      uid,
      message,
      history,
      includeConfidential,
      authFallbackName,
      locale,
    });

    return NextResponse.json(result, { headers: PRIVATE_NO_STORE_HEADERS });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json(
        { ok: false, error: err.message },
        { status: err.status, headers: PRIVATE_NO_STORE_HEADERS }
      );
    }

    if (err?.code === 'AI_NOT_CONNECTED') {
      return NextResponse.json(
        {
          ok: false,
          connected: false,
          aiStatus: 'not_connected',
          error: 'No se ha conectado el agente de IA.',
        },
        { status: 503, headers: PRIVATE_NO_STORE_HEADERS }
      );
    }

    const rawMessage = String(err?.message || '');
    const isValidation = /escribe una consulta/i.test(rawMessage);
    const isInternalInfraError =
      /DECODER routines|Getting metadata from plugin|UNKNOWN:|ECONNREFUSED|UNAVAILABLE|DEADLINE_EXCEEDED/i.test(
        rawMessage
      );

    if (!isValidation) {
      console.error('[Account Assistant API] Error:', rawMessage || err);
    }

    const safeMessage = isValidation
      ? rawMessage
      : isInternalInfraError
      ? 'No se pudo conectar con los datos de tu cuenta en este momento. Inténtalo de nuevo en unos segundos.'
      : rawMessage || 'No se pudo procesar tu consulta.';

    const status = err?.status === 429 ? 429 : isValidation ? 400 : 500;
    return NextResponse.json(
      { ok: false, error: safeMessage },
      { status, headers: PRIVATE_NO_STORE_HEADERS }
    );
  }
}
