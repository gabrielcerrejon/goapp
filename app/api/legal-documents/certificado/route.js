import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

export const dynamic = 'force-dynamic';

const CERTIFICATE_FILENAME = 'Certificado_261023_121137.pdf';

/**
 * GET /api/legal-documents/certificado
 * Sirve públicamente el Certificado de Adecuación a la LOPD y al RGPD (emitido por Consulpyme)
 * en su formato original íntegro (byte por byte) desde protecciondatosPuroReset/.
 *
 * NOTA DE SEGURIDAD: Este endpoint únicamente sirve el certificado informativo público.
 * El Contrato de Encargado de Tratamiento y el Documento de Seguridad / R.A.T. son documentos
 * internos/confidenciales y solo son accesibles mediante /api/admin/legal-documents/[docId]
 * previa verificación de rol de administrador (verifyAdmin).
 */
export async function GET(request) {
  try {
    const filePath = path.join(process.cwd(), 'protecciondatosPuroReset', CERTIFICATE_FILENAME);

    if (!fs.existsSync(filePath)) {
      return NextResponse.json(
        { error: 'Documento certificado no encontrado en el repositorio.' },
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
      ? `attachment; filename="${CERTIFICATE_FILENAME}"`
      : `inline; filename="${CERTIFICATE_FILENAME}"`;

    return new NextResponse(fileBuffer, {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Length': String(fileBuffer.length),
        'Content-Disposition': disposition,
        'X-Content-Type-Options': 'nosniff',
        'X-Document-SHA256': sha256,
        'Cache-Control': 'public, max-age=3600',
      },
    });
  } catch (error) {
    console.error('[GET /api/legal-documents/certificado] Error:', error?.message);
    return NextResponse.json(
      { error: 'Error al servir el certificado original.' },
      { status: 500 }
    );
  }
}
