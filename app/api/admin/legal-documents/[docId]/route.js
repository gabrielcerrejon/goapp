import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { verifyAdmin, AuthError } from '@/lib/utils/auth';

export const dynamic = 'force-dynamic';

/**
 * Catálogo cerrado (allowlist) de documentos oficiales de protección de datos
 * alojados en protecciondatosPuroReset/. Se sirven byte por byte sin modificación.
 */
const OFFICIAL_LEGAL_DOCUMENTS = {
  certificado: {
    id: 'certificado',
    filename: 'Certificado_261023_121137.pdf',
    title: 'Certificado de Procedimientos Realizados para la Adecuación a la LOPD y al RGPD',
    accessLevel: 'public',
    issuer: 'Consulpyme (CIF B95273116) · Koldo Ochandiano Puelles (Consultor)',
    date: '2026-10-23',
  },
  'encargado-tratamiento': {
    id: 'encargado-tratamiento',
    filename: 'Consulpyme - Encargado tratamiento_261023_121221.pdf',
    title: 'Contrato de Delegación del Tratamiento de Datos (Art. 28 RGPD) — INFORPYME SERVICIOS INFORMÁTICOS SL (Consulpyme)',
    accessLevel: 'restricted_admin',
    issuer: 'INFORPYME SERVICIOS INFORMÁTICOS SL / Consulpyme (CIF B95273116)',
    date: '2026-10-23',
  },
  'documento-seguridad': {
    id: 'documento-seguridad',
    filename: 'Documento seguridad_261023_121741.pdf',
    title: 'Registro de Actividades de Tratamiento (R.A.T.) y Documento de Seguridad',
    accessLevel: 'restricted_admin',
    issuer: 'SoftwareLOPD / SILVIA DE VEGA ARRIAGA (50898353C)',
    date: '2026-10-23',
  },
};

/**
 * GET /api/admin/legal-documents/[docId]
 * Acceso restringido exclusivamente a administradores autenticados (verifyAdmin).
 * Devuelve el PDF original byte por byte sin alteración alguna.
 */
export async function GET(request, context) {
  try {
    await verifyAdmin(request);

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
        'X-Document-Access-Level': docMeta.accessLevel,
        'Cache-Control': 'private, no-store, no-cache, must-revalidate',
      },
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 403 });
    }
    console.error('[GET /api/admin/legal-documents/[docId]] Error:', error?.message);
    return NextResponse.json({ error: 'Error interno del servidor' }, { status: 500 });
  }
}
