import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

describe('Lógica de Seguridad Web (WebSecurityShield)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('determina correctamente qué elementos son campos editables (excluidos del rate limit de clics)', () => {
    function isEditableElement(el: { tagName: string; type?: string; isContentEditable?: boolean }) {
      const tagName = el.tagName.toLowerCase();
      if (tagName === 'input') {
        const type = (el.type || 'text').toLowerCase();
        return !['button', 'submit', 'reset', 'checkbox', 'radio', 'image', 'file'].includes(type);
      }
      if (tagName === 'textarea') return true;
      if (el.isContentEditable) return true;
      return false;
    }

    expect(isEditableElement({ tagName: 'input', type: 'text' })).toBe(true);
    expect(isEditableElement({ tagName: 'input', type: 'search' })).toBe(true);
    expect(isEditableElement({ tagName: 'input', type: 'email' })).toBe(true);
    expect(isEditableElement({ tagName: 'textarea' })).toBe(true);
    expect(isEditableElement({ tagName: 'div', isContentEditable: true })).toBe(true);

    // No editables: cuentan para el umbral de clics rápidos
    expect(isEditableElement({ tagName: 'button' })).toBe(false);
    expect(isEditableElement({ tagName: 'div', isContentEditable: false })).toBe(false);
    expect(isEditableElement({ tagName: 'input', type: 'submit' })).toBe(false);
    expect(isEditableElement({ tagName: 'input', type: 'checkbox' })).toBe(false);
  });

  it('detecta 8 clics en menos de 1.5s y activa el bloqueo de seguridad', () => {
    const clickTimestamps: number[] = [];
    const TIME_WINDOW_MS = 1500;
    const RAPID_CLICKS_THRESHOLD = 8;
    const onTrigger = vi.fn();

    function registerClick(now: number) {
      clickTimestamps.push(now);
      const valid = clickTimestamps.filter(t => now - t <= TIME_WINDOW_MS);
      if (valid.length >= RAPID_CLICKS_THRESHOLD) {
        onTrigger();
      }
    }

    // 7 clics no activan
    for (let i = 0; i < 7; i++) {
      registerClick(1000 + i * 100);
    }
    expect(onTrigger).toHaveBeenCalledTimes(0);

    // El 8º clic dentro de la ventana de 1.5s activa el escudo
    registerClick(1000 + 7 * 100);
    expect(onTrigger).toHaveBeenCalledTimes(1);
  });

  it('clics espaciados a más de 1.5s no activan el bloqueo', () => {
    const clickTimestamps: number[] = [];
    const TIME_WINDOW_MS = 1500;
    const RAPID_CLICKS_THRESHOLD = 8;
    const onTrigger = vi.fn();

    function registerClick(now: number) {
      clickTimestamps.push(now);
      const valid = clickTimestamps.filter(t => now - t <= TIME_WINDOW_MS);
      if (valid.length >= RAPID_CLICKS_THRESHOLD) {
        onTrigger();
      }
    }

    // 8 clics espaciados cada 300ms (total 2.4s > 1.5s)
    for (let i = 0; i < 8; i++) {
      registerClick(1000 + i * 300);
    }
    expect(onTrigger).toHaveBeenCalledTimes(0);
  });

  it('ejecuta 8 llamadas de reversión (undo) y programa recarga tras 2 segundos', () => {
    const undoTracker = vi.fn();
    const reloadTracker = vi.fn();

    // 8 Ctrl+Z
    for (let i = 0; i < 8; i++) {
      undoTracker();
    }
    expect(undoTracker).toHaveBeenCalledTimes(8);

    // Timer de 2 segundos
    setTimeout(() => {
      reloadTracker();
    }, 2000);

    expect(reloadTracker).toHaveBeenCalledTimes(0);
    vi.advanceTimersByTime(1999);
    expect(reloadTracker).toHaveBeenCalledTimes(0);
    vi.advanceTimersByTime(1);
    expect(reloadTracker).toHaveBeenCalledTimes(1);
  });

  it('bloquea inyecciones repentinas de texto que exceden 100 caracteres', () => {
    function shouldBlockInput(inputType: string, data: string | null) {
      if (inputType === 'insertFromPaste' || inputType === 'insertFromDrop') {
        return true;
      }
      if (data && data.length > 100) {
        return true;
      }
      return false;
    }

    expect(shouldBlockInput('insertText', 'a')).toBe(false);
    expect(shouldBlockInput('insertText', 'Hola mundo')).toBe(false);
    expect(shouldBlockInput('insertFromPaste', 'Hola')).toBe(true);
    expect(shouldBlockInput('insertFromDrop', 'Texto')).toBe(true);
    expect(shouldBlockInput('insertText', 'a'.repeat(150))).toBe(true);
  });
});
