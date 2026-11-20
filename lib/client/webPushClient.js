"use client";

/**
 * @file lib/client/webPushClient.js
 * Subproceso completo de notificaciones Web Push, incluido iPhone/iPad:
 *
 *  iOS/iPadOS 16.4+ solo permite Web Push a una web app INSTALADA desde Safari
 *  ("Compartir → Añadir a pantalla de inicio") y abierta desde su icono (standalone).
 *  Además, `Notification.requestPermission()` debe llamarse desde un gesto explícito
 *  (un toque en un botón). Este módulo detecta cada caso y guía el paso que falta.
 */

export function urlBase64ToUint8Array(base64String) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const output = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) output[i] = rawData.charCodeAt(i);
  return output;
}

function parseIOSVersion(ua) {
  const m = ua.match(/OS (\d+)[._](\d+)/);
  return m ? Number(m[1]) + Number(m[2]) / 10 : null;
}

export function detectPushEnvironment() {
  if (typeof window === "undefined" || typeof navigator === "undefined") {
    return { supported: false, step: "unsupported", isIOS: false, isStandalone: false, label: "Navegador" };
  }
  const ua = navigator.userAgent || "";
  const isIOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const isStandalone =
    window.matchMedia?.("(display-mode: standalone)")?.matches || window.navigator.standalone === true;
  const iosVersion = isIOS ? parseIOSVersion(ua) : null;
  const isSafariLike = isIOS && !/CriOS|FxiOS|EdgiOS/.test(ua);
  const hasApis = "Notification" in window && "serviceWorker" in navigator && "PushManager" in window;
  const label = /iPhone/.test(ua) ? "iPhone" : /iPad/.test(ua) ? "iPad" : /Android/i.test(ua) ? "Android" : "Ordenador";

  let step = "ready";
  if (isIOS && iosVersion !== null && iosVersion < 16.4) step = "ios_update";
  else if (isIOS && !isStandalone) step = isSafariLike ? "ios_install" : "ios_open_safari";
  else if (!hasApis) step = "unsupported";
  else if (Notification.permission === "denied") step = "denied";

  return {
    supported: hasApis,
    step,
    isIOS,
    isStandalone,
    iosVersion,
    label,
    permission: hasApis ? Notification.permission : "unsupported",
    deviceLabel: `${label}${isStandalone ? " (app)" : ""}`,
    platform: isIOS ? "ios" : /Android/i.test(ua) ? "android" : "web",
  };
}

async function authHeaders(user) {
  const headers = { "Content-Type": "application/json" };
  if (user && typeof user.getIdToken === "function") {
    const token = await user.getIdToken().catch(() => null);
    if (token) headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

export async function fetchPushStatus(user) {
  const res = await fetch("/api/notifications/push", { headers: await authHeaders(user), cache: "no-store" });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.ok) throw new Error(data?.error || "No se pudo leer el estado de las notificaciones.");
  return data;
}

export async function getThisDeviceSubscription() {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return null;
  const reg = await navigator.serviceWorker.getRegistration("/");
  return reg ? reg.pushManager.getSubscription() : null;
}

/**
 * Activar: DEBE llamarse directamente desde el manejador de un toque/clic.
 * Pide permiso → registra el service worker → suscribe → guarda en el UID.
 */
export async function enablePushOnThisDevice(user) {
  const env = detectPushEnvironment();
  if (env.step !== "ready") return { ok: false, step: env.step };

  const permission = await Notification.requestPermission();
  if (permission !== "granted") return { ok: false, step: permission === "denied" ? "denied" : "dismissed" };

  const status = await fetchPushStatus(user);
  const registration = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
  await navigator.serviceWorker.ready;

  let subscription = await registration.pushManager.getSubscription();
  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(status.vapidPublicKey),
    });
  }

  const headers = await authHeaders(user);
  const res = await fetch("/api/notifications/push", {
    method: "POST",
    headers,
    body: JSON.stringify({
      action: "subscribe",
      subscription: subscription.toJSON(),
      deviceLabel: env.deviceLabel,
      platform: env.platform,
    }),
  });
  if (!res.ok) throw new Error("No se pudo vincular este dispositivo a tu cuenta.");
  await fetch("/api/notifications/push", {
    method: "POST",
    headers,
    body: JSON.stringify({ action: "update_settings", settings: { enabled: true } }),
  }).catch(() => {});
  try {
    localStorage.removeItem(`ygt_push_disabled_${user?.uid || ""}`);
  } catch {}
  return { ok: true, step: "ready" };
}

/** Desactivar: borra la suscripción de este dispositivo y apaga el envío para el UID. */
export async function disablePushForUser(user) {
  const headers = await authHeaders(user);
  const sub = await getThisDeviceSubscription().catch(() => null);
  if (sub) {
    await fetch("/api/notifications/push", {
      method: "POST",
      headers,
      body: JSON.stringify({ action: "unsubscribe", endpoint: sub.endpoint }),
    }).catch(() => {});
    await sub.unsubscribe().catch(() => {});
  }
  await fetch("/api/notifications/push", {
    method: "POST",
    headers,
    body: JSON.stringify({ action: "update_settings", settings: { enabled: false } }),
  });
  try {
    localStorage.setItem(`ygt_push_disabled_${user?.uid || ""}`, "1");
  } catch {}
  return { ok: true };
}

export async function updatePushSettings(user, settings) {
  const res = await fetch("/api/notifications/push", {
    method: "POST",
    headers: await authHeaders(user),
    body: JSON.stringify({ action: "update_settings", settings }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.ok) throw new Error(data?.error || "No se pudo guardar.");
  return data.settings;
}

export { authHeaders };
