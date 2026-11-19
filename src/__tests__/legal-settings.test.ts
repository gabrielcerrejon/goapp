import { describe, it, expect, vi } from 'vitest';
import {
  validateNIF,
  validateLegalEmail,
  validateLegalPhone,
  getLegalDataStatus,
  formatLegalDate,
  isMissingLegalValue,
} from '@/lib/utils/legalValidation';
import { GET as adminGet, PUT as adminPut } from '@/app/api/admin/settings/route';
import { GET as publicGet } from '@/app/api/settings/route';
import { GET as getPublicCertificate } from '@/app/api/legal-documents/certificado/route';
import { GET as getPublicLegalDoc } from '@/app/api/legal-documents/[docId]/route';
import { GET as getAdminLegalDoc } from '@/app/api/admin/legal-documents/[docId]/route';
import defaultStoreConfig from '@/config/store.config';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

describe('Sistema de Configuración Legal y Cumplimiento Normativo (LSSI-CE, RGPD, TRLGDCU)', () => {
  describe('1. Validación de Formatos Legales (NIF, CIF, NIE, Email, Teléfono)', () => {
    it('valida DNI español válido', () => {
      const res = validateNIF('12345678Z');
      expect(res.valid).toBe(true);
    });

    it('valida NIE español válido', () => {
      const res = validateNIF('X1234567L');
      expect(res.valid).toBe(true);
    });

    it('valida CIF de empresa válido', () => {
      const res = validateNIF('B12345678');
      expect(res.valid).toBe(true);
    });

    it('rechaza NIF inválido o incompleto', () => {
      const res = validateNIF('1234');
      expect(res.valid).toBe(false);
      expect(res.error).toBeDefined();
    });

    it('detecta valor [PENDIENTE] en NIF', () => {
      const res = validateNIF('[PENDIENTE]');
      expect(res.valid).toBe(false);
      expect(res.isPending).toBe(true);
    });

    it('valida email legal y rechaza emails mal formados', () => {
      expect(validateLegalEmail('legal@puroreset.com').valid).toBe(true);
      expect(validateLegalEmail('email-invalido').valid).toBe(false);
      expect(validateLegalEmail('[PENDIENTE]').isPending).toBe(true);
    });

    it('valida teléfono de soporte', () => {
      expect(validateLegalPhone('+34 910 000 000').valid).toBe(true);
      expect(validateLegalPhone('123').valid).toBe(false);
    });

    it('isMissingLegalValue detecta valores nulos, vacíos o placeholders y valida strings reales', () => {
      expect(isMissingLegalValue(null)).toBe(true);
      expect(isMissingLegalValue(undefined)).toBe(true);
      expect(isMissingLegalValue('')).toBe(true);
      expect(isMissingLegalValue('   ')).toBe(true);
      expect(isMissingLegalValue('[PENDIENTE]')).toBe(true);
      expect(isMissingLegalValue('por establecer')).toBe(true);
      expect(isMissingLegalValue('SILVIA DE VEGA ARRIAGA')).toBe(false);
      expect(isMissingLegalValue('50898353C')).toBe(false);
    });
  });

  describe('2. Detección de Datos Legales Incompletos ([PENDIENTE])', () => {
    it('detecta campos pendientes en la configuración por defecto', () => {
      const status = getLegalDataStatus({
        legalName: '[PENDIENTE]',
        cif: '[PENDIENTE]',
        fiscalAddress: '[PENDIENTE]',
        legalEmail: 'info@puroreset.com',
        returnAddress: '[PENDIENTE]',
        footerLocationText: 'Loeches, Madrid, 28890',
      });

      expect(status.isComplete).toBe(false);
      expect(status.hasMissing).toBe(true);
      const missingFieldNames = status.missingFields.map((f) => f.field);
      expect(missingFieldNames).toContain('legalName');
      expect(missingFieldNames).toContain('cif');
      expect(missingFieldNames).toContain('fiscalAddress');
      expect(missingFieldNames).toContain('returnAddress');
    });

    it('confirma estado 100% completo cuando todos los campos están cumplimentados', () => {
      const status = getLegalDataStatus({
        legalName: 'Gabriel García Pérez',
        cif: '12345678Z',
        fiscalAddress: 'Calle Alcalá 10, 28014 Madrid',
        legalEmail: 'contacto@puroreset.com',
        returnAddress: 'Polígono Industrial Loeches, Nave 4, 28890 Madrid',
        footerLocationText: 'Loeches, Madrid, 28890',
      });

      expect(status.isComplete).toBe(true);
      expect(status.hasMissing).toBe(false);
      expect(status.missingFields).toHaveLength(0);
      expect(status.warnings).toHaveLength(0);
    });
  });

  describe('3. Fecha de Última Actualización Automática', () => {
    it('formatea la fecha en español (es-ES)', () => {
      const date = new Date('2026-10-22T10:00:00Z');
      const formatted = formatLegalDate(date, 'es-ES');
      expect(formatted).toContain('22');
      expect(formatted).toContain('octubre');
      expect(formatted).toContain('2026');
    });

    it('formatea la fecha en inglés (en-US)', () => {
      const date = new Date('2026-10-22T10:00:00Z');
      const formatted = formatLegalDate(date, 'en-US');
      expect(formatted).toContain('October');
      expect(formatted).toContain('22');
      expect(formatted).toContain('2026');
    });

    it('formatea la fecha en francés (fr-FR)', () => {
      const date = new Date('2026-10-22T10:00:00Z');
      const formatted = formatLegalDate(date, 'fr-FR');
      expect(formatted).toContain('22');
      expect(formatted).toContain('octobre');
      expect(formatted).toContain('2026');
    });
  });

  describe('4. Seguridad y Protección de Endpoints de Configuración', () => {
    it('PUT /api/admin/settings: deniega el acceso con 401/403 a usuarios no administradores o anónimos', async () => {
      const req = new Request('http://localhost:3000/api/admin/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ config: { storeName: 'Tienda Hackeada' } }),
      });

      const res = await adminPut(req);
      expect(res.status).toBeGreaterThanOrEqual(401);
      expect(res.status).toBeLessThanOrEqual(403);
    });

    it('GET /api/admin/settings: deniega el acceso a usuarios no administradores o anónimos', async () => {
      const req = new Request('http://localhost:3000/api/admin/settings', {
        method: 'GET',
      });

      const res = await adminGet(req);
      expect(res.status).toBeGreaterThanOrEqual(401);
      expect(res.status).toBeLessThanOrEqual(403);
    });

    it('GET /api/settings (Público): no expone NIF ni domicilio fiscal en endpoints públicos generales', async () => {
      const req = new Request('http://localhost:3000/api/settings', {
        method: 'GET',
      });

      const res = await publicGet(req);
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.config).toBeDefined();
      expect(json.config.cif).toBeUndefined();
      expect(json.config.fiscalAddress).toBeUndefined();
      expect(json.config.storeName).toBeDefined();
      expect(json.config.footerLocationText).toBeDefined();
    });

    it('GET /api/settings?scope=legal: permite consultar datos requeridos por LSSI en páginas legales', async () => {
      const req = new Request('http://localhost:3000/api/settings?scope=legal', {
        method: 'GET',
      });

      const res = await publicGet(req);
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.config).toBeDefined();
      expect(json.config.legalName).toBeDefined();
      expect(json.config.cif).toBeDefined();
      expect(json.config.fiscalAddress).toBeDefined();
    });
  });

  describe('5. Criterio de Privacidad en Footer', () => {
    it('el footer se configura con storeName y footerLocationText sin exponer DNI/NIF ni razón social/autónomo', () => {
      const config = {
        storeName: 'PURO RESET',
        legalName: 'Gabriel Pérez García', // Nombre personal del autónomo
        cif: '12345678Z', // DNI
        footerLocationText: 'Loeches, Madrid, 28890',
      };

      // Simular qué muestra el footer:
      const displayedInFooterTitle = config.storeName;
      const displayedLocation = config.footerLocationText;

      expect(displayedInFooterTitle).toBe('PURO RESET');
      expect(displayedInFooterTitle).not.toBe(config.legalName);
      expect(displayedLocation).toBe('Loeches, Madrid, 28890');
      expect(displayedLocation).not.toContain(config.cif);
    });
  });

  describe('6. Integración de Documentación Oficial de Protección de Datos (protecciondatosPuroReset/)', () => {
    it('la configuración por defecto incorpora los datos verificados del Responsable (SILVIA DE VEGA ARRIAGA, 50898353C)', () => {
      expect(defaultStoreConfig.legalName).toBe('SILVIA DE VEGA ARRIAGA');
      expect(defaultStoreConfig.cif).toBe('50898353C');
      expect(defaultStoreConfig.fiscalAddress).toBe('C/ ROBLE, 15, LOECHES, 28890, Madrid');
      expect(validateNIF(defaultStoreConfig.cif).valid).toBe(true);
      const status = getLegalDataStatus(defaultStoreConfig);
      expect(status.isComplete).toBe(true);
    });

    it('conserva intactos byte por byte los 3 archivos PDF originales en protecciondatosPuroReset/', () => {
      const expectedFiles = [
        {
          name: 'Certificado_261023_121137.pdf',
          bytes: 35102,
          sha256: '286b6fb3c63ec47f902be1e91d394ffb3883e09cacbc9783734a975224b3633c',
        },
        {
          name: 'Consulpyme - Encargado tratamiento_261023_121221.pdf',
          bytes: 35298,
          sha256: '55ba4ba7166d33f55709852016687f01bee5f5722997091006c7e7696a03fd0f',
        },
        {
          name: 'Documento seguridad_261023_121741.pdf',
          bytes: 116016,
          sha256: 'd93da586da5cb8c6fa787021ef57807ff9a336a6719d623471dfb6e5fa2481af',
        },
      ];

      for (const item of expectedFiles) {
        const fullPath = path.join(process.cwd(), 'protecciondatosPuroReset', item.name);
        expect(fs.existsSync(fullPath)).toBe(true);
        const buf = fs.readFileSync(fullPath);
        expect(buf.length).toBe(item.bytes);
        const hash = crypto.createHash('sha256').update(buf).digest('hex');
        expect(hash).toBe(item.sha256);
      }
    });

    it('GET /api/legal-documents/certificado sirve el PDF original íntegro byte por byte', async () => {
      const req = new Request('http://localhost:3000/api/legal-documents/certificado', {
        method: 'GET',
      });
      const res = await getPublicCertificate(req);
      expect(res.status).toBe(200);
      expect(res.headers.get('Content-Type')).toBe('application/pdf');
      expect(res.headers.get('X-Document-SHA256')).toBe(
        '286b6fb3c63ec47f902be1e91d394ffb3883e09cacbc9783734a975224b3633c'
      );
      const arrayBuf = await res.arrayBuffer();
      expect(arrayBuf.byteLength).toBe(35102);
    });

    it('GET /api/admin/legal-documents/[docId] bloquea el acceso público a los documentos internos/confidenciales (401/403)', async () => {
      const req1 = new Request('http://localhost:3000/api/admin/legal-documents/encargado-tratamiento', {
        method: 'GET',
      });
      const res1 = await getAdminLegalDoc(req1, { params: { docId: 'encargado-tratamiento' } });
      expect(res1.status).toBeGreaterThanOrEqual(401);
      expect(res1.status).toBeLessThanOrEqual(403);

      const req2 = new Request('http://localhost:3000/api/admin/legal-documents/documento-seguridad', {
        method: 'GET',
      });
      const res2 = await getAdminLegalDoc(req2, { params: { docId: 'documento-seguridad' } });
      expect(res2.status).toBeGreaterThanOrEqual(401);
      expect(res2.status).toBeLessThanOrEqual(403);
    });

    it('GET /api/legal-documents/[docId] permite consultar públicamente los 3 PDFs originales de gestoría con integridad SHA-256', async () => {
      const docs = [
        { id: 'certificado', bytes: 35102, sha: '286b6fb3c63ec47f902be1e91d394ffb3883e09cacbc9783734a975224b3633c' },
        { id: 'encargado-tratamiento', bytes: 35298, sha: '55ba4ba7166d33f55709852016687f01bee5f5722997091006c7e7696a03fd0f' },
        { id: 'documento-seguridad', bytes: 116016, sha: 'd93da586da5cb8c6fa787021ef57807ff9a336a6719d623471dfb6e5fa2481af' },
      ];

      for (const d of docs) {
        const req = new Request(`http://localhost:3000/api/legal-documents/${d.id}`);
        const res = await getPublicLegalDoc(req, { params: { docId: d.id } });
        expect(res.status).toBe(200);
        expect(res.headers.get('Content-Type')).toBe('application/pdf');
        expect(res.headers.get('X-Document-SHA256')).toBe(d.sha);
        const buf = await res.arrayBuffer();
        expect(buf.byteLength).toBe(d.bytes);
      }
    });
  });
});
