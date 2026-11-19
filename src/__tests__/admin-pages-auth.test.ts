import { describe, it, expect } from 'vitest';
import { NextRequest } from 'next/server';
import { POST, PUT } from '@/app/api/admin/pages/[pageId]/route';

describe('Blindaje de Autenticación en /api/admin/pages/[pageId]', () => {
  it('POST sin token de autenticación debe devolver 401 o 403 y NUNCA 200', async () => {
    const req = new NextRequest('http://localhost:3000/api/admin/pages/about', {
      method: 'POST',
      body: JSON.stringify({
        action: 'draft',
        pageData: { title: 'Intento de Inyección No Autorizada' },
      }),
      headers: {
        'Content-Type': 'application/json',
      },
    });

    const res = await POST(req, { params: { pageId: 'about' } });
    const data = await res.json().catch(() => ({}));

    expect(res.status).not.toBe(200);
    expect([401, 403]).toContain(res.status);
    expect(data.success).toBe(false);
  });

  it('PUT sin token de autenticación debe devolver 401 o 403 y NUNCA 200', async () => {
    const req = new NextRequest('http://localhost:3000/api/admin/pages/brands', {
      method: 'PUT',
      body: JSON.stringify({
        action: 'publish',
        pageData: { title: 'Intento de Publicación No Autorizada' },
      }),
      headers: {
        'Content-Type': 'application/json',
      },
    });

    const res = await PUT(req, { params: { pageId: 'brands' } });
    const data = await res.json().catch(() => ({}));

    expect(res.status).not.toBe(200);
    expect([401, 403]).toContain(res.status);
    expect(data.success).toBe(false);
  });

  it('POST con cabecera de autorización vacía o inválida debe devolver 401 o 403', async () => {
    const req = new NextRequest('http://localhost:3000/api/admin/pages/home', {
      method: 'POST',
      body: JSON.stringify({
        action: 'draft',
        pageData: { title: 'Intento con Bearer Invalido' },
      }),
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ',
      },
    });

    const res = await POST(req, { params: { pageId: 'home' } });
    const data = await res.json().catch(() => ({}));

    expect(res.status).not.toBe(200);
    expect([401, 403]).toContain(res.status);
    expect(data.success).toBe(false);
  });
});
