import { describe, it, expect, vi, beforeEach } from 'vitest';
import sharp from 'sharp';

const mockPhotosStore = new Map();
const mockChunksStore = new Map();

vi.mock('@/lib/utils/auth', () => {
  class AuthError extends Error {
    constructor(message, status = 401) {
      super(message);
      this.status = status;
    }
  }
  return {
    AuthError,
    verifyAuthToken: vi.fn(async () => ({ uid: 'user_test_123' })),
  };
});

vi.mock('@/lib/firebase/admin', () => {
  const makeChunkDocRef = (uid, docId, chunkId) => ({
    __type: 'chunk',
    key: `${uid}/${docId}/${chunkId}`,
  });

  const makePhotoDocRef = (uid, docId) => {
    const key = `${uid}/${docId}`;
    return {
      __type: 'photo',
      key,
      get: vi.fn(async () => {
        const data = mockPhotosStore.get(key);
        return { exists: Boolean(data), data: () => data };
      }),
      collection: vi.fn((subCol) => {
        if (subCol !== 'chunks') return {};
        return {
          doc: vi.fn((chunkId) => makeChunkDocRef(uid, docId, chunkId)),
          orderBy: vi.fn(() => ({
            limit: vi.fn(() => ({
              get: vi.fn(async () => {
                const prefix = `${key}/`;
                const docs = Array.from(mockChunksStore.entries())
                  .filter(([k]) => k.startsWith(prefix))
                  .map(([, val]) => ({ data: () => val }))
                  .sort((a, b) => a.data().index - b.data().index);
                return { size: docs.length, docs };
              }),
            })),
          })),
          limit: vi.fn(() => ({
            get: vi.fn(async () => {
              const prefix = `${key}/`;
              const docs = Array.from(mockChunksStore.entries())
                .filter(([k]) => k.startsWith(prefix))
                .map(([k, val]) => ({
                  ref: { __type: 'chunk', key: k },
                  data: () => val,
                }));
              return { size: docs.length, docs };
            }),
          })),
        };
      }),
    };
  };

  const adminDB = {
    collection: vi.fn(() => ({
      doc: vi.fn((uid) => ({
        collection: vi.fn(() => ({
          doc: vi.fn((docId) => makePhotoDocRef(uid, docId)),
        })),
      })),
    })),
    batch: vi.fn(() => {
      const ops = [];
      return {
        set: (ref, data) => ops.push({ op: 'set', ref, data }),
        delete: (ref) => ops.push({ op: 'delete', ref }),
        commit: vi.fn(async () => {
          for (const item of ops) {
            const store = item.ref.__type === 'chunk' ? mockChunksStore : mockPhotosStore;
            if (item.op === 'set') store.set(item.ref.key, item.data);
            if (item.op === 'delete') store.delete(item.ref.key);
          }
        }),
      };
    }),
  };

  return {
    adminDB,
    isFirebaseAdminConfigured: vi.fn(() => true),
  };
});

describe('Moments Upload & Photo API — WebP desfragmentado en texto plano dentro de Firestore', () => {
  beforeEach(() => {
    mockPhotosStore.clear();
    mockChunksStore.clear();
  });

  it('POST /api/account/moments/upload convierte a WebP, desfragmenta en texto plano y GET reconstruye la imagen exacta', async () => {
    const { POST } = await import('@/app/api/account/moments/upload/route');
    const { GET, DELETE } = await import('@/app/api/account/moments/photo/route');

    const pngBuffer = await sharp({
      create: { width: 120, height: 80, channels: 3, background: { r: 20, g: 160, b: 220 } },
    })
      .png()
      .toBuffer();

    const file = new File([pngBuffer], 'momento.png', { type: 'image/png' });
    const formData = new FormData();
    formData.append('file', file);
    formData.append('momentId', '2026-11_01');

    const uploadRes = await POST(
      new Request('http://localhost/api/account/moments/upload', {
        method: 'POST',
        headers: { Authorization: 'Bearer fake-token' },
        body: formData,
      })
    );
    const uploadJson = await uploadRes.json();

    expect(uploadRes.status).toBe(200);
    expect(uploadJson.success).toBe(true);
    expect(uploadJson.contentType).toBe('image/webp');
    expect(uploadJson.backend).toBe('firestore-chunks');
    expect(uploadJson.chunkCount).toBeGreaterThanOrEqual(1);

    const manifest = mockPhotosStore.get('user_test_123/2026-11_01');
    expect(manifest).toBeDefined();
    expect(manifest.encoding).toBe('base64');
    expect(manifest.contentType).toBe('image/webp');

    const chunk0 = mockChunksStore.get('user_test_123/2026-11_01/0000');
    expect(typeof chunk0?.data).toBe('string');
    expect(chunk0.data.length).toBeGreaterThan(10);

    const photoPath = 'users/user_test_123/moments/2026-11_01.jpg';
    const getRes = await GET(
      new Request(`http://localhost/api/account/moments/photo?path=${encodeURIComponent(photoPath)}`, {
        headers: { Authorization: 'Bearer fake-token' },
      })
    );

    expect(getRes.status).toBe(200);
    expect(getRes.headers.get('Content-Type')).toBe('image/webp');
    const outBytes = Buffer.from(await getRes.arrayBuffer());
    expect(outBytes.slice(0, 4).toString('ascii')).toBe('RIFF');
    expect(outBytes.slice(8, 12).toString('ascii')).toBe('WEBP');

    const forbiddenRes = await GET(
      new Request('http://localhost/api/account/moments/photo?path=users/otro_uid/moments/2026-11_01.jpg', {
        headers: { Authorization: 'Bearer fake-token' },
      })
    );
    expect(forbiddenRes.status).toBe(403);

    const delRes = await DELETE(
      new Request(`http://localhost/api/account/moments/photo?path=${encodeURIComponent(photoPath)}`, {
        method: 'DELETE',
        headers: { Authorization: 'Bearer fake-token' },
      })
    );
    expect(delRes.status).toBe(200);
    expect(mockPhotosStore.size).toBe(0);
    expect(mockChunksStore.size).toBe(0);
  });

  it('desfragmenta en múltiples documentos de texto plano cuando el base64 supera 400k caracteres y los reconstruye en orden', async () => {
    const { GET } = await import('@/app/api/account/moments/photo/route');

    const rawFakeBytes = Buffer.alloc(700_000, 0xab);
    const b64 = rawFakeBytes.toString('base64');
    const part0 = b64.slice(0, 400_000);
    const part1 = b64.slice(400_000, 800_000);
    const part2 = b64.slice(800_000);

    mockPhotosStore.set('user_test_123/2026-11_05', {
      uid: 'user_test_123',
      momentId: '2026-11_05',
      contentType: 'image/webp',
      encoding: 'base64',
      chunkCount: 3,
    });
    mockChunksStore.set('user_test_123/2026-11_05/0000', { index: 0, data: part0 });
    mockChunksStore.set('user_test_123/2026-11_05/0001', { index: 1, data: part1 });
    mockChunksStore.set('user_test_123/2026-11_05/0002', { index: 2, data: part2 });

    const photoPath = 'users/user_test_123/moments/2026-11_05.jpg';
    const getRes = await GET(
      new Request(`http://localhost/api/account/moments/photo?path=${encodeURIComponent(photoPath)}`, {
        headers: { Authorization: 'Bearer fake-token' },
      })
    );

    expect(getRes.status).toBe(200);
    const reconstructed = Buffer.from(await getRes.arrayBuffer());
    expect(reconstructed.equals(rawFakeBytes)).toBe(true);
  });
});