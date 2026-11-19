import 'server-only';
import { adminDB } from '@/lib/firebase/admin';
import { Timestamp } from 'firebase-admin/firestore';
import type { PaymentIncident } from './types';
import { getResendClient } from '@/lib/email/resend';
import storeConfig from '@/config/store.config';

export interface CreateIncidentParams {
  type: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  orderId?: string | null;
  stripeSessionId?: string | null;
  stripePaymentIntentId?: string | null;
  stripeChargeId?: string | null;
  eventId?: string | null;
  message: string;
  details?: Record<string, unknown>;
}

/**
 * Registra una incidencia en `payment_incidents` y alerta inmediatamente al administrador vía Resend.
 */
export async function createPaymentIncident(params: CreateIncidentParams): Promise<string> {
  const incidentRef = adminDB.collection('payment_incidents').doc();
  const incidentId = incidentRef.id;

  const incidentDoc: PaymentIncident = {
    id: incidentId,
    type: params.type as PaymentIncident['type'],
    severity: params.severity,
    orderId: params.orderId || null,
    stripeSessionId: params.stripeSessionId || null,
    stripePaymentIntentId: params.stripePaymentIntentId || null,
    stripeChargeId: params.stripeChargeId || null,
    eventId: params.eventId || null,
    message: params.message,
    details: params.details || {},
    resolved: false,
    createdAt: new Date().toISOString(),
  };

  try {
    await incidentRef.set({
      ...incidentDoc,
      createdAtFirestore: Timestamp.now(),
    });
  } catch (err: any) {
    console.error(`[Payment Incident] Error guardando incidencia ${incidentId} en Firestore:`, err?.message || err);
  }

  // Notificar al admin por correo electrónico mediante Resend
  try {
    const adminEmail =
      process.env.ADMIN_ALERT_EMAIL ||
      storeConfig.contactEmail ||
      storeConfig.legalEmail ||
      'gabriel.cerrejon06@gmail.com';

    const { resend, fromEmail } = getResendClient();

    const severityEmoji =
      params.severity === 'critical' ? '🚨 [CRÍTICO]' :
      params.severity === 'high' ? '⚠️ [ALTO]' :
      'ℹ️ [AVISO]';

    const emailSubject = `${severityEmoji} Incidencia Financiera en Stripe: ${params.type} (${params.orderId || 'Sin pedido'})`;

    const htmlBody = `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid #e5e5e5; border-radius: 8px;">
        <h2 style="color: #d32f2f; margin-top: 0;">${severityEmoji} Incidencia de Pagos Detectada</h2>
        <p style="font-size: 15px; color: #333; line-height: 1.5;">${params.message}</p>
        
        <table style="width: 100%; border-collapse: collapse; margin-top: 16px; font-size: 14px;">
          <tr>
            <td style="padding: 8px; border-bottom: 1px solid #eee; font-weight: bold; width: 140px;">ID Incidencia:</td>
            <td style="padding: 8px; border-bottom: 1px solid #eee;"><code>${incidentId}</code></td>
          </tr>
          <tr>
            <td style="padding: 8px; border-bottom: 1px solid #eee; font-weight: bold;">Tipo:</td>
            <td style="padding: 8px; border-bottom: 1px solid #eee;">${params.type}</td>
          </tr>
          <tr>
            <td style="padding: 8px; border-bottom: 1px solid #eee; font-weight: bold;">Severidad:</td>
            <td style="padding: 8px; border-bottom: 1px solid #eee;"><strong style="color: ${params.severity === 'critical' ? '#d32f2f' : '#f57c00'}">${params.severity.toUpperCase()}</strong></td>
          </tr>
          ${params.orderId ? `
          <tr>
            <td style="padding: 8px; border-bottom: 1px solid #eee; font-weight: bold;">ID Pedido:</td>
            <td style="padding: 8px; border-bottom: 1px solid #eee;"><code>${params.orderId}</code></td>
          </tr>` : ''}
          ${params.stripeSessionId ? `
          <tr>
            <td style="padding: 8px; border-bottom: 1px solid #eee; font-weight: bold;">Stripe Session:</td>
            <td style="padding: 8px; border-bottom: 1px solid #eee;"><code>${params.stripeSessionId}</code></td>
          </tr>` : ''}
          ${params.stripePaymentIntentId ? `
          <tr>
            <td style="padding: 8px; border-bottom: 1px solid #eee; font-weight: bold;">Payment Intent:</td>
            <td style="padding: 8px; border-bottom: 1px solid #eee;"><code>${params.stripePaymentIntentId}</code></td>
          </tr>` : ''}
          ${params.stripeChargeId ? `
          <tr>
            <td style="padding: 8px; border-bottom: 1px solid #eee; font-weight: bold;">Charge ID:</td>
            <td style="padding: 8px; border-bottom: 1px solid #eee;"><code>${params.stripeChargeId}</code></td>
          </tr>` : ''}
          ${params.eventId ? `
          <tr>
            <td style="padding: 8px; border-bottom: 1px solid #eee; font-weight: bold;">Stripe Event ID:</td>
            <td style="padding: 8px; border-bottom: 1px solid #eee;"><code>${params.eventId}</code></td>
          </tr>` : ''}
        </table>

        ${params.details ? `
        <h4 style="margin-top: 20px; margin-bottom: 8px; color: #333;">Detalles técnicos:</h4>
        <pre style="background: #f8f9fa; padding: 12px; border-radius: 4px; font-size: 12px; overflow-x: auto; color: #333;">${JSON.stringify(params.details, null, 2)}</pre>
        ` : ''}

        <p style="font-size: 13px; color: #777; margin-top: 24px; border-top: 1px solid #eee; padding-top: 12px;">
          Esta alerta fue enviada automáticamente por el subsistema de seguridad económica de PURO RESET. No responda a este correo.
        </p>
      </div>
    `;

    await resend.emails.send({
      from: fromEmail,
      to: adminEmail,
      subject: emailSubject,
      html: htmlBody,
    });
  } catch (emailErr: any) {
    console.error(`[Payment Incident] Error enviando correo de alerta por incidencia ${incidentId}:`, emailErr?.message || emailErr);
  }

  return incidentId;
}
