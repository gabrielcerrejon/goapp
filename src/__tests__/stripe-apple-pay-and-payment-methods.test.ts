import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import { stripeConfig } from '@/config/stripe.config';
import { SECURITY_HEADERS } from '@/lib/security/headers';
import { GET as getApplePayAssociation } from '@/app/.well-known/apple-developer-merchantid-domain-association/route';

describe('Stripe Integrations & Apple Pay Verification', () => {
  it('1. stripeConfig excluye métodos no deseados y solo permite tarjeta (Apple Pay / Google Pay) y Bizum', () => {
    expect(stripeConfig.automaticPaymentMethods).toBe(false);
    expect(stripeConfig.currency).toBe('eur');
    expect(stripeConfig.paymentMethodTypes).toContain('card');
    expect(stripeConfig.paymentMethodTypes).not.toContain('klarna');
    expect(stripeConfig.paymentMethodTypes).not.toContain('amazon_pay');
    expect(stripeConfig.paymentMethodTypes).not.toContain('bancontact');
    expect(stripeConfig.paymentMethodTypes).not.toContain('eps');
  });

  it('2. El archivo oficial de Apple Pay Domain Association existe en public/.well-known', () => {
    const associationPath = path.join(process.cwd(), 'public', '.well-known', 'apple-developer-merchantid-domain-association');
    expect(fs.existsSync(associationPath)).toBe(true);
    const stat = fs.statSync(associationPath);
    expect(stat.size).toBeGreaterThan(1000);
  });

  it('3. La ruta /.well-known/apple-developer-merchantid-domain-association sirve el contenido con 200 OK y text/plain', async () => {
    const res = await getApplePayAssociation();
    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type')).toContain('text/plain');
    const text = await res.text();
    expect(text.length).toBeGreaterThan(1000);
  });

  it('4. Permissions-Policy autoriza Stripe para Web Payments API (Apple Pay y Google Pay)', () => {
    const permissionsPolicy = SECURITY_HEADERS['Permissions-Policy'];
    expect(permissionsPolicy).toContain('payment=(self "https://js.stripe.com")');
  });

  it('5. Middleware excluye .well-known de redirecciones de idioma i18n', () => {
    const middlewareContent = fs.readFileSync(path.join(process.cwd(), 'middleware.js'), 'utf8');
    expect(middlewareContent).toContain('\\.well-known');
    expect(middlewareContent).toContain('payment=(self "https://js.stripe.com")');
  });

  it('6. next.config.js incluye la autorización de Permissions-Policy para Stripe', () => {
    const nextConfigContent = fs.readFileSync(path.join(process.cwd(), 'next.config.js'), 'utf8');
    expect(nextConfigContent).toContain('payment=(self "https://js.stripe.com")');
  });

  it('7. PaymentIntent solo usa métodos limpios autorizados (card, bizum) sin comisiones de intermediarios', () => {
    const piRoute = fs.readFileSync(path.join(process.cwd(), 'app/api/stripe/payment-intent/route.js'), 'utf8');
    expect(piRoute).toContain('payment_method_types');
    expect(piRoute).not.toContain('application_fee_amount');
    expect(piRoute).not.toContain('transfer_data');

    const setupRoute = fs.readFileSync(path.join(process.cwd(), 'app/api/stripe/setup-intent/route.js'), 'utf8');
    expect(setupRoute).toContain('automatic_payment_methods');
  });

  it('8. Checkout y StripeCheckoutForm bloquean el pago si los datos de la tarjeta están incompletos', () => {
    const checkoutPage = fs.readFileSync(path.join(process.cwd(), 'app/[locale]/(checkout)/checkout/page.jsx'), 'utf8');
    expect(checkoutPage).toContain('isPaymentDataComplete');
    expect(checkoutPage).toContain('isStripeDirectComplete');
    expect(checkoutPage).toContain('Completa los datos de tu tarjeta');

    const checkoutForm = fs.readFileSync(path.join(process.cwd(), 'components/stripe/StripeCheckoutForm.jsx'), 'utf8');
    expect(checkoutForm).toContain('isPaymentComplete');
    expect(checkoutForm).toContain('elements.submit()');
    expect(checkoutForm).toContain('onValidityChange');
  });

  it('9. Checkout muestra banner de error explícito en pantalla y no recarga la página al fallar un cobro', () => {
    const checkoutPage = fs.readFileSync(path.join(process.cwd(), 'app/[locale]/(checkout)/checkout/page.jsx'), 'utf8');
    expect(checkoutPage).toContain('paymentError');
    expect(checkoutPage).toContain('payment-error-banner');
    expect(checkoutPage).toContain('No se ha podido procesar el pago');

    const checkoutForm = fs.readFileSync(path.join(process.cwd(), 'components/stripe/StripeCheckoutForm.jsx'), 'utf8');
    expect(checkoutForm).toContain('onPaymentError');
    expect(checkoutForm).toContain('preventNativeSubmit');
    expect(checkoutForm).toContain('e.preventDefault()');
  });

  it('10. StripeCheckoutForm solo redirige tras confirmación autoritativa (succeeded/processing)', () => {
    const checkoutForm = fs.readFileSync(path.join(process.cwd(), 'components/stripe/StripeCheckoutForm.jsx'), 'utf8');
    expect(checkoutForm).toContain('finalPaymentIntent.status !== "succeeded"');
    expect(checkoutForm).toContain('stripe.handleNextAction');
    expect(checkoutForm).toContain('verifyPayment: true');
  });

  it('11. normalizePriceToCents respeta precios en céntimos enteros y normaliza decimales sin multiplicar por 100 indebidamente', async () => {
    const { normalizePriceToCents, normalizePriceToEuros } = await import('@/lib/stripe/productSync');
    expect(normalizePriceToCents(1)).toBe(1);
    expect(normalizePriceToCents(50)).toBe(50);
    expect(normalizePriceToCents(100)).toBe(100);
    expect(normalizePriceToCents(4900)).toBe(4900);
    expect(normalizePriceToCents(0.01)).toBe(1);
    expect(normalizePriceToCents(29.99)).toBe(2999);

    expect(normalizePriceToEuros(1)).toBe(0.01);
    expect(normalizePriceToEuros(50)).toBe(0.5);
    expect(normalizePriceToEuros(4900)).toBe(49);
  }, 15000);

  it('12. Overlay superpuesto a pantalla completa se muestra durante todo el procesamiento de pago', () => {
    const checkoutPage = fs.readFileSync(path.join(process.cwd(), 'app/[locale]/(checkout)/checkout/page.jsx'), 'utf8');
    expect(checkoutPage).toContain('(isProcessing || isPaymentSubmitting)');
    expect(checkoutPage).toContain('fixed inset-0 z-[99999]');
    expect(checkoutPage).toContain('Procesando pago...');
  });
});
