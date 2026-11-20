import { NextResponse } from 'next/server';
import { verifyAuthToken, AuthError } from '@/lib/utils/auth';
import { isFirebaseAdminConfigured } from '@/lib/firebase/admin';
import { isDevMode } from '@/lib/dev/isDevMode';
import {
  dispatchImportantTasksPushForUser,
  getOrCreateVapidKeys,
  getUserPushSettings,
  listUserPushSubscriptions,
  removeUserPushSubscription,
  saveUserPushSettings,
  saveUserPushSubscription,
} from '@/lib/notifications/pushServerStore';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const PRIVATE_HEADERS = {
  'Cache-Control': 'no-store, private',
};

async function resolvePushUid(request, body = {}) {
  const authHeader =
    request.headers.get('Authorization') || request.headers.get('authorization');

  if (authHeader?.startsWith('Bearer ')) {
    const decoded = await verifyAuthToken(request);
    return decoded.uid;
  }
  if (isDevMode() && !isFirebaseAdminConfigured()) {
    return body?.uid || 'dev-user1-static-id-12345';
  }
  throw new AuthError('Autenticación requerida para gestionar notificaciones móviles.', 401);
}

export async function GET(request) {
  try {
    const uid = await resolvePushUid(request);
    const [vapid, subscriptions, settings] = await Promise.all([
      getOrCreateVapidKeys(),
      listUserPushSubscriptions(uid),
      getUserPushSettings(uid),
    ]);

    return NextResponse.json(
      {
        ok: true,
        vapidPublicKey: vapid.publicKey,
        subscribedDevicesCount: subscriptions.length,
        devices: subscriptions.map((s) => ({
          id: s.id,
          deviceLabel: s.deviceLabel || 'Dispositivo',
          platform: s.platform || 'web',
          updatedAt: s.updatedAt || null,
        })),
        settings,
      },
      { headers: PRIVATE_HEADERS }
    );
  } catch (error) {
    const status = error instanceof AuthError ? error.status : 500;
    return NextResponse.json(
      { ok: false, error: error.message || 'Error cargando estado push.' },
      { status, headers: PRIVATE_HEADERS }
    );
  }
}

export async function POST(request) {
  try {
    const body = await request.json().catch(() => ({}));
    const uid = await resolvePushUid(request, body);
    const action = String(body.action || 'subscribe').trim();

    if (action === 'subscribe') {
      const saved = await saveUserPushSubscription(uid, body.subscription, {
        deviceLabel: body.deviceLabel,
        platform: body.platform,
      });
      const subscriptions = await listUserPushSubscriptions(uid);
      return NextResponse.json(
        {
          ok: true,
          deviceId: saved.id,
          subscribedDevicesCount: subscriptions.length,
        },
        { headers: PRIVATE_HEADERS }
      );
    }

    if (action === 'unsubscribe') {
      await removeUserPushSubscription(uid, body.endpoint || body.deviceId);
      const subscriptions = await listUserPushSubscriptions(uid);
      return NextResponse.json(
        {
          ok: true,
          subscribedDevicesCount: subscriptions.length,
        },
        { headers: PRIVATE_HEADERS }
      );
    }

    if (action === 'update_settings') {
      const settings = await saveUserPushSettings(uid, body.settings || {});
      return NextResponse.json({ ok: true, settings }, { headers: PRIVATE_HEADERS });
    }

    if (action === 'send_test') {
      const result = await dispatchImportantTasksPushForUser(uid, {
        isTest: true,
        locale: body.locale || 'es-ES',
      });
      if (!result.ok && result.reason === 'no_subscriptions') {
        return NextResponse.json(
          {
            ok: false,
            error: 'Primero activa las notificaciones en este móvil o navegador.',
          },
          { status: 400, headers: PRIVATE_HEADERS }
        );
      }
      return NextResponse.json(result, { headers: PRIVATE_HEADERS });
    }

    if (action === 'notify_important_now') {
      const result = await dispatchImportantTasksPushForUser(uid, {
        isTest: false,
        locale: body.locale || 'es-ES',
      });
      return NextResponse.json(result, { headers: PRIVATE_HEADERS });
    }

    if (action === 'daily_today_check') {
      const result = await dispatchImportantTasksPushForUser(uid, {
        isTest: false,
        respectDailyDedupe: true,
        locale: body.locale || 'es-ES',
      });
      return NextResponse.json(result, { headers: PRIVATE_HEADERS });
    }

    return NextResponse.json(
      { ok: false, error: `Acción no soportada: ${action}` },
      { status: 400, headers: PRIVATE_HEADERS }
    );
  } catch (error) {
    const status = error instanceof AuthError ? error.status : 500;
    return NextResponse.json(
      { ok: false, error: error.message || 'No se pudo procesar la operación push.' },
      { status, headers: PRIVATE_HEADERS }
    );
  }
}
