import { describe, it, expect } from 'vitest';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  normalizeFirebasePrivateKey,
  parseFirebaseServiceAccountJson,
} from '../../lib/config/env';
import { ProfileUpdateSchema, parseWithSchema } from '../../lib/security/validation';

describe('Firebase Admin Private Key PEM Normalization (OpenSSL 3 / Vercel fix)', () => {
  const { privateKey: realKeyObj } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
  });
  const canonicalPem = realKeyObj
    .export({ type: 'pkcs8', format: 'pem' })
    .toString();

  it('reconstruye PEM válido para OpenSSL 3 desde todos los formatos rotos habituales de Vercel', () => {
    const singleLineEscaped = canonicalPem.replace(/\n/g, '\\n');
    const doubleQuoted = `"${singleLineEscaped}"`;
    const singleQuoted = `'${singleLineEscaped}'`;
    const jsonCopiedWithComma = `"${singleLineEscaped}",`;
    const doubleEscaped = canonicalPem.replace(/\n/g, '\\\\n');
    const spacesInsteadOfNewlines = canonicalPem.replace(/\n/g, ' ');
    const crlfKey = canonicalPem.replace(/\n/g, '\r\n');
    const base64EncodedPem = Buffer.from(canonicalPem, 'utf8').toString('base64');

    const variants = [
      canonicalPem,
      singleLineEscaped,
      doubleQuoted,
      singleQuoted,
      jsonCopiedWithComma,
      doubleEscaped,
      spacesInsteadOfNewlines,
      crlfKey,
      base64EncodedPem,
    ];

    for (const variant of variants) {
      const normalized = normalizeFirebasePrivateKey(variant);
      expect(normalized.startsWith('-----BEGIN PRIVATE KEY-----\n')).toBe(true);
      expect(normalized.endsWith('\n-----END PRIVATE KEY-----\n')).toBe(true);
      // Validar con OpenSSL 3 real (esto lanzaría error:1E08010C:DECODER routines::unsupported si fallara)
      expect(() => crypto.createPrivateKey(normalized)).not.toThrow();
    }
  });

  it('parsea FIREBASE_SERVICE_ACCOUNT_KEYS directo, entrecomillado y codificado en Base64', () => {
    const payload = {
      project_id: 'you-got-this-prod',
      client_email: 'firebase-adminsdk@you-got-this-prod.iam.gserviceaccount.com',
      private_key: canonicalPem,
    };
    const jsonStr = JSON.stringify(payload);
    const quotedJson = `'${jsonStr}'`;
    const base64Json = Buffer.from(jsonStr, 'utf8').toString('base64');

    for (const raw of [jsonStr, quotedJson, base64Json]) {
      const parsed = parseFirebaseServiceAccountJson(raw);
      expect(parsed?.project_id).toBe(payload.project_id);
      expect(parsed?.client_email).toBe(payload.client_email);
      const normKey = normalizeFirebasePrivateKey(parsed?.private_key || '');
      expect(() => crypto.createPrivateKey(normKey)).not.toThrow();
    }
  });
});

describe('Account Profile & Dimensions/Tasks Resilience Fixes', () => {
  it('ProfileUpdateSchema acepta avatares comprimidos en base64 y campos opcionales nulos', () => {
    const fakeAvatarDataUrl = `data:image/webp;base64,${'A'.repeat(24000)}`;
    const parsed = parseWithSchema(ProfileUpdateSchema, {
      firstName: 'Gabriel',
      lastName: 'Cerrejon',
      phone: null,
      avatarUrl: fakeAvatarDataUrl,
      avatarId: 'custom-upload',
      currency: 'EUR',
      language: 'es-ES',
    });

    expect(parsed.firstName).toBe('Gabriel');
    expect(parsed.avatarUrl).toBe(fakeAvatarDataUrl);
  });

  it('expone endpoints autenticados /api/account/facets y /api/account/tasks con fallback automático', () => {
    const rootDir = path.resolve(__dirname, '../..');
    const facetsRoute = fs.readFileSync(
      path.join(rootDir, 'app/api/account/facets/route.js'),
      'utf8'
    );
    const tasksRoute = fs.readFileSync(
      path.join(rootDir, 'app/api/account/tasks/route.js'),
      'utf8'
    );
    const facetsService = fs.readFileSync(
      path.join(rootDir, 'services/facets.js'),
      'utf8'
    );
    const tasksService = fs.readFileSync(
      path.join(rootDir, 'services/tasks.js'),
      'utf8'
    );

    expect(facetsRoute).toContain('verifyAuthToken(request)');
    expect(facetsRoute).toContain("collection('facetas')");
    expect(tasksRoute).toContain('verifyAuthToken(request)');
    expect(tasksRoute).toContain("collection('tasks')");
    expect(facetsService).toContain('/api/account/facets');
    expect(tasksService).toContain('/api/account/tasks');
  });
});
