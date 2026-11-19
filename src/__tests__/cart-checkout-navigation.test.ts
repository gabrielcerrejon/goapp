import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

describe('Flujo de Cesta y Navegación al Checkout (CartDrawer & Checkout Routing)', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('CartDrawer implementa verificación de autenticación para no abandonar al usuario sin feedback', async () => {
    // Verificar que CartDrawer tiene la lógica de redirección controlada y fallback
    const cartDrawerCode = await import('../../components/storefront/CartDrawer.jsx?raw');
    const content = cartDrawerCode.default;

    // 1. Debe importar useAuth para saber si el usuario puede pagar
    expect(content).toContain('useAuth');
    // 2. Debe importar toast de react-hot-toast para avisar al usuario
    expect(content).toContain('react-hot-toast');
    // 3. Debe comprobar autenticación antes de tramitar
    expect(content).toContain('toast(\'Inicia sesión o regístrate para tramitar tu pedido');
    // 4. Debe redirigir con el parámetro redirect=checkout
    expect(content).toContain('login?redirect=checkout');
    // 5. Debe contener fallback de navegación garantizada con window.location.assign
    expect(content).toContain('window.location.assign(targetUrl)');
  });

  it('CheckoutLayout y CheckoutPage mantienen paridad en desarrollo para no bloquear pruebas', async () => {
    const layoutCode = (await import('../../app/[locale]/(checkout)/layout.jsx?raw')).default;
    const pageCode = (await import('../../app/[locale]/(checkout)/checkout/page.jsx?raw')).default;

    // Ambos deben contemplar el modo desarrollo para no rebotar a login innecesariamente
    expect(layoutCode).toContain("process.env.NODE_ENV === 'development'");
    expect(pageCode).toContain("process.env.NODE_ENV === 'development'");

    // Todas las redirecciones a cart en checkout deben estar localizadas
    expect(pageCode).not.toContain("router.push('/cart')");
    expect(pageCode).toContain("router.push(`/${locale}/cart`)");
  });

  it('CartContext inicializa isLoading en true para evitar rebotes de cesta vacía en frío', async () => {
    const cartContextCode = (await import('../../contexts/CartContext.jsx?raw')).default;
    expect(cartContextCode).toContain('const [isLoading, setIsLoading] = useState(true);');
  });
});
