import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

describe('Stripe Embedded Checkout & Dynamic Configuration Tests', () => {
  it('1. app/api/stripe/create-checkout/route.js maneja ui_mode embedded con apiVersion 2024-12-18.acacia e idempotencyKey dinamica', () => {
    const routeCode = fs.readFileSync(
      path.join(process.cwd(), 'app/api/stripe/create-checkout/route.js'),
      'utf8'
    );
    expect(routeCode).toContain('isEmbedded');
    expect(routeCode).toContain('configuredIntegrationId');
    expect(routeCode).toContain('configura_formulario_stripe');
    expect(routeCode).toContain('Configura el formulario desde Stripe');
    expect(routeCode).toContain("ui_mode: 'embedded'");
    expect(routeCode).toContain('integration_identifier: configuredIntegrationId');
    expect(routeCode).toContain("apiVersion: '2024-12-18.acacia'");
    expect(routeCode).toContain('paramsFingerprint');
    expect(routeCode).toContain('STRIPE_EMBEDDED_FORM_INTEGRATION_ID');
  });

  it('2. app/api/stripe/create-checkout/route.js devuelve clientSecret para el formulario integrado', () => {
    const routeCode = fs.readFileSync(
      path.join(process.cwd(), 'app/api/stripe/create-checkout/route.js'),
      'utf8'
    );
    expect(routeCode).toContain('clientSecret: session.client_secret');
  });

  it('3. components/stripe/StripeEmbeddedCheckout.jsx implementa el bloque con EmbeddedCheckoutProvider y captura errores', () => {
    const compCode = fs.readFileSync(
      path.join(process.cwd(), 'components/stripe/StripeEmbeddedCheckout.jsx'),
      'utf8'
    );
    expect(compCode).toContain('EmbeddedCheckoutProvider');
    expect(compCode).toContain('EmbeddedCheckout');
    expect(compCode).toContain('configura_formulario_stripe');
    expect(compCode).toContain('Configura el formulario desde Stripe');
    expect(compCode).toContain('STRIPE_EMBEDDED_FORM_INTEGRATION_ID');
    expect(compCode).toContain('.env.local');
  });

  it('4. components/checkout/PaymentMethodSelector.jsx integra StripeEmbeddedCheckout y utiliza la denominacion tarjeta tradicional', () => {
    const selectorCode = fs.readFileSync(
      path.join(process.cwd(), 'components/checkout/PaymentMethodSelector.jsx'),
      'utf8'
    );
    expect(selectorCode).toContain('StripeEmbeddedCheckout');
    expect(selectorCode).toContain('useEmbeddedCheckout');
    expect(selectorCode).toContain('stripe-embedded-checkout-container');
    expect(selectorCode).toContain('tarjeta tradicional');
  });

  it('5. .env.example y .env.local documentan las variables STRIPE_EMBEDDED_FORM_INTEGRATION_ID', () => {
    const envExample = fs.readFileSync(path.join(process.cwd(), '.env.example'), 'utf8');
    const envLocal = fs.readFileSync(path.join(process.cwd(), '.env.local'), 'utf8');

    expect(envExample).toContain('STRIPE_EMBEDDED_FORM_INTEGRATION_ID');
    expect(envLocal).toContain('STRIPE_EMBEDDED_FORM_INTEGRATION_ID=custom_embedded_web_0001');
  });
});
