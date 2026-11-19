"use client";

import { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';

/**
 * Escudo de Seguridad Global (WebSecurityShield)
 *
 * 1. Detección y bloqueo de multiclicks (8 clics en < 1.5s fuera de campos de texto):
 *    - Inhabilita totalmente la web durante 2 segundos.
 *    - Revierte de inmediato mediante 8 llamadas / eventos de "Ctrl + Z".
 *    - Recarga la página automáticamente tras 2 segundos.
 *    - NO cuenta clics dentro de campos editables donde el usuario puede escribir tan rápido como quiera.
 *
 * 2. Bloqueo de Pegado y Prevención de Inyección de Texto Masivo:
 *    - Prohíbe por completo "pegar" (paste) en cualquier parte de la web donde se pueda escribir.
 *    - Prohíbe el arrastre de texto (drag & drop) a campos editables.
 *    - Bloquea cualquier inserción repentina de texto que exceda límites normales de tecleo humano.
 */
export default function WebSecurityShield() {
  const [isLocked, setIsLocked] = useState(false);
  const [lockRemaining, setLockRemaining] = useState(2);
  const clickTimestampsRef = useRef([]);
  const isTriggeredRef = useRef(false);

  // Helper para detectar si un elemento es un campo de escritura
  const isEditableElement = (el) => {
    if (!el || !(el instanceof Element)) return false;
    const tagName = el.tagName.toLowerCase();
    if (tagName === 'input') {
      const type = (el.getAttribute('type') || 'text').toLowerCase();
      // Excluir botones o checkboxes del concepto de "área de escritura"
      return !['button', 'submit', 'reset', 'checkbox', 'radio', 'image', 'file'].includes(type);
    }
    if (tagName === 'textarea') return true;
    if (el.isContentEditable || el.getAttribute('contenteditable') === 'true') return true;
    if (el.closest('input:not([type="button"]):not([type="submit"]):not([type="checkbox"]):not([type="radio"]), textarea, [contenteditable="true"], .ql-editor')) {
      return true;
    }
    return false;
  };

  // Helper para verificar si estamos en la zona de administración / backend (/admin y sus subrutas o subdominios)
  const isAdminRoute = () => {
    if (typeof window === 'undefined') return false;
    const path = window.location.pathname || '';
    const host = window.location.hostname || '';
    return path.includes('/admin') || host.startsWith('admin.');
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;

    // ─────────────────────────────────────────────────────────────
    // 1. SISTEMA SEGURO PARA LOS CLICS (8 clics rápidos fuera de texto)
    // ─────────────────────────────────────────────────────────────
    const RAPID_CLICKS_THRESHOLD = 8;
    const TIME_WINDOW_MS = 1500; // 1.5 segundos para considerar "muy muy rápidos"

    const triggerClickShield = () => {
      if (isTriggeredRef.current) return;
      isTriggeredRef.current = true;
      setIsLocked(true);
      setLockRemaining(2);

      // Ejecutar de inmediato "8 Ctrl+Z" para revertir cualquier cambio
      for (let i = 0; i < 8; i++) {
        try {
          document.execCommand('undo', false, null);
        } catch (_) {}
      }

      for (let i = 0; i < 8; i++) {
        try {
          const undoEvent = new KeyboardEvent('keydown', {
            key: 'z',
            code: 'KeyZ',
            ctrlKey: true,
            metaKey: true,
            bubbles: true,
            cancelable: true,
          });
          (document.activeElement || document.body).dispatchEvent(undoEvent);
        } catch (_) {}
      }

      // Temporizador de 2 segundos para recargar automáticamente
      const startTime = Date.now();
      const interval = setInterval(() => {
        const elapsed = Date.now() - startTime;
        const left = Math.max(0, 2 - elapsed / 1000);
        setLockRemaining(Number(left.toFixed(1)));
        if (elapsed >= 2000) {
          clearInterval(interval);
          window.location.reload();
        }
      }, 100);
    };

    const handleGlobalClick = (e) => {
      // Si la web ya está bloqueada, abortar cualquier acción
      if (isTriggeredRef.current) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }

      // REGLA: "no cuenta cualquier seccion donde puedas escribir. Puedes escribir tan rapido como te de la gana."
      if (isEditableElement(e.target)) {
        return;
      }

      const now = Date.now();
      clickTimestampsRef.current.push(now);

      // Mantener solo los clics dentro de la ventana de 1.5s
      clickTimestampsRef.current = clickTimestampsRef.current.filter(
        (t) => now - t <= TIME_WINDOW_MS
      );

      if (clickTimestampsRef.current.length >= RAPID_CLICKS_THRESHOLD) {
        e.preventDefault();
        e.stopPropagation();
        clickTimestampsRef.current = [];
        triggerClickShield();
      }
    };

    // ─────────────────────────────────────────────────────────────
    // 2. SISTEMA SEGURO DE ESCRITURA Y BLOQUEO DE PEGADO (ANTI-PASTE)
    // ─────────────────────────────────────────────────────────────
    const handleGlobalPaste = (e) => {
      // Permitir pegar en toda la zona backend de /admin y subdominios
      if (isAdminRoute()) return;

      const target = e.target;
      if (isEditableElement(target)) {
        e.preventDefault();
        e.stopPropagation();

        toast.error('Por motivos de seguridad, no está permitido pegar texto en la web.', {
          id: 'security-shield-no-paste',
          icon: '🛡️',
          duration: 3500,
        });
      }
    };

    const handleGlobalDrop = (e) => {
      if (isAdminRoute()) return;
      const target = e.target;
      if (isEditableElement(target)) {
        e.preventDefault();
        e.stopPropagation();
        toast.error('Por seguridad, no está permitido arrastrar texto a campos editables.', {
          id: 'security-shield-no-drop',
          icon: '🛡️',
          duration: 3000,
        });
      }
    };

    const handleGlobalBeforeInput = (e) => {
      if (isAdminRoute()) return;

      // Bloquear cualquier intento de inserción automática por drop o paste
      if (e.inputType === 'insertFromPaste' || e.inputType === 'insertFromDrop') {
        e.preventDefault();
        e.stopPropagation();
        toast.error('Operación bloqueada por el sistema de seguridad.', {
          id: 'security-shield-beforeinput',
          icon: '🛡️',
        });
        return;
      }

      // Bloquear inserciones repentinas de texto masivo (> 100 caracteres de golpe en un solo evento)
      if (e.data && typeof e.data === 'string' && e.data.length > 100) {
        e.preventDefault();
        e.stopPropagation();
        toast.error('Texto demasiado largo insertado repentinamente. Bloqueado por seguridad.', {
          id: 'security-shield-overflow',
          icon: '⚠️',
        });
      }
    };

    // Bloqueo total de interacción durante el estado bloqueado y bloqueo de atajo de pegar (Ctrl+V / Cmd+V)
    const handleGlobalKeyDown = (e) => {
      if (isTriggeredRef.current) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }

      // Bloquear atajo de teclado Ctrl+V / Cmd+V para pegar en campos editables
      if ((e.ctrlKey || e.metaKey) && (e.key === 'v' || e.key === 'V' || e.code === 'KeyV')) {
        if (!isAdminRoute() && isEditableElement(e.target)) {
          e.preventDefault();
          e.stopPropagation();
          toast.error('Por motivos de seguridad, no está permitido pegar texto en la web.', {
            id: 'security-shield-no-paste-key',
            icon: '🛡️',
            duration: 3500,
          });
        }
      }
    };

    // Registrar oyentes con capture: true para máxima prioridad
    window.addEventListener('click', handleGlobalClick, { capture: true, passive: false });
    window.addEventListener('paste', handleGlobalPaste, { capture: true, passive: false });
    window.addEventListener('drop', handleGlobalDrop, { capture: true, passive: false });
    window.addEventListener('beforeinput', handleGlobalBeforeInput, { capture: true, passive: false });
    window.addEventListener('keydown', handleGlobalKeyDown, { capture: true, passive: false });

    return () => {
      window.removeEventListener('click', handleGlobalClick, { capture: true });
      window.removeEventListener('paste', handleGlobalPaste, { capture: true });
      window.removeEventListener('drop', handleGlobalDrop, { capture: true });
      window.removeEventListener('beforeinput', handleGlobalBeforeInput, { capture: true });
      window.removeEventListener('keydown', handleGlobalKeyDown, { capture: true });
    };
  }, []);

  // Activar bloqueo estricto de rueda/puntero SOLO durante los 2s de bloqueo activo para no bloquear el compositor global
  useEffect(() => {
    if (!isLocked) return;

    const handleBlockInteraction = (e) => {
      if (isTriggeredRef.current) {
        e.preventDefault();
        e.stopPropagation();
      }
    };

    window.addEventListener('pointerdown', handleBlockInteraction, { capture: true, passive: false });
    window.addEventListener('touchstart', handleBlockInteraction, { capture: true, passive: false });
    window.addEventListener('wheel', handleBlockInteraction, { capture: true, passive: false });

    return () => {
      window.removeEventListener('pointerdown', handleBlockInteraction, { capture: true });
      window.removeEventListener('touchstart', handleBlockInteraction, { capture: true });
      window.removeEventListener('wheel', handleBlockInteraction, { capture: true });
    };
  }, [isLocked]);

  if (!isLocked) return null;

  const progressPercentage = Math.max(0, Math.min(100, ((2 - lockRemaining) / 2) * 100));

  return (
    <div
      id="web-security-shield-overlay"
      className="fixed inset-0 z-[9999999] bg-black/85 backdrop-blur-md flex items-center justify-center p-4 select-none pointer-events-auto"
      style={{ cursor: 'wait' }}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
    >
      <div className="w-full max-w-md bg-neutral-900 border border-neutral-700/80 rounded-2xl p-6 sm:p-8 text-center text-white shadow-2xl space-y-5 animate-in fade-in zoom-in-95 duration-200">
        {/* Icono de escudo de seguridad */}
        <div className="w-16 h-16 mx-auto rounded-full bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-3xl">
          🛡️
        </div>

        <div className="space-y-2">
          <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-amber-500/20 text-amber-400 border border-amber-500/30 text-[11px] font-bold uppercase tracking-wider font-mono">
            <span>⚠️</span>
            <span>Sistema de Seguridad Web</span>
          </div>
          <h2 className="text-lg sm:text-xl font-bold tracking-tight text-white">
            Exceso de Clics Rápidos Detectado
          </h2>
          <p className="text-xs text-neutral-300 leading-relaxed max-w-sm mx-auto">
            Por seguridad, se ha inhabilitado temporalmente la interacción con la web y se han revertido las últimas acciones (8 Ctrl+Z).
          </p>
        </div>

        {/* Barra de progreso de cuenta atrás (2 segundos) */}
        <div className="space-y-2 pt-2">
          <div className="w-full bg-neutral-800 rounded-full h-2 overflow-hidden border border-neutral-700">
            <div
              className="bg-gradient-to-r from-amber-500 to-[#FF5E00] h-full transition-all duration-100 ease-linear rounded-full"
              style={{ width: `${progressPercentage}%` }}
            />
          </div>
          <p className="text-[11px] font-mono font-semibold text-neutral-400">
            Restableciendo y recargando automáticamente en {lockRemaining}s...
          </p>
        </div>

        <div className="p-3 bg-neutral-800/80 rounded-xl border border-neutral-700 text-left text-[11px] text-neutral-400 space-y-1">
          <p className="font-semibold text-neutral-200">🔒 Control Antifraude y Consistencia:</p>
          <p>
            Esta medida protege las reservas de stock y previene operaciones concurrentes no autorizadas.
          </p>
        </div>
      </div>
    </div>
  );
}
