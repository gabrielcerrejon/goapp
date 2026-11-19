import { NextResponse, type NextRequest } from 'next/server';
import { verifyAdmin, AuthError } from '@/lib/utils/auth';
import { getPaymentsHealth } from '@/src/lib/payments/health';
import { handleApiError } from '@/lib/security/validation';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    await verifyAdmin(request);
    const hostHint = request.headers.get('host') || undefined;
    const health = await getPaymentsHealth(hostHint);

    return NextResponse.json(health, { status: health.ok ? 200 : 200 });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 403 });
    }
    return handleApiError(error, 'Admin Payments Health GET');
  }
}
