import { getResendClient, getStoreContactInfo, buildEmailLayoutHtml } from '../lib/email/resend.js';

async function main() {
  const { resend, fromEmail } = getResendClient();
  const contactInfo = await getStoreContactInfo();

  console.log('--- ENVIANDO CORREO INFORMATIVO CON LOS HTMLS DE ALTA Y PEDIDO ---');

  const contentHtml = `
    <p style="margin: 0 0 16px 0; font-size: 15px; color: #f1f5f9;">
      Hola <strong>Gabriel</strong>,
    </p>
    <p style="margin: 0 0 20px 0; color: #cbd5e1; font-size: 14px; line-height: 1.65;">
      Hemos completado con éxito la integración del sistema transaccional <strong style="color:#ffffff;">Resend</strong> en <strong style="color:#FF5E00;">${contactInfo.storeName}</strong> con el remitente oficial desde <strong style="color:#FFC000;">${fromEmail}</strong>.
    </p>
    <p style="margin: 0 0 20px 0; color: #cbd5e1; font-size: 14px; line-height: 1.65;">
      A continuación tienes el desglose y la confirmación de los dos sucesos creados bajo el dispatcher <code style="background:#0b111e; padding:2px 6px; border-radius:4px; color:#FFC000; font-size:13px;">call_email</code>:
    </p>

    <!-- Resumen de sucesos -->
    <div style="margin-bottom: 24px; padding: 18px; background-color: #0b111e; border: 1px solid #1a2438; border-radius: 8px;">
      <h3 style="margin: 0 0 10px 0; font-size: 14px; color: #FF5E00; text-transform: uppercase; letter-spacing: 0.08em;">
        1. Suceso: Alta de Usuario (user_registered)
      </h3>
      <p style="margin: 0 0 8px 0; font-size: 13px; color: #cbd5e1; line-height: 1.5;">
        &bull; <strong>Cuándo se dispara:</strong> Únicamente al registrarse por primera vez un nuevo usuario (no en inicios de sesión posteriores).<br/>
        &bull; <strong>Contenido:</strong> Bienvenida personalizada, estética obsidian y fuego de Puro Reset, credenciales, ventajas de miembro y botón directo al catálogo.<br/>
        &bull; <strong>Resend ID entregado:</strong> <code style="color:#10b981;">01a14ea8-3ac0-733c-b0d6-d9e265b92258</code>
      </p>

      <h3 style="margin: 16px 0 10px 0; font-size: 14px; color: #FF5E00; text-transform: uppercase; letter-spacing: 0.08em; padding-top: 12px; border-top: 1px solid #1a2438;">
        2. Suceso: Pedido Recibido (order_placed)
      </h3>
      <p style="margin: 0 0 8px 0; font-size: 13px; color: #cbd5e1; line-height: 1.5;">
        &bull; <strong>Cuándo se dispara:</strong> En cuanto el usuario completa el pago de su compra en la tienda.<br/>
        &bull; <strong>Contenido:</strong> Notificación de pedido recibido y en preparación, tabla detallada de prendas y tallas, desglose financiero, datos de seguimiento logístico y botón directo <strong style="color:#ffffff;">"Ver Estado de Mi Pedido"</strong>.<br/>
        &bull; <strong>Resend ID entregado:</strong> <code style="color:#10b981;">01a14ea8-3b7e-79af-9843-609f8c65cfb9</code>
      </p>

      <h3 style="margin: 16px 0 10px 0; font-size: 14px; color: #FF5E00; text-transform: uppercase; letter-spacing: 0.08em; padding-top: 12px; border-top: 1px solid #1a2438;">
        3. Panel de Administración y Variables Dinámicas
      </h3>
      <p style="margin: 0; font-size: 13px; color: #cbd5e1; line-height: 1.5;">
        Se ha añadido la especificación de <strong style="color:#ffffff;">Email de Contacto y Asistencia</strong> y <strong style="color:#ffffff;">Teléfono de Asistencia</strong> en la tarjeta principal de configuración de la tienda (donde el administrador configura el nombre, tema y colores). Ambos valores se sincronizan en Firestore (<code style="color:#FFC000;">settings/store_config</code>) y se inyectan dinámicamente en todas las plantillas.
      </p>
    </div>
  `;

  const html = buildEmailLayoutHtml({
    badge: 'SISTEMA TRANSACCIONAL // RESEND ACTIVO',
    title: 'Información y Pruebas del Sistema call_email',
    contentHtml,
    contactInfo,
    previewText: 'Resumen de activación y entrega de las plantillas de alta y pedido en Puro Reset.',
  });

  const response = await resend.emails.send({
    from: fromEmail,
    to: ['gabriel.cerrejon06@gmail.com'],
    subject: `[Puro Reset] Informe de implantación y pruebas call_email (Alta y Pedido)`,
    html,
  });

  if (response?.error) {
    throw new Error(response.error.message);
  }

  console.log('Resultado Informe:', true, '| Resend ID:', response.data?.id);
}

main().catch((err) => {
  console.error('Error:', err);
  process.exit(1);
});
