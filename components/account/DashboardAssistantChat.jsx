"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import toast from "react-hot-toast";
import { useLocale } from "next-intl";
import { ArrowUp, CheckCircle2, Clock, ExternalLink, Inbox, Mic, Square, RotateCcw, Search } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { auth } from "@/lib/firebase/client";
import { isDevMode } from "@/lib/dev/isDevMode";
import { setDoc } from "@/lib/dev/adapter";
import {
  DASHBOARD_GREETING_PROMPTS,
  formatDashboardGreeting,
  pickNextGreetingIndex,
} from "@/lib/constants/assistantPrompts";

const SEARCH_SUGGESTIONS = [
  "¿Qué entregas tengo pendientes?",
  "Analiza mi progreso por dimensiones",
  "¿Cómo va mi inercia de hoy?",
  "Organiza mis prioridades de esta semana",
  "¿Qué quieres saber hoy?",
  "Resume mis tareas y momentos del mes",
];

const SUGGESTION_CYCLE_MS = 1500;
const SUGGESTION_FADE_MS = 180;

function getPhraseStorageKey(uid) {
  return `ygt_assistant_phrase_idx_${uid || "anon"}`;
}

function getChatStorageKey(uid) {
  return uid ? `ygt_assistant_chat_${uid}` : null;
}

function renderInlineBold(text, keyPrefix) {
  const parts = String(text || "").split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong
          key={`${keyPrefix}-b-${idx}`}
          className="font-semibold text-neutral-950 dark:text-white"
        >
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={`${keyPrefix}-t-${idx}`}>{part}</React.Fragment>;
  });
}

function FormattedAssistantReply({ content }) {
  const lines = String(content || "").split(/\r?\n/);
  const blocks = [];
  let listBuffer = null;

  const flushList = () => {
    if (listBuffer && listBuffer.items.length > 0) {
      blocks.push(listBuffer);
      listBuffer = null;
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      flushList();
      continue;
    }

    const bulletMatch = line.match(/^[-•*]\s+(.+)$/);
    const orderedMatch = line.match(/^\d+[.)]\s+(.+)$/);

    if (bulletMatch) {
      if (!listBuffer || listBuffer.type !== "ul") {
        flushList();
        listBuffer = { type: "ul", items: [] };
      }
      listBuffer.items.push(bulletMatch[1]);
    } else if (orderedMatch) {
      if (!listBuffer || listBuffer.type !== "ol") {
        flushList();
        listBuffer = { type: "ol", items: [] };
      }
      listBuffer.items.push(orderedMatch[1]);
    } else {
      flushList();
      blocks.push({ type: "p", text: line });
    }
  }
  flushList();

  return (
    <div className="space-y-2 text-sm sm:text-[15px] font-sans leading-relaxed text-neutral-700 dark:text-neutral-200 max-w-[72ch] tabular-nums">
      {blocks.map((block, idx) => {
        if (block.type === "ul") {
          return (
            <ul key={`blk-${idx}`} className="space-y-1.5 pl-4 list-disc marker:text-neutral-400">
              {block.items.map((item, itemIdx) => (
                <li key={`li-${idx}-${itemIdx}`}>
                  {renderInlineBold(item, `ul-${idx}-${itemIdx}`)}
                </li>
              ))}
            </ul>
          );
        }
        if (block.type === "ol") {
          return (
            <ol key={`blk-${idx}`} className="space-y-1.5 pl-4 list-decimal marker:text-neutral-400">
              {block.items.map((item, itemIdx) => (
                <li key={`ol-${idx}-${itemIdx}`}>
                  {renderInlineBold(item, `ol-${idx}-${itemIdx}`)}
                </li>
              ))}
            </ol>
          );
        }
        return <p key={`blk-${idx}`}>{renderInlineBold(block.text, `p-${idx}`)}</p>;
      })}
    </div>
  );
}

