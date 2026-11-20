/**
 * @file lib/outlook/syncEngine.js
 * Orquestador del pipeline de correo universitario, guiado por señal.
 *
 *   señal (webhook Graph) ──► pendingSignal=true ──► processOutlookSignalForUser(uid)
 *        │                                                │
 *        │   sin señal → return (0 lecturas, 0 IA)        ├─ delta desde deltaLink (solo correos nuevos)
 *                                                         ├─ puerta: vistos / promo / no académicos (0 IA)
 *                                                         ├─ Groq: 1 llamada por lote de candidatos
 *                                                         ├─ correlación con tareas + subfacetas
 *                                                         ├─ regla de prioridad (sin subfaceta → "por leer")
 *                                                         └─ push SOLO de prioritarias
 */

import { syncUserCollectionDelta } from '@/lib/cache/userDeltaCache';
import * as devAdapter from '@/lib/dev/adapter';
import { isDevMode } from '@/lib/dev/isDevMode';
import { isFirebaseAdminConfigured } from '@/lib/firebase/admin';
import { getUserFacetsForCampus } from '@/lib/campus/storage';
import { sendPushPayloadToUser } from '@/lib/notifications/pushServerStore';
import {
  ALERT_CATEGORIES,
  decideAlertPriority,
  gateMessagesForTriage,
  mergeSeenIds,
} from '@/lib/outlook/emailRules';
import { triageEmails } from '@/lib/outlook/emailTriage';
import { fetchInboxDelta, refreshAccessToken } from '@/lib/outlook/graphClient';
import {
  readDecryptedTokens,
  readOutlookIntegration,
  saveOutlookAlerts,
  saveOutlookTokens,
  writeOutlookIntegration,
} from '@/lib/outlook/outlookStore';

const LEASE_MS = 55 * 1000;

const CATEGORY_TITLES = {
  [ALERT_CATEGORIES.GRADE]: '📝 Nota publicada',
  [ALERT_CATEGORIES.DUE_SOON]: '⏰ Entrega a punto de vencer',
  [ALERT_CATEGORIES.EXAM]: '📅 Aviso de examen',
  [ALERT_CATEGORIES.URGENT]: '⚠️ Aviso urgente',
  [ALERT_CATEGORIES.INFO]: '✉️ Correo académico',
};

async function readUserTasks(uid) {
  if (isDevMode() || !isFirebaseAdminConfigured()) return devAdapter.getCollectionArray(`tasks_${uid}`);
  return syncUserCollectionDelta(uid, 'tasks', {
    collectionName: 'tasks',
    idKey: 'id',
    limitCount: 150,
    deltaField: 'updatedAtMs',
    clientWritable: true,
  });
}

export async function getValidAccessToken(uid, integration, { fetchImpl = fetch } = {}) {
  const tokens = readDecryptedTokens(integration);
  if (tokens.accessToken && tokens.expiresAtMs > Date.now() + 60000) return tokens.accessToken;
  if (!tokens.refreshToken) throw new Error('outlook_reauth_required');
  const fresh = await refreshAccessToken(tokens.refreshToken, { fetchImpl });
  await saveOutlookTokens(uid, fresh);
  return fresh.accessToken;
}

export function buildAlertPushPayload(alert, locale = 'es-ES') {
  const title = `${CATEGORY_TITLES[alert.category] || '✉️ Correo académico'}${
    alert.subfacetName ? ` · ${alert.subfacetName}` : ''
  }`;
  return {
    title: title.slice(0, 90),
    body: String(alert.summary || alert.subject || '').slice(0, 160),
    url: `/${locale}/account/profile?alert=${encodeURIComponent(alert.id)}#correo-universidad`,
    tag: `ygt-mail-${alert.id}`.slice(0, 32),
  };
}

/** Señal recibida: se marca como pendiente (escritura mínima, sin leer correos). */
export async function markOutlookSignal(uid) {
  await writeOutlookIntegration(uid, { pendingSignal: true, lastSignalAtMs: Date.now() });
}

/**
 * Procesa la señal pendiente de un usuario. Sin señal → 0 llamadas a Graph y 0 a la IA.
 */
