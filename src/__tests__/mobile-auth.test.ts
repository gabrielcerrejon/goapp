import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { detectInAppBrowser, getInAppBrowserNotice } from '@/lib/utils/inAppBrowser';
import { authLogger } from '@/lib/utils/authLogger';

describe('Módulo de Autenticación Móvil y Resiliencia', () => {
  describe('Detección de Navegadores Integrados (In-App Browsers)', () => {
    it('detecta Instagram en iOS pasando el User-Agent', () => {
      const ua = 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 285.0.0.12.79';
      const result = detectInAppBrowser(ua);
      expect(result.isInApp).toBe(true);
      expect(result.appName).toBe('Instagram');
    });

    it('detecta TikTok en Android pasando el User-Agent', () => {
      const ua = 'Mozilla/5.0 (Linux; Android 13; SM-S901B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/112.0.0.0 Mobile Safari/537.36 Bytedance/musical_ly';
      const result = detectInAppBrowser(ua);
      expect(result.isInApp).toBe(true);
      expect(result.appName).toBe('TikTok');
    });

    it('detecta Facebook App en iOS pasando el User-Agent', () => {
      const ua = 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/400.0.0.0]';
      const result = detectInAppBrowser(ua);
      expect(result.isInApp).toBe(true);
      expect(result.appName).toBe('Facebook');
    });

    it('reconoce Safari nativo en iOS como navegador externo limpio', () => {
      const ua = 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.5 Mobile/15E148 Safari/604.1';
      const result = detectInAppBrowser(ua);
      expect(result.isInApp).toBe(false);
      expect(result.appName).toBeNull();
    });

    it('reconoce Chrome nativo en Android como navegador externo limpio', () => {
      const ua = 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/114.0.5735.196 Mobile Safari/537.36';
      const result = detectInAppBrowser(ua);
      expect(result.isInApp).toBe(false);
      expect(result.appName).toBeNull();
    });
  });

  describe('Traducciones y avisos multilenguaje de In-App Browser', () => {
    it('genera aviso en español (es-ES)', () => {
      const notice = getInAppBrowserNotice('es-ES', 'Instagram');
      expect(notice.title).toBe('Navegador integrado detectado');
      expect(notice.message).toContain('Instagram');
      expect(notice.message).toContain('Google no permite iniciar sesión');
    });

    it('genera aviso en inglés (en-US)', () => {
      const notice = getInAppBrowserNotice('en-US', 'TikTok');
      expect(notice.title).toBe('In-app browser detected');
      expect(notice.message).toContain('TikTok');
      expect(notice.message).toContain('Google does not support sign-in');
    });

    it('genera aviso en francés (fr-FR)', () => {
      const notice = getInAppBrowserNotice('fr-FR', 'Facebook');
      expect(notice.title).toBe('Navigateur intégré détecté');
      expect(notice.message).toContain('Facebook');
      expect(notice.message).toContain("Google n'autorise pas la connexion");
    });
  });

  describe('Mecanismo de Timeout y Cancelación de Bloqueo', () => {
    it('aborta y rechaza con auth/timeout si la promesa de login tarda más del límite', async () => {
      const AUTH_TIMEOUT_MS = 50; // Timeout reducido para prueba rápida

      const hangingAuthPromise = new Promise((resolve) => {
        // Simula una ventana emergente que nunca responde o un hilo colgado en móvil
        setTimeout(() => resolve({ user: { uid: '123' } }), 500);
      });

      let timeoutTimer: any = null;
      const timeoutPromise = new Promise((_, reject) => {
        timeoutTimer = setTimeout(() => {
          const err = new Error('AUTH_TIMEOUT');
          (err as any).code = 'auth/timeout';
          reject(err);
        }, AUTH_TIMEOUT_MS);
      });

      let errorCaught: any = null;
      let isLoading = true;

      try {
        await Promise.race([
          hangingAuthPromise,
          timeoutPromise,
        ]);
        clearTimeout(timeoutTimer);
      } catch (err) {
        if (timeoutTimer) clearTimeout(timeoutTimer);
        errorCaught = err;
        isLoading = false; // La UI sale inmediatamente del estado "cargando"
      }

      expect(isLoading).toBe(false);
      expect(errorCaught).toBeDefined();
      expect(errorCaught.code).toBe('auth/timeout');
      expect(errorCaught.message).toBe('AUTH_TIMEOUT');
    });

    it('cancela el timer y resuelve limpiamente si la autenticación responde a tiempo', async () => {
      const AUTH_TIMEOUT_MS = 200;

      const fastAuthPromise = new Promise((resolve) => {
        setTimeout(() => resolve({ user: { uid: 'user_rapido_123' } }), 20);
      });

      let timeoutTimer: any = null;
      const timeoutPromise = new Promise((_, reject) => {
        timeoutTimer = setTimeout(() => {
          const err = new Error('AUTH_TIMEOUT');
          (err as any).code = 'auth/timeout';
          reject(err);
        }, AUTH_TIMEOUT_MS);
      });

      const result: any = await Promise.race([
        fastAuthPromise,
        timeoutPromise,
      ]);
      clearTimeout(timeoutTimer);

      expect(result).toBeDefined();
      expect(result.user.uid).toBe('user_rapido_123');
    });
  });

  describe('Telemetría de Tiempos y Diagnóstico (authLogger)', () => {
    it('registra inicio, pasos intermedios y fin de flujo calculando latencia', () => {
      const flowId = authLogger.start('TestMobileLogin', { provider: 'google' });
      expect(flowId).toBeDefined();
      expect(flowId).toContain('TestMobileLogin');

      authLogger.step(flowId, 'popup_opened');
      authLogger.step(flowId, 'token_received');

      const outcome = authLogger.end(flowId, true, { uid: 'test_uid' });
      expect(outcome.success).toBe(true);
      expect(outcome.totalDuration).toBeGreaterThanOrEqual(0);
    });

    it('permite activar y desactivar el modo de depuración', () => {
      authLogger.enable();
      expect(authLogger.isEnabled()).toBe(true);

      authLogger.disable();
      expect(authLogger.isEnabled()).toBe(false);
    });
  });
});
