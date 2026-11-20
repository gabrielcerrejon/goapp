import { NextResponse } from 'next/server';
import { exchangeAuthCode, getMicrosoftOAuthConfig } from '@/lib/outlook/graphClient';
import { verifyOAuthState } from '@/lib/outlook/signing';
import { completeOutlookConnection } from '@/lib/outlook/connection';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 30;

function redirectTo(request, locale, status) {
  const cfg = getMicrosoftOAuthConfig();
  const base = cfg.siteUrl || new URL(request.url).origin;
  const safeLocale = /^[a-z]{2}(-[A-Z]{2})?$/.test(locale) ? locale : 'es-ES';
  return NextResponse.redirect(`${base}/${safeLocale}/account/profile?outlook=${status}#correo-universidad`, 303);
}

export async function GET(request) {
  const url = new URL(request.url);
  const state = verifyOAuthState(url.searchParams.get('state'));
  if (!state) return redirectTo(request, 'es-ES', 'invalid_state');
  if (url.searchParams.get('error')) return redirectTo(request, state.locale, 'denied');

  const code = url.searchParams.get('code');
  if (!code) return redirectTo(request, state.locale, 'missing_code');

  try {
    const tokens = await exchangeAuthCode(code);
    await completeOutlookConnection(state.uid, tokens);
    return redirectTo(request, state.locale, 'connected');
  } catch {
    return redirectTo(request, state.locale, 'error');
  }
}
