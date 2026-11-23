"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import toast from "react-hot-toast";
import { useLocale } from "next-intl";
import { useAuth } from "@/contexts/AuthContext";
import { auth } from "@/lib/firebase/client";
import useFacets from "@/hooks/useFacets";
import LockInTargetSelector, {
  isValidLockInTarget,
  resolveLockInTarget,
} from "@/components/account/LockInTargetSelector";
import EarAiShortcuts from "@/components/account/EarAiShortcuts";
import {
  buildEarTimelineSeries,
  buildEarTxtContent,
  buildEarTxtFilename,
  countWords,
  filterEarSessions,
  formatEarClock,
  formatEarDurationShort,
  getEarDateStrMadrid,
} from "@/lib/ear/transcript";
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Download,
  Ear,
  FileText,
  Mic,
  Search,
  Square,
  Trash2,
  X,
} from "lucide-react";

const DRAFT_KEY_PREFIX = "ygt_ear_live_draft_";
const WEEKDAYS_ES = ["L", "M", "X", "J", "V", "S", "D"];
const MONTHS_ES = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
];

function triggerTxtDownload(session) {
  const content = buildEarTxtContent(session);
  const filename = session.filename || buildEarTxtFilename(session);
  const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function buildMonthGrid(year, monthIndex) {
  const firstDay = new Date(year, monthIndex, 1);
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const mondayOffset = (firstDay.getDay() + 6) % 7;
  const cells = [];
  for (let i = 0; i < mondayOffset; i += 1) cells.push(null);
  for (let d = 1; d <= daysInMonth; d += 1) {
    const mm = String(monthIndex + 1).padStart(2, "0");
    const dd = String(d).padStart(2, "0");
    cells.push({ day: d, dateStr: `${year}-${mm}-${dd}` });
  }
  return cells;
}

export default function EarWorkspace() {
  const locale = useLocale() || "es-ES";
  const { user } = useAuth();
  const uid = user?.uid || null;

  const {
    facets,
    isLoading: isFacetsLoading,
    createFacet,
    addElement,
  } = useFacets();

  const todayStr = useMemo(() => getEarDateStrMadrid(new Date()), []);

  // 1) Nueva sesión
  const [target, setTarget] = useState(null);
  const [concept, setConcept] = useState("");
  const [listening, setListening] = useState(false);
  const [saving, setSaving] = useState(false);
  const [speechSupported, setSpeechSupported] = useState(true);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [transcript, setTranscript] = useState("");
  const [interimText, setInterimText] = useState("");
  const [micStatus, setMicStatus] = useState("");
  const [expandedSessionIds, setExpandedSessionIds] = useState({});

  // Datos persistidos
  const [sessions, setSessions] = useState([]);
  const [loadingSessions, setLoadingSessions] = useState(false);

  // 2) Filtros de Historial + Calendario por día
  const [historyFacetId, setHistoryFacetId] = useState("all");
  const [historyDateFilter, setHistoryDateFilter] = useState("");
  const [historyQuery, setHistoryQuery] = useState("");
  const nowDate = useMemo(() => new Date(), []);
  const [calYear, setCalYear] = useState(nowDate.getFullYear());
  const [calMonth, setCalMonth] = useState(nowDate.getMonth());
  const [selectedCalDay, setSelectedCalDay] = useState("");

  // 3) Gráfica a lo largo del tiempo
  const [chartFacetId, setChartFacetId] = useState("all");
  const [chartElementId, setChartElementId] = useState("all");
  const [chartRangeDays, setChartRangeDays] = useState(14);
  const [hoveredPoint, setHoveredPoint] = useState(null);

  // Refs para escucha continua de ~2 horas sin cortar
  const listeningRef = useRef(false);
  const recognitionRef = useRef(null);
  const restartTimerRef = useRef(null);
  const clockIntervalRef = useRef(null);
  const startedAtMsRef = useRef(0);
  const startedAtIsoRef = useRef("");
  const wakeLockRef = useRef(null);
  const transcriptRef = useRef("");
  const interimRef = useRef("");
  const lastSegmentStampMsRef = useRef(0);

  useEffect(() => {
    transcriptRef.current = transcript;
  }, [transcript]);

  useEffect(() => {
    interimRef.current = interimText;
  }, [interimText]);

  const getAuthHeaders = useCallback(async () => {
    const headers = { "Content-Type": "application/json" };
    if (auth?.currentUser && typeof auth.currentUser.getIdToken === "function") {
      const token = await auth.currentUser.getIdToken().catch(() => null);
      if (token) headers.Authorization = `Bearer ${token}`;
    }
    return headers;
  }, []);

  const fetchSessions = useCallback(async () => {
    if (!uid) return;
    setLoadingSessions(true);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch("/api/account/ear", {
        method: "GET",
        headers,
        cache: "no-store",
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.ok && Array.isArray(data.sessions)) {
        setSessions(data.sessions);
      }
    } catch {
      // Silencioso en carga inicial
    } finally {
      setLoadingSessions(false);
    }
  }, [uid, getAuthHeaders]);

  useEffect(() => {
    fetchSessions();
  }, [fetchSessions]);

  // Comprobar soporte nativo del navegador + recuperar borrador si hubo cierre accidental
  useEffect(() => {
    if (typeof window === "undefined") return;
    const supported = Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
    setSpeechSupported(supported);

    if (!uid) return;
    try {
      const raw = window.localStorage.getItem(`${DRAFT_KEY_PREFIX}${uid}`);
      if (raw) {
        const draft = JSON.parse(raw);
        if (draft?.transcript && typeof draft.transcript === "string") {
          setTranscript(draft.transcript);
          if (draft.concept) setConcept(draft.concept);
          if (draft.elapsedMs) setElapsedMs(Number(draft.elapsedMs) || 0);
          setMicStatus("Borrador local recuperado de una sesión anterior.");
        }
      }
    } catch {}
  }, [uid]);

  // Autoseleccionar primera faceta/subfaceta válida si no hay ninguna elegida
  useEffect(() => {
    if (target && isValidLockInTarget(target, facets)) return;
    const firstWithSub = (facets || []).find(
      (f) => Array.isArray(f.elements) && f.elements.length > 0
    );
    if (firstWithSub) {
      const firstEl = firstWithSub.elements[0];
      setTarget({
        facetId: firstWithSub.id,
        facetName: firstWithSub.name,
        elementId: firstEl.id,
        elementName: firstEl.name,
      });
    }
  }, [facets, target]);

  // Guardado de respaldo local cada vez que cambia el texto durante la clase (~2h a salvo)
  useEffect(() => {
    if (typeof window === "undefined" || !uid) return;
    const key = `${DRAFT_KEY_PREFIX}${uid}`;
    if (!transcript && !listening) {
      try {
        window.localStorage.removeItem(key);
      } catch {}
      return;
    }
    try {
      window.localStorage.setItem(
        key,
        JSON.stringify({
          transcript,
          concept,
          elapsedMs,
          updatedAt: Date.now(),
        })
      );
    } catch {}
  }, [uid, transcript, concept, elapsedMs, listening]);

  const releaseWakeLock = useCallback(() => {
    const wl = wakeLockRef.current;
    wakeLockRef.current = null;
    if (wl && typeof wl.release === "function") {
      wl.release().catch(() => {});
    }
  }, []);

  const stopContinuousEngineOnly = useCallback(() => {
    listeningRef.current = false;
    if (restartTimerRef.current) {
      clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
    if (clockIntervalRef.current) {
      clearInterval(clockIntervalRef.current);
      clockIntervalRef.current = null;
    }
    const rec = recognitionRef.current;
    recognitionRef.current = null;
    if (rec) {
      try {
        rec.onresult = null;
        rec.onerror = null;
        rec.onend = null;
        rec.stop();
      } catch {}
    }
    releaseWakeLock();
    setListening(false);
  }, [releaseWakeLock]);

  useEffect(() => {
    return () => {
      stopContinuousEngineOnly();
    };
  }, [stopContinuousEngineOnly]);

  const spawnRecognitionLoop = useCallback(() => {
    if (!listeningRef.current || typeof window === "undefined") return;
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Recognition) return;

    const rec = new Recognition();
    rec.lang = locale || "es-ES";
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    recognitionRef.current = rec;

    rec.onresult = (event) => {
      if (recognitionRef.current !== rec) return;
      let finalChunk = "";
      let liveInterim = "";

      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const res = event.results[i];
        const piece = String(res?.[0]?.transcript || "").trim();
        if (!piece) continue;
        if (res.isFinal) {
          finalChunk = finalChunk ? `${finalChunk} ${piece}` : piece;
        } else {
          liveInterim = liveInterim ? `${liveInterim} ${piece}` : piece;
        }
      }

      setInterimText(liveInterim);

      if (finalChunk) {
        const nowMs = Date.now();
        const elapsed = Math.max(0, nowMs - startedAtMsRef.current);
        const shouldStamp = nowMs - lastSegmentStampMsRef.current >= 90_000;
        if (shouldStamp) lastSegmentStampMsRef.current = nowMs;
        const prefix = shouldStamp ? `\n[${formatEarClock(elapsed)}] ` : " ";
        setTranscript((prev) => {
          if (!prev.trim()) return `[${formatEarClock(elapsed)}] ${finalChunk}`;
          return `${prev.trimEnd()}${prefix}${finalChunk}`;
        });
      }
    };

    rec.onerror = (event) => {
      if (recognitionRef.current !== rec) return;
      const errCode = String(event?.error || "");
      if (errCode === "not-allowed" || errCode === "service-not-allowed") {
        setMicStatus("Permite el acceso al micrófono en tu navegador para escuchar la clase.");
        stopContinuousEngineOnly();
        return;
      }
      if (errCode === "audio-capture") {
        setMicStatus("No se detectó ningún micrófono disponible.");
        stopContinuousEngineOnly();
        return;
      }
      // Errores transitorios ("no-speech", "network", "aborted"): el onend reiniciará sin cortar
    };

    rec.onend = () => {
      if (recognitionRef.current !== rec) return;
      recognitionRef.current = null;
      if (listeningRef.current) {
        // Reinicio automático silencioso para mantener el micrófono activo durante ~2 horas
        restartTimerRef.current = setTimeout(() => {
          if (listeningRef.current) {
            spawnRecognitionLoop();
          }
        }, 250);
      }
    };

    try {
      rec.start();
    } catch {
      if (listeningRef.current) {
        restartTimerRef.current = setTimeout(() => {
          if (listeningRef.current) spawnRecognitionLoop();
        }, 600);
      }
    }
  }, [locale, stopContinuousEngineOnly]);

  const persistAndFinalizeSession = useCallback(
    async ({ finalTranscript, totalDurationMs, startedIso }) => {
      const resolved = resolveLockInTarget(target, facets);
      if (!resolved) {
        toast.error("Selecciona una faceta y una subfaceta antes de guardar.");
        return;
      }

      const cleanText = String(finalTranscript || "").trim();
      if (!cleanText) {
        setMicStatus("Sesión detenida sin texto capturado.");
        toast("No se capturó voz en esta escucha.");
        return;
      }

      setSaving(true);
      try {
        const headers = await getAuthHeaders();
        const endedIso = new Date().toISOString();
        const res = await fetch("/api/account/ear", {
          method: "POST",
          headers,
          body: JSON.stringify({
            facetId: resolved.facetId,
            facetName: resolved.facetName,
            elementId: resolved.elementId,
            elementName: resolved.elementName,
            concept: concept.trim() || `${resolved.elementName} · Clase`,
            transcript: cleanText,
            durationMs: totalDurationMs,
            date: getEarDateStrMadrid(new Date()),
            startedAt: startedIso || endedIso,
            endedAt: endedIso,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data?.ok || !data?.session) {
          throw new Error(data?.error || "No se pudo guardar la transcripción.");
        }

        setSessions((prev) => [data.session, ...prev]);
        setTranscript("");
        setInterimText("");
        setElapsedMs(0);
        setConcept("");
        setMicStatus(`Texto generado (${data.session.wordCount} palabras). Listo para descargar en .txt.`);
        try {
          if (uid) window.localStorage.removeItem(`${DRAFT_KEY_PREFIX}${uid}`);
        } catch {}
        toast.success("Transcripción guardada y lista para descargar (.txt)");
      } catch (err) {
        toast.error(err?.message || "Error al guardar la transcripción.");
      } finally {
        setSaving(false);
      }
    },
    [target, facets, concept, getAuthHeaders, uid]
  );

  const handleToggleEarMic = async () => {
    if (saving) return;

    // Finalizar escucha activa y generar el texto
    if (listeningRef.current) {
      const totalDurationMs = Math.max(1000, Date.now() - startedAtMsRef.current);
      const startedIso = startedAtIsoRef.current;
      const combined = [transcriptRef.current.trim(), interimRef.current.trim()]
        .filter(Boolean)
        .join(" ")
        .trim();

      stopContinuousEngineOnly();
      setInterimText("");
      await persistAndFinalizeSession({
        finalTranscript: combined,
        totalDurationMs,
        startedIso,
      });
      return;
    }

    const resolved = resolveLockInTarget(target, facets);
    if (!resolved) {
      toast.error("Elige primero una faceta y una subfaceta.");
      return;
    }

    if (typeof window === "undefined" || !(window.SpeechRecognition || window.webkitSpeechRecognition)) {
      setMicStatus(
        "Este navegador no admite transcripción continua nativa sin IA. Usa Chrome, Edge o Safari."
      );
      toast.error("Usa Chrome, Edge o Safari para la transcripción continua.");
      return;
    }

    // Pedir permiso de micrófono explícitamente antes de iniciar el motor continuo
    if (navigator.mediaDevices?.getUserMedia) {
      try {
        const probeStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        probeStream.getTracks().forEach((t) => t.stop());
      } catch {
        setMicStatus("Permite el acceso al micrófono en tu navegador para iniciar Ear.");
        toast.error("Permiso de micrófono requerido.");
        return;
      }
    }

    // Intentar Wake Lock para que la pantalla no duerma durante una clase de ~2h
    if (navigator.wakeLock?.request) {
      navigator.wakeLock
        .request("screen")
        .then((wl) => {
          wakeLockRef.current = wl;
        })
        .catch(() => {});
    }

    const startMs = Date.now() - elapsedMs;
    startedAtMsRef.current = startMs;
    startedAtIsoRef.current = new Date().toISOString();
    lastSegmentStampMsRef.current = 0;
    listeningRef.current = true;
    setListening(true);
    setMicStatus("Micrófono activo · Transcribiendo en continuo (sin consumo de IA).");

    clockIntervalRef.current = setInterval(() => {
      setElapsedMs(Date.now() - startedAtMsRef.current);
    }, 1000);

    spawnRecognitionLoop();
  };

  const handleSaveRecoveredDraft = async () => {
    if (!transcript.trim() || listening || saving) return;
    await persistAndFinalizeSession({
      finalTranscript: transcript.trim(),
      totalDurationMs: Math.max(1000, elapsedMs),
      startedIso: new Date().toISOString(),
    });
  };

  const handleDiscardDraft = () => {
    if (listening) return;
    setTranscript("");
    setInterimText("");
    setElapsedMs(0);
    setMicStatus("");
    try {
      if (uid) window.localStorage.removeItem(`${DRAFT_KEY_PREFIX}${uid}`);
    } catch {}
  };

  const handleDeleteSession = async (sessionId) => {
    if (!sessionId) return;
    if (!window.confirm("¿Eliminar esta transcripción del historial?")) return;
    try {
      const headers = await getAuthHeaders();
      const res = await fetch(`/api/account/ear?id=${encodeURIComponent(sessionId)}`, {
        method: "DELETE",
        headers,
      });
      if (!res.ok) throw new Error("No se pudo eliminar.");
      setSessions((prev) => prev.filter((s) => s.id !== sessionId));
      toast.success("Sesión eliminada.");
    } catch {
      toast.error("No se pudo eliminar la sesión.");
    }
  };

  const handleCopySession = async (session) => {
    try {
      await navigator.clipboard.writeText(buildEarTxtContent(session));
      toast.success("Transcripción copiada al portapapeles.");
    } catch {
      toast.error("No se pudo copiar.");
    }
  };

  // 1.1) Resultados de hoy
  const todaySessions = useMemo(
    () => sessions.filter((s) => String(s.date || "").slice(0, 10) === todayStr),
    [sessions, todayStr]
  );

  // 2) Historial + Calendario por día
  const sessionsMatchingFilters = useMemo(
    () =>
      filterEarSessions(sessions, {
        facetId: historyFacetId,
        date: historyDateFilter,
        query: historyQuery,
      }),
    [sessions, historyFacetId, historyDateFilter, historyQuery]
  );

  const dayCountsMap = useMemo(() => {
    const map = new Map();
    for (const s of sessionsMatchingFilters) {
      const d = String(s.date || "").slice(0, 10);
      if (!d) continue;
      map.set(d, (map.get(d) || 0) + 1);
    }
    return map;
  }, [sessionsMatchingFilters]);

  const calendarCells = useMemo(
    () => buildMonthGrid(calYear, calMonth),
    [calYear, calMonth]
  );

  const visibleHistorySessions = useMemo(() => {
    if (selectedCalDay) {
      return sessionsMatchingFilters.filter(
        (s) => String(s.date || "").slice(0, 10) === selectedCalDay
      );
    }
    return sessionsMatchingFilters;
  }, [sessionsMatchingFilters, selectedCalDay]);

  // 3) Gráfica filtrable por faceta y subfaceta
  const chartSubfacetOptions = useMemo(() => {
    if (chartFacetId === "all") {
      return (facets || []).flatMap((f) =>
        (Array.isArray(f.elements) ? f.elements : []).map((el) => ({
          id: el.id,
          name: `${f.name} › ${el.name}`,
        }))
      );
    }
    const chosen = (facets || []).find((f) => f.id === chartFacetId);
    return (Array.isArray(chosen?.elements) ? chosen.elements : []).map((el) => ({
      id: el.id,
      name: el.name,
    }));
  }, [facets, chartFacetId]);

  const timeline = useMemo(
    () =>
      buildEarTimelineSeries(sessions, {
        facetId: chartFacetId,
        elementId: chartElementId,
        rangeDays: chartRangeDays,
      }),
    [sessions, chartFacetId, chartElementId, chartRangeDays]
  );

  const liveWordCount = useMemo(
    () => countWords(`${transcript} ${interimText}`),
    [transcript, interimText]
  );

  const resolvedTarget = useMemo(
    () => resolveLockInTarget(target, facets),
    [target, facets]
  );

  const renderSessionRow = (session) => {
    const isExpanded = Boolean(expandedSessionIds[session.id]);
    return (
      <article
        key={session.id}
        data-testid={`ear-session-${session.id}`}
        className="rounded-xl border border-neutral-200/80 dark:border-white/10 bg-white dark:bg-neutral-900/90 p-3.5 sm:p-4 space-y-2.5"
      >
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono text-neutral-500">
              <span>{session.date}</span>
              <span>·</span>
              <span className="font-semibold text-neutral-800 dark:text-neutral-200">
                {session.facetName} › {session.elementName}
              </span>
              <span>·</span>
              <span className="tabular-nums">{formatEarDurationShort(session.durationMs)}</span>
              <span>·</span>
              <span className="tabular-nums">{session.wordCount || countWords(session.transcript)} palabras</span>
            </div>
            <h4 className="text-sm font-sans font-semibold text-neutral-950 dark:text-white leading-snug">
              {session.concept}
            </h4>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => triggerTxtDownload(session)}
              className="min-h-[34px] px-3 py-1.5 rounded-full bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 text-[11px] font-heading font-bold uppercase tracking-wider inline-flex items-center gap-1.5 active:scale-[0.98] transition-[transform,opacity] duration-150 hover:opacity-90 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>.txt</span>
            </button>
            <button
              type="button"
              onClick={() => handleCopySession(session)}
              title="Copiar transcripción"
              aria-label="Copiar transcripción"
              className="ygt-glass-icon-btn w-8 h-8"
            >
              <Copy className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() =>
                setExpandedSessionIds((prev) => ({ ...prev, [session.id]: !prev[session.id] }))
              }
              title={isExpanded ? "Ocultar texto" : "Ver texto"}
              aria-label={isExpanded ? "Ocultar texto" : "Ver texto"}
              className="ygt-glass-icon-btn w-8 h-8"
            >
              <FileText className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => handleDeleteSession(session.id)}
              title="Eliminar sesión"
              aria-label="Eliminar sesión"
              className="ygt-glass-icon-btn w-8 h-8 text-neutral-400 hover:text-red-600 dark:hover:text-red-400"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {isExpanded && (
          <pre className="max-h-56 overflow-y-auto whitespace-pre-wrap rounded-lg bg-neutral-50 dark:bg-neutral-950 border border-neutral-200/70 dark:border-white/10 p-3 text-xs font-sans text-neutral-700 dark:text-neutral-300 leading-relaxed">
            {session.transcript}
          </pre>
        )}
      </article>
    );
  };

  return (
    <div className="space-y-6 pb-8">
      {/* ─── 1) NUEVA SESIÓN + ACCESOS DIRECTOS A LAS 3 IAS ─── */}
      <section
        aria-label="Nueva sesión de escucha Ear"
        className="ygt-bezel-shell bg-neutral-100/80 dark:bg-white/[0.04] border border-neutral-200/80 dark:border-white/10"
      >
        <div className="ygt-bezel-core bg-white dark:bg-neutral-900/95 border border-neutral-200/70 dark:border-white/[0.08] p-5 sm:p-7 space-y-5">
          {/* Cabecera con título Ear y los 3 iconos estáticos de IA (sin texto) */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1 min-w-0">
              <div className="inline-flex items-center gap-1.5 text-[10px] font-sans font-semibold uppercase tracking-[0.2em] text-neutral-500">
                <Ear className="w-3.5 h-3.5" />
                <span>Escucha continua · Sin IA</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-heading font-black uppercase tracking-tight text-neutral-950 dark:text-white">
                Ear
              </h1>
            </div>

            <EarAiShortcuts />
          </div>

          {/* Selector de Faceta y Subfaceta */}
          <LockInTargetSelector
            facets={facets}
            target={target}
            onSelectTarget={setTarget}
            onCreateFacet={createFacet}
            onAddElement={addElement}
            isLoadingFacets={isFacetsLoading}
            compact
          />

          {/* Concepto de la sesión + Botón Escuchar / Finalizar */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
            <div className="lg:col-span-8 space-y-1.5">
              <label
                htmlFor="ygt-ear-concept-input"
                className="block text-[11px] font-sans font-semibold uppercase tracking-wider text-neutral-500"
              >
                Concepto de la sesión
              </label>
              <input
                id="ygt-ear-concept-input"
                type="text"
                value={concept}
                onChange={(e) => setConcept(e.target.value)}
                disabled={saving}
                maxLength={180}
                placeholder="Tema, capítulo o qué se está viendo hoy en clase…"
                className="w-full min-h-[44px] rounded-xl border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-neutral-950 px-3.5 text-sm font-sans text-neutral-950 dark:text-white focus:outline-none focus:border-neutral-950 dark:focus:border-white transition-colors"
              />
            </div>

            <div className="lg:col-span-4 flex items-center gap-2">
              <button
                type="button"
                data-testid="ear-listen-toggle-btn"
                onClick={handleToggleEarMic}
                disabled={saving || !uid}
                aria-pressed={listening}
                className={`flex-1 min-h-[44px] px-5 py-2.5 rounded-full text-xs font-heading font-bold uppercase tracking-wider inline-flex items-center justify-center gap-2 active:scale-[0.98] transition-[background-color,color,transform] duration-150 cursor-pointer disabled:opacity-40 ${
                  listening
                    ? "bg-red-600 text-white hover:bg-red-700"
                    : "bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 hover:opacity-90"
                }`}
              >
                {listening ? (
                  <>
                    <Square className="w-3.5 h-3.5 fill-current" />
                    <span>Finalizar y generar .txt</span>
                  </>
                ) : (
                  <>
                    <Mic className="w-4 h-4" />
                    <span>{saving ? "Procesando..." : "Escuchar"}</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Barra de estado en vivo mientras escucha o si hay borrador recuperado */}
          {(listening || transcript || micStatus || !speechSupported) && (
            <div className="ygt-mobile-flat rounded-xl border border-neutral-200/80 dark:border-white/10 bg-neutral-50/85 dark:bg-neutral-950/70 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
                <div className="flex items-center gap-2 text-neutral-700 dark:text-neutral-300">
                  <span
                    className={`w-2 h-2 rounded-full ${
                      listening ? "bg-red-500" : "bg-neutral-400"
                    }`}
                  />
                  <span>
                    {listening
                      ? `Escuchando · ${resolvedTarget ? `${resolvedTarget.facetName} › ${resolvedTarget.elementName}` : ""}`
                      : micStatus ||
                        (!speechSupported
                          ? "Tu navegador no soporta transcripción continua nativa."
                          : "Borrador listo")}
                  </span>
                </div>

                <div className="flex items-center gap-3 text-neutral-500 tabular-nums">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    {formatEarClock(elapsedMs)}
                  </span>
                  <span>{liveWordCount} palabras</span>
                </div>
              </div>

              {(transcript || interimText) && (
                <div
                  data-testid="ear-live-transcript"
                  className="max-h-48 overflow-y-auto rounded-lg bg-white dark:bg-neutral-900 border border-neutral-200/70 dark:border-white/10 p-3 text-xs sm:text-sm font-sans text-neutral-800 dark:text-neutral-200 leading-relaxed whitespace-pre-wrap"
                >
                  {transcript}
                  {interimText && (
                    <span className="text-neutral-400 dark:text-neutral-500">
                      {transcript ? " " : ""}
                      {interimText}
                    </span>
                  )}
                </div>
              )}

              {!listening && transcript.trim().length > 0 && (
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={handleDiscardDraft}
                    className="ygt-glass-btn min-h-[34px] px-3 text-xs font-semibold text-neutral-600 dark:text-neutral-300"
                  >
                    Descartar borrador
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveRecoveredDraft}
                    disabled={saving}
                    className="min-h-[34px] px-3.5 rounded-full bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 text-xs font-semibold cursor-pointer"
                  >
                    Guardar y generar .txt
                  </button>
                </div>
              )}
            </div>
          )}

          {/* ─── 1.1) RESULTADOS DE HOY (solo si se ha procesado algo hoy) ─── */}
          {todaySessions.length > 0 && (
            <div
              data-testid="ear-today-results"
              className="pt-4 border-t border-neutral-200/80 dark:border-white/10 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-xs font-heading font-black uppercase tracking-wider text-neutral-900 dark:text-white">
                  Resultados de hoy ({todaySessions.length})
                </h2>
                <span className="text-[11px] font-mono text-neutral-500">{todayStr}</span>
              </div>
              <div className="space-y-2.5">{todaySessions.map(renderSessionRow)}</div>
            </div>
          )}
        </div>
      </section>

      {/* ─── 2) HISTORIAL DE ESCUCHAS (FILTROS + CALENDARIO POR DÍA) ─── */}
      <section
        aria-label="Historial de escuchas"
        className="ygt-bezel-shell bg-neutral-100/80 dark:bg-white/[0.04] border border-neutral-200/80 dark:border-white/10"
      >
        <div className="ygt-bezel-core bg-white dark:bg-neutral-900/95 border border-neutral-200/70 dark:border-white/[0.08] p-5 sm:p-7 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base sm:text-lg font-heading font-black uppercase tracking-tight text-neutral-950 dark:text-white">
                Historial de escuchas
              </h2>
              <p className="text-xs font-sans text-neutral-500">
                Filtra por faceta, fecha o pulsa un día en el calendario para descargar sus archivos .txt.
              </p>
            </div>
            {selectedCalDay && (
              <button
                type="button"
                onClick={() => setSelectedCalDay("")}
                className="ygt-glass-btn min-h-[32px] px-3 text-xs font-semibold gap-1.5 self-start sm:self-auto"
              >
                <span>Día: {selectedCalDay}</span>
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Barra de filtros */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <select
              aria-label="Filtrar historial por faceta"
              value={historyFacetId}
              onChange={(e) => setHistoryFacetId(e.target.value)}
              className="min-h-[38px] rounded-xl border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-neutral-950 px-3 text-xs font-sans text-neutral-900 dark:text-white"
            >
              <option value="all">Todas las facetas</option>
              {(facets || []).map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>

            <input
              type="date"
              aria-label="Filtrar historial por fecha"
              value={historyDateFilter}
              onChange={(e) => {
                setHistoryDateFilter(e.target.value);
                if (e.target.value) setSelectedCalDay(e.target.value);
              }}
              className="min-h-[38px] rounded-xl border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-neutral-950 px-3 text-xs font-mono text-neutral-900 dark:text-white"
            />

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                aria-label="Buscar en el historial"
                value={historyQuery}
                onChange={(e) => setHistoryQuery(e.target.value)}
                placeholder="Buscar tema o asignatura…"
                className="w-full min-h-[38px] rounded-xl border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-neutral-950 pl-8 pr-3 text-xs font-sans text-neutral-900 dark:text-white focus:outline-none focus:border-neutral-950 dark:focus:border-white"
              />
            </div>
          </div>

          {/* Calendario interactivo + Lista de archivos .txt del día */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div className="lg:col-span-5 rounded-xl border border-neutral-200/80 dark:border-white/10 bg-neutral-50/70 dark:bg-neutral-950/60 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => {
                    if (calMonth === 0) {
                      setCalYear((y) => y - 1);
                      setCalMonth(11);
                    } else {
                      setCalMonth((m) => m - 1);
                    }
                  }}
                  aria-label="Mes anterior"
                  className="ygt-glass-icon-btn w-8 h-8"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="text-xs font-heading font-bold uppercase tracking-wider text-neutral-900 dark:text-white">
                  {MONTHS_ES[calMonth]} {calYear}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    if (calMonth === 11) {
                      setCalYear((y) => y + 1);
                      setCalMonth(0);
                    } else {
                      setCalMonth((m) => m + 1);
                    }
                  }}
                  aria-label="Mes siguiente"
                  className="ygt-glass-icon-btn w-8 h-8"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-mono text-neutral-400">
                {WEEKDAYS_ES.map((d) => (
                  <span key={d} className="py-1">
                    {d}
                  </span>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-1">
                {calendarCells.map((cell, idx) => {
                  if (!cell) return <div key={`empty-${idx}`} className="h-9" />;
                  const count = dayCountsMap.get(cell.dateStr) || 0;
                  const isSelected = selectedCalDay === cell.dateStr;
                  const isToday = cell.dateStr === todayStr;

                  return (
                    <button
                      key={cell.dateStr}
                      type="button"
                      onClick={() =>
                        setSelectedCalDay((prev) => (prev === cell.dateStr ? "" : cell.dateStr))
                      }
                      className={`h-9 rounded-lg text-xs font-mono tabular-nums flex flex-col items-center justify-center relative transition-colors cursor-pointer ${
                        isSelected
                          ? "bg-neutral-950 text-white dark:bg-white dark:text-neutral-950 font-bold"
                          : count > 0
                          ? "bg-white dark:bg-neutral-900 border border-neutral-300/80 dark:border-white/15 text-neutral-950 dark:text-white font-semibold hover:border-neutral-950 dark:hover:border-white"
                          : isToday
                          ? "border border-neutral-300 dark:border-white/15 text-neutral-700 dark:text-neutral-300"
                          : "text-neutral-500 dark:text-neutral-400 hover:bg-neutral-200/50 dark:hover:bg-white/5"
                      }`}
                    >
                      <span>{cell.day}</span>
                      {count > 0 && (
                        <span
                          className={`w-1.5 h-1.5 rounded-full mt-0.5 ${
                            isSelected ? "bg-cyan-400 dark:bg-cyan-600" : "bg-cyan-600 dark:bg-cyan-400"
                          }`}
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="lg:col-span-7 space-y-2.5">
              {loadingSessions ? (
                <div className="py-10 text-center text-xs text-neutral-500">
                  Cargando historial…
                </div>
              ) : visibleHistorySessions.length === 0 ? (
                <div className="py-10 rounded-xl border border-dashed border-neutral-200 dark:border-white/10 text-center space-y-1.5">
                  <CalendarIcon className="w-5 h-5 mx-auto text-neutral-400" />
                  <p className="text-xs font-sans text-neutral-500">
                    {selectedCalDay
                      ? `No hay escuchas guardadas el ${selectedCalDay}.`
                      : "Todavía no hay escuchas que coincidan con estos filtros."}
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
                  {visibleHistorySessions.map(renderSessionRow)}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* ─── 3) GRÁFICA DE ESCUCHAS A LO LARGO DEL TIEMPO ─── */}
      <section
        aria-label="Gráfica de escuchas a lo largo del tiempo"
        data-testid="ear-timeline-chart"
        className="ygt-bezel-shell bg-neutral-100/80 dark:bg-white/[0.04] border border-neutral-200/80 dark:border-white/10"
      >
        <div className="ygt-bezel-core bg-white dark:bg-neutral-900/95 border border-neutral-200/70 dark:border-white/[0.08] p-5 sm:p-7 space-y-5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <h2 className="text-base sm:text-lg font-heading font-black uppercase tracking-tight text-neutral-950 dark:text-white">
                Escuchas a lo largo del tiempo
              </h2>
              <p className="text-xs font-sans text-neutral-500 tabular-nums">
                {formatEarDurationShort(timeline.totalDurationMs)} · {timeline.totalSessions}{" "}
                {timeline.totalSessions === 1 ? "sesión" : "sesiones"} · {timeline.totalWords.toLocaleString("es-ES")} palabras
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filtrar gráfica por faceta"
                value={chartFacetId}
                onChange={(e) => {
                  setChartFacetId(e.target.value);
                  setChartElementId("all");
                }}
                className="min-h-[34px] rounded-xl border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-neutral-950 px-2.5 text-xs font-sans text-neutral-900 dark:text-white"
              >
                <option value="all">Todas las facetas</option>
                {(facets || []).map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filtrar gráfica por subfaceta"
                value={chartElementId}
                onChange={(e) => setChartElementId(e.target.value)}
                className="min-h-[34px] rounded-xl border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-neutral-950 px-2.5 text-xs font-sans text-neutral-900 dark:text-white"
              >
                <option value="all">Todas las subfacetas</option>
                {chartSubfacetOptions.map((sub) => (
                  <option key={sub.id} value={sub.id}>
                    {sub.name}
                  </option>
                ))}
              </select>

              <div className="inline-flex rounded-xl p-0.5 bg-neutral-100 dark:bg-white/10 text-[11px] font-mono">
                {[14, 30, 90].map((days) => (
                  <button
                    key={days}
                    type="button"
                    onClick={() => setChartRangeDays(days)}
                    className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                      chartRangeDays === days
                        ? "bg-white dark:bg-neutral-900 text-neutral-950 dark:text-white font-bold shadow-xs"
                        : "text-neutral-500"
                    }`}
                  >
                    {days}d
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-neutral-200/70 dark:border-white/10 bg-neutral-50/70 dark:bg-neutral-950/60 p-4 space-y-2">
            <div className="flex items-center justify-between text-[11px] font-mono text-neutral-500 min-h-[18px]">
              <span>
                {hoveredPoint
                  ? `${hoveredPoint.date} · ${formatEarDurationShort(hoveredPoint.durationMs)} (${hoveredPoint.sessionsCount} ${
                      hoveredPoint.sessionsCount === 1 ? "clase" : "clases"
                    })`
                  : `${timeline.startDate} → ${timeline.endDate}`}
              </span>
              <span>Máx. {timeline.maxMinutes} min/día</span>
            </div>

            <div className="w-full overflow-x-auto">
              <svg
                viewBox="0 0 640 160"
                className="w-full h-40 min-w-[360px]"
                role="img"
                aria-label="Gráfica temporal de minutos escuchados por día"
              >
                {/* Líneas horizontales guía */}
                {[0.25, 0.5, 0.75, 1].map((ratio) => {
                  const y = 136 - ratio * 116;
                  return (
                    <line
                      key={ratio}
                      x1="0"
                      y1={y}
                      x2="640"
                      y2={y}
                      stroke="currentColor"
                      className="text-neutral-200 dark:text-white/10"
                      strokeWidth="1"
                    />
                  );
                })}

                {timeline.points.map((pt, i) => {
                  const slotW = 640 / Math.max(1, timeline.points.length);
                  const barW = Math.max(4, Math.min(22, slotW * 0.64));
                  const x = i * slotW + (slotW - barW) / 2;
                  const barH = pt.minutes > 0 ? Math.max(4, (pt.minutes / timeline.maxMinutes) * 116) : 2;
                  const y = 136 - barH;
                  const showLabel =
                    timeline.points.length <= 14 ||
                    i === 0 ||
                    i === timeline.points.length - 1 ||
                    i % Math.ceil(timeline.points.length / 7) === 0;

                  return (
                    <g
                      key={pt.date}
                      onMouseEnter={() => setHoveredPoint(pt)}
                      onMouseLeave={() => setHoveredPoint(null)}
                      onClick={() => {
                        setSelectedCalDay(pt.date);
                        setHoveredPoint(pt);
                      }}
                      className="cursor-pointer"
                    >
                      <rect
                        x={x}
                        y={y}
                        width={barW}
                        height={barH}
                        rx={Math.min(4, barW / 2)}
                        className={
                          pt.minutes > 0
                            ? "fill-neutral-900 dark:fill-white hover:fill-cyan-600 dark:hover:fill-cyan-400 transition-colors"
                            : "fill-neutral-200 dark:fill-white/10"
                        }
                      />
                      {showLabel && (
                        <text
                          x={x + barW / 2}
                          y="153"
                          textAnchor="middle"
                          className="fill-neutral-400 text-[9px] font-mono"
                        >
                          {pt.shortLabel}
                        </text>
                      )}
                    </g>
                  );
                })}
              </svg>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
