import { loadStripe } from '@stripe/stripe-js';

let stripePromise = null;

/**
 * Singleton de Stripe.js para la aplicación.
 * Inicializa y reutiliza una única promesa global para evitar que el script
 * bloquee la visualización y lograr latencia óptima en Elements (Payment Element).
 */
export const getStripe = () => {
  if (!stripePromise) {
    const key = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY || '';
    if (key) {
      stripePromise = loadStripe(key);
    }
  }
  return stripePromise;
};

// Inicialización temprana automática en el cliente (al inicio de la sesión del usuario)
// para cumplir la recomendación de optimización de latencia de Stripe.js
if (typeof window !== 'undefined' && process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY) {
  getStripe();
}
