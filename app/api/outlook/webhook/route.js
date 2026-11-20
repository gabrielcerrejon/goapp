import { NextResponse } from 'next/server';
import { getMicrosoftOAuthConfig } from '@/lib/outlook/graphClient';
import { readSubscriptionIndex } from '@/lib/outlook/outlookStore';
import { hashClientState, safeEqual, signInternalUid } from '@/lib/outlook/signing';
import { markOutlookSignal } from '@/lib/outlook/syncEngine';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 10;

/**
 * Webhook de Microsoft Graph: SOLO recibe la señal "ha llegado correo nuevo".
 * No lee correos ni llama a la IA: marca la señal y delega en /api/outlook/process
 * (Graph exige responder en < 3 s).
 */
export async function POST(request) {
  const url = new URL(request.url);
  const validationToken = url.searchParams.get('validationToken');
  if (validationToken) {
    return new NextResponse(validationToken, { status: 200, headers: { 'Content-Type': 'text/plain' } });
  }

  const body = await request.json().catch(() => ({}));
  const notifications = Array.isArray(body?.value) ? body.value.slice(0, 50) : [];
  const signaledUids = new Set();

  for (const n of notifications) {
    const subscriptionId = String(n?.subscriptionId || '');
    if (!subscriptionId) continue;
    const index = await readSubscriptionIndex(subscriptionId).catch(() => null);
    if (!index?.uid || !index.clientStateHash) continue;
    if (!safeEqual(hashClientState(n.clientState), index.clientStateHash)) continue;
    signaledUids.add(index.uid);
  }

  const cfg = getMicrosoftOAuthConfig();
  const origin = cfg.siteUrl || url.origin;
  await Promise.all(
    Array.from(signaledUids).map(async (uid) => {
      await markOutlookSignal(uid).catch(() => {});
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 1500);
      await fetch(`${origin}/api/outlook/process`, {
        method: 'POST',
        headers: { 'x-outlook-internal': signInternalUid(uid) },
        signal: controller.signal,
      })
        .catch(() => {})
        .finally(() => clearTimeout(timer));
    })
  );

  return new NextResponse(null, { status: 202 });
}
