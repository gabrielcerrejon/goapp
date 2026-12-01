"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useLocale } from "next-intl";
import toast from "react-hot-toast";
import { useAuth } from "@/contexts/AuthContext";
import useTasks from "@/hooks/useTasks";
import { getTaskCompactPresentation } from "@/lib/campus/taskPresentation";
import {
  AlertTriangle,
  ArrowRight,
  CalendarPlus,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  GraduationCap,
  KeyRound,
  Layers,
  Lock,
  RefreshCw,
  Shield,
  Unlock,
} from "lucide-react";

const CAMPUS_UNIVERSITIES = [
  { id: "urjc", label: "URJC — Universidad Rey Juan Carlos" },
  { id: "upm", label: "UPM — Universidad Politécnica de Madrid" },
  { id: "uam", label: "UAM — Universidad Autónoma de Madrid" },
  { id: "uc3m", label: "UC3M — Aula Global (Carlos III)" },
  { id: "ucm", label: "UCM — Campus Virtual (Complutense)" },
  { id: "comillas", label: "Comillas — SIFO (Pontificia Comillas)" },
  { id: "custom", label: "Otra universidad (Moodle)" },
];

const AUTO_REFRESH_INTERVAL_MS = 15 * 60 * 1000; // 15 min pasivo (el flujo principal es dirigido por eventos de cambios)
const AUTO_EXTENSION_SYNC_COOLDOWN_MS = 10 * 60 * 1000; // Mínimo 10 min entre disparos automáticos a la extensión
const FOCUS_REFRESH_COOLDOWN_MS = 3 * 60 * 1000; // Cooldown de 3 min al volver a la pestaña

