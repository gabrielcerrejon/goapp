// config/stripe.config.js
// Configuración centralizada de la pasarela y métodos de pago oficiales de Stripe

export const stripeConfig = {
  // Divisa oficial de la tienda
  currency: 'eur',

  // Métodos automáticos desactivados para excluir expresamente Klarna, Amazon Pay, Bancontact y EPS.
  // Solo se permiten Tarjetas bancarias (con Apple Pay y Google Pay integrados) y Bizum.
  automaticPaymentMethods: false,

  // Métodos de pago permitidos en la pasarela oficial
  paymentMethodTypes: ['card'],

  // Estilo visual del componente oficial Stripe Elements (alta gama / minimalista)
  appearance: {
    theme: 'stripe',
    variables: {
      colorPrimary: '#000000',
      colorBackground: '#ffffff',
      colorText: '#111827',
      colorDanger: '#ef4444',
      fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
      spacingUnit: '4px',
      borderRadius: '12px',
      fontSizeBase: '14px',
    },
    rules: {
      '.AccordionItem': {
        border: '1px solid #E5E7EB',
        borderRadius: '12px',
        marginBottom: '10px',
        backgroundColor: '#ffffff',
        boxShadow: '0 1px 2px rgba(0, 0, 0, 0.03)',
      },
      '.AccordionItem--selected': {
        borderColor: '#000000',
        backgroundColor: '#FAFAFA',
        boxShadow: '0 0 0 1.5px #000000',
      },
      '.Tab': {
        border: '1px solid #E5E7EB',
        boxShadow: '0 1px 2px rgba(0, 0, 0, 0.04)',
        padding: '10px 14px',
      },
      '.Tab:hover': {
        borderColor: '#9CA3AF',
      },
      '.Tab--selected': {
        borderColor: '#000000',
        backgroundColor: '#F9FAFB',
        boxShadow: '0 0 0 1.5px #000000',
      },
      '.Input': {
        border: '1px solid #D1D5DB',
        borderRadius: '10px',
        padding: '12px 14px',
        boxShadow: '0 1px 2px rgba(0, 0, 0, 0.03)',
      },
      '.Input:focus': {
        borderColor: '#000000',
        boxShadow: '0 0 0 1.5px #000000',
      },
      '.Label': {
        fontWeight: '600',
        fontSize: '12px',
        textTransform: 'uppercase',
        letterSpacing: '0.05em',
        color: '#4B5563',
        marginBottom: '6px',
      },
    },
  },
};

export default stripeConfig;
