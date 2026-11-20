"use client";

/**
 * @file components/account/ProfilePushAndOutlookSection.jsx
 * Controles del perfil para:
 *  1. Activar / desactivar las notificaciones móviles (con el subproceso de iPhone Safari PWA).
 *  2. Conectar la cuenta de la universidad (Outlook / Microsoft 365) y ver las alertas
 *     prioritarias y las que quedan "por leer" (incluidas las que aún no tienen subfaceta).
 */

import React, { useCallback, useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import { useAuth } from "@/contexts/AuthContext";
import useFacets from "@/hooks/useFacets";
import useI18n from "@/hooks/useI18n";
import {
  authHeaders,
  detectPushEnvironment,
  disablePushForUser,
  enablePushOnThisDevice,
  fetchPushStatus,
  getThisDeviceSubscription,
  updatePushSettings,
} from "@/lib/client/webPushClient";
import {
  Bell,
  Check,
  ExternalLink,
  GraduationCap,
  Inbox,
  Mail,
  Share,
  Smartphone,
  Unlink,
} from "lucide-react";

const CATEGORY_LABELS = {
  grade_alert: "Nota publicada",
  due_soon_alert: "Entrega próxima",
  exam_alert: "Examen",
  urgent_notice: "Aviso urgente",
  academic_info: "Académico",
};

function Switch({ checked, disabled, onClick, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-label={label}
      aria-checked={Boolean(checked)}
      disabled={disabled}
      onClick={onClick}
      className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none disabled:opacity-50 ${
        checked ? "bg-neutral-950 dark:bg-white" : "bg-neutral-300 dark:bg-neutral-700"
      }`}
    >
      <span
        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white dark:bg-neutral-950 shadow-sm ring-0 transition duration-200 ease-in-out ${
          checked ? "translate-x-5" : "translate-x-0"
        }`}
      />
    </button>
  );
}

