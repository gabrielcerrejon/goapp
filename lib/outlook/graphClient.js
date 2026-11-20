/**
 * @file lib/outlook/graphClient.js
 * Cliente mínimo de Microsoft identity platform + Microsoft Graph para cuentas
 * universitarias (Microsoft 365 / Outlook "work or school").
 *
 * Variables de entorno:
 *   MICROSOFT_CLIENT_ID       (obligatoria) App registration en Azure / Entra ID
 *   MICROSOFT_CLIENT_SECRET   (obligatoria)
 *   MICROSOFT_TENANT_ID       (opcional, por defecto "organizations" = cualquier universidad)
 *   NEXT_PUBLIC_SITE_URL      URL pública https (redirect + webhook)
 */

const GRAPH = 'https://graph.microsoft.com/v1.0';
export const OUTLOOK_SCOPES = 'offline_access openid email User.Read Mail.Read';
const MESSAGE_SELECT =
  'subject,from,receivedDateTime,bodyPreview,importance,inferenceClassification,isRead,internetMessageId,webLink';
// Límite de Graph para suscripciones de mensajes: 10080 min. Renovamos a diario.
const SUBSCRIPTION_MINUTES = 4200;
const MAX_DELTA_PAGES = 6;

export function getMicrosoftOAuthConfig() {
  const clientId = String(process.env.MICROSOFT_CLIENT_ID || process.env.AZURE_AD_CLIENT_ID || '').trim();
  const clientSecret = String(
    process.env.MICROSOFT_CLIENT_SECRET || process.env.AZURE_AD_CLIENT_SECRET || ''
  ).trim();
  const tenant = String(process.env.MICROSOFT_TENANT_ID || 'organizations').trim() || 'organizations';
  const siteUrl = String(process.env.NEXT_PUBLIC_SITE_URL || '').trim().replace(/\/+$/, '');
  return {
    configured: Boolean(clientId && clientSecret),
    clientId,
    clientSecret,
    tenant,
    siteUrl,
    redirectUri: `${siteUrl}/api/outlook/auth/callback`,
    notificationUrl: `${siteUrl}/api/outlook/webhook`,
    webhookCapable: /^https:\/\//.test(siteUrl) && !/localhost|127\.0\.0\.1/.test(siteUrl),
  };
}

export function buildAuthorizeUrl({ state, loginHint = '' }, cfg = getMicrosoftOAuthConfig()) {
  const params = new URLSearchParams({
    client_id: cfg.clientId,
    response_type: 'code',
    redirect_uri: cfg.redirectUri,
    response_mode: 'query',
    scope: OUTLOOK_SCOPES,
    state,
    prompt: 'select_account',
  });
  if (loginHint) params.set('login_hint', loginHint);
  return `https://login.microsoftonline.com/${encodeURIComponent(cfg.tenant)}/oauth2/v2.0/authorize?${params}`;
}

async function tokenRequest(body, cfg, fetchImpl) {
  const res = await fetchImpl(
    `https://login.microsoftonline.com/${encodeURIComponent(cfg.tenant)}/oauth2/v2.0/token`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: cfg.clientId,
        client_secret: cfg.clientSecret,
        scope: OUTLOOK_SCOPES,
        ...body,
      }).toString(),
    }
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.access_token) {
    throw new Error(data.error_description || data.error || `Microsoft token HTTP ${res.status}`);
  }
  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token || '',
    expiresAtMs: Date.now() + Math.max(60, Number(data.expires_in) || 3600) * 1000 - 120000,
  };
}

export function exchangeAuthCode(code, { fetchImpl = fetch, cfg = getMicrosoftOAuthConfig() } = {}) {
  return tokenRequest({ grant_type: 'authorization_code', code, redirect_uri: cfg.redirectUri }, cfg, fetchImpl);
}

export function refreshAccessToken(refreshToken, { fetchImpl = fetch, cfg = getMicrosoftOAuthConfig() } = {}) {
  return tokenRequest({ grant_type: 'refresh_token', refresh_token: refreshToken }, cfg, fetchImpl);
}

