import { NextResponse } from 'next/server';
import { verifyAuthToken, AuthError } from '@/lib/utils/auth';
import { isFirebaseAdminConfigured } from '@/lib/firebase/admin';
import { isDevMode } from '@/lib/dev/isDevMode';
import { buildAuthorizeUrl, getMicrosoftOAuthConfig } from '@/lib/outlook/graphClient';
import { createOAuthState } from '@/lib/outlook/signing';
import {
  listOutlookAlerts,
  readOutlookIntegration,
  updateOutlookAlert,
  writeOutlookIntegration,
} from '@/lib/outlook/outlookStore';
import { disconnectOutlook, rebaselineOutlook } from '@/lib/outlook/connection';
import { processOutlookSignalForUser } from '@/lib/outlook/syncEngine';
import { READ_STATE_LEIDO, READ_STATE_POR_LEER, decideAlertPriority } from '@/lib/outlook/emailRules';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 60;

const PRIVATE_HEADERS = { 'Cache-Control': 'no-store, private' };

async function resolveUid(request, body = {}) {
  const authHeader = request.headers.get('authorization') || '';
  if (authHeader.startsWith('Bearer ')) {
    const decoded = await verifyAuthToken(request);
    return decoded.uid;
  }
  if (isDevMode() && !isFirebaseAdminConfigured()) return body?.uid || 'dev-user1-static-id-12345';
  throw new AuthError('Autenticación requerida.', 401);
}

function publicStatus(integration, cfg) {
  const i = integration || {};
  return {
    configured: cfg.configured,
    webhookCapable: cfg.webhookCapable,
    connected: Boolean(i.connected),
    needsReauth: Boolean(i.needsReauth),
    accountEmail: i.connected ? i.accountEmail || '' : '',
    alertsEnabled: i.alertsEnabled !== false,
    subscriptionActive: Boolean(i.subscriptionId) && Number(i.subscriptionExpiresAtMs) > Date.now(),
    pendingSignal: Boolean(i.pendingSignal),
    lastProcessedAtMs: i.lastProcessedAtMs || null,
    stats: i.stats || null,
  };
}

function json(data, status = 200) {
  return NextResponse.json(data, { status, headers: PRIVATE_HEADERS });
}

export async function GET(request) {
  try {
    const uid = await resolveUid(request);
    const cfg = getMicrosoftOAuthConfig();
    const [integration, alerts] = await Promise.all([readOutlookIntegration(uid), listOutlookAlerts(uid)]);
    return json({
      ok: true,
      status: publicStatus(integration, cfg),
      alerts,
      porLeerCount: alerts.filter((a) => a.readState === READ_STATE_POR_LEER).length,
    });
  } catch (error) {
    return json({ ok: false, error: error.message }, error instanceof AuthError ? error.status : 500);
  }
}

export async function POST(request) {
  let body = {};
  try {
    body = await request.json().catch(() => ({}));
    const uid = await resolveUid(request, body);
    const action = String(body.action || '');

    if (action === 'start_auth') {
      const cfg = getMicrosoftOAuthConfig();
      if (!cfg.configured) {
        return json(
          {
            ok: false,
            error:
              'La conexión con Microsoft 365 aún no está configurada en el servidor (MICROSOFT_CLIENT_ID / MICROSOFT_CLIENT_SECRET).',
          },
          503
        );
      }
      const state = createOAuthState({ uid, locale: String(body.locale || 'es-ES').slice(0, 12) });
      return json({ ok: true, url: buildAuthorizeUrl({ state, loginHint: String(body.loginHint || '') }, cfg) });
    }

    if (action === 'disconnect') {
      await disconnectOutlook(uid);
      return json({ ok: true });
    }

    if (action === 'set_alerts_enabled') {
      const enabled = Boolean(body.enabled);
      await writeOutlookIntegration(uid, { alertsEnabled: enabled, pendingSignal: false });
      if (enabled) await rebaselineOutlook(uid).catch(() => {});
      return json({ ok: true, alertsEnabled: enabled });
    }

    // Recoge una señal de correo nuevo que quedó pendiente. Sin señal → 0 lecturas y 0 IA.
    if (action === 'resume_pending') {
      const result = await processOutlookSignalForUser(uid, { trigger: 'resume', locale: body.locale || 'es-ES' });
      return json({ ok: true, result: { skipped: result.skipped || null, stats: result.stats } });
    }

    if (action === 'mark_read' || action === 'mark_unread') {
      const updated = await updateOutlookAlert(uid, body.alertId, {
        readState: action === 'mark_read' ? READ_STATE_LEIDO : READ_STATE_POR_LEER,
      });
      return updated ? json({ ok: true, alert: updated }) : json({ ok: false, error: 'Alerta no encontrada' }, 404);
    }

    if (action === 'mark_all_read') {
      const alerts = await listOutlookAlerts(uid);
      await Promise.all(
        alerts
          .filter((a) => a.readState === READ_STATE_POR_LEER)
          .map((a) => updateOutlookAlert(uid, a.id, { readState: READ_STATE_LEIDO }))
      );
      return json({ ok: true });
    }

    if (action === 'assign_subfacet') {
      const patch = {
        facetId: String(body.facetId || '').slice(0, 100),
        facetName: String(body.facetName || '').slice(0, 150),
        subfacetId: String(body.subfacetId || '').slice(0, 100),
        subfacetName: String(body.subfacetName || '').slice(0, 150),
      };
      if (!patch.subfacetId) return json({ ok: false, error: 'Elige una subfaceta.' }, 400);
      const current = (await listOutlookAlerts(uid)).find((a) => a.id === body.alertId);
      if (!current) return json({ ok: false, error: 'Alerta no encontrada' }, 404);
      const decision = decideAlertPriority({ ...current, ...patch });
      const updated = await updateOutlookAlert(uid, body.alertId, {
        ...patch,
        isPriority: decision.isPriority,
        priorityReason: decision.reason,
      });
      return json({ ok: true, alert: updated });
    }

    return json({ ok: false, error: `Acción no soportada: ${action}` }, 400);
  } catch (error) {
    return json({ ok: false, error: error.message || 'Error' }, error instanceof AuthError ? error.status : 500);
  }
}
