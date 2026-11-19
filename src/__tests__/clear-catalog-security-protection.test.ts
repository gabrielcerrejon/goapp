/**
 * @file src/__tests__/clear-catalog-security-protection.test.ts
 * Suite de Verificación de Seguridad y Protección contra Missclicks al Vaciar el Catálogo
 * Requiere las 4 claves de administrador (clave1, clave2, clave3, clave4) en tiempo real.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { validateAdminWordsRealtime } from '@/lib/firebase/claves';

const mockGet = vi.fn();

vi.mock('@/lib/firebase/admin', () => ({
  adminDB: {
    collection: vi.fn((colName) => ({
      get: mockGet,
      limit: vi.fn(() => ({ get: mockGet })),
    })),
  },
}));

describe('Protección de Seguridad al Vaciar Catálogo (4 Claves de Administrador)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('1. Rechaza si no se proporcionan exactamente 4 palabras', async () => {
    expect(await validateAdminWordsRealtime(null)).toBe(false);
    expect(await validateAdminWordsRealtime([])).toBe(false);
    expect(await validateAdminWordsRealtime(['alfa', 'beta', 'gamma'])).toBe(false);
    expect(await validateAdminWordsRealtime(['alfa', 'beta', 'gamma', 'delta', 'epsilon'])).toBe(false);
  });

  it('2. Rechaza si alguna de las 4 palabras está vacía o contiene solo espacios', async () => {
    expect(await validateAdminWordsRealtime(['palabra1', '', 'palabra3', 'palabra4'])).toBe(false);
    expect(await validateAdminWordsRealtime(['palabra1', '   ', 'palabra3', 'palabra4'])).toBe(false);
  });

  it('3. Rechaza si la colección en Firestore está vacía o no coincide ninguna clave', async () => {
    mockGet.mockResolvedValueOnce({ empty: true }); // claves
    mockGet.mockResolvedValueOnce({ empty: true }); // clavesadmin

    const result = await validateAdminWordsRealtime(['uno', 'dos', 'tres', 'cuatro']);
    expect(result).toBe(false);
  });

  it('4. Rechaza si los campos en Firestore están vacíos o incompletos', async () => {
    mockGet.mockResolvedValueOnce({
      empty: false,
      docs: [
        {
          id: 'admin_keys_uid_1',
          data: () => ({
            clave1: '',
            clave2: 'dos',
            clave3: 'tres',
            clave4: 'cuatro',
          }),
        },
      ],
    });
    mockGet.mockResolvedValueOnce({ empty: true });

    const result = await validateAdminWordsRealtime(['uno', 'dos', 'tres', 'cuatro']);
    expect(result).toBe(false);
  });

  it('5. Valida con éxito si las 4 claves coinciden exactamente con un UID en Firestore', async () => {
    mockGet.mockResolvedValueOnce({
      empty: false,
      docs: [
        {
          id: 'admin_keys_uid_prod',
          data: () => ({
            clave1: 'Pantera',
            clave2: 'Reset',
            clave3: '2026',
            clave4: 'Seguridad',
          }),
        },
      ],
    });

    const result = await validateAdminWordsRealtime(['Pantera', 'Reset', '2026', 'Seguridad']);
    expect(result).toBe(true);
  });

  it('6. Valida insensible a mayúsculas/minúsculas y recorta espacios accidentales', async () => {
    mockGet.mockResolvedValueOnce({
      empty: false,
      docs: [
        {
          id: 'admin_keys_uid_prod',
          data: () => ({
            clave1: 'Pantera',
            clave2: 'Reset',
            clave3: '2026',
            clave4: 'Seguridad',
          }),
        },
      ],
    });

    const result = await validateAdminWordsRealtime(['  pantera  ', 'RESET', '2026', 'seguridad ']);
    expect(result).toBe(true);
  });

  it('7. Itera varios UIDs y valida si el segundo UID es el que contiene las claves correctas', async () => {
    mockGet.mockResolvedValueOnce({
      empty: false,
      docs: [
        {
          id: 'uid_old',
          data: () => ({ clave1: 'vieja1', clave2: 'vieja2', clave3: 'vieja3', clave4: 'vieja4' }),
        },
        {
          id: 'uid_active',
          data: () => ({ clave1: 'lince', clave2: 'puro', clave3: 'master', clave4: 'admin' }),
        },
      ],
    });

    const result = await validateAdminWordsRealtime(['lince', 'puro', 'master', 'admin']);
    expect(result).toBe(true);
  });
});