async function graphFetch(url, accessToken, { fetchImpl = fetch, method = 'GET', body, headers = {} } = {}) {
  const res = await fetchImpl(url.startsWith('http') ? url : `${GRAPH}${url}`, {
    method,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...headers,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 204) return {};
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data?.error?.message || `Graph HTTP ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return data;
}

export async function fetchMicrosoftProfile(accessToken, { fetchImpl = fetch } = {}) {
  const me = await graphFetch('/me?$select=mail,userPrincipalName,displayName', accessToken, { fetchImpl });
  return {
    email: String(me.mail || me.userPrincipalName || '').toLowerCase(),
    displayName: String(me.displayName || ''),
  };
}

/**
 * Línea base: obtiene un deltaLink que empieza AHORA, de modo que los correos antiguos
 * jamás se leen ni se analizan (solo se procesarán los que lleguen tras conectar).
 */
export async function createBaselineDeltaLink(accessToken, { fetchImpl = fetch, now = new Date() } = {}) {
  const since = now.toISOString().replace(/\.\d{3}Z$/, 'Z');
  const first = `${GRAPH}/me/mailFolders/inbox/messages/delta?$select=${MESSAGE_SELECT}&$filter=${encodeURIComponent(
    `receivedDateTime ge ${since}`
  )}`;
  const { deltaLink } = await fetchInboxDelta(accessToken, first, { fetchImpl });
  return deltaLink;
}

/** Lee solo los cambios desde el último deltaLink (nunca la bandeja completa). */
export async function fetchInboxDelta(accessToken, deltaLinkOrUrl, { fetchImpl = fetch } = {}) {
  let url =
    deltaLinkOrUrl ||
    `${GRAPH}/me/mailFolders/inbox/messages/delta?$select=${MESSAGE_SELECT}`;
  const messages = [];
  let deltaLink = null;
  let pages = 0;
  while (url && pages < MAX_DELTA_PAGES) {
    pages += 1;
    const data = await graphFetch(url, accessToken, {
      fetchImpl,
      headers: { Prefer: 'odata.maxpagesize=25' },
    });
    for (const item of data.value || []) messages.push(item);
    if (data['@odata.deltaLink']) {
      deltaLink = data['@odata.deltaLink'];
      url = null;
    } else {
      url = data['@odata.nextLink'] || null;
      if (url) deltaLink = url; // Si cortamos por límite de páginas, continuaremos desde aquí.
    }
  }
  return { messages, deltaLink, pages };
}

export async function createMailSubscription(
  accessToken,
  { clientState, fetchImpl = fetch, cfg = getMicrosoftOAuthConfig() } = {}
) {
  const expiration = new Date(Date.now() + SUBSCRIPTION_MINUTES * 60000).toISOString();
  const data = await graphFetch('/subscriptions', accessToken, {
    fetchImpl,
    method: 'POST',
    body: {
      changeType: 'created',
      notificationUrl: cfg.notificationUrl,
      resource: "me/mailFolders('inbox')/messages",
      expirationDateTime: expiration,
      clientState,
    },
  });
  return { subscriptionId: data.id, expiresAtMs: Date.parse(data.expirationDateTime) || Date.parse(expiration) };
}

export async function renewMailSubscription(accessToken, subscriptionId, { fetchImpl = fetch } = {}) {
  const expiration = new Date(Date.now() + SUBSCRIPTION_MINUTES * 60000).toISOString();
  const data = await graphFetch(`/subscriptions/${encodeURIComponent(subscriptionId)}`, accessToken, {
    fetchImpl,
    method: 'PATCH',
    body: { expirationDateTime: expiration },
  });
  return { subscriptionId, expiresAtMs: Date.parse(data.expirationDateTime) || Date.parse(expiration) };
}

export async function deleteMailSubscription(accessToken, subscriptionId, { fetchImpl = fetch } = {}) {
  if (!subscriptionId) return;
  await graphFetch(`/subscriptions/${encodeURIComponent(subscriptionId)}`, accessToken, {
    fetchImpl,
    method: 'DELETE',
  }).catch(() => {});
}