export default function DashboardAssistantChat({ displayName = "" }) {
  const locale = useLocale() || "es-ES";
  const { user } = useAuth();
  const uid = user?.uid || null;

  const [phraseIndex, setPhraseIndex] = useState(0);
  const [suggestionIndex, setSuggestionIndex] = useState(0);
  const [suggestionVisible, setSuggestionVisible] = useState(true);
  const [messages, setMessages] = useState([]);
  const [inputValue, setInputValue] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [expandedDeliverables, setExpandedDeliverables] = useState({});

  const toggleDeliverableInfo = useCallback((key) => {
    setExpandedDeliverables((prev) => ({ ...prev, [key]: !prev[key] }));
  }, []);

  const initializedUidRef = useRef(null);
  const sendingRef = useRef(false);
  const threadEndRef = useRef(null);
  const inputRef = useRef(null);
  const recognitionRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const mediaStreamRef = useRef(null);
  const audioChunksRef = useRef([]);
  const recordMaxTimerRef = useRef(null);
  const [voiceSupported, setVoiceSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [voiceFeedback, setVoiceFeedback] = useState("");

  const cleanupMediaCapture = useCallback(() => {
    if (recordMaxTimerRef.current) {
      clearTimeout(recordMaxTimerRef.current);
      recordMaxTimerRef.current = null;
    }
    const recorder = mediaRecorderRef.current;
    mediaRecorderRef.current = null;
    if (recorder && recorder.state !== "inactive") {
      try {
        recorder.ondataavailable = null;
        recorder.onstop = null;
        recorder.onerror = null;
        recorder.stop();
      } catch {}
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {}
      });
      mediaStreamRef.current = null;
    }
    audioChunksRef.current = [];
  }, []);

  useEffect(() => {
    setListening(false);
    setTranscribing(false);
    setVoiceFeedback("");
    const hasMediaRecorder =
      typeof navigator !== "undefined" &&
      Boolean(navigator.mediaDevices?.getUserMedia) &&
      typeof window !== "undefined" &&
      Boolean(window.MediaRecorder);
    const hasSpeech =
      typeof window !== "undefined" &&
      Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
    setVoiceSupported(hasMediaRecorder || hasSpeech);
    return () => {
      cleanupMediaCapture();
      const recognition = recognitionRef.current;
      recognitionRef.current = null;
      recognition?.abort();
    };
  }, [uid, cleanupMediaCapture]);

  const appendTranscribedWords = useCallback((rawText) => {
    const words = String(rawText || "").replace(/\s+/g, " ").trim();
    if (!words) return false;
    setInputValue((value) =>
      [value.trimEnd(), words].filter(Boolean).join(" ").slice(0, 1200)
    );
    return true;
  }, []);

  const startWebSpeechFallback = useCallback(() => {
    const Recognition =
      typeof window !== "undefined" &&
      (window.SpeechRecognition || window.webkitSpeechRecognition);
    if (!Recognition) {
      setVoiceFeedback("El dictado de voz no está disponible en este navegador.");
      return;
    }
    const recognition = new Recognition();
    recognition.lang = locale || "es-ES";
    recognition.interimResults = false;
    recognition.continuous = false;
    recognitionRef.current = recognition;
    recognition.onresult = (event) => {
      if (recognitionRef.current !== recognition) return;
      const words = Array.from(event.results)
        .slice(event.resultIndex)
        .filter((result) => result.isFinal)
        .map((result) => result[0].transcript.trim())
        .join(" ");
      if (appendTranscribedWords(words)) {
        setVoiceFeedback("Dictado transcrito. Revísalo o pulsa enviar.");
      }
    };
    recognition.onerror = (event) => {
      if (recognitionRef.current !== recognition) return;
      setVoiceFeedback(
        {
          "not-allowed": "Permite el acceso al micrófono en tu navegador.",
          "service-not-allowed": "El navegador ha bloqueado el dictado.",
          "audio-capture": "No se ha encontrado un micrófono disponible.",
          "no-speech": "No se ha detectado voz. Puedes volver a dictar.",
        }[event.error] ||
          "El dictado se interrumpió. Puedes escribir o volver a intentarlo."
      );
    };
    recognition.onend = () => {
      if (recognitionRef.current !== recognition) return;
      recognitionRef.current = null;
      setListening(false);
      inputRef.current?.focus();
    };
    setVoiceFeedback("");
    try {
      recognition.start();
      setListening(true);
    } catch {
      recognitionRef.current = null;
      setVoiceFeedback("No se pudo iniciar el micrófono. Comprueba los permisos.");
    }
  }, [locale, appendTranscribedWords]);

  const toggleDictation = async () => {
    if (transcribing) return;

    // Si está grabando audio con MediaRecorder, detener para transcribir
    if (mediaRecorderRef.current) {
      if (recordMaxTimerRef.current) {
        clearTimeout(recordMaxTimerRef.current);
        recordMaxTimerRef.current = null;
      }
      try {
        if (mediaRecorderRef.current.state !== "inactive") {
          mediaRecorderRef.current.stop();
        }
      } catch {
        cleanupMediaCapture();
        setListening(false);
      }
      return;
    }

    if (recognitionRef.current) {
      recognitionRef.current.stop();
      return;
    }

    const canCaptureAudio =
      typeof navigator !== "undefined" &&
      Boolean(navigator.mediaDevices?.getUserMedia) &&
      typeof window !== "undefined" &&
      Boolean(window.MediaRecorder);

    if (!canCaptureAudio) {
      startWebSpeechFallback();
      return;
    }

    setVoiceFeedback("");
    let stream;
    try {
      // Pide permiso explícito al navegador / móvil y captura el micrófono real
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
    } catch (permErr) {
      const errName = String(permErr?.name || "");
      if (errName === "NotAllowedError" || errName === "PermissionDeniedError" || errName === "SecurityError") {
        setVoiceFeedback("Permite el acceso al micrófono en los ajustes de tu navegador.");
      } else if (errName === "NotFoundError" || errName === "DevicesNotFoundError") {
        setVoiceFeedback("No se ha encontrado ningún micrófono en este dispositivo.");
      } else if (errName === "NotReadableError" || errName === "TrackStartError") {
        setVoiceFeedback("Otra aplicación está usando el micrófono. Ciérrala e inténtalo de nuevo.");
      } else {
        setVoiceFeedback("No se pudo acceder al micrófono.");
      }
      return;
    }

    try {
      const preferredTypes = [
        "audio/webm;codecs=opus",
        "audio/webm",
        "audio/mp4",
        "audio/ogg;codecs=opus",
        "audio/ogg",
      ];
      const mimeType =
        preferredTypes.find((type) =>
          typeof MediaRecorder.isTypeSupported === "function" ? MediaRecorder.isTypeSupported(type) : false
        ) || "";

      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      const effectiveMime = recorder.mimeType || mimeType || "audio/webm";

      mediaStreamRef.current = stream;
      mediaRecorderRef.current = recorder;
      audioChunksRef.current = [];

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.onerror = () => {
        cleanupMediaCapture();
        setListening(false);
        setVoiceFeedback("Error al capturar el audio. Vuelve a intentarlo.");
      };

      recorder.onstop = async () => {
        const chunks = audioChunksRef.current.slice();
        cleanupMediaCapture();
        setListening(false);

        const audioBlob = new Blob(chunks, { type: effectiveMime });
        if (!audioBlob || audioBlob.size < 250) {
          setVoiceFeedback("No se ha captado voz suficiente. Vuelve a intentarlo.");
          return;
        }

        setTranscribing(true);
        setVoiceFeedback("Transcribiendo voz…");
        try {
          const headers = {};
          if (auth?.currentUser && typeof auth.currentUser.getIdToken === "function") {
            const idToken = await auth.currentUser.getIdToken();
            if (idToken) headers.Authorization = `Bearer ${idToken}`;
          }
          const ext = effectiveMime.includes("mp4")
            ? "m4a"
            : effectiveMime.includes("ogg")
            ? "ogg"
            : "webm";
          const formData = new FormData();
          formData.append("audio", audioBlob, `voice-note.${ext}`);
          formData.append("locale", locale || "es-ES");

          const res = await fetch("/api/account/assistant/transcribe", {
            method: "POST",
            headers,
            credentials: "same-origin",
            body: formData,
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok || !data?.ok) {
            throw new Error(data?.error || "No se pudo transcribir el audio.");
          }
          if (appendTranscribedWords(data.text)) {
            setVoiceFeedback("Audio transcrito. Revísalo o pulsa enviar.");
            inputRef.current?.focus();
          } else {
            setVoiceFeedback("No se ha detectado voz en el audio. Vuelve a intentarlo.");
          }
        } catch (err) {
          setVoiceFeedback(err?.message || "No se pudo transcribir el audio.");
        } finally {
          setTranscribing(false);
        }
      };

      recorder.start(250);
      setListening(true);
      recordMaxTimerRef.current = setTimeout(() => {
        if (mediaRecorderRef.current === recorder && recorder.state !== "inactive") {
          try {
            recorder.stop();
          } catch {}
        }
      }, 60000);
    } catch {
      cleanupMediaCapture();
      setListening(false);
      startWebSpeechFallback();
    }
  };

  // Pick a random creative phrase once per visit/entry for this UID
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!uid) {
      setMessages([]);
      setErrorMsg("");
      initializedUidRef.current = null;
      return;
    }

    if (initializedUidRef.current !== uid) {
      initializedUidRef.current = uid;
      setErrorMsg("");
      setInputValue("");

      try {
        const key = getPhraseStorageKey(uid);
        const prevRaw = window.localStorage.getItem(key);
        const prevIdx = prevRaw !== null ? Number.parseInt(prevRaw, 10) : -1;
        const nextIdx = pickNextGreetingIndex(prevIdx, DASHBOARD_GREETING_PROMPTS.length);
        window.localStorage.setItem(key, String(nextIdx));
        setPhraseIndex(nextIdx);
      } catch {
        setPhraseIndex(0);
      }

      try {
        const chatKey = getChatStorageKey(uid);
        const rawChat = chatKey ? window.sessionStorage.getItem(chatKey) : null;
        const parsed = rawChat ? JSON.parse(rawChat) : [];
        setMessages(Array.isArray(parsed) ? parsed.slice(-20) : []);
      } catch {
        setMessages([]);
      }
    }
  }, [uid]);

  // Cycle search bar placeholder suggestions every 1.5 seconds with fade transition while input is empty
  useEffect(() => {
    if (inputValue.length > 0 || isSending) {
      setSuggestionVisible(true);
      return undefined;
    }

    let fadeTimer = null;
    const interval = setInterval(() => {
      setSuggestionVisible(false);
      fadeTimer = setTimeout(() => {
        setSuggestionIndex((prev) => (prev + 1) % SEARCH_SUGGESTIONS.length);
        setSuggestionVisible(true);
      }, SUGGESTION_FADE_MS);
    }, SUGGESTION_CYCLE_MS);

    return () => {
      clearInterval(interval);
      if (fadeTimer) clearTimeout(fadeTimer);
    };
  }, [inputValue.length, isSending]);

  // Persist current-session chat strictly under this UID key
  useEffect(() => {
    if (typeof window === "undefined" || !uid) return;
    try {
      const chatKey = getChatStorageKey(uid);
      if (chatKey) {
        window.sessionStorage.setItem(chatKey, JSON.stringify(messages.slice(-20)));
      }
    } catch {
      // Ignore storage quota errors
    }
  }, [messages, uid]);

  // Scroll to latest reply when conversation updates
  useEffect(() => {
    if (messages.length === 0 && !isSending) return;
    const reduced =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    threadEndRef.current?.scrollIntoView({
      behavior: reduced ? "auto" : "smooth",
      block: "nearest",
    });
  }, [messages, isSending]);

  const greetingHeading = useMemo(() => {
    const template =
      DASHBOARD_GREETING_PROMPTS[phraseIndex] || DASHBOARD_GREETING_PROMPTS[0];
    return formatDashboardGreeting(template, displayName);
  }, [phraseIndex, displayName]);

  const currentSuggestion = SEARCH_SUGGESTIONS[suggestionIndex] || SEARCH_SUGGESTIONS[0];

  const sendMessage = useCallback(
    async (rawPrompt) => {
      const text = String(rawPrompt ?? inputValue).trim();
      if (!text || isSending || sendingRef.current || !uid) return;
      sendingRef.current = true;

      const userTurn = {
        id: `u_${Date.now()}`,
        role: "user",
        content: text,
      };
      const historySnapshot = messages
        .slice(-4)
        .map((m) => ({
          role: m.role,
          content: String(m.content || "").slice(0, 400),
        }));

      setMessages((prev) => [...prev, userTurn]);
      setInputValue("");
      setErrorMsg("");
      setIsSending(true);

      try {
        const headers = { "Content-Type": "application/json" };
        if (auth?.currentUser && typeof auth.currentUser.getIdToken === "function") {
          const idToken = await auth.currentUser.getIdToken();
          if (idToken) headers.Authorization = `Bearer ${idToken}`;
        }

        const res = await fetch("/api/account/assistant", {
          method: "POST",
          headers,
          credentials: "same-origin",
          body: JSON.stringify({
            message: text,
            history: historySnapshot,
            locale,
          }),
        });

        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data?.ok || !data?.reply) {
          throw new Error(data?.error || "No se pudo consultar al asistente.");
        }

        if (initializedUidRef.current !== uid) return;

        const executedActions = Array.isArray(data.actions) ? data.actions : [];
        if (executedActions.length > 0 && typeof window !== "undefined") {
          if (isDevMode()) {
            for (const action of executedActions) {
              if (action.task?.id) setDoc('tasks_' + uid, action.task.id, action.task);
            }
          }
          window.dispatchEvent(new CustomEvent("tasks_updated"));
          if (executedActions.some((a) => Array.isArray(a.appliedChanges) && a.appliedChanges.length > 0)) {
            window.dispatchEvent(new CustomEvent("facetas_updated"));
          }

          for (const act of executedActions) {
            if (act.type === "create_task" && act.task) {
              if (act.matchedFacet && act.facetName) {
                toast.success(
                  `Tarea "${act.task.title}" añadida · ${act.facetName}${
                    act.elementName ? ` > ${act.elementName}` : ""
                  }`
                );
              } else {
                toast(
                  `Tarea "${act.task.title}" añadida · Enviada al Buzón IA ("${
                    act.suggestion?.name || "Nueva colección"
                  }")`
                );
              }

              // Reflejar también en Google Calendar usando sesión OAuth del usuario (cliente o servidor)
              try {
                const gcalToken =
                  window.localStorage.getItem(`ygt_google_calendar_token_${uid}`) || "";
                fetch("/api/calendar/events", {
                  method: "POST",
                  headers,
                  body: JSON.stringify({
                    uid,
                    action: "upsert_event",
                    ...(gcalToken ? { accessToken: gcalToken } : {}),
                    task: act.task,
                  }),
                }).catch(() => {});
              } catch {
                // Non-blocking mirror
              }
            } else if (act.type === "update_task_status" && act.task) {
              toast.success(
                `Estado actualizado en "${act.task.title}"${
                  act.facetName ? ` · ${act.facetName}` : ""
                }`
              );
            }
          }
        }

        setMessages((prev) => [
          ...prev,
          {
            id: `a_${Date.now()}`,
            role: "assistant",
            content: data.reply,
            deliverables: Array.isArray(data.deliverables) ? data.deliverables : [],
            actions: executedActions,
          },
        ]);
      } catch (err) {
        setErrorMsg(err?.message || "No se pudo completar la consulta.");
      } finally {
        sendingRef.current = false;
        setIsSending(false);
      }
    },
    [inputValue, isSending, uid, messages, locale]
  );

  const handleReset = useCallback(() => {
    setMessages([]);
    setErrorMsg("");
    setInputValue("");
    if (typeof window !== "undefined" && uid) {
      const chatKey = getChatStorageKey(uid);
      if (chatKey) window.sessionStorage.removeItem(chatKey);
    }
    inputRef.current?.focus();
  }, [uid]);

  return (
    <div className="w-full max-w-3xl mx-auto min-h-[34dvh] sm:min-h-[38dvh] flex flex-col justify-center py-6 sm:py-10 space-y-6 sm:space-y-7">
      {/* Protagonist Greeting + Prominent Chat Input */}
      <div className="space-y-6 sm:space-y-7 text-center">
        <h1
          data-testid="assistant-dynamic-greeting"
          className="text-3xl sm:text-4xl lg:text-[2.625rem] font-heading font-bold tracking-tight text-neutral-950 dark:text-white leading-[1.14] text-balance"
        >
          {greetingHeading}
        </h1>

        <div className="w-full max-w-2xl mx-auto">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!recognitionRef.current && !mediaRecorderRef.current && !transcribing) {
                sendMessage(inputValue.trim() || currentSuggestion);
              }
            }}
            className="relative flex items-center gap-2 rounded-2xl bg-white dark:bg-neutral-900/90 border border-neutral-200/90 dark:border-white/15 focus-within:border-[var(--accent-strong)] focus-within:shadow-[0_0_0_3px_var(--accent-surface)] pl-4 sm:pl-5 pr-2 py-2 transition-[border-color,box-shadow] duration-200"
          >
            <Search
              className="w-5 h-5 text-neutral-400 dark:text-neutral-500 shrink-0"
              strokeWidth={1.75}
              aria-hidden="true"
            />

            <div className="relative flex-1 min-w-0 text-left">
              <label htmlFor="ygt-dashboard-assistant-input" className="sr-only">
                Preguntar a VAXUR AI
              </label>
              <input
                id="ygt-dashboard-assistant-input"
                ref={inputRef}
                type="text"
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                disabled={!uid || isSending || transcribing}
                maxLength={1200}
                autoComplete="off"
                className="w-full min-h-[44px] bg-transparent border-0 outline-none focus-visible:outline-none text-base font-sans text-neutral-950 dark:text-white pr-2"
              />

              {/* Cycling fading suggestions inside the chat bar before user types */}
              {inputValue.length === 0 && (
                <span
                  aria-hidden="true"
                  data-testid="assistant-fading-suggestion"
                  className={`pointer-events-none select-none absolute inset-y-0 left-0 right-2 flex items-center truncate text-base font-sans text-neutral-500 dark:text-neutral-400 transition-[opacity,transform] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none motion-reduce:translate-y-0 ${
                    suggestionVisible
                      ? "opacity-100 translate-y-0"
                      : "opacity-0 -translate-y-0.5"
                  }`}
                >
                  {currentSuggestion}
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={toggleDictation}
              disabled={!voiceSupported || !uid || isSending || transcribing}
              aria-pressed={listening}
              aria-label={listening ? "Detener y transcribir" : "Dictar por voz"}
              title={
                !voiceSupported
                  ? "Dictado no disponible en este navegador"
                  : listening
                  ? "Detener y transcribir"
                  : "Dictar por voz"
              }
              className={`min-w-[44px] min-h-[44px] w-11 h-11 shrink-0 rounded-xl inline-flex items-center justify-center border border-transparent text-neutral-600 dark:text-neutral-300 hover:bg-[var(--accent-surface)] hover:text-[var(--accent-strong)] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed transition-[background-color,color,transform] duration-150 ${
                listening
                  ? "bg-red-500/10 border-red-500/40 text-red-600 dark:text-red-400"
                  : ""
              }`}
            >
              {listening ? (
                <Square className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Mic className="w-[18px] h-[18px]" aria-hidden="true" />
              )}
            </button>

            {messages.length > 0 && (
              <button
                type="button"
                onClick={handleReset}
                title="Limpiar conversación"
                aria-label="Limpiar conversación"
                className="min-w-[44px] min-h-[44px] w-11 h-11 rounded-xl inline-flex items-center justify-center text-neutral-500 dark:text-neutral-400 hover:bg-[var(--accent-surface)] hover:text-[var(--accent-strong)] shrink-0 cursor-pointer transition-[background-color,color,transform] duration-150"
              >
                <RotateCcw className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              </button>
            )}

            <button
              type="submit"
              disabled={!uid || isSending || listening || transcribing}
              aria-label="Enviar consulta"
              className="min-w-[44px] min-h-[44px] w-11 h-11 rounded-xl bg-[var(--accent-strong)] text-white dark:text-neutral-950 flex items-center justify-center shrink-0 disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed transition-[transform,opacity] duration-150 ease-[cubic-bezier(0.32,0.72,0,1)] hover:opacity-90 active:scale-[0.96]"
            >
              <ArrowUp className="w-5 h-5" strokeWidth={2} aria-hidden="true" />
            </button>
          </form>

          {(listening || voiceFeedback) && (
            <p
              role="status"
              className="text-sm text-neutral-600 dark:text-neutral-400 mt-2.5 text-center"
            >
              {listening
                ? "Escuchando… pulsa el botón cuadrado para transcribir."
                : voiceFeedback}
            </p>
          )}
        </div>
      </div>

      {/* Error feedback */}
      {errorMsg && (
        <p
          role="alert"
          className="text-sm font-medium text-red-700 dark:text-red-400 text-center"
        >
          {errorMsg}
        </p>
      )}

      {/* Expandable Inline Conversation Thread (single container level) */}
      {(messages.length > 0 || isSending) && (
        <div
          aria-live="polite"
          className="max-h-[360px] overflow-y-auto rounded-2xl bg-neutral-50/90 dark:bg-neutral-900/70 border border-neutral-200/80 dark:border-white/10 p-4 sm:p-5 space-y-4"
        >
          {messages.map((msg) =>
            msg.role === "user" ? (
              <div key={msg.id} className="flex justify-end">
                <div className="max-w-[86%] sm:max-w-[76%] rounded-2xl px-4 py-2.5 bg-[var(--accent-strong)] text-white dark:text-neutral-950 text-sm sm:text-[15px] font-sans leading-relaxed whitespace-pre-wrap">
                  {msg.content}
                </div>
              </div>
            ) : (
              <div key={msg.id} className="flex justify-start">
                <div className="max-w-[96%] sm:max-w-[88%] space-y-3 py-1">
                  <FormattedAssistantReply content={msg.content} />

                  {Array.isArray(msg.actions) && msg.actions.length > 0 && (
                    <div className="pt-2 border-t border-neutral-200/70 dark:border-white/[0.08] flex flex-wrap items-center gap-2">
                      {msg.actions.map((act, aIdx) =>
                        act.matchedFacet && act.facetName ? (
                          <span
                            key={`${msg.id}_act_${aIdx}`}
                            className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-medium bg-emerald-500/10 text-emerald-800 dark:text-emerald-300"
                          >
                            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                            <span>
                              {act.task?.title}: asociada a {act.facetName}
                              {act.elementName ? ` > ${act.elementName}` : ""}
                            </span>
                          </span>
                        ) : (
                          <button
                            key={`${msg.id}_act_${aIdx}`}
                            type="button"
                            onClick={() =>
                              window.dispatchEvent(new CustomEvent("ygt:open-facet-inbox"))
                            }
                            className="min-h-[44px] inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-medium bg-amber-500/12 text-amber-800 dark:text-amber-300 cursor-pointer"
                          >
                            <Inbox className="w-4 h-4 shrink-0" aria-hidden="true" />
                            <span>
                              {act.task?.title}: sin faceta · Abrir Buzón IA
                            </span>
                          </button>
                        )
                      )}
                    </div>
                  )}

                  {Array.isArray(msg.deliverables) && msg.deliverables.length > 0 && (
                    <div className="pt-2 border-t border-neutral-200/70 dark:border-white/[0.08] divide-y divide-neutral-200/60 dark:divide-white/[0.07]">
                      {msg.deliverables.map((d, dIdx) => {
                        const dKey = `${msg.id}_${d.taskKey || dIdx}`;
                        const isExpanded = Boolean(expandedDeliverables[dKey]);
                        return (
                          <div key={dKey} className="py-2.5 space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <p className="text-sm font-medium text-neutral-950 dark:text-white min-w-0 truncate">
                                <span className="font-semibold text-[var(--accent-strong)]">
                                  {d.courseAbbr}
                                </span>{" "}
                                <span className="text-neutral-400">·</span>{" "}
                                <span>{d.generalConcept}</span>
                              </p>
                              <div className="flex items-center gap-2 shrink-0">
                                <span className="text-sm text-neutral-600 dark:text-neutral-400 tabular-nums inline-flex items-center gap-1">
                                  <Clock className="w-3.5 h-3.5 opacity-60" aria-hidden="true" />
                                  {d.dueFormatted}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => toggleDeliverableInfo(dKey)}
                                  className="min-h-[44px] px-3 rounded-lg text-sm font-medium text-[var(--accent-strong)] hover:bg-[var(--accent-surface)] transition-colors cursor-pointer"
                                >
                                  {isExpanded ? "Ocultar" : "Más info"}
                                </button>
                              </div>
                            </div>

                            {isExpanded && (
                              <div className="pl-3 border-l-2 border-neutral-200 dark:border-white/10 space-y-1 text-sm text-neutral-600 dark:text-neutral-300">
                                <p>
                                  <strong className="text-neutral-900 dark:text-white">
                                    Aula:
                                  </strong>{" "}
                                  {d.rawCourseName}
                                </p>
                                <p>
                                  <strong className="text-neutral-900 dark:text-white">
                                    Profesorado:
                                  </strong>{" "}
                                  {d.professor}
                                </p>
                                <p>
                                  <strong className="text-neutral-900 dark:text-white">
                                    Tarea:
                                  </strong>{" "}
                                  {d.rawTaskTitle}
                                  {d.fullDueText ? ` · ${d.fullDueText}` : ""}
                                </p>
                                {d.rawDetails && (
                                  <p className="text-neutral-600 dark:text-neutral-400">
                                    {d.rawDetails}
                                  </p>
                                )}
                                {d.moodleUrl && (
                                  <div className="pt-1">
                                    <a
                                      href={d.moodleUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1.5 min-h-[44px] text-sm font-medium text-[var(--accent-strong)] hover:underline"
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
                  )}
                </div>
              </div>
            )
          )}

          {isSending && (
            <div className="flex justify-start">
              <div className="inline-flex items-center gap-2.5 py-2 text-sm text-neutral-600 dark:text-neutral-400">
                <span className="inline-flex gap-1" aria-hidden="true">
                  <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent-strong)] motion-safe:animate-pulse" />
                  <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent-strong)] motion-safe:animate-pulse [animation-delay:150ms]" />
                  <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent-strong)] motion-safe:animate-pulse [animation-delay:300ms]" />
                </span>
                <span>Analizando tu panel…</span>
              </div>
            </div>
          )}

          <div ref={threadEndRef} />
        </div>
      )}
    </div>
  );
}
