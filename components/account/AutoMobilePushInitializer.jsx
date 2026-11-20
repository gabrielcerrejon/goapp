"use client";

import { useEffect, useRef } from "react";
import { useLocale } from "next-intl";
import { useAuth } from "@/contexts/AuthContext";
import { auth } from "@/lib/firebase/client";

function urlBase64ToUint8Array(base64String) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

function getDeviceMeta() {
  if (typeof navigator === "undefined" || typeof window === "undefined") {
    return { deviceLabel: "Navegador", platform: "web" };
  }
  const ua = navigator.userAgent || "";
  const isIOS =
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const isStandalone =
    window.matchMedia?.("(display-mode: standalone)")?.matches ||
    window.navigator.standalone === true;
  const label = /iPhone/.test(ua)
    ? "iPhone"
    : /iPad/.test(ua)
    ? "iPad"
    : /Android/i.test(ua)
    ? "Android"
    : "Navegador";
  return {
    deviceLabel: `${label}${isStandalone ? " (PWA)" : ""}`,
    platform: isIOS ? "ios" : "web",
  };
}

/**
 * Solicita permiso de notificaciones móviles 1 única vez por usuario autenticado al entrar en la app
 * y mantiene vinculada su suscripción Web Push estrictamente a su cuenta (`users/{uid}/pushSubscriptions`).
 */
export default function AutoMobilePushInitializer() {
  const { user } = useAuth();
  const locale = useLocale() || "es-ES";
  const uid = user?.uid || null;
  const runningForUidRef = useRef(null);

  useEffect(() => {
    if (typeof window === "undefined" || !uid) return undefined;
    if (!("Notification" in window)) return undefined;
    if (runningForUidRef.current === uid) return undefined;
    runningForUidRef.current = uid;

    let cancelled = false;
    let cleanupTapFallback = null;

    const getAuthHeaders = async () => {
      const headers = { "Content-Type": "application/json" };
      const currentUser = auth?.currentUser;
      if (currentUser && typeof currentUser.getIdToken === "function") {
        const token = await currentUser.getIdToken().catch(() => null);
        if (token) headers.Authorization = `Bearer ${token}`;
      } else if (user && typeof user.getIdToken === "function") {
        const token = await user.getIdToken().catch(() => null);
        if (token) headers.Authorization = `Bearer ${token}`;
      }
      return headers;
    };

    const syncDeviceSubscriptionForUser = async () => {
      if (cancelled || Notification.permission !== "granted") return;
      if (!("serviceWorker" in navigator) || !("PushManager" in window)) return;

      const sessionSyncKey = `ygt_push_synced_${uid}`;
      const alreadySyncedSession = sessionStorage.getItem(sessionSyncKey) === "1";

      try {
        const headers = await getAuthHeaders();
        if (!headers.Authorization && auth?.currentUser) return;

        if (!alreadySyncedSession) {
          const statusRes = await fetch("/api/notifications/push", {
            method: "GET",
            headers,
            cache: "no-store",
          });
          const statusData = await statusRes.json().catch(() => ({}));
          if (!statusRes.ok || !statusData?.ok || !statusData?.vapidPublicKey) return;
          if (statusData?.settings?.enabled === false) {
            localStorage.setItem(`ygt_push_disabled_${uid}`, "1");
            return;
          }

          const registration = await navigator.serviceWorker.register("/sw.js", {
            scope: "/",
          });
          await navigator.serviceWorker.ready;

          let subscription = await registration.pushManager.getSubscription();
          if (!subscription) {
            subscription = await registration.pushManager.subscribe({
              userVisibleOnly: true,
              applicationServerKey: urlBase64ToUint8Array(statusData.vapidPublicKey),
            });
          }

          const { deviceLabel, platform } = getDeviceMeta();
          const subRes = await fetch("/api/notifications/push", {
            method: "POST",
            headers,
            body: JSON.stringify({
              action: "subscribe",
              subscription: subscription.toJSON(),
              deviceLabel,
              platform,
            }),
          });
          if (subRes.ok) {
            sessionStorage.setItem(sessionSyncKey, "1");
          }
        }

        // Dispara el resumen diario de hoy como máximo 1 vez al día por UID
        const todayKey = new Date().toISOString().slice(0, 10);
        const dailyLocalKey = `ygt_daily_push_checked_${uid}_${todayKey}`;
        if (localStorage.getItem(dailyLocalKey) !== "1") {
          localStorage.setItem(dailyLocalKey, "1");
          await fetch("/api/notifications/push", {
            method: "POST",
            headers,
            body: JSON.stringify({
              action: "daily_today_check",
              locale,
            }),
          }).catch(() => {});
        }
      } catch {
        // Silencioso en background para nunca bloquear la entrada a la app
      }
    };

    const promptOnceAndSync = async () => {
      if (cancelled) return;
      if (localStorage.getItem(`ygt_push_disabled_${uid}`) === "1") return;
      if (Notification.permission === "granted") {
        localStorage.setItem(`ygt_push_prompted_${uid}`, "granted");
        await syncDeviceSubscriptionForUser();
        return;
      }

      if (Notification.permission === "denied") {
        localStorage.setItem(`ygt_push_prompted_${uid}`, "denied");
        return;
      }

      const promptedKey = `ygt_push_prompted_${uid}`;
      if (localStorage.getItem(promptedKey)) {
        return;
      }

      try {
        const perm = await Notification.requestPermission();
        if (cancelled) return;
        if (perm === "granted" || perm === "denied") {
          localStorage.setItem(promptedKey, perm);
          if (perm === "granted") {
            await syncDeviceSubscriptionForUser();
          }
          return;
        }
      } catch {
        // Algunos navegadores móviles (iOS PWA) exigen interacción explícita del usuario
      }

      // Fallback de 1 solo toque si el navegador ignoró la petición automática sin gesto
      if (Notification.permission === "default" && !localStorage.getItem(promptedKey)) {
        const onFirstTap = async () => {
          if (cancelled || localStorage.getItem(promptedKey)) return;
          localStorage.setItem(promptedKey, "1");
          try {
            const tapPerm = await Notification.requestPermission();
            localStorage.setItem(promptedKey, tapPerm || "1");
            if (tapPerm === "granted") {
              await syncDeviceSubscriptionForUser();
            }
          } catch {
            // Ignorar si el navegador no permite push en este contexto
          }
        };
        window.addEventListener("pointerdown", onFirstTap, { once: true, passive: true });
        cleanupTapFallback = () => {
          window.removeEventListener("pointerdown", onFirstTap);
        };
      }
    };

    promptOnceAndSync();

    return () => {
      cancelled = true;
      if (cleanupTapFallback) cleanupTapFallback();
    };
  }, [uid, locale, user]);

  return null;
}
