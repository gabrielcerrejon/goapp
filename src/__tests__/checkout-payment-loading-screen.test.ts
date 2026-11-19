import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

const checkoutSource = fs.readFileSync(
  path.resolve(process.cwd(), 'app/[locale]/(checkout)/checkout/page.jsx'),
  'utf8'
);

describe('Checkout: pantalla de carga continua durante el pago', () => {
  it('define un estado unificado de pago en curso (procesando o enviando)', () => {
    expect(checkoutSource).toContain('const paymentInFlight = isProcessing || isPaymentSubmitting;');
  });

  it('las redirecciones automáticas (login / carrito) se suspenden mientras hay un pago en curso', () => {
    const guards = checkoutSource.match(/if \(paymentInFlightRef\.current\) return;/g) || [];
    expect(guards.length).toBeGreaterThanOrEqual(3);
  });

  it('congela los artículos durante el pago para que no aparezca "cesta vacía"', () => {
    expect(checkoutSource).toContain('frozenItemsRef');
    expect(checkoutSource).toContain('paymentInFlight && frozenItemsRef.current ? frozenItemsRef.current : liveItemsToBuy');
  });

  it('no sustituye la página por la pantalla de cesta vacía / cargando durante el pago', () => {
    expect(checkoutSource).toContain('if (authLoading && !paymentInFlight)');
    expect(checkoutSource).toMatch(/!paymentInFlight && \([\s\S]*isCartLoading/);
  });

  it('mantiene la pantalla completa de carga superpuesta mientras el pago está en curso', () => {
    expect(checkoutSource).toContain('{(isProcessing || isPaymentSubmitting) && (');
    expect(checkoutSource).toContain('fixed inset-0 z-[99999]');
  });
});
