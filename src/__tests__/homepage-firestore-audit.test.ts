import { describe, it, expect, vi } from 'vitest';
import fs from 'fs';
import path from 'path';
import { subscribeHomepage } from '@/services/homepage';
import { getWishlistRealtime } from '@/services/wishlist';

describe('Auditoría Estricta de Consumo de Firestore en Portada y Storefront', () => {
  it('1. useHomepage.js no importa onSnapshot ni db de Firestore y consulta exclusivamente /api/homepage', () => {
    const filePath = path.resolve('hooks/useHomepage.js');
    const content = fs.readFileSync(filePath, 'utf-8');

    expect(content).not.toContain('onSnapshot');
    expect(content).not.toContain('@/lib/firebase/client');
    expect(content).toContain('fetchPublicHomepage');
  });

  it('2. services/homepage.js subscribeHomepage retorna función de limpieza estricta y no abre onSnapshot de Firestore', () => {
    const filePath = path.resolve('services/homepage.js');
    const content = fs.readFileSync(filePath, 'utf-8');

    expect(content).not.toContain('onSnapshot');

    // Comprobar que subscribeHomepage retorna una función de desuscripción
    const callback = vi.fn();
    const unsubscribe = subscribeHomepage(callback, 'published');
    expect(typeof unsubscribe).toBe('function');
    unsubscribe();
  });

  it('3. services/products.js fetchSharedPublicProducts no recurre a Firestore directo en el navegador', () => {
    const filePath = path.resolve('services/products.js');
    const content = fs.readFileSync(filePath, 'utf-8');

    // Verificar que la función fetchSharedPublicProducts no hace query(collection(db, 'products'))
    const fnRegex = /async function fetchSharedPublicProducts[\s\S]*?return sharedPublicProductsInFlight;/;
    const match = content.match(fnRegex);
    expect(match).toBeTruthy();
    const fnBody = match ? match[0] : '';

    expect(fnBody).not.toContain('getDocs');
    expect(fnBody).not.toContain('collection(db');
  });

  it('4. services/wishlist.js previene listeners huérfanos o inválidos para usuarios invitados (guest)', () => {
    const callback = vi.fn();
    const unsubGuest = getWishlistRealtime('guest', callback);
    expect(typeof unsubGuest).toBe('function');
    expect(callback).toHaveBeenCalledWith([]);

    const unsubNull = getWishlistRealtime(null, callback);
    expect(typeof unsubNull).toBe('function');
  });

  it('5. app/api/homepage/route.js cuenta con caché extendida (revalidate: 86400)', () => {
    const filePath = path.resolve('app/api/homepage/route.js');
    const content = fs.readFileSync(filePath, 'utf-8');

    expect(content).toContain('revalidate: 86400');
  });

  it('6. app/api/products/route.js serializa las fechas de createdAt/updatedAt a string ISO para garantizar unstable_cache', () => {
    const filePath = path.resolve('app/api/products/route.js');
    const content = fs.readFileSync(filePath, 'utf-8');

    expect(content).toContain('createdAtMs ? new Date(createdAtMs).toISOString() : null');
    expect(content).toContain('revalidate: 86400');
  });

  it('7. app/[locale]/admin/inventory/page.jsx limpia los listeners de getVariantsRealtime al cerrar o cambiar de producto', () => {
    const filePath = path.resolve('app/[locale]/admin/inventory/page.jsx');
    const content = fs.readFileSync(filePath, 'utf-8');

    expect(content).toContain('variantUnsubRef');
    expect(content).toContain('handleCloseStockEditor');
  });
});
