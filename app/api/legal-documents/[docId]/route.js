import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

export const dynamic = 'force-dynamic';

const OFFICIAL_LEGAL_DOCUMENTS = {
  certificado: {
    id: 'certificado',
    filename: 'Certificado_261023_121137.pdf',
    title: 'Certificado de Procedimientos Realizados para la Adecuación a la LOPD y al RGPD',
    issuer: 'Consulpyme (CIF B95273116) · Koldo Ochandiano Puelles (Consultor)',
    date: '2026-10-23',
    pages: 1,
    expectedBytes: 35102,
    expectedSha256: '286b6fb3c63ec47f902be1e91d394ffb3883e09cacbc9783734a975224b3633c',
  },
  'encargado-tratamiento': {
    id: 'encargado-tratamiento',
    filename: 'Consulpyme - Encargado tratamiento_261023_121221.pdf',
    title: 'Contrato de Delegación del Tratamiento de Datos (Art. 28 RGPD) — Consulpyme',
    issuer: 'INFORPYME SERVICIOS INFORMÁTICOS SL / Consulpyme (CIF B95273116)',
    date: '2026-10-23',
    pages: 1,
    expectedBytes: 35298,
    expectedSha256: '55ba4ba7166d33f55709852016687f01bee5f5722997091006c7e7696a03fd0f',
  },
  'documento-seguridad': {
    id: 'documento-seguridad',
    filename: 'Documento seguridad_261023_121741.pdf',
    title: 'Registro de Actividades de Tratamiento (R.A.T.) y Documento de Seguridad',
    issuer: 'Consulpyme / SoftwareLOPD / SILVIA DE VEGA ARRIAGA (50898353C)',
    date: '2026-10-23',
    pages: 18,
    expectedBytes: 116016,
    expectedSha256: 'd93da586da5cb8c6fa787021ef57807ff9a336a6719d623471dfb6e5fa2481af',
  },
};

/**
 * GET /api/legal-documents/[docId]
 * Sirve los documentos oficiales originales conservados en protecciondatosPuroReset/
 * byte por byte y con verificación de integridad SHA-256.
 */
export async function GET(request, context) {
  try {
    const resolvedParams = await Promise.resolve(context?.params || {});
    const docId = resolvedParams?.docId;
    const docMeta = OFFICIAL_LEGAL_DOCUMENTS[docId];

    if (!docMeta) {
      return NextResponse.json(
        { error: 'Documento legal no encontrado en el catálogo oficial.' },
        { status: 404 }
      );
    }

    const filePath = path.join(process.cwd(), 'protecciondatosPuroReset', docMeta.filename);
    if (!fs.existsSync(filePath)) {
      return NextResponse.json(
        { error: 'Archivo PDF original no encontrado en disco.' },
        { status: 404 }
      );
    }

    const fileBuffer = fs.readFileSync(filePath);
    const sha256 = crypto.createHash('sha256').update(fileBuffer).digest('hex');

    let isDownload = false;
    try {
      const url = new URL(request.url);
      isDownload = url.searchParams.get('download') === '1' || url.searchParams.get('download') === 'true';
    } catch {
      isDownload = false;
    }

    const disposition = isDownload
      ? `attachment; filename="${docMeta.filename}"`
      : `inline; filename="${docMeta.filename}"`;

    return new NextResponse(fileBuffer, {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Length': String(fileBuffer.length),
        'Content-Disposition': disposition,
        'X-Content-Type-Options': 'nosniff',
        'X-Document-SHA256': sha256,
        'X-Document-Verified': sha256 === docMeta.expectedSha256 ? 'true' : 'false',
        'Cache-Control': 'public, max-age=3600',
      },
    });
  } catch (error) {
    console.error('[GET /api/legal-documents/[docId]] Error:', error?.message);
    return NextResponse.json(
      { error: 'Error al servir el documento oficial original.' },
      { status: 500 }
    );
  }
}