function requestExtensionBridge(type, payload = {}, timeoutMs = 400) {
  if (typeof window === "undefined") {
    return Promise.resolve({ ok: false, installed: false });
  }
  const requestId = `ygt_cs_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  return new Promise((resolve) => {
    let settled = false;
    const finish = (res) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      window.removeEventListener("message", onMessage);
      resolve(res);
    };

    const onMessage = (event) => {
      if (event.source !== window) return;
      const d = event.data;
      if (!d || d.source !== "goapp-campus-extension" || d.requestId !== requestId) return;
      finish(d);
    };

    const timer = setTimeout(() => {
      finish({ ok: false, installed: false, timeout: true });
    }, timeoutMs);

    window.addEventListener("message", onMessage);
    window.postMessage(
      {
        source: "goapp-campus-client",
        type,
        requestId,
        ...payload,
      },
      window.location.origin
    );
  });
}

function isDeliverableTask(task) {
  if (!task || task.isFacultyInternal || task.audience === "faculty_internal") return false;
  if (typeof task.deliverableProbability === "number") {
    return (
      task.deliverableProbability > 50 &&
      task.itemKind !== "info_notification" &&
      task.isDeliverable !== false
    );
  }
  return task.isDeliverable !== false && task.itemKind !== "info_notification";
}

function isSubmittedTask(task) {
  return Boolean(task?.isSubmitted || task?.status === "entregada");
}

function isPastUnsubmittedTask(task) {
  if (!task || isSubmittedTask(task)) return false;
  return Boolean(task.isPastDue || task.status === "vencida");
}

function formatShortTimestamp(iso) {
  if (!iso) return "Sin registros";
  try {
    return new Date(iso).toLocaleString("es-ES", {
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

function CopyFieldButton({ value, label }) {
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);
  const [liveText, setLiveText] = useState("");
  const timerRef = useRef(null);
  const lastMsgRef = useRef("");

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const handleCopy = async () => {
    if (!value) return;
    if (timerRef.current) clearTimeout(timerRef.current);
    setCopied(false);
    setFailed(false);
    setLiveText("");

    let ok = false;
    try {
      await navigator.clipboard.writeText(String(value));
      ok = true;
    } catch {
      try {
        const ta = document.createElement("textarea");
        ta.value = String(value);
        ta.setAttribute("readonly", "");
        ta.style.cssText = "position:fixed;inset-block-start:0;opacity:0";
        document.body.append(ta);
        ta.select();
        ok = document.execCommand("copy");
        ta.remove();
      } catch {
        ok = false;
      }
    }

    let msg = ok ? "Copiado" : "Error al copiar";
    if (msg === lastMsgRef.current) msg += "\u00A0";
    lastMsgRef.current = msg;

    setCopied(ok);
    setFailed(!ok);
    requestAnimationFrame(() => setLiveText(msg));

    timerRef.current = setTimeout(() => {
      setCopied(false);
      setFailed(false);
      setLiveText("");
    }, 2000);
  };

  return (
    <span className="relative inline-flex items-center gap-1.5 shrink-0">
      <button
        type="button"
        onClick={handleCopy}
        aria-label={label}
        className="ygt-glass-btn min-w-[28px] min-h-[28px] px-3 py-1 text-[11px] font-sans font-semibold gap-1.5"
      >
        {copied ? (
          <Check className="w-3.5 h-3.5 text-emerald-500" aria-hidden="true" />
        ) : (
          <Copy className="w-3.5 h-3.5" aria-hidden="true" />
        )}
        <span>{copied ? "Copiado" : "Copiar"}</span>
      </button>
      <span
        role="status"
        className={`text-[11px] font-sans font-medium transition-opacity duration-150 ${
          copied || failed ? "opacity-100" : "opacity-0 pointer-events-none w-0 overflow-hidden"
        } ${failed ? "text-red-500" : "text-emerald-600 dark:text-emerald-400"}`}
      >
        {liveText}
      </span>
    </span>
  );
}

export default function CampusSyncPanel({ variant = "full" }) {
  const locale = useLocale() || "es-ES";
  const { user } = useAuth();
  const uid = user?.uid || null;

  const {
    getCampusSyncStatus,
    generateCampusSyncToken,
    revealCampusSyncToken,
    updateCampusSyncSettings,
    reevaluateCampusTasks,
    pushCampusTasksToGoogleCalendar,
    connectGoogleCalendar,
    isPushingCampusCalendar,
    getConfidentialCampusTasks,
    unlockConfidentialCampusArea,
    lockConfidentialCampusArea,
  } = useTasks();

  const [campusData, setCampusData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [generatingToken, setGeneratingToken] = useState(false);
  const [revealingToken, setRevealingToken] = useState(false);
  const [freshToken, setFreshToken] = useState("");
  const [setupOpen, setSetupOpen] = useState(false);
  const [calendarAuthError, setCalendarAuthError] = useState("");
  const [connectingCalendar, setConnectingCalendar] = useState(false);

  const [confidentialOpen, setConfidentialOpen] = useState(false);
  const [confidentialUnlocked, setConfidentialUnlocked] = useState(false);
  const [confidentialTasks, setConfidentialTasks] = useState([]);
  const [confidentialPassword, setConfidentialPassword] = useState("");
  const [confidentialShowPwd, setConfidentialShowPwd] = useState(false);
  const [confidentialLoading, setConfidentialLoading] = useState(false);
  const [confidentialError, setConfidentialError] = useState("");
  const [expandedInfoKeys, setExpandedInfoKeys] = useState({});
  const [extensionConnected, setExtensionConnected] = useState(false);

  const autoRefreshLockRef = useRef(false);
  const lastExtensionTriggerRef = useRef(0);
  const lastFocusRefreshRef = useRef(0);

  const toggleTaskInfo = useCallback((taskKey) => {
    setExpandedInfoKeys((prev) => ({
      ...prev,
      [taskKey]: !prev[taskKey],
    }));
  }, []);

  const loadStatus = useCallback(
    async (force = false) => {
      if (!uid) return null;
      setLoading(true);
      try {
        const res = await getCampusSyncStatus(force);
        if (res?.ok) setCampusData(res);
        return res;
      } catch (err) {
        if (force) {
          toast.error(err?.message || "No se pudo consultar el estado de Campus Sync.");
        }
        return null;
      } finally {
        setLoading(false);
      }
    },
    [uid, getCampusSyncStatus]
  );

  useEffect(() => {
    let active = true;
    if (!uid) {
      setCampusData(null);
      setConfidentialUnlocked(false);
      setConfidentialTasks([]);
      return () => {
        active = false;
      };
    }
    (async () => {
      try {
        const res = await getCampusSyncStatus(false);
        if (active && res?.ok) setCampusData(res);
      } catch {
        // Silent initial mount fallback
      }
    })();
    return () => {
      active = false;
    };
  }, [uid, getCampusSyncStatus]);

  // Lazy-load Confidential Area ONLY when user expands it (0 reads when closed)
  useEffect(() => {
    if (!uid || !confidentialOpen || confidentialUnlocked) return undefined;
    let active = true;
    getConfidentialCampusTasks()
      .then((confRes) => {
        if (active && confRes?.unlocked) {
          setConfidentialUnlocked(true);
          setConfidentialTasks(confRes.tasks || []);
        }
      })
      .catch(() => {
        // Locked by default
      });
    return () => {
      active = false;
    };
  }, [uid, confidentialOpen, confidentialUnlocked, getConfidentialCampusTasks]);

  // Event-driven refresh (extension broadcast) + passive cooldown-gated delta check
  useEffect(() => {
    if (typeof window === "undefined" || !uid) return undefined;
    let cancelled = false;

    const runSilentAutoRefresh = async (probeOnly = false) => {
      if (cancelled || autoRefreshLockRef.current) return;
      if (document.visibilityState === "hidden") return;

      const now = Date.now();
      if (!probeOnly && now - lastFocusRefreshRef.current < FOCUS_REFRESH_COOLDOWN_MS) {
        return;
      }

      autoRefreshLockRef.current = true;
      if (!probeOnly) lastFocusRefreshRef.current = now;

      try {
        const ping = await requestExtensionBridge("PING_EXTENSION", {}, 2000);
        if (!cancelled && ping?.installed) {
          setExtensionConnected(true);
        }

        if (probeOnly) {
          return;
        }

        const extSyncedAtMs = ping?.lastSyncState?.syncedAt
          ? new Date(ping.lastSyncState.syncedAt).getTime()
          : 0;
        const extRecentlySynced =
          Boolean(ping?.lastSyncState?.remoteConnected) &&
          Number.isFinite(extSyncedAtMs) &&
          extSyncedAtMs > 0 &&
          now - extSyncedAtMs < AUTO_EXTENSION_SYNC_COOLDOWN_MS;
        const dueForExtSync =
          !extRecentlySynced &&
          now - lastExtensionTriggerRef.current > AUTO_EXTENSION_SYNC_COOLDOWN_MS;

        let extensionReportedChanges = false;
        if (ping?.installed && ping?.hasToken && dueForExtSync && !ping?.syncInProgress) {
          lastExtensionTriggerRef.current = now;
          const syncRes = await requestExtensionBridge(
            "REQUEST_CAMPUS_SYNC",
            { forceFullRefresh: false, silent: true },
            45000
          );
          extensionReportedChanges = Boolean(syncRes?.ok && !syncRes.result?.summary?.skippedRemoteDueToZeroDelta);
        }

        // Usa caché local + negociación `knownVersion` (0 lecturas de colecciones si no cambió nada)
        const latest = await getCampusSyncStatus(extensionReportedChanges);
        if (!cancelled && latest?.ok) {
          setCampusData(latest);
        }
      } catch {
        // Silent background refresh never disrupts user workflow
      } finally {
        autoRefreshLockRef.current = false;
      }
    };

    const onBridgeMessage = (event) => {
      if (event.source !== window) return;
      const d = event.data;
      if (!d || d.source !== "goapp-campus-extension") return;
      if (d.type === "BRIDGE_READY" && d.installed) {
        setExtensionConnected(true);
      }
      if (d.type === "SYNC_COMPLETED") {
        setExtensionConnected(true);
        window.dispatchEvent(new Event("tasks_updated"));
        window.dispatchEvent(new Event("facetas_updated"));
        getCampusSyncStatus(true)
          .then((res) => {
            if (!cancelled && res?.ok) setCampusData(res);
          })
          .catch(() => {});
      }
    };

    const onVisibilityOrFocus = () => {
      if (document.visibilityState === "visible") {
        runSilentAutoRefresh(false);
      }
    };

    window.addEventListener("message", onBridgeMessage);
    document.addEventListener("visibilitychange", onVisibilityOrFocus);
    window.addEventListener("focus", onVisibilityOrFocus);

    // En montaje solo detecta presencia de extensión sin duplicar peticiones a Firestore
    const probeTimer = setTimeout(() => {
      runSilentAutoRefresh(true);
    }, 1200);
    const intervalId = setInterval(() => {
      runSilentAutoRefresh(false);
    }, AUTO_REFRESH_INTERVAL_MS);

    return () => {
      cancelled = true;
      clearTimeout(probeTimer);
      clearInterval(intervalId);
      window.removeEventListener("message", onBridgeMessage);
      document.removeEventListener("visibilitychange", onVisibilityOrFocus);
      window.removeEventListener("focus", onVisibilityOrFocus);
    };
  }, [uid, getCampusSyncStatus]);

  const handleGenerateToken = async () => {
    setGeneratingToken(true);
    try {
      const res = await generateCampusSyncToken();
      if (res?.token) {
        setFreshToken(res.token);
        setSetupOpen(true);
        toast.success("Token generado. Pégalo en la extensión del navegador.");
        await loadStatus(true);
      }
    } catch (err) {
      toast.error(err?.message || "No se pudo generar el token.");
    } finally {
      setGeneratingToken(false);
    }
  };

  const handleRevealToken = async () => {
    if (freshToken) {
      setFreshToken("");
      return;
    }
    setRevealingToken(true);
    try {
      const res = await revealCampusSyncToken();
      if (res?.token) {
        setFreshToken(res.token);
      } else {
        toast.error(
          "Esta clave antigua se guardó sin copia recuperable. Pulsa «Rotar» una última vez para poder verla siempre sin volver a rotar."
        );
      }
    } catch (err) {
      toast.error(err?.message || "No se pudo mostrar la clave actual.");
    } finally {
      setRevealingToken(false);
    }
  };

  const handleSaveSettings = async (patch, successMessage) => {
    if (!uid) {
      toast.error("Inicia sesión para guardar la configuración.");
      return;
    }
    setSavingSettings(true);
    try {
      const updated = await updateCampusSyncSettings(patch);
      setCampusData((prev) =>
        prev
          ? { ...prev, settings: { ...(prev.settings || {}), ...(updated || patch) } }
          : prev
      );
      if (successMessage) toast.success(successMessage);
    } catch (err) {
      toast.error(err?.message || "No se pudo guardar la configuración.");
    } finally {
      setSavingSettings(false);
    }
  };

  const handleRefresh = async () => {
    if (!uid) {
      toast.error("Inicia sesión para actualizar tus entregas universitarias.");
      return;
    }
    setLoading(true);
    try {
      // Wait for remote acknowledgement before showing a successful refresh.
      const ping = await requestExtensionBridge("PING_EXTENSION", {}, 2500);
      if (!ping?.installed || !ping.hasToken) {
        setSetupOpen(true);
        throw new Error("Abre la extensión y vincúlala con esta app para sincronizar el Aula Virtual.");
      }
      setExtensionConnected(true);
      lastExtensionTriggerRef.current = Date.now();
      const extRes = await requestExtensionBridge(
        "REQUEST_CAMPUS_SYNC", { forceFullRefresh: false, silent: false }, 90000
      );
      if (!extRes?.ok || !extRes.result?.summary?.remoteConnected) {
        const latest = await getCampusSyncStatus(true);
        if (latest?.ok) setCampusData(latest);
        throw new Error(extRes?.result?.message || extRes?.error || (extRes?.timeout
          ? "La extensión sigue sin confirmar el resultado. Consulta su estado en el navegador."
          : "La extensión no confirmó la sincronización con la app."));
      }
      const extSyncSummary = extRes.result.summary;
      if (extSyncSummary.warnings?.length) toast(extSyncSummary.warnings.join(' '));
      const statusRes = await getCampusSyncStatus(true);
      if (statusRes?.ok) setCampusData(statusRes);
      if (statusRes?.syncStatus?.isStale) throw new Error(statusRes.syncStatus.reason || 'Comprueba que la extensión está vinculada a esta cuenta.');

      const hasToken = Boolean(statusRes?.tokenMeta?.hasToken || freshToken);
      const hasSnapshot = Boolean(
        statusRes?.snapshotMeta?.syncedAt || statusRes?.syncStatus?.lastSuccessAt
      );

      if (!hasToken && !hasSnapshot) {
        setSetupOpen(true);
        toast(
          "Aún no has vinculado tu token de extensión. Genéralo abajo y sincroniza desde el Aula Virtual."
        );
        return;
      }

      const reevalRes = await reevaluateCampusTasks(false);
      let finalData = reevalRes?.ok ? reevalRes : statusRes;

      const updatedEvaluated = Array.isArray(finalData?.evaluatedTasks)
        ? finalData.evaluatedTasks
        : [];
      const pendingReady = updatedEvaluated.filter(
        (t) => isDeliverableTask(t) && !isSubmittedTask(t) && !isPastUnsubmittedTask(t)
      );

      let pushedCount = 0;
      let needsGoogleAuth = false;
      if (
        finalData?.settings?.autoAddToGoogleCalendar !== false &&
        pendingReady.length > 0
      ) {
        const pushRes = await pushCampusTasksToGoogleCalendar({ silent: true });
        if (pushRes?.needsGoogleAuth) {
          needsGoogleAuth = true;
        } else if (pushRes?.ok && !pushRes?.skipped) {
          pushedCount = (pushRes.created || 0) + (pushRes.updated || 0);
          if (pushedCount > 0) {
            const refreshed = await getCampusSyncStatus(true);
            if (refreshed?.ok) finalData = refreshed;
          }
        }
      }

      if (finalData?.ok) setCampusData(finalData);
      window.dispatchEvent(new Event("tasks_updated"));
      window.dispatchEvent(new Event("facetas_updated"));

      if (confidentialUnlocked) {
        try {
          const confRes = await getConfidentialCampusTasks();
          if (confRes?.unlocked) {
            setConfidentialTasks(confRes.tasks || []);
          }
        } catch {
          // Keep current state
        }
      }

      const reevaluated = reevalRes?.reevaluatedCount || 0;
      const aiMade = extSyncSummary?.aiCallsMade ?? finalData?.syncStatus?.lastDiff?.aiCallsMade ?? reevaluated;
      const aiSaved = extSyncSummary?.aiCallsSaved ?? finalData?.syncStatus?.lastDiff?.aiCallsSaved ?? 0;

      if (pushedCount > 0) {
        toast.success(
          `Actualizado · ${pendingReady.length} pendientes (>50%) · +${pushedCount} en Google Calendar`
        );
      } else if (needsGoogleAuth && pendingReady.length > 0) {
        toast.success(
          `Actualizado · ${pendingReady.length} pendientes · Pulsa "Añadir entregas a Google Calendar"`
        );
      } else if (aiMade > 0) {
        toast.success(
          `Delta procesado: ${aiMade} novedades con VAXUR AI · ${aiSaved} sin cambios omitidas`
        );
      } else if (hasSnapshot) {
        toast.success(
          `Al día (${pendingReady.length} pendientes) · 0 cambios nuevos${aiSaved > 0 ? ` (${aiSaved} ahorradas en IA)` : ""}`
        );
      } else {
        toast.success(
          "Token activo. Abre tu Aula Virtual y pulsa Sincronizar en la extensión."
        );
      }
    } catch (err) {
      toast.error(err?.message || "No se pudo refrescar Campus Sync.");
    } finally {
      setLoading(false);
    }
  };

  const handlePushCalendar = async () => {
    setCalendarAuthError("");
    try {
      const res = await pushCampusTasksToGoogleCalendar();
      const total = (res?.created || 0) + (res?.updated || 0);
      toast.success(
        total > 0
          ? `Google Calendar: ${res.created} creadas, ${res.updated} actualizadas`
          : "Todas las entregas pendientes (>50%) ya estaban al día en Google Calendar"
      );
      await loadStatus(true);
    } catch (err) {
      const msg = err?.message || "No se pudieron enviar las tareas a Google Calendar.";
      setCalendarAuthError(msg);
      toast.error(msg);
    }
  };

  const handleReconnectGoogleCalendar = async () => {
    setConnectingCalendar(true);
    setCalendarAuthError("");
    try {
      await connectGoogleCalendar();
      toast.success("Google Calendar conectado con permiso de escritura");
      if (pendingDeliverables.length > 0) {
        const res = await pushCampusTasksToGoogleCalendar();
        const total = (res?.created || 0) + (res?.updated || 0);
        if (total > 0) {
          toast.success(`Google Calendar: ${res.created} creadas, ${res.updated} actualizadas`);
        }
        await loadStatus(true);
      }
    } catch (err) {
      const msg = err?.message || "No se pudo autorizar Google Calendar.";
      setCalendarAuthError(msg);
      toast.error(msg);
    } finally {
      setConnectingCalendar(false);
    }
  };

  const handleUnlockConfidential = async (e) => {
    e.preventDefault();
    if (!uid || !confidentialPassword.trim() || confidentialLoading) return;
    setConfidentialLoading(true);
    setConfidentialError("");
    try {
      const res = await unlockConfidentialCampusArea(confidentialPassword);
      setConfidentialUnlocked(true);
      setConfidentialTasks(res?.tasks || []);
      setConfidentialPassword("");
      setConfidentialShowPwd(false);
      toast.success("Área Confidencial desbloqueada");
    } catch (err) {
      const msg = err?.message || "Contraseña incorrecta.";
      setConfidentialError(msg);
      toast.error(msg);
    } finally {
      setConfidentialLoading(false);
    }
  };

  const handleRefreshConfidential = async () => {
    if (!uid || confidentialLoading) return;
    setConfidentialLoading(true);
    setConfidentialError("");
    try {
      const res = await getConfidentialCampusTasks();
      if (res?.unlocked) {
        setConfidentialTasks(res.tasks || []);
      } else {
        setConfidentialUnlocked(false);
        setConfidentialTasks([]);
      }
    } catch (err) {
      toast.error(err?.message || "No se pudo actualizar el Área Confidencial.");
    } finally {
      setConfidentialLoading(false);
    }
  };

  const handleLockConfidential = async () => {
    setConfidentialLoading(true);
    try {
      await lockConfidentialCampusArea();
    } catch {
      // Lock client view even if network request had an issue
    } finally {
      setConfidentialUnlocked(false);
      setConfidentialTasks([]);
      setConfidentialPassword("");
      setConfidentialShowPwd(false);
      setConfidentialError("");
      setConfidentialLoading(false);
      toast.success("Área Confidencial bloqueada");
    }
  };

  const syncStatus = campusData?.syncStatus || {};
  const settings = {
    autoAddToGoogleCalendar: true,
    preferredUniversityId: "urjc",
    deliverableThreshold: 50,
    ...(campusData?.settings || {}),
  };
  const snapshotMeta = campusData?.snapshotMeta || null;
  const evaluatedTasks = (campusData?.evaluatedTasks || []).filter(
    (t) => !t?.isFacultyInternal && t?.audience !== "faculty_internal"
  );
  const summary = campusData?.summary || {
    totalTasks: 0,
    pendingTasks: 0,
    submittedTasks: 0,
    filteredInfoCount: 0,
    filteredPastCount: 0,
    syncedCalendarCount: 0,
  };

  const pendingDeliverables = evaluatedTasks.filter(
    (t) => isDeliverableTask(t) && !isSubmittedTask(t) && !isPastUnsubmittedTask(t)
  );
  const submittedDeliverables = evaluatedTasks.filter(
    (t) => isDeliverableTask(t) && isSubmittedTask(t)
  );
  const visibleDeliverables = [...pendingDeliverables, ...submittedDeliverables];
  const filteredAuditItems = evaluatedTasks.filter(
    (t) => !isDeliverableTask(t) || isPastUnsubmittedTask(t)
  );
  const filteredTotalCount =
    filteredAuditItems.length > 0
      ? filteredAuditItems.length
      : (summary.filteredInfoCount || 0) + (summary.filteredPastCount || 0);

  const hasEverSynced = Boolean(snapshotMeta?.syncedAt || syncStatus?.lastSuccessAt);
  const showStaleAlert =
    syncStatus?.isStale &&
    (hasEverSynced || syncStatus?.status === "AUTH_REQUIRED" || syncStatus?.status === "ERROR");

  const statusBadge = !hasEverSynced && syncStatus?.status !== "AUTH_REQUIRED"
    ? {
        text: campusData?.tokenMeta?.hasToken ? "Token listo" : "Sin vincular",
        cls: "ygt-glass-pill",
        dot: campusData?.tokenMeta?.hasToken ? "bg-cyan-500" : "bg-neutral-400",
      }
    : syncStatus?.isStale
    ? {
        text: "Desactualizado",
        cls: "ygt-glass-pill ygt-glass-pill-warn",
        dot: "bg-amber-500",
      }
    : {
        text: "Sincronizado",
        cls: "ygt-glass-pill ygt-glass-pill-success",
        dot: "bg-emerald-500",
      };

  // Minimal status indicator for OverviewWorkspace (quiet green/amber/neutral dot + label)
  if (variant === "indicator") {
    return (
      <Link
        href={`/${locale}/account/calendar#campus-sync`}
        title={showStaleAlert && syncStatus.reason ? syncStatus.reason : `Campus Sync: ${statusBadge.text}`}
        aria-label={`Estado de Campus Sync: ${statusBadge.text}. Ir a gestionar Campus Sync`}
        className="inline-flex items-center gap-2 min-h-[44px] px-2 -mx-2 rounded-lg text-sm font-medium text-neutral-600 dark:text-neutral-400 hover:text-[var(--accent-strong)] transition-colors shrink-0"
      >
        <span
          className={`w-2 h-2 rounded-full shrink-0 ${statusBadge.dot}`}
          aria-hidden="true"
        />
        <span>{statusBadge.text}</span>
      </Link>
    );
  }

  // Compact banner for OverviewWorkspace
  if (variant === "compact") {
    return (
      <section className="ygt-enter ygt-stagger-1 ygt-bezel-shell bg-neutral-100/80 dark:bg-white/[0.04] border border-neutral-200/80 dark:border-white/10">
        <div className="ygt-bezel-core bg-white dark:bg-neutral-900/95 border border-neutral-200/70 dark:border-white/[0.08] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <span className="ygt-glass-icon-btn ygt-glass-pill-accent w-9 h-9 shrink-0 mt-0.5 pointer-events-none">
              <GraduationCap className="w-4 h-4" />
            </span>
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-sans font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                  Universidad · Campus Sync
                </span>
                <span className={`${statusBadge.cls} text-[11px] font-semibold px-2.5 py-0.5 gap-1.5`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${statusBadge.dot}`} aria-hidden="true" />
                  <span>{statusBadge.text}</span>
                </span>
              </div>
              {showStaleAlert ? (
                <p className="text-xs font-sans font-medium text-amber-700 dark:text-amber-300">
                  {syncStatus.reason}
                </p>
              ) : (
                <p className="text-xs sm:text-sm font-sans font-medium text-neutral-800 dark:text-neutral-200 tabular-nums">
                  {hasEverSynced
                    ? `${pendingDeliverables.length} pendientes (>50%) · ${submittedDeliverables.length} completadas · ${summary.syncedCalendarCount} en Google Calendar`
                    : "Conecta la extensión de Chrome, Edge u Opera para importar entregas filtradas por VAXUR AI."}
                </p>
              )}
            </div>
          </div>

          <Link
            href={`/${locale}/account/calendar#campus-sync`}
            className="ygt-glass-btn gap-2 px-4 py-2 text-xs font-heading font-bold uppercase tracking-wider shrink-0 self-start sm:self-center"
          >
            <span>Gestionar Campus</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </section>
    );
  }

  const isUniversityView = variant === "university";

  // Full / University section
  return (
    <section
      id={isUniversityView ? "campus-sync-university" : "campus-sync"}
      className="ygt-enter ygt-stagger-2 ygt-bezel-shell bg-neutral-100/80 dark:bg-white/[0.04] border border-neutral-200/80 dark:border-white/10"
    >
      <div className="ygt-bezel-core bg-white dark:bg-neutral-900/95 border border-neutral-200/70 dark:border-white/[0.08] p-5 sm:p-7 space-y-5">
        {/* Header & Primary Action */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-sans uppercase tracking-wider text-cyan-600 dark:text-cyan-400 font-semibold">
                <span className="w-2 h-2 rounded-full bg-cyan-500" aria-hidden="true" />
                <span>
                  {isUniversityView ? "Extensión & Filtro IA" : "Universidad · Campus Sync"}
                </span>
              </span>
              <span className={`${statusBadge.cls} text-[11px] font-semibold px-2.5 py-0.5 gap-1.5`}>
                <span className={`w-1.5 h-1.5 rounded-full ${statusBadge.dot}`} aria-hidden="true" />
                <span>{statusBadge.text}</span>
              </span>
              {syncStatus.lastSuccessAt && (
                <span className="text-[11px] font-sans text-neutral-400 tabular-nums">
                  Sync: {formatShortTimestamp(syncStatus.lastSuccessAt)}
                </span>
              )}
              <span className="text-[11px] font-sans text-neutral-400">
                · {extensionConnected ? "Auto-refresco 60s (Extensión activa)" : "Auto-refresco 60s"}
              </span>
              {syncStatus.lastDiff && (
                <span className="text-[11px] font-sans text-neutral-400 tabular-nums">
                  · Resta IA: {syncStatus.lastDiff.aiCallsMade || 0} proc. / {syncStatus.lastDiff.aiCallsSaved || 0} omit.
                </span>
              )}
              {snapshotMeta?.university?.name && (
                <span className="text-[11px] font-sans text-neutral-400">
                  · {snapshotMeta.university.name}
                </span>
              )}
            </div>
            <h2 className="text-lg sm:text-xl font-heading font-black uppercase tracking-tight text-neutral-950 dark:text-white">
              Aula Virtual &amp; Triaje VAXUR AI
            </h2>
            <p className="text-xs font-sans text-neutral-500 dark:text-neutral-400 max-w-2xl leading-relaxed">
              VAXUR AI evalúa cada ítem del Aula Virtual: solo las entregas reales (&gt;50% probabilidad y plazo futuro) se sincronizan con Google Calendar usando el color de tu calendario; las completadas aparecen tachadas.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleRefresh}
              disabled={loading}
              aria-label="Actualizar y evaluar entregas con VAXUR AI"
              className="ygt-glass-btn min-h-[36px] px-4 py-2 text-xs font-sans font-semibold gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              <span>{loading ? "Sincronizando..." : "Refrescar"}</span>
            </button>

            <button
              type="button"
              onClick={handlePushCalendar}
              disabled={isPushingCampusCalendar || pendingDeliverables.length === 0}
              title={
                pendingDeliverables.length === 0
                  ? "No hay entregas pendientes (>50% futuras) para enviar"
                  : "Enviar entregas pendientes (>50%) a Google Calendar"
              }
              className="min-h-[36px] pl-4 pr-4 py-2 rounded-full bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 text-xs font-heading font-bold uppercase tracking-wider hover:opacity-95 active:scale-[0.98] disabled:opacity-45 transition-[transform,opacity] duration-150 inline-flex items-center gap-2 cursor-pointer"
            >
              <CalendarPlus className="w-3.5 h-3.5" />
              <span>
                {isPushingCampusCalendar
                  ? "Enviando..."
                  : "Añadir entregas a Google Calendar"}
              </span>
            </button>
          </div>
        </div>

        {/* Google Calendar Permission Error Banner */}
        {calendarAuthError && (
          <div
            role="alert"
            className="rounded-2xl border border-red-500/35 bg-red-500/[0.07] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 font-sans"
          >
            <div className="flex items-start gap-2.5 text-xs">
              <AlertTriangle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <p className="font-semibold text-red-800 dark:text-red-200">
                  Permiso de Google Calendar necesario
                </p>
                <p className="text-red-700/90 dark:text-red-300/90 leading-snug">
                  {calendarAuthError}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleReconnectGoogleCalendar}
              disabled={connectingCalendar}
              className="ygt-glass-btn min-h-[32px] px-3.5 py-1.5 text-xs font-sans font-semibold gap-1.5 shrink-0 self-start sm:self-center"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${connectingCalendar ? "animate-spin" : ""}`} />
              <span>{connectingCalendar ? "Conectando..." : "Autorizar Google Calendar"}</span>
            </button>
          </div>
        )}

        {/* Non-blocking Stale Session Alert */}
        {showStaleAlert && (
          <div
            role="status"
            className="rounded-2xl border border-amber-500/35 bg-amber-500/[0.08] px-4 py-3 flex items-start gap-3"
          >
            <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div className="space-y-0.5 text-xs font-sans">
              <p className="font-semibold text-amber-800 dark:text-amber-200">
                Resultados desactualizados
              </p>
              <p className="text-amber-700/90 dark:text-amber-300/90">
                {syncStatus.reason}{" "}
                {syncStatus.lastSuccessAt && (
                  <span className="font-sans tabular-nums">
                    (Última válida: {formatShortTimestamp(syncStatus.lastSuccessAt)})
                  </span>
                )}
              </p>
            </div>
          </div>
        )}

        {/* Configuración de Extensión y Google Calendar Automático */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 rounded-2xl border border-neutral-200/80 dark:border-white/10 bg-neutral-50/85 dark:bg-neutral-950/60 p-4">
          <div className="space-y-1.5">
            <label
              htmlFor={`campus-univ-${variant}`}
              className="block text-[11px] font-sans font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400"
            >
              Universidad predeterminada
            </label>
            <select
              id={`campus-univ-${variant}`}
              value={settings.preferredUniversityId || "urjc"}
              disabled={savingSettings}
              onChange={(e) =>
                handleSaveSettings(
                  { preferredUniversityId: e.target.value },
                  "Universidad guardada para la extensión."
                )
              }
              className="w-full min-h-[38px] px-3 py-2 rounded-xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-neutral-900 text-xs font-sans font-medium text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-1 focus:ring-neutral-900 dark:focus:ring-white disabled:opacity-60"
            >
              {CAMPUS_UNIVERSITIES.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.label}
                </option>
              ))}
            </select>
            <p className="text-[11px] font-sans text-neutral-500 dark:text-neutral-400">
              Criterio IA activo: &gt;{settings.deliverableThreshold || 50}% entregabilidad.
            </p>
          </div>

          <div className="flex items-center justify-between gap-3 md:border-l md:border-neutral-200/70 md:dark:border-white/10 md:pl-4">
            <div className="space-y-1 font-sans">
              <p className="text-xs font-semibold text-neutral-900 dark:text-white">
                Auto-añadir entregas a Google Calendar
              </p>
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400 leading-snug">
                Solo tareas futuras con &gt;50% de entregabilidad según VAXUR AI. Se omiten avisos y fechas vencidas.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.autoAddToGoogleCalendar !== false}
              aria-label="Activar o desactivar envío automático a Google Calendar"
              disabled={savingSettings}
              onClick={() => {
                const nextVal = !(settings.autoAddToGoogleCalendar !== false);
                handleSaveSettings(
                  { autoAddToGoogleCalendar: nextVal },
                  nextVal
                    ? "Auto-sincronización con Google Calendar activada."
                    : "Auto-sincronización con Google Calendar pausada."
                );
              }}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors duration-200 cursor-pointer disabled:opacity-50 ${
                settings.autoAddToGoogleCalendar !== false
                  ? "bg-neutral-950 dark:bg-white border-neutral-950 dark:border-white"
                  : "bg-neutral-200 dark:bg-neutral-800 border-neutral-300 dark:border-white/15"
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full transition-transform duration-200 ${
                  settings.autoAddToGoogleCalendar !== false
                    ? "translate-x-6 bg-white dark:bg-neutral-950"
                    : "translate-x-1 bg-white dark:bg-neutral-300"
                }`}
              />
            </button>
          </div>
        </div>

        {/* Metrics Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-sans">
          <div className="ygt-mobile-flat p-3.5 rounded-2xl bg-neutral-50/90 dark:bg-neutral-950/65 border border-neutral-200/70 dark:border-white/10">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
              Pendientes (&gt;50%)
            </span>
            <p className="text-lg font-heading font-black text-cyan-600 dark:text-cyan-400 tabular-nums mt-0.5">
              {pendingDeliverables.length}
            </p>
          </div>
          <div className="ygt-mobile-flat p-3.5 rounded-2xl bg-neutral-50/90 dark:bg-neutral-950/65 border border-neutral-200/70 dark:border-white/10">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
              Entregadas
            </span>
            <p className="text-lg font-heading font-black text-emerald-600 dark:text-emerald-400 tabular-nums mt-0.5">
              {submittedDeliverables.length}
            </p>
          </div>
          <div className="ygt-mobile-flat p-3.5 rounded-2xl bg-neutral-50/90 dark:bg-neutral-950/65 border border-neutral-200/70 dark:border-white/10">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
              En Google Calendar
            </span>
            <p className="text-lg font-heading font-black text-neutral-950 dark:text-white tabular-nums mt-0.5">
              {summary.syncedCalendarCount || 0}
            </p>
          </div>
          <div className="ygt-mobile-flat p-3.5 rounded-2xl bg-neutral-50/90 dark:bg-neutral-950/65 border border-neutral-200/70 dark:border-white/10">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
              Filtradas IA
            </span>
            <p className="text-lg font-heading font-black text-neutral-600 dark:text-neutral-300 tabular-nums mt-0.5">
              {filteredTotalCount}
            </p>
          </div>
        </div>

        {/* Deliverables List: Compact nomenclature + general concept + deadline + "Más info" */}
        {visibleDeliverables.length > 0 ? (
          <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
            {visibleDeliverables.map((t) => {
              const submitted = isSubmittedTask(t);
              const p = getTaskCompactPresentation(t);
              const isExpanded = Boolean(expandedInfoKeys[t.taskKey]);
              const prob =
                typeof t.deliverableProbability === "number"
                  ? Math.round(t.deliverableProbability)
                  : null;

              return (
                <div
                  key={t.taskKey}
                  className={`p-3.5 rounded-2xl border space-y-3 transition-opacity ${
                    submitted
                      ? "bg-neutral-50/50 dark:bg-neutral-950/35 border-neutral-200/60 dark:border-white/[0.06] opacity-75"
                      : "bg-neutral-50/85 dark:bg-neutral-950/65 border-neutral-200/80 dark:border-white/10"
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="min-w-0 flex flex-wrap items-center gap-2">
                      {submitted ? (
                        <CheckCircle2
                          className="w-3.5 h-3.5 text-emerald-500 shrink-0"
                          aria-hidden="true"
                        />
                      ) : (
                        <span
                          className="w-2 h-2 rounded-full bg-cyan-500 shrink-0"
                          aria-hidden="true"
                        />
                      )}
                      <p
                        className={`text-xs sm:text-[13px] font-rounded font-semibold truncate ${
                          submitted
                            ? "line-through text-neutral-400 dark:text-neutral-500"
                            : "text-neutral-900 dark:text-white"
                        }`}
                      >
                        <span className="font-bold text-cyan-700 dark:text-cyan-400">
                          {p.courseAbbr};
                        </span>{" "}
                        <span>{p.generalConcept}</span>
                      </p>
                      {submitted && (
                        <span className="ygt-glass-pill ygt-glass-pill-success text-[11px] font-semibold px-2.5 py-0.5 shrink-0">
                          Entregada
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`text-[11px] font-rounded tabular-nums inline-flex items-center gap-1 ${
                          submitted
                            ? "line-through text-neutral-400 dark:text-neutral-500"
                            : "text-neutral-600 dark:text-neutral-300"
                        }`}
                      >
                        <Clock className="w-3 h-3 opacity-60" aria-hidden="true" />
                        {p.dueFormatted}
                      </span>

                      {!submitted && t.calendarEventId && (
                        <span className="ygt-glass-pill ygt-glass-pill-accent text-[11px] font-semibold px-2.5 py-0.5">
                          Google Calendar
                        </span>
                      )}

                      <button
                        type="button"
                        onClick={() => toggleTaskInfo(t.taskKey)}
                        aria-expanded={isExpanded}
                        className="ygt-glass-btn min-h-[28px] px-3 py-1 text-[11px] font-rounded font-semibold"
                      >
                        {isExpanded ? "Ocultar info" : "Más info"}
                      </button>
                    </div>
                  </div>

                  {/* Desplegable "Más info": Info tal cual del Aula Virtual, profesor, detalles e "Ir a la tarea" */}
                  {isExpanded && (
                    <div className="pt-3 border-t border-neutral-200/70 dark:border-white/[0.08] grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs font-rounded text-neutral-600 dark:text-neutral-300">
                      <div className="space-y-1">
                        <span className="block text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                          Asignatura (Aula Virtual)
                        </span>
                        <p className="font-medium text-neutral-900 dark:text-white break-words">
                          {p.rawCourseName}
                        </p>
                      </div>

                      <div className="space-y-1">
                        <span className="block text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                          Profesorado
                        </span>
                        <p className="font-medium text-neutral-900 dark:text-white break-words">
                          {p.professor}
                        </p>
                      </div>

                      <div className="space-y-1 sm:col-span-2">
                        <span className="block text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                          Tarea y detalles en el Aula
                        </span>
                        <p className="font-semibold text-neutral-900 dark:text-white">
                          {p.rawTaskTitle}
                        </p>
                        <p className="text-[11px] text-neutral-500 dark:text-neutral-400 leading-relaxed">
                          Plazo original: {p.fullDueText}
                          {p.submissionStatus ? ` · Estado: ${p.submissionStatus}` : ""}
                          {prob !== null ? ` · ${prob}% entregable` : ""}
                        </p>
                        {p.rawDetails && (
                          <p className="text-[11px] text-neutral-500 dark:text-neutral-400 leading-relaxed">
                            {p.rawDetails}
                          </p>
                        )}
                      </div>

                      {p.moodleUrl && (
                        <div className="sm:col-span-2 pt-1 flex justify-end">
                          <a
                            href={p.moodleUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="ygt-glass-btn min-h-[32px] px-3.5 py-1.5 text-xs font-rounded font-semibold gap-1.5 text-neutral-900 dark:text-white"
                          >
                            <span>Ir a la tarea</span>
                            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                          </a>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-neutral-300 dark:border-neutral-700 px-4 py-6 text-center space-y-1 font-sans">
            <p className="text-xs font-medium text-neutral-600 dark:text-neutral-300">
              {evaluatedTasks.length > 0
                ? "No quedan entregas pendientes (>50% y fecha futura); los avisos informativos o plazos vencidos han sido filtrados."
                : "Aún no hay entregas universitarias pendientes en este registro."}
            </p>
            <p className="text-[11px] text-neutral-400">
              {campusData?.tokenMeta?.hasToken
                ? "Pulsa Sincronizar en la extensión mientras tengas tu Aula Virtual abierta y luego Refrescar."
                : "Abre el desplegable inferior para generar tu token y conectar la extensión en Chrome, Edge u Opera."}
            </p>
          </div>
        )}

        {/* Filter Audit Disclosure (info <=50% & past-due items excluded from agenda/calendar) */}
        {filteredTotalCount > 0 && (
          <details className="rounded-2xl border border-neutral-200/70 dark:border-white/[0.08] bg-neutral-50/60 dark:bg-neutral-950/45 px-4 py-2.5 font-sans">
            <summary className="text-[11px] text-neutral-500 dark:text-neutral-400 cursor-pointer select-none flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  Ocultos por filtro VAXUR AI / plazo vencido ({filteredTotalCount})
                </span>
              </span>
              <span className="text-[11px] font-medium">Ver detalle</span>
            </summary>
            {filteredAuditItems.length > 0 && (
              <div className="pt-3 space-y-1.5 max-h-[180px] overflow-y-auto">
                {filteredAuditItems.slice(0, 15).map((item) => (
                  <div
                    key={item.taskKey}
                    className="flex items-center justify-between gap-2 text-[11px] text-neutral-500 dark:text-neutral-400 py-1 border-t border-neutral-200/50 dark:border-white/[0.05] first:border-t-0"
                  >
                    <span className="truncate">
                      {item.title}
                      {item.classificationReason ? ` — ${item.classificationReason}` : ""}
                    </span>
                    <span className="ygt-glass-pill px-2 py-0.5 text-[10px] font-medium shrink-0 tabular-nums">
                      {!isDeliverableTask(item)
                        ? `Aviso ${Math.round(item.deliverableProbability ?? 0)}%`
                        : "Plazo vencido"}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </details>
        )}

        {/* Secondary Setup behind Controlled Native Disclosure */}
        <details
          open={setupOpen}
          onToggle={(e) => setSetupOpen(e.currentTarget.open)}
          className="rounded-2xl border border-neutral-200/80 dark:border-white/10 bg-neutral-50/70 dark:bg-neutral-950/55 px-4 py-3"
        >
          <summary className="text-xs font-heading font-bold uppercase tracking-wider text-neutral-800 dark:text-neutral-200 cursor-pointer select-none flex items-center justify-between gap-2">
            <span>Conectar extensión de navegador (Chrome · Edge · Opera)</span>
            <span className="text-[11px] font-sans text-neutral-400 font-normal">
              URJC · UPM · UAM · UC3M · UCM · Comillas
            </span>
          </summary>

          <div className="pt-4 space-y-4 text-xs font-sans text-neutral-600 dark:text-neutral-300">
            <div className="p-3 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200/70 dark:border-white/10 space-y-2">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="space-y-0.5">
                  <span className="text-[11px] font-sans font-semibold uppercase tracking-wider text-neutral-500">
                    Token de vinculación
                  </span>
                  <p className="text-[11px] text-neutral-400">
                    La extensión se conecta automáticamente con esta app; solo pega este token.
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  {freshToken && <CopyFieldButton value={freshToken} label="Copiar token" />}
                  {campusData?.tokenMeta?.hasToken && (
                    <button
                      type="button"
                      onClick={handleRevealToken}
                      disabled={revealingToken || generatingToken}
                      className="ygt-glass-btn min-h-[28px] px-2.5 py-1 rounded-full text-[11px] font-heading font-bold uppercase tracking-wider inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      {freshToken ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                      <span>
                        {revealingToken ? "Cargando..." : freshToken ? "Ocultar" : "Ver clave"}
                      </span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleGenerateToken}
                    disabled={generatingToken || revealingToken}
                    className="min-h-[28px] px-3 py-1 rounded-full bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 text-[11px] font-heading font-bold uppercase tracking-wider active:scale-[0.98] disabled:opacity-50 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <KeyRound className="w-3 h-3" />
                    <span>
                      {generatingToken
                        ? "Generando..."
                        : campusData?.tokenMeta?.hasToken
                        ? "Rotar"
                        : "Generar"}
                    </span>
                  </button>
                </div>
              </div>
              <code className="block font-mono text-[11px] text-neutral-900 dark:text-neutral-100 break-all">
                {freshToken ||
                  (campusData?.tokenMeta?.hasToken
                    ? `Token activo (${campusData.tokenMeta.tokenPrefix}) — pulsa «Ver clave» para mostrarla sin rotar`
                    : "Pulsa Generar para obtener tu token privado")}
              </code>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400 leading-relaxed">
                Descarga el paquete, descomprímelo y cárgalo en <code className="font-mono">chrome://extensions</code>,{" "}
                <code className="font-mono">edge://extensions</code> u <code className="font-mono">opera://extensions</code>{" "}
                con Modo de desarrollador activo.
              </p>
              <a
                href="/downloads/campus-sync-extension.zip"
                download="campus-sync-extension.zip"
                className="ygt-glass-btn min-h-[34px] px-4 py-1.5 text-xs font-sans font-semibold gap-1.5 shrink-0 self-start sm:self-center"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Descargar extensión (.zip)</span>
              </a>
            </div>
          </div>
        </details>

        {/* Área Confidencial — Tareas internas docentes protegidas en servidor */}
        <details
          open={confidentialOpen}
          onToggle={(e) => setConfidentialOpen(e.currentTarget.open)}
          className="rounded-2xl border border-neutral-200/80 dark:border-white/10 bg-neutral-50/70 dark:bg-neutral-950/55 px-4 py-3 font-sans"
        >
          <summary className="text-xs font-heading font-bold uppercase tracking-wider text-neutral-800 dark:text-neutral-200 cursor-pointer select-none flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2">
              {confidentialUnlocked ? (
                <Unlock className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
              ) : (
                <Lock className="w-3.5 h-3.5 text-neutral-500 dark:text-neutral-400" aria-hidden="true" />
              )}
              <span>Área Confidencial</span>
            </span>
            {confidentialUnlocked ? (
              <span className="ygt-glass-pill ygt-glass-pill-accent text-[11px] font-semibold px-2.5 py-0.5 tabular-nums">
                Desbloqueada · {confidentialTasks.length}
              </span>
            ) : (
              <span className="ygt-glass-pill text-[11px] font-medium px-2.5 py-0.5">
                Acceso docente
              </span>
            )}
          </summary>

          <div className="pt-4 space-y-3">
            {!confidentialUnlocked ? (
              <form onSubmit={handleUnlockConfidential} className="space-y-2.5">
                <p className="text-[11px] text-neutral-500 dark:text-neutral-400 leading-relaxed">
                  Contiene avisos y tareas internas de profesorado (subida de diapositivas, gestión de materiales y bloques docentes), ocultos por defecto para usuarios normales.
                </p>
                <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                  <div className="relative flex-1">
                    <input
                      type={confidentialShowPwd ? "text" : "password"}
                      value={confidentialPassword}
                      onChange={(e) => {
                        setConfidentialPassword(e.target.value);
                        if (confidentialError) setConfidentialError("");
                      }}
                      placeholder="Introduce la contraseña docente"
                      autoComplete="off"
                      aria-label="Contraseña del Área Confidencial"
                      className="w-full min-h-[38px] pl-3.5 pr-10 py-2 rounded-xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-neutral-900 text-xs font-sans text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-1 focus:ring-neutral-900 dark:focus:ring-white"
                    />
                    <button
                      type="button"
                      onClick={() => setConfidentialShowPwd((prev) => !prev)}
                      aria-label={confidentialShowPwd ? "Ocultar contraseña" : "Mostrar contraseña"}
                      className="ygt-glass-icon-btn w-7 h-7 absolute right-1.5 top-1/2 -translate-y-1/2 text-neutral-500 dark:text-neutral-400"
                    >
                      {confidentialShowPwd ? (
                        <EyeOff className="w-3.5 h-3.5" />
                      ) : (
                        <Eye className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                  <button
                    type="submit"
                    disabled={confidentialLoading || !confidentialPassword.trim()}
                    className="ygt-glass-btn min-h-[38px] px-4 py-2 text-xs font-heading font-bold uppercase tracking-wider gap-1.5 shrink-0 disabled:opacity-50"
                  >
                    <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{confidentialLoading ? "Verificando..." : "Desbloquear"}</span>
                  </button>
                </div>
                {confidentialError && (
                  <p role="alert" className="text-[11px] font-medium text-red-600 dark:text-red-400">
                    {confidentialError}
                  </p>
                )}
              </form>
            ) : (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-neutral-200/70 dark:border-white/[0.08]">
                  <span className="inline-flex items-center gap-1.5 text-[11px] text-neutral-500 dark:text-neutral-400">
                    <Shield className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
                    <span>Uso exclusivo docente · Excluido de Google Calendar y vista pública</span>
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleRefreshConfidential}
                      disabled={confidentialLoading}
                      className="ygt-glass-btn min-h-[30px] px-3 py-1 text-[11px] font-sans font-semibold gap-1.5"
                    >
                      <RefreshCw className={`w-3 h-3 ${confidentialLoading ? "animate-spin" : ""}`} />
                      <span>Actualizar</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleLockConfidential}
                      disabled={confidentialLoading}
                      className="ygt-glass-btn min-h-[30px] px-3 py-1 text-[11px] font-sans font-semibold gap-1.5"
                    >
                      <Lock className="w-3 h-3" aria-hidden="true" />
                      <span>Bloquear</span>
                    </button>
                  </div>
                </div>

                {confidentialTasks.length > 0 ? (
                  <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
                    {confidentialTasks.map((t) => {
                      const primaryNote = t.summaryNote || t.description || "";
                      const detailText =
                        primaryNote && t.facultyReason && primaryNote !== t.facultyReason
                          ? `${primaryNote} · ${t.facultyReason}`
                          : t.facultyReason || primaryNote;
                      return (
                        <div
                          key={t.taskKey}
                          className="p-3 rounded-2xl border border-neutral-200/80 dark:border-white/10 bg-white dark:bg-neutral-900/85 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                        >
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className="w-1.5 h-1.5 rounded-full bg-cyan-500 shrink-0"
                                aria-hidden="true"
                              />
                              <p className="text-xs font-sans font-semibold text-neutral-900 dark:text-white truncate">
                                {t.calendarEvent?.summary || t.title}
                              </p>
                              <span className="ygt-glass-pill text-[10px] font-medium px-2 py-0.5 shrink-0">
                                Uso docente
                              </span>
                            </div>
                            <p className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate">
                              {t.courseShort || t.courseName}
                              {detailText ? ` — ${detailText}` : ""}
                            </p>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            {(t.dueIso || t.dueText) && (
                              <span className="text-[11px] font-sans tabular-nums inline-flex items-center gap-1 text-neutral-600 dark:text-neutral-300">
                                <Clock className="w-3 h-3 opacity-60" aria-hidden="true" />
                                {t.dueIso ? formatShortTimestamp(t.dueIso) : t.dueText}
                              </span>
                            )}
                            {t.url && (
                              <a
                                href={t.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                aria-label={`Abrir ${t.title} en Aula Virtual`}
                                className="ygt-glass-icon-btn w-7 h-7 text-neutral-600 dark:text-neutral-300"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                              </a>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-xs text-neutral-500 dark:text-neutral-400 py-2 text-center">
                    No hay tareas internas docentes registradas actualmente.
                  </p>
                )}
              </div>
            )}
          </div>
        </details>
      </div>
    </section>
  );
}
