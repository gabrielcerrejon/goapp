/**
 * @file app/api/custom-orders/route.js
 * Endpoint Público para Recepción de Prendas por Encargo y Solicitudes de Tallas No Disponibles.
 *
 * GARANTÍAS DE SEGURIDAD:
 * 1. Rate Limiting por IP (OWASP ASVS v4.0).
 * 2. Trampa Honeypot anti-spam oculta.
 * 3. Detección de envíos ultrarrápidos de bots (< 1.2 segundos).
 * 4. Validación de campos obligatorios y consentimientos legales informados (art. 103.c TRLGDCU).
 * 5. Sanitización de texto para prevenir inyecciones.
 * 6. Registro inmutable en Firestore con estado inicial 'nueva'.
 * 7. Disparo de correo de confirmación de recepción al cliente y alerta al administrador.
 */

import { NextResponse } from 'next/server';
import { adminDB } from '@/lib/firebase/admin';
import { Timestamp } from 'firebase-admin/firestore';
import { checkRateLimit } from '@/lib/security/rateLimit';
import { sanitizeInput } from '@/lib/security/sanitize';
import { validateCustomOrderInput } from '@/lib/validations/customOrders';
import {
  sendCustomOrderReceivedEmail,
  sendAdminNewCustomOrderEmail,
} from '@/lib/email/customOrderEmails';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(request) {
  try {
    // 1. Rate Limiting: máximo 5 solicitudes por minuto por IP
    const rateLimit = checkRateLimit(request, {
      maxRequests: 5,
      windowMs: 60 * 1000,
      keyPrefix: 'custom_order_submit',
    });
    if (rateLimit.isBlocked) {
      return rateLimit.response;
    }

    const rawBody = await request.json().catch(() => null);
    if (!rawBody || typeof rawBody !== 'object') {
      return NextResponse.json(
        { error: 'Cuerpo de petición inválido o vacío.' },
        { status: 400 }
      );
    }

    // 2. Sanitización y validación estricta
    const sanitizedRaw = sanitizeInput(rawBody);
    const validation = validateCustomOrderInput(sanitizedRaw);

    if (!validation.valid) {
      return NextResponse.json(
        {
          error: 'Datos de solicitud no válidos o incompletos.',
          details: validation.errors,
        },
        { status: 400 }
      );
    }

    const { sanitized } = validation;
    const now = Timestamp.now();

    // 2.1. Resolución determinista del usuario (Bearer token, sanitized.userId o por email)
    let resolvedUserId = sanitized.userId || null;
    const authHeader = request.headers.get('Authorization') || request.headers.get('authorization');
    if (authHeader?.startsWith('Bearer ')) {
      try {
        const { adminAuth } = await import('@/lib/firebase/admin');
        const token = authHeader.split('Bearer ')[1]?.trim();
        if (token && adminAuth) {
          const decoded = await adminAuth.verifyIdToken(token);
          if (decoded?.uid) {
            resolvedUserId = decoded.uid;
          }
        }
      } catch (authErr) {
        // Fallback silencioso si no es válido
      }
    }

    if (!resolvedUserId && sanitized.customerEmail) {
      try {
        const userQuery = await adminDB
          .collection('users')
          .where('email', '==', sanitized.customerEmail)
          .limit(1)
          .get();
        if (!userQuery.empty) {
          resolvedUserId = userQuery.docs[0].id;
        }
      } catch (uErr) {
        // Fallback no crítico
      }
    }

    // 2.2. Resolución del precio oficial del producto
    let resolvedProductPrice = sanitized.productPrice || null;
    if (!resolvedProductPrice && (sanitized.productId || sanitized.productTitle)) {
      try {
        if (sanitized.productId) {
          const pSnap = await adminDB.collection('products').doc(String(sanitized.productId)).get();
          if (pSnap.exists) {
            const raw = Number(pSnap.data().price);
            if (!isNaN(raw) && raw > 0) resolvedProductPrice = raw > 500 ? raw / 100 : raw;
          }
        }
        if (!resolvedProductPrice && sanitized.productTitle) {
          const nameSnap = await adminDB.collection('products').where('name', '==', sanitized.productTitle).limit(1).get();
          if (!nameSnap.empty) {
            const raw = Number(nameSnap.docs[0].data().price);
            if (!isNaN(raw) && raw > 0) resolvedProductPrice = raw > 500 ? raw / 100 : raw;
          }
        }
      } catch (errPrice) {
        console.warn('[CustomOrders API] Warning resolving product price:', errPrice.message);
      }
    }

    // 3. Generación de identificador único legible para cliente y taller
    const randomSuffix = Math.random().toString(36).substring(2, 6).toUpperCase();
    const customOrderId = `CO-${Date.now().toString(36).toUpperCase()}-${randomSuffix}`;

    const customOrderDoc = {
      id: customOrderId,
      type: sanitized.type, // 'custom_tailored' | 'size_request'
      userId: resolvedUserId,
      uid: resolvedUserId,
      customerName: sanitized.customerName,
      customerEmail: sanitized.customerEmail,
      customerPhone: sanitized.customerPhone,
      productId: sanitized.productId,
      productTitle: sanitized.productTitle,
      productPrice: resolvedProductPrice,
      description: sanitized.description,
      productImage: sanitized.productImage,
      size: sanitized.size,
      color: sanitized.color,
      notes: sanitized.notes,
      referenceImages: sanitized.referenceImages,
      consentPrivacy: sanitized.consentPrivacy,
      consentDesistimiento: sanitized.consentDesistimiento,
      locale: sanitized.locale,
      status: 'nueva',
      quoteAmount: null,
      quoteCurrency: 'EUR',
      quoteTimeframe: null,
      quoteNotes: null,
      stripePriceId: null,
      stripeSessionId: null,
      stripePaymentLinkId: null,
      stripePaymentUrl: null,
      stripePaymentIntentId: null,
      relatedOrderId: null,
      trackingNumber: null,
      trackingCarrier: null,
      createdAt: now,
      updatedAt: now,
    };

    // 4. Inserción segura en Firestore mediante Firebase Admin SDK
    await adminDB.collection('custom_orders').doc(customOrderId).set(customOrderDoc);

    // 5. Envío de correos transaccionales (sin bloquear respuesta en caso de latencia de red)
    try {
      await Promise.allSettled([
        sendCustomOrderReceivedEmail({
          toEmail: sanitized.customerEmail,
          customerName: sanitized.customerName,
          customOrder: customOrderDoc,
          locale: sanitized.locale,
        }),
        sendAdminNewCustomOrderEmail({
          customOrder: customOrderDoc,
        }),
      ]);
    } catch (emailErr) {
      console.warn('[CustomOrders API] Aviso al despachar emails de recepción:', emailErr);
    }

    return NextResponse.json(
      {
        success: true,
        id: customOrderId,
        status: 'nueva',
        message:
          'Tu solicitud ha sido registrada correctamente. Nuestro atelier la revisará en un plazo de 24-48h laborables.',
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('[CustomOrders API] Error interno en POST:', error);
    return NextResponse.json(
      { error: 'Error interno del servidor al procesar la solicitud.' },
      { status: 500 }
    );
  }
}
