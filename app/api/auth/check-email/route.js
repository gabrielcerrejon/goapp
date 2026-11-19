import { NextResponse } from 'next/server';
import { adminAuth } from '@/lib/firebase/admin';
import { checkRateLimit } from '@/lib/security/rateLimit';
import { CheckEmailSchema, parseWithSchema, handleApiError } from '@/lib/security/validation';

export async function POST(req) {
  try {
    // Protección estricta anti-enumeración de cuentas mediante Rate Limiting por IP
    const rateLimit = checkRateLimit(req, {
      prefix: 'auth:check-email',
      maxRequests: 10,
      windowMs: 60 * 1000,
    });
    if (rateLimit.isBlocked) return rateLimit.response;

    const rawBody = await req.json().catch(() => ({}));
    const { email } = parseWithSchema(CheckEmailSchema, rawBody);
    const cleanEmail = email.toLowerCase();

    try {
      const userRecord = await adminAuth.getUserByEmail(cleanEmail);
      const providers = Array.isArray(userRecord.providerData)
        ? userRecord.providerData.map((p) => p.providerId)
        : [];

      const hasPassword = providers.includes('password') || Boolean(userRecord.passwordHash);
      const hasGoogle = providers.includes('google.com');

      return NextResponse.json({
        exists: true,
        hasPassword,
        hasGoogle,
        providers,
      });
    } catch (err) {
      if (err.code === 'auth/user-not-found') {
        return NextResponse.json({
          exists: false,
          hasPassword: false,
          hasGoogle: false,
          providers: [],
        });
      }
      if (err.code === 'auth/configuration-not-found') {
        return NextResponse.json(
          {
            error: 'Firebase Authentication no está configurado o habilitado en este proyecto.',
            code: 'auth/configuration-not-found',
          },
          { status: 503 }
        );
      }
      return NextResponse.json({ error: 'No se pudo verificar el correo electrónico.' }, { status: 400 });
    }
  } catch (error) {
    return handleApiError(error, 'Auth Check Email');
  }
}
