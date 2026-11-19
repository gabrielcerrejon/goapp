/**
 * @file lib/utils/authLogger.js
 * Sistema de telemetría y diagnóstico para flujos de autenticación de Firebase en web y móvil.
 * Permite registrar tiempos de inicio, pasos intermedios, vuelta y fin con cálculo de latencia.
 * Se puede activar/desactivar en tiempo de ejecución para diagnósticos en producción.
 */

class AuthLogger {
  constructor() {
    this.flows = new Map();
    this.enabledOverride = null;
  }

  /**
   * Determina si el log de depuración está activo.
   * Se activa si:
   * 1. Se ha forzado vía enable()
   * 2. globalThis.__DEBUG_AUTH__ === true
   * 3. localStorage.getItem('debug_auth') === 'true'
   * 4. sessionStorage.getItem('debug_auth') === 'true'
   * 5. La URL incluye '?debug_auth=true'
   * 6. Entorno local en modo desarrollo (process.env.NODE_ENV === 'development')
   */
  isEnabled() {
    if (this.enabledOverride !== null) return this.enabledOverride;

    if (typeof globalThis !== 'undefined' && globalThis.__DEBUG_AUTH__ === true) {
      return true;
    }

    if (typeof window !== 'undefined') {
      try {
        if (sessionStorage.getItem('debug_auth') === 'true') return true;
        if (localStorage.getItem('debug_auth') === 'true') return true;
        if (window.location && window.location.search && window.location.search.includes('debug_auth=true')) {
          sessionStorage.setItem('debug_auth', 'true');
          return true;
        }
      } catch (e) {
        // Ignorar restricciones de almacenamiento en modo incógnito estricto
      }
    }

    return process.env.NODE_ENV === 'development';
  }

  enable() {
    this.enabledOverride = true;
    if (typeof globalThis !== 'undefined') {
      globalThis.__DEBUG_AUTH__ = true;
    }
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('debug_auth', 'true');
        sessionStorage.setItem('debug_auth', 'true');
      } catch (e) {}
    }
  }

  disable() {
    this.enabledOverride = false;
    if (typeof globalThis !== 'undefined') {
      delete globalThis.__DEBUG_AUTH__;
    }
    if (typeof window !== 'undefined') {
      try {
        localStorage.removeItem('debug_auth');
        sessionStorage.removeItem('debug_auth');
      } catch (e) {}
    }
  }

  /**
   * Inicia un flujo de autenticación y registra el timestamp inicial.
   */
  start(flowName, metadata = {}) {
    const startTime = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const flowId = `${flowName}_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`;
    
    this.flows.set(flowId, {
      flowName,
      startTime,
      lastStepTime: startTime,
      steps: [{ step: 'start', time: startTime, metadata }],
    });

    if (this.isEnabled()) {
      console.log(
        `%c[AuthDebug] 🚀 INICIO: ${flowName}`,
        'color: #3b82f6; font-weight: bold;',
        { flowId, timestamp: new Date().toISOString(), ...metadata }
      );
    }

    return flowId;
  }

  /**
   * Registra un paso intermedio (ej. popup abierto, respuesta recibida, token obtenido).
   */
  step(flowId, stepName, metadata = {}) {
    const flow = this.flows.get(flowId);
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();

    if (flow) {
      const stepDuration = Math.round(now - flow.lastStepTime);
      const totalElapsed = Math.round(now - flow.startTime);
      flow.lastStepTime = now;
      flow.steps.push({ step: stepName, time: now, stepDuration, totalElapsed, metadata });

      if (this.isEnabled()) {
        console.log(
          `%c[AuthDebug] ⏱️ PASO: ${flow.flowName} -> ${stepName} (+${stepDuration}ms, total: ${totalElapsed}ms)`,
          'color: #06b6d4;',
          metadata
        );
      }
    } else if (this.isEnabled()) {
      console.log(`%c[AuthDebug] ⏱️ PASO: ${stepName}`, 'color: #06b6d4;', metadata);
    }
  }

  /**
   * Finaliza el flujo y calcula la duración total.
   */
  end(flowId, success = true, metadata = {}) {
    const flow = this.flows.get(flowId);
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();

    if (flow) {
      const totalDuration = Math.round(now - flow.startTime);
      this.flows.delete(flowId);

      if (this.isEnabled()) {
        const color = success ? '#10b981' : '#ef4444';
        const icon = success ? '✅' : '❌';
        console.log(
          `%c[AuthDebug] ${icon} FIN: ${flow.flowName} - ${success ? 'ÉXITO' : 'FALLO'} (${totalDuration}ms)`,
          `color: ${color}; font-weight: bold;`,
          {
            totalDurationMs: totalDuration,
            success,
            steps: flow.steps,
            ...metadata,
          }
        );
      }

      return { totalDuration, success };
    }

    return { totalDuration: 0, success };
  }

  warn(message, ...args) {
    if (this.isEnabled()) {
      console.warn(`%c[AuthDebug] ⚠️ ${message}`, 'color: #f59e0b; font-weight: bold;', ...args);
    }
  }

  error(message, ...args) {
    if (this.isEnabled()) {
      console.error(`%c[AuthDebug] 🛑 ${message}`, 'color: #ef4444; font-weight: bold;', ...args);
    }
  }
}

export const authLogger = new AuthLogger();