export async function processOutlookSignalForUser(
  uid,
  { trigger = 'webhook', fetchImpl = fetch, completeFn, apiKey, locale = 'es-ES', nowMs = Date.now(), deps = {} } = {}
) {
  const stats = { graphCalls: 0, aiCalls: 0, newMessages: 0, alreadySeen: 0, promoSkipped: 0, nonAcademicSkipped: 0, alertsSaved: 0, pushed: 0, porLeer: 0 };
  const integration = await readOutlookIntegration(uid);
  if (!integration?.connected) return { ok: true, skipped: 'not_connected', stats };
  if (integration.alertsEnabled === false) {
    await writeOutlookIntegration(uid, { pendingSignal: false });
    return { ok: true, skipped: 'alerts_disabled', stats };
  }
  if (!integration.pendingSignal) {
    return { ok: true, skipped: 'no_signal', trigger, stats };
  }
  if (Number(integration.leaseUntilMs) > nowMs) return { ok: true, skipped: 'in_progress', stats };
  await writeOutlookIntegration(uid, { leaseUntilMs: nowMs + LEASE_MS, pendingSignal: false });

  try {
    const accessToken = await (deps.getAccessToken || getValidAccessToken)(uid, integration, { fetchImpl });
    const fetchDelta = deps.fetchDelta || fetchInboxDelta;
    stats.graphCalls += 1;
    const { messages, deltaLink } = await fetchDelta(accessToken, integration.deltaLink || '', { fetchImpl });

    const universityDomain = String(integration.accountEmail || '').split('@')[1] || '';
    const gate = gateMessagesForTriage(messages, { seenIds: integration.seenIds || [], universityDomain });
    stats.newMessages = gate.newFingerprints.length;
    stats.alreadySeen = gate.alreadySeen;
    stats.promoSkipped = gate.promo.length;
    stats.nonAcademicSkipped = gate.nonAcademic.length;

    const baseState = {
      deltaLink: deltaLink || integration.deltaLink || '',
      seenIds: mergeSeenIds(integration.seenIds, gate.newFingerprints),
      lastProcessedAtMs: nowMs,
      leaseUntilMs: 0,
    };

    if (gate.candidates.length === 0) {
      await writeOutlookIntegration(uid, {
        ...baseState,
        stats: accumulateStats(integration.stats, stats),
      });
      return { ok: true, skipped: stats.newMessages ? 'no_academic_candidates' : 'no_new_messages', stats };
    }

    const [tasks, facets] = await Promise.all([
      (deps.readTasks || readUserTasks)(uid),
      (deps.readFacets || getUserFacetsForCampus)(uid),
    ]);
    const { results, aiCalls } = await triageEmails(gate.candidates, { tasks, facets, completeFn, apiKey, nowMs });
    stats.aiCalls = aiCalls;

    const alerts = results
      .filter((r) => r.category !== ALERT_CATEGORIES.IGNORE)
      .map((r) => {
        const decision = decideAlertPriority(r, nowMs);
        return {
          id: `m_${r.message.fingerprint}`,
          fingerprint: r.message.fingerprint,
          subject: String(r.message.subject || '').slice(0, 200),
          from: String(r.message.from?.emailAddress?.name || r.message.from?.emailAddress?.address || '').slice(0, 120),
          receivedAtMs: Date.parse(r.message.receivedDateTime || '') || nowMs,
          webLink: String(r.message.webLink || '').slice(0, 600),
          category: r.category,
          summary: r.summary,
          dueIso: r.dueIso,
          taskId: r.taskId,
          taskTitle: r.taskTitle,
          campusTaskKey: r.campusTaskKey,
          facetId: r.facetId,
          facetName: r.facetName,
          subfacetId: r.subfacetId,
          subfacetName: r.subfacetName,
          classifiedBy: r.classifiedBy,
          isPriority: decision.isPriority,
          priorityReason: decision.reason,
          readState: decision.readState,
          pushed: false,
          createdAtMs: nowMs,
        };
      });

    const sendPush = deps.sendPush || sendPushPayloadToUser;
    for (const alert of alerts) {
      if (!alert.isPriority) {
        stats.porLeer += 1;
        continue;
      }
      const res = await sendPush(uid, buildAlertPushPayload(alert, locale), { category: 'outlook', fetchImpl }).catch(
        () => ({ sentCount: 0 })
      );
      if (res?.sentCount > 0) {
        alert.pushed = true;
        stats.pushed += 1;
      }
    }

    await saveOutlookAlerts(uid, alerts);
    stats.alertsSaved = alerts.length;
    await writeOutlookIntegration(uid, { ...baseState, stats: accumulateStats(integration.stats, stats) });
    return { ok: true, stats, alerts };
  } catch (error) {
    const reauth = String(error?.message || '').includes('reauth') || error?.status === 401;
    await writeOutlookIntegration(uid, {
      leaseUntilMs: 0,
      pendingSignal: !reauth,
      lastError: String(error?.message || 'error').slice(0, 200),
      ...(reauth ? { needsReauth: true } : {}),
    });
    return { ok: false, error: error?.message || 'outlook_sync_failed', stats };
  }
}

function accumulateStats(prev = {}, s) {
  const p = prev || {};
  return {
    aiCalls: (p.aiCalls || 0) + s.aiCalls,
    processedMessages: (p.processedMessages || 0) + s.newMessages,
    promoSkipped: (p.promoSkipped || 0) + s.promoSkipped,
    nonAcademicSkipped: (p.nonAcademicSkipped || 0) + s.nonAcademicSkipped,
    pushed: (p.pushed || 0) + s.pushed,
  };
}
