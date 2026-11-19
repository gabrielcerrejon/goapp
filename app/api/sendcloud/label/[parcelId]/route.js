import { NextResponse } from 'next/server';
import { downloadSendcloudLabelPdf } from '@/lib/shipping/sendcloud';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * Endpoint Proxy Oficial para descargar e imprimir la etiqueta en PDF desde la App.
 * Permite que los enlaces abiertos desde el navegador accedan al PDF oficial autenticado
 * con Basic Auth de Sendcloud, devolviendo el binario con cabecera inline para visualización directa.
 */
export async function GET(request, { params }) {
  try {
    const { parcelId } = params;

    if (!parcelId) {
      return NextResponse.json(
        { error: 'Se requiere el identificador de paquete (parcelId) de Sendcloud.' },
        { status: 400 }
      );
    }

    // Descarga el PDF mediante normal_printer (o sus fallbacks de Sendcloud v3/v2) con Basic Auth
    const pdfBuffer = await downloadSendcloudLabelPdf(parcelId);

    const { searchParams } = new URL(request.url);
    const isAttachment = searchParams.get('download') === '1' || searchParams.get('download') === 'true';
    const dispositionType = isAttachment ? 'attachment' : 'inline';

    return new NextResponse(pdfBuffer, {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `${dispositionType}; filename="etiqueta-${encodeURIComponent(parcelId)}.pdf"`,
        'Cache-Control': 'private, no-cache, no-store, must-revalidate',
      },
    });
  } catch (error) {
    console.error('[Sendcloud Label Proxy Error]:', error.message);
    const isDifferentApi = error.isDifferentApi || error.status === 404 || String(error.message).includes('procesado con otra api');
    return NextResponse.json(
      {
        error: error.message || 'No se pudo obtener el PDF de la etiqueta desde Sendcloud.',
        isDifferentApi,
        message: isDifferentApi ? 'procesado con otra api de sendcloud' : undefined,
      },
      { status: isDifferentApi ? 404 : 500 }
    );
  }
}
