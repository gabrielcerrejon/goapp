import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { savePostLoginReturn, resolvePostLoginDestination } from '@/lib/utils/postLoginRedirect';

describe('Unauthenticated Cart Redirection & Scroll Preservation', () => {
  let sessionStorageStore: Record<string, string> = {};
  const originalWindow = (global as any).window;

  beforeEach(() => {
    vi.restoreAllMocks();
    sessionStorageStore = {};

    const mockSessionStorage = {
      getItem: (key: string) => sessionStorageStore[key] ?? null,
      setItem: (key: string, value: string) => {
        sessionStorageStore[key] = String(value);
      },
      removeItem: (key: string) => {
        delete sessionStorageStore[key];
      },
      clear: () => {
        sessionStorageStore = {};
      },
    };

    (global as any).sessionStorage = mockSessionStorage;
    (global as any).window = {
      sessionStorage: mockSessionStorage,
      location: {
        pathname: '/es-ES/products/polo-lacoste',
        search: '?size=M&color=navy',
        hash: '#reviews',
        href: '',
      },
      scrollY: 750,
    };
  });

  afterEach(() => {
    if (originalWindow !== undefined) {
      (global as any).window = originalWindow;
    } else {
      delete (global as any).window;
    }
  });

  describe('savePostLoginReturn', () => {
    it('guarda la posición de scroll y genera la URL de login con el parámetro redirect codificado', () => {
      const loginUrl = savePostLoginReturn();

      // Debe guardar la coordenada Y en sessionStorage
      expect(sessionStorageStore['post_login_scroll_y']).toBe('750');

      // Debe construir la URL de login con el path completo
      const expectedTarget = '/es-ES/products/polo-lacoste?size=M&color=navy#reviews';
      expect(loginUrl).toBe(`/es-ES/login?redirect=${encodeURIComponent(expectedTarget)}`);
    });

    it('respeta customScrollY cuando se pasa explícitamente', () => {
      (global as any).window.location = {
        pathname: '/fr-FR/categories/streetwear',
        search: '',
        hash: '',
        href: '',
      };

      const loginUrl = savePostLoginReturn(1240);

      expect(sessionStorageStore['post_login_scroll_y']).toBe('1240');
      expect(loginUrl).toBe(`/fr-FR/login?redirect=${encodeURIComponent('/fr-FR/categories/streetwear')}`);
    });

    it('devuelve "/" si se invoca fuera del navegador (SSR)', () => {
      const savedWindow = (global as any).window;
      // @ts-ignore
      delete (global as any).window;

      const loginUrl = savePostLoginReturn();
      expect(loginUrl).toBe('/');

      (global as any).window = savedWindow;
    });
  });

  describe('resolvePostLoginDestination', () => {
    it('redirige a checkout cuando redirect=checkout', () => {
      const searchParams = new URLSearchParams('redirect=checkout');
      const dest = resolvePostLoginDestination(searchParams, 'es-ES');
      expect(dest).toBe('/es-ES/checkout');
    });

    it('redirige a la ruta interna decodificada cuando se proporciona una válida', () => {
      const target = '/es-ES/products/polo-lacoste?size=L';
      const searchParams = new URLSearchParams(`redirect=${encodeURIComponent(target)}`);
      const dest = resolvePostLoginDestination(searchParams, 'es-ES');
      expect(dest).toBe(target);
    });

    it('previene ataques de Open Redirect rechazando dominios externos y protocolos', () => {
      // 1. Doble barra //evil.com
      const searchParams1 = new URLSearchParams(`redirect=${encodeURIComponent('//evil.com/hack')}`);
      const dest1 = resolvePostLoginDestination(searchParams1, 'es-ES', '/account/profile');
      expect(dest1).toBe('/es-ES/account/profile');

      // 2. URL externa https://
      const searchParams2 = new URLSearchParams(`redirect=${encodeURIComponent('https://phishing.com')}`);
      const dest2 = resolvePostLoginDestination(searchParams2, 'es-ES', '/account/profile');
      expect(dest2).toBe('/es-ES/account/profile');
    });

    it('retorna el fallback configurado si no hay parámetro redirect', () => {
      const searchParams = new URLSearchParams('');
      const dest = resolvePostLoginDestination(searchParams, 'es-ES', '/account');
      expect(dest).toBe('/es-ES/account');
    });
  });

  describe('Flujo de Registro y Navegación', () => {
    it('mantiene la URL de destino al alternar entre login y registro', () => {
      const targetPath = '/es-ES/products/polo-lacoste';
      const searchParams = new URLSearchParams(`redirect=${encodeURIComponent(targetPath)}`);
      
      const registerHref = searchParams.get('redirect')
        ? `/es-ES/register?redirect=${encodeURIComponent(searchParams.get('redirect')!)}`
        : '/es-ES/register';

      expect(registerHref).toBe(`/es-ES/register?redirect=${encodeURIComponent(targetPath)}`);

      // Al registrarse, debe resolver a la misma página del producto
      const destAfterRegister = resolvePostLoginDestination(searchParams, 'es-ES', '/account');
      expect(destAfterRegister).toBe(targetPath);
    });
  });
});
