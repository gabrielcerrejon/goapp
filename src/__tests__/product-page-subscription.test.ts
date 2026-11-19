import { describe, it, expect } from 'vitest';
import { subscribeProducts, getAllProducts, getProductsRealtime } from '@/services/products';

describe('Suscripción Reactiva de Productos en la Página de Detalle', () => {
  it('1. subscribeProducts está exportada en services/products y es una función', () => {
    expect(typeof subscribeProducts).toBe('function');
    expect(typeof getAllProducts).toBe('function');
    expect(typeof getProductsRealtime).toBe('function');
  });

  it('2. subscribeProducts devuelve una función de cancelación (unsubscribe)', () => {
    const unsub = subscribeProducts(() => {});
    expect(typeof unsub).toBe('function');
    // Invocar cleanup
    unsub();
  });
});
