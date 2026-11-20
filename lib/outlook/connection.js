/**
 * @file lib/outlook/connection.js
 * Ciclo de vida de la conexión con la cuenta universitaria (por UID).
 */

import {
  createBaselineDeltaLink,
  createMailSubscription,
  deleteMailSubscription,
  fetchMicrosoftProfile,
  getMicrosoftOAuthConfig,
  renewMailSubscription,
} from '@/lib/outlook/graphClient';
import {
  clearOutlookIntegration,
  deleteSubscriptionIndex,
  readOutlookIntegration,
  saveOutlookTokens,
  saveSubscriptionIndex,
  writeOutlookIntegration,
} from '@/lib/outlook/outlookStore';
import { generateClientState, hashClientState } from '@/lib/outlook/signing';
import { getValidAccessToken } from '@/lib/outlook/syncEngine';

async function ensureSubscription(uid, accessToken, previousSubscriptionId, { fetchImpl = fetch } = {}) {
  const cfg = getMicrosoftOAuthConfig();
  if (!cfg.webhookCapable) return { subscriptionId: '', expiresAtMs: 0, clientStateHash: '' };
  if (previousSubscriptionId) {
    await deleteMailSubscription(accessToken, previousSubscriptionId, { fetchImpl });
    await deleteSubscriptionIndex(previousSubscriptionId);
  }
  const clientState = generateClientState();
  const clientStateHash = hashClientState(clientState);
  const sub = await createMailSubscription(accessToken, { clientState, fetchImpl, cfg });
  await saveSubscriptionIndex(sub.subscriptionId, { uid, clientStateHash });
  return { ...sub, clientStateHash };
}

/** Tras el OAuth: guarda tokens cifrados, fija la línea base (sin leer correos antiguos) y se suscribe. */
export async function completeOutlookConnection(uid, tokens, { fetchImpl = fetch } = {}) {
  const previous = (await readOutlookIntegration(uid)) || {};
  await saveOutlookTokens(uid, tokens);
  const profile = await fetchMicrosoftProfile(tokens.accessToken, { fetchImpl });
  const deltaLink = await createBaselineDeltaLink(tokens.accessToken, { fetchImpl });
  let sub = { subscriptionId: '', expiresAtMs: 0, clientStateHash: '' };
  let subscriptionError = '';
  try {
    sub = await ensureSubscription(uid, tokens.accessToken, previous.subscriptionId, { fetchImpl });
  } catch (err) {
    subscriptionError = String(err?.message || 'subscription_failed').slice(0, 200);
  }
  await writeOutlookIntegration(uid, {
    connected: true,
    needsReauth: false,
    alertsEnabled: previous.alertsEnabled !== false,
    accountEmail: profile.email,
    displayName: profile.displayName,
    connectedAtMs: Date.now(),
    deltaLink,
    seenIds: Array.isArray(previous.seenIds) ? previous.seenIds : [],
    pendingSignal: false,
    leaseUntilMs: 0,
    subscriptionId: sub.subscriptionId,
    subscriptionExpiresAtMs: sub.expiresAtMs,
    clientStateHash: sub.clientStateHash,
    lastError: subscriptionError,
  });
  return { email: profile.email, subscribed: Boolean(sub.subscriptionId) };
}

export async function disconnectOutlook(uid, { fetchImpl = fetch } = {}) {
  const integration = await readOutlookIntegration(uid);
  if (integration?.subscriptionId) {
    try {
      const token = await getValidAccessToken(uid, integration, { fetchImpl });
      await deleteMailSubscription(token, integration.subscriptionId, { fetchImpl });
    } catch {
      // El token puede estar revocado; la suscripción expirará sola.
    }
    await deleteSubscriptionIndex(integration.subscriptionId);
  }
  await clearOutlookIntegration(uid);
}

/** Al reactivar las alertas: nueva línea base para no analizar el atraso acumulado. */
export async function rebaselineOutlook(uid, { fetchImpl = fetch } = {}) {
  const integration = await readOutlookIntegration(uid);
  if (!integration?.connected) return;
  const token = await getValidAccessToken(uid, integration, { fetchImpl });
  const deltaLink = await createBaselineDeltaLink(token, { fetchImpl });
  await writeOutlookIntegration(uid, { deltaLink, pendingSignal: false });
}

/** Renueva (o recrea) la suscripción de Graph si caduca en menos de 48 h. */
export async function renewOutlookSubscriptionIfNeeded(uid, { fetchImpl = fetch, nowMs = Date.now() } = {}) {
  const integration = await readOutlookIntegration(uid);
  if (!integration?.connected || integration.alertsEnabled === false) return { skipped: true };
  const expiresAt = Number(integration.subscriptionExpiresAtMs) || 0;
  if (integration.subscriptionId && expiresAt - nowMs > 48 * 3600 * 1000) return { skipped: true };
  const token = await getValidAccessToken(uid, integration, { fetchImpl });
  try {
    if (integration.subscriptionId && expiresAt > nowMs) {
      const renewed = await renewMailSubscription(token, integration.subscriptionId, { fetchImpl });
      await writeOutlookIntegration(uid, { subscriptionExpiresAtMs: renewed.expiresAtMs });
      return { renewed: true };
    }
  } catch {
    // Si no se puede renovar se recrea abajo.
  }
  const sub = await ensureSubscription(uid, token, integration.subscriptionId, { fetchImpl });
  await writeOutlookIntegration(uid, {
    subscriptionId: sub.subscriptionId,
    subscriptionExpiresAtMs: sub.expiresAtMs,
    clientStateHash: sub.clientStateHash,
  });
  return { recreated: true };
}