export default function ProfilePushAndOutlookSection() {
  const { user } = useAuth();
  const { facets } = useFacets();
  const { locale } = useI18n();
  const uid = user?.uid || null;

  const [env, setEnv] = useState(() => detectPushEnvironment());
  const [pushEnabled, setPushEnabled] = useState(false);
  const [outlookPushEnabled, setOutlookPushEnabled] = useState(true);
  const [deviceSubscribed, setDeviceSubscribed] = useState(false);
  const [devicesCount, setDevicesCount] = useState(0);
  const [pushBusy, setPushBusy] = useState(false);
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  const [outlookStatus, setOutlookStatus] = useState(null);
  const [alerts, setAlerts] = useState([]);
  const [filter, setFilter] = useState("por_leer");
  const [outlookBusy, setOutlookBusy] = useState(false);

  const subfacetOptions = useMemo(
    () =>
      (facets || []).flatMap((f) =>
        (f.elements || []).map((e) => ({
          key: `${f.id}::${e.id}`,
          facetId: f.id,
          facetName: f.name,
          subfacetId: e.id,
          subfacetName: e.name,
        }))
      ),
    [facets]
  );

  const refreshAll = useCallback(async () => {
    if (!uid) return;
    setEnv(detectPushEnvironment());
    try {
      const [status, sub, outlookRes] = await Promise.all([
        fetchPushStatus(user).catch(() => null),
        getThisDeviceSubscription().catch(() => null),
        fetch("/api/outlook", { headers: await authHeaders(user), cache: "no-store" })
          .then((r) => r.json())
          .catch(() => null),
      ]);
      if (status?.ok) {
        setPushEnabled(Boolean(status.settings?.enabled) && (Boolean(sub) || Number(status.subscribedDevicesCount) > 0));
        setOutlookPushEnabled(status.settings?.outlookAlerts !== false);
        setDevicesCount(Number(status.subscribedDevicesCount) || 0);
      }
      setDeviceSubscribed(Boolean(sub));
      if (outlookRes?.ok) {
        setOutlookStatus(outlookRes.status);
        setAlerts(Array.isArray(outlookRes.alerts) ? outlookRes.alerts : []);
        if (outlookRes.status?.pendingSignal) {
          fetch("/api/outlook", {
            method: "POST",
            headers: await authHeaders(user),
            body: JSON.stringify({ action: "resume_pending", locale }),
          })
            .then((r) => r.json())
            .then((d) => {
              if (d?.result?.stats?.alertsSaved > 0) refreshAll();
            })
            .catch(() => {});
        }
      }
    } catch {}
  }, [uid, user, locale]);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const code = params.get("outlook");
    if (!code) return;
    if (code === "connected") toast.success("Cuenta universitaria conectada");
    else if (code === "denied") toast.error("Conexión cancelada");
    else toast.error("No se pudo conectar la cuenta universitaria");
    params.delete("outlook");
    const qs = params.toString();
    window.history.replaceState({}, "", `${window.location.pathname}${qs ? `?${qs}` : ""}${window.location.hash}`);
  }, []);

  const handleToggleMobilePush = async () => {
    if (pushBusy) return;
    const currentEnv = detectPushEnvironment();
    setEnv(currentEnv);

    if (pushEnabled && deviceSubscribed) {
      setPushBusy(true);
      try {
        await disablePushForUser(user);
        setPushEnabled(false);
        setDeviceSubscribed(false);
        toast.success("Notificaciones móviles desactivadas");
      } catch (err) {
        toast.error(err?.message || "No se pudieron desactivar");
      } finally {
        setPushBusy(false);
      }
      return;
    }

    if (currentEnv.step === "ios_install" || currentEnv.step === "ios_open_safari" || currentEnv.step === "ios_update") {
      setShowIOSGuide(true);
      return;
    }
    if (currentEnv.step === "denied") {
      toast.error("Has bloqueado los permisos en los ajustes del navegador/iPhone.");
      return;
    }

    setPushBusy(true);
    try {
      const res = await enablePushOnThisDevice(user);
      if (res.ok) {
        setPushEnabled(true);
        setDeviceSubscribed(true);
        setShowIOSGuide(false);
        toast.success("Notificaciones móviles activadas en este dispositivo");
        refreshAll();
      } else if (res.step === "denied") {
        toast.error("Permiso de notificaciones denegado");
      }
    } catch (err) {
      toast.error(err?.message || "No se pudieron activar las notificaciones");
    } finally {
      setPushBusy(false);
    }
  };

  const handleToggleOutlookPush = async () => {
    const next = !outlookPushEnabled;
    setOutlookPushEnabled(next);
    try {
      await updatePushSettings(user, { outlookAlerts: next });
      await fetch("/api/outlook", {
        method: "POST",
        headers: await authHeaders(user),
        body: JSON.stringify({ action: "set_alerts_enabled", enabled: next }),
      });
    } catch {
      setOutlookPushEnabled(!next);
    }
  };

  const handleConnectOutlook = async () => {
    setOutlookBusy(true);
    try {
      const res = await fetch("/api/outlook", {
        method: "POST",
        headers: await authHeaders(user),
        body: JSON.stringify({ action: "start_auth", locale }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.url) {
        toast.error(data?.error || "No se pudo iniciar la conexión con Microsoft 365");
        setOutlookBusy(false);
        return;
      }
      window.location.href = data.url;
    } catch {
      toast.error("Error al conectar con Microsoft 365");
      setOutlookBusy(false);
    }
  };

  const handleDisconnectOutlook = async () => {
    setOutlookBusy(true);
    try {
      await fetch("/api/outlook", {
        method: "POST",
        headers: await authHeaders(user),
        body: JSON.stringify({ action: "disconnect" }),
      });
      toast.success("Cuenta universitaria desconectada");
      refreshAll();
    } finally {
      setOutlookBusy(false);
    }
  };

  const handleReadState = async (alertId, read) => {
    const action = read ? "mark_read" : "mark_unread";
    setAlerts((prev) => prev.map((a) => (a.id === alertId ? { ...a, readState: read ? "leido" : "por_leer" } : a)));
    await fetch("/api/outlook", {
      method: "POST",
      headers: await authHeaders(user),
      body: JSON.stringify({ action, alertId }),
    }).catch(() => {});
  };

  const handleAssignSubfacet = async (alertId, value) => {
    const chosen = subfacetOptions.find((o) => o.key === value);
    if (!chosen) return;
    const res = await fetch("/api/outlook", {
      method: "POST",
      headers: await authHeaders(user),
      body: JSON.stringify({ action: "assign_subfacet", alertId, ...chosen }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data?.alert) {
      setAlerts((prev) => prev.map((a) => (a.id === alertId ? data.alert : a)));
      toast.success(`Asignada a ${chosen.subfacetName}`);
    }
  };

  const porLeerCount = alerts.filter((a) => a.readState === "por_leer").length;
  const visibleAlerts = alerts.filter((a) =>
    filter === "por_leer" ? a.readState === "por_leer" : filter === "prioritarias" ? a.isPriority : true
  );

  return (
    <div id="correo-universidad" className="pt-6 border-t border-neutral-200/80 dark:border-white/10 space-y-4 scroll-mt-24">
      <div className="flex items-center gap-2">
        <Smartphone className="w-4 h-4 text-neutral-700 dark:text-neutral-300" />
        <h3 className="text-sm font-bold text-neutral-900 dark:text-white">
          Notificaciones al Móvil y Cuenta Universitaria (Outlook)
        </h3>
      </div>

      {/* 1. Interruptor principal de notificaciones móviles */}
      <div className="p-4 bg-neutral-50/80 dark:bg-neutral-900/50 border border-neutral-200/80 dark:border-white/10 rounded-2xl space-y-3">
        <div className="flex items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <Bell className="w-4 h-4 text-neutral-700 dark:text-neutral-300" />
              <span className="text-sm font-semibold text-neutral-900 dark:text-white">
                Notificaciones en este móvil / app web
              </span>
              {pushEnabled && deviceSubscribed && (
                <span className="ygt-glass-pill ygt-glass-pill-success px-2.5 py-0.5 text-[11px] font-semibold">
                  Activo
                </span>
              )}
              {devicesCount > 0 && (
                <span className="text-[11px] text-neutral-500">
                  ({devicesCount} {devicesCount === 1 ? "dispositivo" : "dispositivos"})
                </span>
              )}
            </div>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
              Solo avisos prioritarios (notas, entregas con subfaceta que vencen pronto y tu agenda del día) con el logo de la app.
            </p>
          </div>
          <Switch
            label="Activar notificaciones móviles"
            checked={pushEnabled && deviceSubscribed}
            disabled={pushBusy}
            onClick={handleToggleMobilePush}
          />
        </div>

        {/* Subproceso guiado para iPhone / iPad (Safari → Añadir a pantalla de inicio) */}
        {(showIOSGuide || (env.isIOS && !env.isStandalone)) && (
          <div className="p-3.5 bg-white dark:bg-neutral-950 border border-neutral-200/90 dark:border-white/10 rounded-xl text-xs text-neutral-700 dark:text-neutral-300 space-y-2">
            <div className="font-semibold text-neutral-900 dark:text-white flex items-center gap-1.5">
              <Share className="w-3.5 h-3.5" />
              Cómo recibir notificaciones en iPhone (app web en Safari)
            </div>
            {env.step === "ios_update" ? (
              <p>Requiere iOS 16.4 o superior. Actualiza tu iPhone en Ajustes → General → Actualización de software.</p>
            ) : (
              <ol className="list-decimal list-inside space-y-1 text-neutral-600 dark:text-neutral-400">
                {env.step === "ios_open_safari" && <li>Abre esta web directamente en <strong>Safari</strong>.</li>}
                <li>
                  Toca el botón <strong>Compartir</strong> de Safari y elige{" "}
                  <strong>«Añadir a pantalla de inicio»</strong>.
                </li>
                <li>Abre la app desde el nuevo icono con nuestro logo en tu pantalla de inicio.</li>
                <li>Vuelve a este perfil y activa el interruptor de arriba para aceptar el permiso de iOS.</li>
              </ol>
            )}
          </div>
        )}
      </div>

      {/* 2. Conexión con la cuenta de la universidad (Outlook / Microsoft 365) */}
      <div className="p-4 bg-neutral-50/80 dark:bg-neutral-900/50 border border-neutral-200/80 dark:border-white/10 rounded-2xl space-y-3">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <GraduationCap className="w-4 h-4 text-neutral-700 dark:text-neutral-300" />
              <span className="text-sm font-semibold text-neutral-900 dark:text-white">
                Correo de la Universidad (Outlook / Microsoft 365)
              </span>
              {outlookStatus?.connected && (
                <span className="ygt-glass-pill ygt-glass-pill-success px-2.5 py-0.5 text-[11px] font-semibold">
                  {outlookStatus.accountEmail || "Conectado"}
                </span>
              )}
            </div>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              La IA solo analiza correos nuevos cuando llega la señal de entrada, descarta promociones sin gastar créditos y relaciona los avisos con tus tareas del aula. Lo que no tenga subfaceta asignada no envía push y queda «por leer».
            </p>
          </div>

          {outlookStatus?.connected ? (
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-2 text-xs text-neutral-600 dark:text-neutral-400">
                <span>Alertas</span>
                <Switch
                  label="Activar alertas de Outlook"
                  checked={outlookPushEnabled && outlookStatus.alertsEnabled !== false}
                  onClick={handleToggleOutlookPush}
                />
              </div>
              <button
                type="button"
                disabled={outlookBusy}
                onClick={handleDisconnectOutlook}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border border-neutral-300 dark:border-white/15 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-white/5"
              >
                <Unlink className="w-3.5 h-3.5" />
                Desconectar
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={outlookBusy}
              onClick={handleConnectOutlook}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-neutral-950 text-white dark:bg-white dark:text-neutral-950 hover:opacity-90 disabled:opacity-50"
            >
              <Mail className="w-3.5 h-3.5" />
              Conectar cuenta universitaria
            </button>
          )}
        </div>

        {/* Bandeja de alertas: "Por leer" vs "Prioritarias" */}
        {(outlookStatus?.connected || alerts.length > 0) && (
          <div className="pt-3 border-t border-neutral-200/70 dark:border-white/10 space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="inline-flex rounded-xl p-0.5 bg-neutral-200/70 dark:bg-white/10 text-xs">
                {[
                  { id: "por_leer", label: `Por leer (${porLeerCount})` },
                  { id: "prioritarias", label: "Prioritarias" },
                  { id: "todas", label: "Todas" },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFilter(tab.id)}
                    className={`px-2.5 py-1 rounded-lg font-medium transition-colors ${
                      filter === tab.id
                        ? "bg-white dark:bg-neutral-900 text-neutral-900 dark:text-white shadow-sm"
                        : "text-neutral-600 dark:text-neutral-400"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              {porLeerCount > 0 && (
                <button
                  type="button"
                  onClick={async () => {
                    setAlerts((prev) => prev.map((a) => ({ ...a, readState: "leido" })));
                    await fetch("/api/outlook", {
                      method: "POST",
                      headers: await authHeaders(user),
                      body: JSON.stringify({ action: "mark_all_read" }),
                    }).catch(() => {});
                  }}
                  className="text-[11px] font-medium text-neutral-600 dark:text-neutral-400 hover:underline"
                >
                  Marcar todo como leído
                </button>
              )}
            </div>

            {visibleAlerts.length === 0 ? (
              <div className="py-5 text-center text-xs text-neutral-500 flex items-center justify-center gap-1.5">
                <Inbox className="w-3.5 h-3.5" />
                No hay correos en esta vista.
              </div>
            ) : (
              <ul className="space-y-2 max-h-80 overflow-y-auto pr-1">
                {visibleAlerts.map((a) => (
                  <li
                    key={a.id}
                    className="p-3 rounded-xl bg-white dark:bg-neutral-950 border border-neutral-200/80 dark:border-white/10 text-xs space-y-1.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="font-semibold text-neutral-900 dark:text-white">
                        {a.summary || a.subject}
                      </div>
                      <div className="flex items-center gap-1.5 flex-shrink-0">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-neutral-100 dark:bg-white/10 text-neutral-700 dark:text-neutral-300">
                          {CATEGORY_LABELS[a.category] || "Académico"}
                        </span>
                        {a.isPriority ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-neutral-900 text-white dark:bg-white dark:text-neutral-950">
                            Prioritaria
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-amber-100/80 text-amber-900 dark:bg-amber-500/15 dark:text-amber-300">
                            {a.subfacetId ? "Por leer" : "Sin subfaceta · Por leer"}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="text-[11px] text-neutral-500 flex items-center gap-2 flex-wrap">
                      {a.from && <span>{a.from}</span>}
                      {a.taskTitle && <span>· Tarea: {a.taskTitle}</span>}
                      {a.subfacetName && (
                        <span>
                          · {a.facetName ? `${a.facetName} › ` : ""}
                          {a.subfacetName}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1 flex-wrap">
                      {!a.subfacetId && subfacetOptions.length > 0 ? (
                        <select
                          aria-label="Asignar subfaceta"
                          defaultValue=""
                          onChange={(e) => handleAssignSubfacet(a.id, e.target.value)}
                          className="text-[11px] px-2 py-1 rounded-lg border border-neutral-200 dark:border-white/15 bg-neutral-50 dark:bg-neutral-900 text-neutral-800 dark:text-neutral-200"
                        >
                          <option value="" disabled>
                            Asignar a subfaceta…
                          </option>
                          {subfacetOptions.map((o) => (
                            <option key={o.key} value={o.key}>
                              {o.facetName} › {o.subfacetName}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span />
                      )}

                      <div className="flex items-center gap-2">
                        {a.webLink && (
                          <a
                            href={a.webLink}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] text-neutral-600 dark:text-neutral-400 hover:underline"
                          >
                            Abrir en Outlook <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => handleReadState(a.id, a.readState === "por_leer")}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-neutral-800 dark:text-neutral-200 hover:underline"
                        >
                          <Check className="w-3 h-3" />
                          {a.readState === "por_leer" ? "Marcar leído" : "Dejar por leer"}
                        </button>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
