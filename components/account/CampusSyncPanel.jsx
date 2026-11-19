"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useLocale } from "next-intl";
import toast from "react-hot-toast";
import { useAuth } from "@/contexts/AuthContext";
import useTasks from "@/hooks/useTasks";
import {
  AlertTriangle,
  ArrowRight,
  CalendarPlus,
  Check,
  Copy,
  Download,
  ExternalLink,
  GraduationCap,
  KeyRound,
  RefreshCw,
} from "lucide-react";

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
        className="min-w-[28px] min-h-[28px] px-2.5 py-1 rounded-lg border border-neutral-200 dark:border-white/10 bg-white dark:bg-neutral-900 text-[11px] font-mono text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 active:scale-[0.98] transition-[transform,background-color] duration-150 ease-[cubic-bezier(0.32,0.72,0,1)] inline-flex items-center gap-1.5 cursor-pointer"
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
        className={`text-[10px] font-mono transition-opacity duration-150 ${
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
    pushCampusTasksToGoogleCalendar,
    isPushingCampusCalendar,
  } = useTasks();

  const [campusData, setCampusData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [generatingToken, setGeneratingToken] = useState(false);
  const [freshToken, setFreshToken] = useState("");
  const [appOrigin, setAppOrigin] = useState("http://localhost:3000");

  useEffect(() => {
    if (typeof window !== "undefined") {
      setAppOrigin(window.location.origin);
    }
  }, []);

  const loadStatus = useCallback(
    async (force = false) => {
      if (!uid) return;
      setLoading(true);
      try {
        const res = await getCampusSyncStatus(force);
        if (res?.ok) setCampusData(res);
      } catch {
        // Keep silent on initial load if unconfigured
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
      return () => {
        active = false;
      };
    }
    (async () => {
      try {
        const res = await getCampusSyncStatus(false);
        if (active && res?.ok) setCampusData(res);
      } catch {
        // Silent fallback
      }
    })();
    return () => {
      active = false;
    };
  }, [uid, getCampusSyncStatus]);

  const handleGenerateToken = async () => {
    setGeneratingToken(true);
    try {
      const res = await generateCampusSyncToken();
      if (res?.token) {
        setFreshToken(res.token);
        toast.success("Token de vinculación generado. Pégalo en la extensión.");
        await loadStatus(true);
      }
    } catch (err) {
      toast.error(err?.message || "No se pudo generar el token.");
    } finally {
      setGeneratingToken(false);
    }
  };

  const handlePushCalendar = async () => {
    try {
      const res = await pushCampusTasksToGoogleCalendar();
      const total = (res?.created || 0) + (res?.updated || 0);
      toast.success(
        total > 0
          ? `Google Calendar (Rojo): ${res.created} creadas, ${res.updated} actualizadas`
          : "Todas las entregas ya estaban al día en Google Calendar (Rojo)"
      );
      await loadStatus(true);
    } catch (err) {
      toast.error(err?.message || "No se pudieron enviar las tareas a Google Calendar.");
    }
  };

  const syncStatus = campusData?.syncStatus || {};
  const snapshotMeta = campusData?.snapshotMeta || null;
  const evaluatedTasks = campusData?.evaluatedTasks || [];
  const summary = campusData?.summary || { totalTasks: 0, pendingTasks: 0, syncedCalendarCount: 0 };

  const hasEverSynced = Boolean(snapshotMeta?.syncedAt || syncStatus?.lastSuccessAt);
  const showStaleAlert =
    syncStatus?.isStale &&
    (hasEverSynced || syncStatus?.status === "AUTH_REQUIRED" || syncStatus?.status === "ERROR");

  const statusBadge = !hasEverSynced && syncStatus?.status !== "AUTH_REQUIRED"
    ? {
        text: "Sin vincular",
        cls: "bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300 border-neutral-200 dark:border-white/10",
      }
    : syncStatus?.isStale
    ? {
        text: "Desactualizado",
        cls: "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30",
      }
    : {
        text: "Sincronizado",
        cls: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
      };

  // Compact banner for OverviewWorkspace
  if (variant === "compact") {
    return (
      <section className="ygt-enter ygt-stagger-1 ygt-bezel-shell bg-neutral-100/80 dark:bg-white/[0.04] border border-neutral-200/80 dark:border-white/10">
        <div className="ygt-bezel-core bg-white dark:bg-neutral-900/95 border border-neutral-200/70 dark:border-white/[0.08] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-red-500/10 border border-red-500/25 flex items-center justify-center shrink-0 mt-0.5">
              <GraduationCap className="w-4 h-4 text-red-600 dark:text-red-400" />
            </span>
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[10px] font-mono uppercase tracking-[0.18em] text-neutral-500 dark:text-neutral-400">
                  Universidad · Campus Sync
                </span>
                <span className={`text-[10px] font-mono px-2 py-0.5 rounded-full border ${statusBadge.cls}`}>
                  {statusBadge.text}
                </span>
              </div>
              {showStaleAlert ? (
                <p className="text-xs font-medium text-amber-700 dark:text-amber-300">
                  {syncStatus.reason}
                </p>
              ) : (
                <p className="text-xs sm:text-sm font-medium text-neutral-800 dark:text-neutral-200 tabular-nums">
                  {hasEverSynced
                    ? `${summary.pendingTasks} pendientes · ${summary.syncedCalendarCount}/${summary.totalTasks} en Google Calendar (Rojo)`
                    : "Conecta la extensión de Chrome, Edge u Opera para importar entregas automáticamente."}
                </p>
              )}
            </div>
          </div>

          <Link
            href={`/${locale}/account/calendar#campus-sync`}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-neutral-950 text-xs font-heading font-bold uppercase tracking-wider text-neutral-900 dark:text-white hover:border-red-500/40 active:scale-[0.98] transition-[transform,border-color] duration-150 shrink-0 self-start sm:self-center"
          >
            <span>Gestionar Campus</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </section>
    );
  }

  // Full section for CalendarWorkspace
  return (
    <section
      id="campus-sync"
      className="ygt-enter ygt-stagger-2 ygt-bezel-shell bg-neutral-100/80 dark:bg-white/[0.04] border border-neutral-200/80 dark:border-white/10"
    >
      <div className="ygt-bezel-core bg-white dark:bg-neutral-900/95 border border-neutral-200/70 dark:border-white/[0.08] p-5 sm:p-7 space-y-5">
        {/* Header & Primary Action */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-[0.2em] text-red-600 dark:text-red-400 font-semibold">
                <span className="w-2 h-2 rounded-full bg-red-500" aria-hidden="true" />
                <span>Universidad · Color Rojo</span>
              </span>
              <span className={`text-[10px] font-mono px-2.5 py-0.5 rounded-full border ${statusBadge.cls}`}>
                {statusBadge.text}
              </span>
              {snapshotMeta?.university?.name && (
                <span className="text-[10px] font-mono text-neutral-400">
                  {snapshotMeta.university.name}
                </span>
              )}
            </div>
            <h2 className="text-lg sm:text-xl font-heading font-black uppercase tracking-tight text-neutral-950 dark:text-white">
              Aula Virtual &amp; Síntesis Groq
            </h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 max-w-2xl leading-relaxed">
              Sincronización multi-equipo sin duplicados: Groq sintetiza tus entregas de Moodle y las envía en rojo (#11) a Google Calendar.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => loadStatus(true)}
              disabled={loading}
              aria-label="Actualizar estado de Campus Sync"
              className="min-h-[36px] px-3 py-2 rounded-full border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-neutral-950 text-xs font-heading font-bold uppercase tracking-wider text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 active:scale-[0.98] transition-[transform,background-color] duration-150 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              <span>Refrescar</span>
            </button>

          <button
              type="button"
              onClick={handlePushCalendar}
              disabled={isPushingCampusCalendar || evaluatedTasks.length === 0}
              className="min-h-[36px] pl-4 pr-3.5 py-2 rounded-full bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 text-xs font-heading font-bold uppercase tracking-wider hover:opacity-95 active:scale-[0.98] disabled:opacity-45 transition-[transform,opacity] duration-150 inline-flex items-center gap-2 cursor-pointer"
            >
              <span className="w-2 h-2 rounded-full bg-red-500 shrink-0" aria-hidden="true" />
              <CalendarPlus className="w-3.5 h-3.5" />
              <span>
                {isPushingCampusCalendar
                  ? "Enviando..."
                  : "Añadir entregas a Google Calendar"}
              </span>
            </button>
          </div>
        </div>

        {/* Non-blocking Stale Session Alert */}
        {showStaleAlert && (
          <div
            role="status"
            className="rounded-2xl border border-amber-500/35 bg-amber-500/[0.08] px-4 py-3 flex items-start gap-3"
          >
            <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div className="space-y-0.5 text-xs">
              <p className="font-semibold text-amber-800 dark:text-amber-200">
                Resultados desactualizados
              </p>
              <p className="text-amber-700/90 dark:text-amber-300/90">
                {syncStatus.reason}{" "}
                {syncStatus.lastSuccessAt && (
                  <span className="font-mono">
                    (Última válida: {formatShortTimestamp(syncStatus.lastSuccessAt)})
                  </span>
                )}
              </p>
            </div>
          </div>
        )}

        {/* Metrics Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-3.5 rounded-2xl bg-neutral-50/90 dark:bg-neutral-950/65 border border-neutral-200/70 dark:border-white/10">
            <span className="text-[10px] font-mono uppercase tracking-wider text-neutral-500">
              Evaluadas
            </span>
            <p className="text-lg font-heading font-black text-neutral-950 dark:text-white tabular-nums mt-0.5">
              {summary.totalTasks}
            </p>
          </div>
          <div className="p-3.5 rounded-2xl bg-neutral-50/90 dark:bg-neutral-950/65 border border-neutral-200/70 dark:border-white/10">
            <span className="text-[10px] font-mono uppercase tracking-wider text-neutral-500">
              Pendientes
            </span>
            <p className="text-lg font-heading font-black text-red-600 dark:text-red-400 tabular-nums mt-0.5">
              {summary.pendingTasks}
            </p>
          </div>
          <div className="p-3.5 rounded-2xl bg-neutral-50/90 dark:bg-neutral-950/65 border border-neutral-200/70 dark:border-white/10">
            <span className="text-[10px] font-mono uppercase tracking-wider text-neutral-500">
              En Google Calendar
            </span>
            <p className="text-lg font-heading font-black text-neutral-950 dark:text-white tabular-nums mt-0.5">
              {summary.syncedCalendarCount}
            </p>
          </div>
          <div className="p-3.5 rounded-2xl bg-neutral-50/90 dark:bg-neutral-950/65 border border-neutral-200/70 dark:border-white/10">
            <span className="text-[10px] font-mono uppercase tracking-wider text-neutral-500">
              Última Sync
            </span>
            <p className="text-xs font-mono text-neutral-800 dark:text-neutral-200 tabular-nums mt-1.5">
              {formatShortTimestamp(syncStatus.lastSuccessAt)}
            </p>
          </div>
        </div>

        {/* Evaluated Tasks List */}
        {evaluatedTasks.length > 0 ? (
          <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
            {evaluatedTasks.slice(0, 12).map((t) => {
              const prof = (t.teachers || []).map((p) => p.name).filter(Boolean).slice(0, 2).join(", ");
              return (
                <div
                  key={t.taskKey}
                  className="p-3.5 rounded-2xl bg-neutral-50/80 dark:bg-neutral-950/60 border border-neutral-200/70 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2">
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          t.status === "entregada"
                            ? "bg-emerald-500"
                            : t.status === "vencida"
                            ? "bg-amber-500"
                            : "bg-red-500"
                        }`}
                        aria-hidden="true"
                      />
                      <p className="text-xs font-semibold text-neutral-900 dark:text-white truncate">
                        {t.calendarEvent?.summary || t.title}
                      </p>
                    </div>
                    <p className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate">
                      {t.courseShort || t.courseName}
                      {prof ? ` · ${prof}` : ""}
                      {t.summaryNote ? ` — ${t.summaryNote}` : ""}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[11px] font-mono text-neutral-600 dark:text-neutral-300 tabular-nums">
                      {t.dueIso ? formatShortTimestamp(t.dueIso) : t.dueText || "Sin fecha"}
                    </span>
                    {t.calendarEventId && (
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/25">
                        GCal Rojo
                      </span>
                    )}
                    {t.url && (
                      <a
                        href={t.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Abrir ${t.title} en Aula Virtual`}
                        className="p-1.5 rounded-lg text-neutral-400 hover:text-neutral-900 dark:hover:text-white transition-colors"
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
          <div className="rounded-2xl border border-dashed border-neutral-300 dark:border-neutral-700 px-4 py-6 text-center space-y-1">
            <p className="text-xs font-medium text-neutral-600 dark:text-neutral-300">
              Aún no hay entregas universitarias sincronizadas en este registro.
            </p>
            <p className="text-[11px] text-neutral-400">
              Abre el desplegable inferior para obtener tu token y conectar la extensión en Chrome, Edge u Opera.
            </p>
          </div>
        )}

        {/* Secondary Setup behind Native Disclosure (content-first-noise-reduction) */}
        <details className="rounded-2xl border border-neutral-200/80 dark:border-white/10 bg-neutral-50/70 dark:bg-neutral-950/55 px-4 py-3">
          <summary className="text-xs font-heading font-bold uppercase tracking-wider text-neutral-800 dark:text-neutral-200 cursor-pointer select-none flex items-center justify-between gap-2">
            <span>Conectar extensión de navegador (Chrome · Edge · Opera)</span>
            <span className="text-[10px] font-mono text-neutral-400 font-normal">
              URJC · UPM · UAM · UC3M · UCM · Comillas
            </span>
          </summary>

          <div className="pt-4 space-y-4 text-xs text-neutral-600 dark:text-neutral-300">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="p-3 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200/70 dark:border-white/10 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-mono uppercase tracking-wider text-neutral-500">
                    1. URL de tu instancia goapp
                  </span>
                  <CopyFieldButton value={appOrigin} label="Copiar URL de goapp" />
                </div>
                <code className="block font-mono text-[11px] text-neutral-900 dark:text-neutral-100 break-all">
                  {appOrigin}
                </code>
              </div>

              <div className="p-3 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200/70 dark:border-white/10 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-mono uppercase tracking-wider text-neutral-500">
                    2. Token de vinculación
                  </span>
                  <div className="flex items-center gap-1.5">
                    {freshToken && <CopyFieldButton value={freshToken} label="Copiar token" />}
                    <button
                      type="button"
                      onClick={handleGenerateToken}
                      disabled={generatingToken}
                      className="min-h-[28px] px-2.5 py-1 rounded-lg bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 text-[11px] font-heading font-bold uppercase tracking-wider active:scale-[0.98] disabled:opacity-50 inline-flex items-center gap-1 cursor-pointer"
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
                      ? `Token activo (${campusData.tokenMeta.tokenPrefix}) — pulsa Rotar si necesitas copiar uno nuevo`
                      : "Pulsa Generar para obtener tu token privado")}
                </code>
              </div>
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
                className="min-h-[34px] px-3.5 py-1.5 rounded-full border border-neutral-300 dark:border-white/15 bg-white dark:bg-neutral-900 text-xs font-heading font-bold uppercase tracking-wider text-neutral-900 dark:text-white hover:border-neutral-950 dark:hover:border-white active:scale-[0.98] transition-[transform,border-color] duration-150 inline-flex items-center gap-1.5 shrink-0 self-start sm:self-center"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Descargar extensión (.zip)</span>
              </a>
            </div>
          </div>
        </details>
      </div>
    </section>
  );
}
