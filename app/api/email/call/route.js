import { NextResponse } from 'next/server';
import { call_email } from '@/lib/email/resend';
import { handleApiError } from '@/lib/security/validation';

export const dynamic = 'force-dynamic';

/**
 * POST /api/email/call
 * Endpoint para disparar el master dispatcher call_email.
 *
 * Payload:
 * {
 *   "event": "user_registered" | "order_placed" | "shipping_status" | "order_cancelled",
 *   "toEmail": "cliente@email.com",
 *   "data": { ... }
 * }
 */
export async function POST(request) {
  try {
    const body = await request.json().catch(() => ({}));
    const { event, toEmail, data } = body;

    if (!event || typeof event !== 'string') {
      return NextResponse.json(
        { error: "El campo 'event' es obligatorio ('user_registered', 'order_placed', etc.)." },
        { status: 400 }
      );
    }

    if (!toEmail || typeof toEmail !== 'string' || !toEmail.includes('@')) {
      return NextResponse.json(
        { error: "El campo 'toEmail' es obligatorio y debe ser una dirección de correo válida." },
        { status: 400 }
      );
    }

    const result = await call_email({
      event,
      toEmail,
      data: data || {},
    });

    return NextResponse.json({
      success: true,
      event,
      toEmail,
      id: result?.id || null,
      message: `Correo transaccional para el suceso '${event}' despachado correctamente.`,
    });
  } catch (error) {
    return handleApiError(error, 'Email Dispatch POST');
  }
}
