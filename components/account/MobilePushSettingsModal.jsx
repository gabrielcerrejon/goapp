"use client";

import React, { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import toast from "react-hot-toast";
import { auth } from "@/lib/firebase/client";
import {
  Bell,
  BellOff,
  BellRing,
  Check,
  Send,
  Smartphone,
  Star,
  X,
} from "lucide-react";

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

function detectDeviceContext() {
  if (typeof navigator === "undefined" || typeof window === "undefined") {
    return { isIOS: false, isStandalone: false, label: "Navegador" };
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
    : "Ordenador";
  return { isIOS, isStandalone, label };
}

export default function MobilePushSettingsModal({
  open,
  onClose,
  importantTasks = [],
  locale = "es-ES",
}) {
  const [mounted, setMounted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [busyAction, setBusyAction] = useState("");
  const [vapidPublicKey, setVapidPublicKey] = useState("");
  const [devicesCount, setDevicesCount] = useState(0);
  const [isThisDeviceSubscribed, setIsThisDeviceSubscribed] = useState(false);
  const [permissionState, setPermissionState] = useState("default");
  const [settings, setSettings] = useState({
    enabled: true,
    notifyImportantTasks: true,
    morningDigest: true,
    minutesBefore: 60,
  });

  const deviceInfo = detectDeviceContext();

  const getHeaders = useCallback(async () => {
    const headers = { "Content-Type": "application/json" };
    if (auth?.currentUser && typeof auth.currentUser.getIdToken === "function") {
      const token = await auth.currentUser.getIdToken();
      if (token) headers.Authorization = `Bearer ${token}`;
    }
    return headers;
  }, []);

  const refreshPushStatus = useCallback(async () => {
    if (!open || typeof window === "undefined") return;
    setLoading(true);
    try {
      if ("Notification" in window) {
        setPermissionState(Notification.permission);
      }
      const headers = await getHeaders();
      const res = await fetch("/api/notifications/push", {
        method: "GET",
        headers,
        cache: "no-store",
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.ok) {
        setVapidPublicKey(data.vapidPublicKey || "");
        setDevicesCount(Number(data.subscribedDevicesCount) || 0);
        if (data.settings) setSettings((prev) => ({ ...prev, ...data.settings }));
      }
      if ("serviceWorker" in navigator && "PushManager" in window) {
        const reg = await navigator.serviceWorker.getRegistration("/");
        if (reg) {
          const existing = await reg.pushManager.getSubscription();
          setIsThisDeviceSubscribed(Boolean(existing));
        } else {
          setIsThisDeviceSubscribed(false);
        }
      }
    } catch {
      // Ignore silent status error
    } finally {
      setLoading(false);
    }
  }, [open, getHeaders]);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (open) {
      refreshPushStatus();
    }
  }, [open, refreshPushStatus]);

  const handleSubscribeThisDevice = async () => {
    if (typeof window === "undefined") return;
    if (!("Notification" in window) || !("serviceWorker" in navigator)) {
      toast.error(
        deviceInfo.isIOS && !deviceInfo.isStandalone
          ? "En iPhone primero pulsa Compartir → Añadir a pantalla de inicio y ábrela desde ahí."
          : "Este navegador no soporta notificaciones Push."
      );
      return;
    }

    setBusyAction("subscribe");
    try {
      const perm = await Notification.requestPermission();
      setPermissionState(perm);
      if (perm !== "granted") {
        toast.error("Permiso de notificaciones denegado en el dispositivo.");
        return;
      }

      if (!("PushManager" in window) || !vapidPublicKey) {
        toast.success("Permiso activado para avisos locales en este navegador.");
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
          applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
        });
      }

      const headers = await getHeaders();
      const res = await fetch("/api/notifications/push", {
        method: "POST",
        headers,
        body: JSON.stringify({
          action: "subscribe",
          subscription: subscription.toJSON(),
          deviceLabel: `${deviceInfo.label}${deviceInfo.isStandalone ? " (PWA)" : ""}`,
          platform: deviceInfo.isIOS ? "ios" : "web",
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || "No se pudo registrar el dispositivo.");
      }

      setIsThisDeviceSubscribed(true);
      setDevicesCount(Number(data.subscribedDevicesCount) || 1);
      toast.success("¡Notificaciones móviles activadas en este dispositivo!");
    } catch (err) {
      toast.error(err?.message || "No se pudieron activar las notificaciones.");
    } finally {
      setBusyAction("");
    }
  };

  const handleUnsubscribeThisDevice = async () => {
    setBusyAction("unsubscribe");
    try {
      let endpoint = "";
      if ("serviceWorker" in navigator) {
        const reg = await navigator.serviceWorker.getRegistration("/");
        const sub = await reg?.pushManager?.getSubscription();
        if (sub) {
          endpoint = sub.endpoint;
          await sub.unsubscribe().catch(() => {});
        }
      }
      if (endpoint) {
        const headers = await getHeaders();
        const res = await fetch("/api/notifications/push", {
          method: "POST",
          headers,
          body: JSON.stringify({ action: "unsubscribe", endpoint }),
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok) setDevicesCount(Number(data.subscribedDevicesCount) || 0);
      }
      setIsThisDeviceSubscribed(false);
      toast.success("Suscripción eliminada de este dispositivo.");
    } catch (err) {
      toast.error(err?.message || "Error al desactivar avisos.");
    } finally {
      setBusyAction("");
    }
  };

  const handleSaveSetting = async (patch) => {
    const next = { ...settings, ...patch };
    setSettings(next);
    try {
      const headers = await getHeaders();
      await fetch("/api/notifications/push", {
        method: "POST",
        headers,
        body: JSON.stringify({
          action: "update_settings",
          settings: { ...next, locale },
        }),
      });
      toast.success("Preferencia de avisos guardada.");
    } catch {
      toast.error("No se pudo guardar la configuración.");
    }
  };

  const handleSendNow = async (isTest = false) => {
    setBusyAction(isTest ? "test" : "notify");
    try {
      const headers = await getHeaders();
      const res = await fetch("/api/notifications/push", {
        method: "POST",
        headers,
        body: JSON.stringify({
          action: isTest ? "send_test" : "notify_important_now",
          locale,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || "No se pudo enviar la notificación.");
      }
      if (data?.sentCount > 0) {
        toast.success(
          `Notificación enviada a ${data.sentCount} ${
            data.sentCount === 1 ? "dispositivo" : "dispositivos"
          }.`
        );
      } else if (data?.skipped === "no_important_tasks") {
        toast("Marca alguna tarea pendiente con ⭐ Importante primero.");
      } else {
        throw new Error(
          "No había ningún dispositivo activo para recibir la notificación."
        );
      }
    } catch (err) {
      // Fallback local browser Notification if permission is granted while open
      if (
        typeof window !== "undefined" &&
        "Notification" in window &&
        Notification.permission === "granted"
      ) {
        const preview =
          importantTasks[0]?.title ||
          "Tienes tareas importantes pendientes en tu Agenda.";
        new Notification("⭐ Recordatorio · YOU GOT THIS", {
          body: preview,
          icon: "/favicon-192x192.png",
        });
        toast.success("Aviso mostrado en este navegador.");
      } else {
        toast.error(err?.message || "No se pudo enviar el aviso.");
      }
    } finally {
      setBusyAction("");
    }
  };

  if (!open || !mounted || typeof document === "undefined") return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[105] flex items-center justify-center bg-black/65 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Notificaciones al móvil de tareas importantes"
      onClick={() => onClose?.()}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="ygt-bezel-shell w-full max-w-lg bg-neutral-100/90 dark:bg-neutral-900/95 border border-neutral-200 dark:border-white/15 shadow-2xl"
      >
        <div className="ygt-bezel-core bg-white dark:bg-[#101216] p-5 sm:p-6 space-y-5">
          {/* Header */}
          <div className="flex items-start justify-between gap-3 pb-3 border-b border-neutral-200/80 dark:border-white/10">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-cyan-600 dark:text-cyan-400">
                <Smartphone className="w-3.5 h-3.5" />
                <span>Avisos Push Móvil</span>
              </div>
              <h2 className="text-lg font-heading font-black uppercase tracking-tight text-neutral-950 dark:text-white">
                Alertas de Tareas Importantes
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onClose?.()}
              className="ygt-glass-icon-btn w-8 h-8"
              aria-label="Cerrar panel de notificaciones"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* iPhone PWA notice */}
          {deviceInfo.isIOS && !deviceInfo.isStandalone && (
            <div className="rounded-xl border border-amber-500/35 bg-amber-500/[0.08] p-3 text-xs text-amber-900 dark:text-amber-200 space-y-1">
              <p className="font-semibold">En iPhone (iOS):</p>
              <p className="leading-relaxed opacity-90">
                Safari exige instalar la web en tu pantalla de inicio para recibir notificaciones Push con el móvil bloqueado: pulsa <strong>Compartir → Añadir a pantalla de inicio</strong> y activa los avisos desde ahí.
              </p>
            </div>
          )}

          {/* Device Subscription Card */}
          <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/80 dark:bg-neutral-950/60 p-4 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                {isThisDeviceSubscribed ? (
                  <span className="w-9 h-9 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                    <BellRing className="w-4 h-4" />
                  </span>
                ) : (
                  <span className="w-9 h-9 rounded-xl bg-neutral-200/70 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300 flex items-center justify-center shrink-0">
                    <Bell className="w-4 h-4" />
                  </span>
                )}
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-neutral-950 dark:text-white truncate">
                    {isThisDeviceSubscribed
                      ? `Este ${deviceInfo.label} ya recibe notificaciones`
                      : `Activar alertas en este ${deviceInfo.label}`}
                  </p>
                  <p className="text-[11px] font-mono text-neutral-500 dark:text-neutral-400">
                    {loading
                      ? "Comprobando..."
                      : `${devicesCount} ${
                          devicesCount === 1 ? "dispositivo vinculado" : "dispositivos vinculados"
                        } · Permiso: ${permissionState}`}
                  </p>
                </div>
              </div>

              {isThisDeviceSubscribed ? (
                <button
                  type="button"
                  disabled={Boolean(busyAction)}
                  onClick={handleUnsubscribeThisDevice}
                  className="ygt-glass-btn px-3 py-1.5 text-[11px] font-semibold gap-1.5 shrink-0"
                >
                  <BellOff className="w-3.5 h-3.5" />
                  <span>Desactivar</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={Boolean(busyAction)}
                  onClick={handleSubscribeThisDevice}
                  className="inline-flex items-center gap-1.5 rounded-full bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 px-4 py-2 text-xs font-heading font-bold uppercase tracking-wider hover:opacity-95 disabled:opacity-50 cursor-pointer shrink-0"
                >
                  <Bell className="w-3.5 h-3.5" />
                  <span>{busyAction === "subscribe" ? "Activando..." : "Activar Push"}</span>
                </button>
              )}
            </div>
          </div>

          {/* Preferences */}
          <div className="space-y-3 text-xs">
            <label className="flex items-center justify-between gap-3 rounded-xl border border-neutral-200/80 dark:border-neutral-800 px-3.5 py-2.5 cursor-pointer">
              <div>
                <p className="font-semibold text-neutral-900 dark:text-white">
                  Resumen matinal diario (08:00)
                </p>
                <p className="text-[11px] text-neutral-500">
                  Recibe un aviso automático cada mañana con tus tareas ⭐ pendientes.
                </p>
              </div>
              <input
                type="checkbox"
                checked={Boolean(settings.morningDigest)}
                onChange={(e) =>
                  handleSaveSetting({ morningDigest: e.target.checked, enabled: true })
                }
                className="h-4 w-4 accent-cyan-600"
              />
            </label>

            <div className="flex items-center justify-between gap-3 rounded-xl border border-neutral-200/80 dark:border-neutral-800 px-3.5 py-2.5">
              <div>
                <p className="font-semibold text-neutral-900 dark:text-white">
                  Antelación antes de la tarea
                </p>
                <p className="text-[11px] text-neutral-500">
                  Ventana previa para recordatorios importantes.
                </p>
              </div>
              <select
                value={settings.minutesBefore || 60}
                onChange={(e) =>
                  handleSaveSetting({ minutesBefore: Number(e.target.value) })
                }
                className="rounded-lg border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 px-2.5 py-1 text-xs font-mono text-neutral-900 dark:text-white"
              >
                <option value={15}>15 min antes</option>
                <option value={30}>30 min antes</option>
                <option value={60}>1 hora antes</option>
                <option value={120}>2 horas antes</option>
                <option value={1440}>1 día antes</option>
              </select>
            </div>
          </div>

          {/* Active Important Tasks Preview */}
          <div className="rounded-xl border border-neutral-200/80 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-950/50 p-3 space-y-2">
            <div className="flex items-center justify-between text-[11px] font-mono">
              <span className="inline-flex items-center gap-1.5 font-semibold text-amber-600 dark:text-amber-400">
                <Star className="w-3.5 h-3.5 fill-current" />
                <span>Tareas importantes activas ({importantTasks.length})</span>
              </span>
            </div>
            {importantTasks.length === 0 ? (
              <p className="text-[11px] text-neutral-500">
                Marca cualquier bloque de tu Calendario o Agenda con la estrella ⭐ para incluirlo en tus alertas móviles.
              </p>
            ) : (
              <ul className="space-y-1 max-h-28 overflow-y-auto text-[11px]">
                {importantTasks.slice(0, 5).map((t) => (
                  <li
                    key={t.id}
                    className="flex items-center justify-between gap-2 text-neutral-700 dark:text-neutral-300"
                  >
                    <span className="truncate font-medium">• {t.title}</span>
                    <span className="shrink-0 font-mono text-[10px] text-neutral-400">
                      {t.dueDate || "Hoy"}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Actions */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
            <button
              type="button"
              disabled={Boolean(busyAction)}
              onClick={() => handleSendNow(true)}
              className="ygt-glass-btn px-3.5 py-2 text-xs font-semibold gap-1.5"
            >
              <Check className="w-3.5 h-3.5" />
              <span>{busyAction === "test" ? "Enviando..." : "Probar notificación"}</span>
            </button>

            <button
              type="button"
              disabled={Boolean(busyAction) || importantTasks.length === 0}
              onClick={() => handleSendNow(false)}
              className="inline-flex items-center gap-1.5 rounded-full bg-cyan-600 hover:bg-cyan-700 text-white px-4 py-2 text-xs font-heading font-bold uppercase tracking-wider disabled:opacity-45 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>
                {busyAction === "notify" ? "Enviando..." : "Enviar importantes al móvil"}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
