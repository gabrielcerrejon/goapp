import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';

const edgePath = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const rootDir = process.cwd();
const htmlSourcePath = path.join(rootDir, 'scripts', 'Guia_Operativa_Economica.html');
const outputPdfPath = path.join(rootDir, 'Guia_Operativa_Economica.pdf');
const publicPdfPath = path.join(rootDir, 'public', 'Guia_Operativa_Economica.pdf');
const logoSvgPath = path.join(rootDir, 'scripts', 'logo-clean.svg');

const logoSvg = fs.readFileSync(logoSvgPath, 'utf8');

const htmlContent = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <title>Guía Operativa y Condiciones Económicas · Puro Reset</title>
  <style>
    @import url('https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500;600;700&family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&display=swap');

    @page {
      size: A4;
      margin: 14mm 14mm 16mm 14mm;
    }

    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }

    body {
      font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      color: #0A1128;
      background-color: #ffffff;
      line-height: 1.48;
      font-size: 8.4pt;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }

    .page-break {
      page-break-before: always;
      break-before: page;
    }

    .no-break {
      page-break-inside: avoid;
      break-inside: avoid;
    }

    h1, h2, h3, h4 {
      font-family: 'Space Grotesk', sans-serif;
      color: #0A1128;
      font-weight: 700;
      letter-spacing: -0.015em;
    }

    p {
      margin-bottom: 6px;
      color: #374151;
    }

    strong {
      color: #0A1128;
      font-weight: 600;
    }

    .header-runner {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding-bottom: 5px;
      margin-bottom: 12px;
      border-bottom: 1.5px solid #0A1128;
      font-size: 7pt;
      font-family: 'Space Grotesk', sans-serif;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: #4b5563;
    }

    .header-runner .brand-badge {
      color: #de5c23;
    }

    .footer-runner {
      margin-top: 14px;
      padding-top: 7px;
      border-top: 1px solid #e5e7eb;
      display: flex;
      justify-content: space-between;
      font-size: 6.8pt;
      color: #9ca3af;
      font-family: 'Inter', sans-serif;
    }

    /* ==================== PORTADA ==================== */
    .cover-page {
      background: #0A1128;
      color: #ffffff;
      height: 265mm;
      padding: 30px 28px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      border-radius: 6px;
      position: relative;
      overflow: hidden;
    }

    .cover-accent-bar {
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      height: 6px;
      background: linear-gradient(135deg, #FF5E00 0%, #FFC000 100%);
    }

    .cover-tagline {
      display: inline-block;
      font-family: 'JetBrains Mono', monospace;
      font-size: 7pt;
      letter-spacing: 0.14em;
      text-transform: uppercase;
      padding: 4px 9px;
      background: rgba(255, 94, 0, 0.15);
      border: 1px solid rgba(255, 94, 0, 0.4);
      color: #FFC000;
      border-radius: 4px;
      margin-bottom: 16px;
    }

    .cover-title {
      font-size: 21pt;
      line-height: 1.2;
      color: #ffffff;
      margin-bottom: 12px;
      text-transform: uppercase;
    }

    .cover-title span {
      background: linear-gradient(135deg, #FF5E00 0%, #FFC000 100%);
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
    }

    .cover-subtitle {
      font-size: 9.3pt;
      color: #cbd5e1;
      line-height: 1.5;
      max-width: 96%;
      font-weight: 400;
    }

    .cover-meta-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 10px;
      margin: 18px 0;
      background: rgba(255, 255, 255, 0.04);
      padding: 13px;
      border: 1px solid rgba(255, 255, 255, 0.1);
      border-radius: 6px;
    }

    .meta-item {
      display: flex;
      flex-direction: column;
    }

    .meta-label {
      font-size: 6.8pt;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: #94a3b8;
      margin-bottom: 2px;
      font-family: 'JetBrains Mono', monospace;
    }

    .meta-val {
      font-size: 8.5pt;
      color: #f8fafc;
      font-weight: 600;
    }

    .cover-footer {
      border-top: 1px solid rgba(255, 255, 255, 0.12);
      padding-top: 12px;
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      font-size: 7pt;
      color: #94a3b8;
    }

    .cover-status-badge {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      background: #de5c23;
      color: #ffffff;
      padding: 3px 8px;
      border-radius: 4px;
      font-weight: 700;
      font-size: 7pt;
      letter-spacing: 0.04em;
    }

    /* ==================== CAJAS Y ELEMENTOS ==================== */
    .disclaimer-box {
      background: #fffbeb;
      border: 1px solid #f59e0b;
      border-left: 5px solid #d97706;
      padding: 10px 12px;
      border-radius: 5px;
      margin: 8px 0 12px 0;
    }

    .disclaimer-title {
      font-size: 8.3pt;
      font-weight: 700;
      color: #92400e;
      margin-bottom: 3px;
      display: flex;
      align-items: center;
      gap: 5px;
      text-transform: uppercase;
      letter-spacing: 0.02em;
    }

    .disclaimer-body {
      font-size: 7.7pt;
      color: #78350f;
      line-height: 1.42;
    }

    .info-box {
      background: #f0f7ff;
      border: 1px solid #bae6fd;
      border-left: 5px solid #0284c7;
      padding: 10px 12px;
      border-radius: 5px;
      margin: 8px 0 12px 0;
    }

    .info-title {
      font-size: 8.3pt;
      font-weight: 700;
      color: #0369a1;
      margin-bottom: 3px;
      display: flex;
      align-items: center;
      gap: 5px;
      text-transform: uppercase;
      letter-spacing: 0.02em;
    }

    .info-body {
      font-size: 7.7pt;
      color: #0c4a6e;
      line-height: 1.42;
    }

    .success-box {
      background: #ecfdf5;
      border: 1px solid #a7f3d0;
      border-left: 5px solid #059669;
      padding: 10px 12px;
      border-radius: 5px;
      margin: 8px 0 12px 0;
    }

    .success-title {
      font-size: 8.3pt;
      font-weight: 700;
      color: #065f46;
      margin-bottom: 3px;
      display: flex;
      align-items: center;
      gap: 5px;
      text-transform: uppercase;
      letter-spacing: 0.02em;
    }

    .success-body {
      font-size: 7.7pt;
      color: #064e3b;
      line-height: 1.42;
    }

    .section-title {
      font-size: 12pt;
      color: #0A1128;
      margin-top: 10px;
      margin-bottom: 8px;
      padding-bottom: 4px;
      border-bottom: 1.5px solid #0A1128;
      display: flex;
      justify-content: space-between;
      align-items: baseline;
    }

    .section-num {
      color: #de5c23;
      font-family: 'JetBrains Mono', monospace;
      margin-right: 5px;
    }

    .sub-title {
      font-size: 9.2pt;
      color: #0A1128;
      margin: 9px 0 3px 0;
      font-weight: 700;
    }

    .badge-primary {
      display: inline-block;
      font-family: 'JetBrains Mono', monospace;
      font-size: 6.7pt;
      font-weight: 700;
      text-transform: uppercase;
      padding: 2px 6px;
      border-radius: 3px;
      background: #f1f5f9;
      color: #0A1128;
      border: 1px solid #cbd5e1;
    }

    .badge-alert {
      background: #fef2f2;
      color: #991b1b;
      border: 1px solid #fecaca;
    }

    .badge-success {
      background: #ecfdf5;
      color: #065f46;
      border: 1px solid #a7f3d0;
    }

    .badge-amber {
      background: #fffbeb;
      color: #92400e;
      border: 1px solid #fde68a;
    }

    .badge-blue {
      background: #eff6ff;
      color: #1e40af;
      border: 1px solid #bfdbfe;
    }

    .badge-orange {
      background: #fff7ed;
      color: #c2410c;
      border: 1px solid #fed7aa;
    }

    .card-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 7px;
      margin: 7px 0 10px 0;
    }

    .card {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 5px;
      padding: 8px 10px;
    }

    .card-title {
      font-size: 8.1pt;
      font-weight: 700;
      color: #0A1128;
      margin-bottom: 2px;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }

    .card-desc {
      font-size: 7.4pt;
      color: #475569;
      line-height: 1.38;
    }

    table.legal-table {
      width: 100%;
      border-collapse: collapse;
      margin: 7px 0 11px 0;
      font-size: 7.5pt;
    }

    table.legal-table th {
      background: #0A1128;
      color: #ffffff;
      text-align: left;
      padding: 5px 7px;
      font-family: 'Space Grotesk', sans-serif;
      font-size: 7.1pt;
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }

    table.legal-table td {
      padding: 5px 7px;
      border-bottom: 1px solid #e5e7eb;
      color: #374151;
      vertical-align: top;
      line-height: 1.32;
    }

    table.legal-table tr:nth-child(even) td {
      background-color: #f9fafb;
    }

    /* PASOS OPERATIVOS */
    .step-item {
      display: flex;
      align-items: flex-start;
      gap: 8px;
      padding: 7px 9px;
      background: #ffffff;
      border: 1px solid #e5e7eb;
      border-radius: 5px;
      margin-bottom: 5px;
    }

    .step-badge {
      width: 22px;
      height: 22px;
      border-radius: 50%;
      background: #0A1128;
      color: #ffffff;
      display: flex;
      align-items: center;
      justify-content: center;
      font-family: 'Space Grotesk', sans-serif;
      font-weight: 700;
      font-size: 7.5pt;
      flex-shrink: 0;
      margin-top: 1px;
    }

    .step-badge.accent {
      background: #de5c23;
    }

    .step-content {
      flex: 1;
    }

    .step-title {
      font-size: 8pt;
      font-weight: 700;
      color: #0A1128;
      margin-bottom: 1px;
    }

    .step-desc {
      font-size: 7.3pt;
      color: #4b5563;
      line-height: 1.33;
    }

    .toc-box {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 6px;
      padding: 10px 12px;
      margin: 10px 0 13px 0;
    }

    .toc-title {
      font-size: 8.2pt;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: #0A1128;
      margin-bottom: 5px;
    }

    .toc-list {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 4px 14px;
      font-size: 7.4pt;
      list-style: none;
    }

    .toc-list li {
      display: flex;
      justify-content: space-between;
      border-bottom: 1px dotted #cbd5e1;
      padding-bottom: 2px;
    }

    .sign-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 14px;
      margin-top: 11px;
      padding-top: 8px;
      border-top: 1px solid #e2e8f0;
    }

    .sign-box {
      border: 1px dashed #cbd5e1;
      padding: 9px 11px;
      border-radius: 5px;
      background: #fafafa;
      min-height: 75px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }

    .sign-title {
      font-size: 6.8pt;
      font-weight: 700;
      text-transform: uppercase;
      color: #64748b;
      letter-spacing: 0.04em;
    }

    .sign-line {
      margin-top: 24px;
      border-bottom: 1px solid #94a3b8;
    }

    .sign-name {
      font-size: 6.8pt;
      color: #475569;
      margin-top: 2px;
    }

    .highlight-pill {
      font-family: 'JetBrains Mono', monospace;
      font-size: 7.2pt;
      font-weight: 600;
      background: #f1f5f9;
      padding: 1px 4px;
      border-radius: 3px;
      color: #0f172a;
      border: 1px solid #e2e8f0;
    }
  </style>
</head>
<body>

  <!-- ==================== PÁGINA 1: PORTADA ==================== -->
  <div class="cover-page">
    <div class="cover-accent-bar"></div>

    <div class="cover-header">
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 18px;">
        <div style="width: 220px; height: 72px;">
          ${logoSvg}
        </div>
        <span class="cover-status-badge">DOSSIER OPERATIVO · EDICIÓN ADMINISTRACIÓN</span>
      </div>

      <div class="cover-tagline">ECOSISTEMA DIGITAL & OPERATIVA DE COMERCIO ELECTRÓNICO</div>
      <h1 class="cover-title">GUÍA OPERATIVA Y CONDICIONES <span>ECONÓMICAS DE LA PLATAFORMA</span></h1>
      <p class="cover-subtitle">
        Memoria informativa y manual operativo de la tienda en línea <strong>Puro Reset</strong>: arquitectura tecnológica, pasarela de pagos <strong>Stripe</strong>, tarifas y comisiones bancarias, logística automatizada <strong>SendCloud</strong>, política de amortización de envíos y operativa diaria simplificada.
      </p>
    </div>

    <div>
      <div class="cover-meta-grid">
        <div class="meta-item">
          <span class="meta-label">Plataforma Tecnológica</span>
          <span class="meta-val">Puro Reset · Next.js / Stripe / SendCloud</span>
        </div>
        <div class="meta-item">
          <span class="meta-label">Destinatario / Administración</span>
          <span class="meta-val">Dirección y Gestión de Tienda Puro Reset</span>
        </div>
        <div class="meta-item">
          <span class="meta-label">Pasarela Financiera Oficial</span>
          <span class="meta-val">Stripe Payments Europe, Ltd.</span>
        </div>
        <div class="meta-item">
          <span class="meta-label">Infraestructura Logística</span>
          <span class="meta-val">SendCloud B.V. (Correos, SEUR, InPost)</span>
        </div>
      </div>

      <div class="cover-footer">
        <div>
          <p style="color: #cbd5e1; font-weight: 600; font-size: 7.5pt; margin-bottom: 1px;">Consultoría de Desarrollo & Arquitectura E-Commerce</p>
          <p style="color: #64748b; font-size: 6.8pt; margin-bottom: 0;">Finalidad: Formación operativa, transparencia de costes y gestión diaria</p>
        </div>
        <div style="text-align: right;">
          <p style="color: #cbd5e1; font-weight: 600; font-size: 7.5pt; margin-bottom: 1px;">Fecha de Edición</p>
          <p style="color: #64748b; font-size: 6.8pt; margin-bottom: 0;">Octubre de 2026 · Versión 1.0 Oficial</p>
        </div>
      </div>
    </div>
  </div>

  <!-- ==================== PÁGINA 2: ARQUITECTURA Y ECOSISTEMA ==================== -->
  <div class="page-break"></div>

  <div class="header-runner">
    <span>PURO RESET · GUÍA OPERATIVA Y CONDICIONES ECONÓMICAS</span>
    <span class="brand-badge">SECCIÓN 01 / ARQUITECTURA DEL SISTEMA</span>
  </div>

  <div class="info-box no-break">
    <div class="info-title">
      💡 Objetivo de este Documento
    </div>
    <div class="info-body">
      Esta guía resume de forma <strong>transparente, accesible y profesional</strong> cómo funciona la tienda en línea entre bastidores, qué ocurre exactamente cuando un cliente realiza una compra, cuáles son las comisiones y costes de los proveedores integrados y cómo gestionar los pedidos diarios en el panel de control con la mínima fricción y en pocos minutos.
    </div>
  </div>

  <div class="toc-box no-break">
    <div class="toc-title">Índice de Contenidos del Dossier</div>
    <ul class="toc-list">
      <li><span>01. Arquitectura del sistema y servicios integrados</span> <span>Pág. 2</span></li>
      <li><span>02. Stripe: pasarela de pagos, comisiones y cobros</span> <span>Pág. 3</span></li>
      <li><span>03. SendCloud: logística, tarifas y amortización</span> <span>Pág. 4</span></li>
      <li><span>04. Resend: comunicaciones y correos automáticos</span> <span>Pág. 4</span></li>
      <li><span>05. Manual operativo del día a día (5 pasos)</span> <span>Pág. 5</span></li>
      <li><span>06. Cuadro sinóptico de costes y recepción formal</span> <span>Pág. 5</span></li>
    </ul>
  </div>

  <h2 class="section-title">
    <span><span class="section-num">01.</span> ¿Cómo Funciona la Tienda en Línea?</span>
    <span class="badge-primary">Ecosistema Integrado</span>
  </h2>

  <p>
    La plataforma web de <strong>Puro Reset</strong> está concebida no solo como un escaparate visual, sino como un <strong>ecosistema tecnológico automatizado de extremo a extremo</strong>. Su misión fundamental es que todo el circuito comercial —desde que el visitante añade un producto hasta que el paquete sale por la puerta— funcione de manera sincronizada y sin pasos manuales innecesarios.
  </p>

  <p>
    Para garantizar máxima seguridad, alta velocidad de carga y cumplimiento de estándares bancarios, la tienda se apoya en <strong>tres plataformas líderes mundiales</strong> especializadas, conectadas directamente con el servidor y la base de datos:
  </p>

  <div class="card-grid no-break">
    <div class="card">
      <div class="card-title">
        <span>1. Stripe Payments</span>
        <span class="badge-primary badge-blue">Pasarela de Pago</span>
      </div>
      <div class="card-desc">
        Procesador bancario global. Tramita cobros con tarjeta de forma 100% segura, previniendo fraudes y custodiando los datos financieros bajo estándares internacionales PCI-DSS.
      </div>
    </div>

    <div class="card">
      <div class="card-title">
        <span>2. SendCloud Logistics</span>
        <span class="badge-primary badge-orange">Envíos y Etiquetas</span>
      </div>
      <div class="card-desc">
        Hub logístico centralizado. Conecta la tienda con empresas de transporte (Correos, SEUR, InPost), calcula portes y genera la etiqueta de envío lista para imprimir con 1 solo clic.
      </div>
    </div>

    <div class="card">
      <div class="card-title">
        <span>3. Resend Email API</span>
        <span class="badge-primary badge-success">Comunicaciones</span>
      </div>
      <div class="card-desc">
        Motor de mensajería transaccional. Envía automáticamente al cliente la confirmación de compra y el enlace de seguimiento, y avisa a la administradora al instante ante cada nueva venta.
      </div>
    </div>

    <div class="card">
      <div class="card-title">
        <span>4. Base de Datos & Panel Privado</span>
        <span class="badge-primary">Control Central</span>
      </div>
      <div class="card-desc">
        Panel de gestión exclusivo para la administración. Permite consultar ventas, visualizar ingresos netos, descargar etiquetas PDF y controlar el inventario con total privacidad.
      </div>
    </div>
  </div>

  <h3 class="sub-title">1.1. Tabla Resumen de Roles y Flujo de Automatización</h3>

  <table class="legal-table no-break">
    <thead>
      <tr>
        <th style="width: 20%;">Componente</th>
        <th style="width: 25%;">Función Operativa</th>
        <th style="width: 30%;">¿Qué hace de forma automática?</th>
        <th style="width: 25%;">Ventaja para la Tienda</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td><strong>Stripe</strong></td>
        <td>Cobro de pedidos con tarjeta</td>
        <td>Valida fondos, cobra, retiene comisiones y transfiere el dinero neto al banco de la tienda.</td>
        <td>Cero riesgo de impagos y máxima confianza del comprador.</td>
      </tr>
      <tr>
        <td><strong>SendCloud</strong></td>
        <td>Emisión de etiquetas y portes</td>
        <td>Genera el código de barras del transportista y asigna número de seguimiento al instante.</td>
        <td>Ahorra rellenar formularios manuales en webs de mensajería.</td>
      </tr>
      <tr>
        <td><strong>Resend</strong></td>
        <td>Correos electrónicos</td>
        <td>Dispara avisos inmediatos de venta al negocio y tickets con tracking al comprador.</td>
        <td>Atención al cliente desatendida y sin esperas.</td>
      </tr>
      <tr>
        <td><strong>Panel Web</strong></td>
        <td>Gestión interna de pedidos</td>
        <td>Muestra botones de acción directa (<code>Etiqueta PDF</code>) y actualiza estados en tiempo real.</td>
        <td>Operativa en menos de 2 minutos por pedido.</td>
      </tr>
    </tbody>
  </table>

  <div class="footer-runner no-break">
    <span>PURO RESET · Tienda en línea · Loeches, Madrid (28890)</span>
    <span>Guía Operativa y Condiciones Económicas · Página 2</span>
  </div>

  <!-- ==================== PÁGINA 3: STRIPE ==================== -->
  <div class="page-break"></div>

  <div class="header-runner">
    <span>PURO RESET · GUÍA OPERATIVA Y CONDICIONES ECONÓMICAS</span>
    <span class="brand-badge">SECCIÓN 02 / PASARELA DE PAGO STRIPE</span>
  </div>

  <h2 class="section-title">
    <span><span class="section-num">02.</span> Stripe: Funcionamiento, Seguridad y Comisiones</span>
    <span class="badge-primary badge-blue">Gestión Financiera</span>
  </h2>

  <h3 class="sub-title">2.1. ¿Por qué Trabajamos con Stripe?</h3>
  <p>
    <strong>Stripe</strong> es la infraestructura financiera de pagos más sólida del mundo (utilizada por multinacionales como Amazon, Booking, Google o Shopify). Las razones de su elección para <strong>Puro Reset</strong> son determinantes:
  </p>

  <ul style="padding-left: 14px; margin-bottom: 8px; font-size: 7.7pt; color: #374151;">
    <li style="margin-bottom: 2px;"><strong>Máxima disponibilidad técnica:</strong> Registra un 99,99% de tiempo de actividad global, lo que significa que la tienda prácticamente nunca sufrirá caídas que impidan a un usuario pagar.</li>
    <li style="margin-bottom: 2px;"><strong>Seguridad bancaria y cumplimiento normativo:</strong> Certificación oficial PCI-DSS Nivel 1. Los datos de tarjeta jamás tocan ni se almacenan en los servidores de la web, protegiendo al negocio de cualquier brecha de seguridad o sanción de privacidad.</li>
    <li style="margin-bottom: 2px;"><strong>Velocidad y experiencia de usuario:</strong> Al ser una pasarela nativa moderna, el pago se procesa sin redirecciones lentas ni pasarelas arcaicas que provocan que los clientes abandonen la compra a última hora.</li>
  </ul>

  <h3 class="sub-title">2.2. Estructura Oficial de Comisiones Bancarias de Stripe</h3>
  <p>
    Stripe aplica una comisión por transacción exitosa fijada de antemano según el origen y tipo de la tarjeta bancaria. No existen costes de alta ni mensualidades de mantenimiento fijo:
  </p>

  <table class="legal-table no-break">
    <thead>
      <tr>
        <th style="width: 32%;">Tipo de Tarjeta / Territorio</th>
        <th style="width: 20%;">Comisión Porcentual</th>
        <th style="width: 18%;">Fijo por Cobro</th>
        <th style="width: 30%;">Aplicación Habitual</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td><strong>Tarjetas estándar España y Unión Europea</strong></td>
        <td><strong style="color: #059669;">1,50%</strong></td>
        <td><strong>+ 0,25 €</strong></td>
        <td><strong>El 95%+ de las ventas habituales de la tienda.</strong> Tarjetas de débito/crédito particulares de clientes en España y Europa.</td>
      </tr>
      <tr>
        <td><strong>Tarjetas corporativas o premium de la UE</strong></td>
        <td><strong>1,90%</strong></td>
        <td><strong>+ 0,25 €</strong></td>
        <td>Tarjetas de empresa, tarjetas business o tarjetas con recompensas especiales emitidas en la Unión Europea.</td>
      </tr>
      <tr>
        <td><strong>Tarjetas emitidas en Reino Unido</strong></td>
        <td><strong>2,25%</strong></td>
        <td><strong>+ 0,25 €</strong></td>
        <td>Tarjetas de compradores británicos tras la salida del marco SEPA/UE (post-Brexit).</td>
      </tr>
      <tr>
        <td><strong>Tarjetas internacionales (EE.UU., LatAm, exterior)</strong></td>
        <td><strong>3,25%</strong></td>
        <td><strong>+ 0,25 €</strong></td>
        <td>Tarjetas bancarias fuera del espacio económico europeo (resto del mundo).</td>
      </tr>
    </tbody>
  </table>

  <h3 class="sub-title">2.3. Matemática y Ejemplos Prácticos de Cobro</h3>
  <p>
    Para que la dirección del negocio tenga total claridad sobre el impacto real en caja, la siguiente tabla desglosa el cálculo exacto de la comisión en ventas tipo con tarjeta estándar española/europea (<strong>1,5% + 0,25 €</strong>):
  </p>

  <table class="legal-table no-break">
    <thead>
      <tr>
        <th style="width: 20%;">Importe Pagado por Cliente</th>
        <th style="width: 22%;">Comisión Variable (1,5%)</th>
        <th style="width: 18%;">Comisión Fija</th>
        <th style="width: 20%;">Total Comisión Stripe</th>
        <th style="width: 20%;">Neto Ingresado al Negocio</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td><strong>25,00 €</strong></td>
        <td>0,375 €</td>
        <td>0,25 €</td>
        <td><strong>0,63 €</strong> (2,50%)</td>
        <td><strong style="color: #059669;">24,37 €</strong></td>
      </tr>
      <tr>
        <td><strong>50,00 €</strong></td>
        <td>0,750 €</td>
        <td>0,25 €</td>
        <td><strong>1,00 €</strong> (2,00%)</td>
        <td><strong style="color: #059669;">49,00 €</strong></td>
      </tr>
      <tr>
        <td><strong>100,00 €</strong></td>
        <td>1,500 €</td>
        <td>0,25 €</td>
        <td><strong>1,75 €</strong> (1,75%)</td>
        <td><strong style="color: #059669;">98,25 €</strong></td>
      </tr>
      <tr>
        <td><strong>150,00 €</strong></td>
        <td>2,250 €</td>
        <td>0,25 €</td>
        <td><strong>2,50 €</strong> (1,67%)</td>
        <td><strong style="color: #059669;">147,50 €</strong></td>
      </tr>
      <tr>
        <td><strong>200,00 €</strong></td>
        <td>3,000 €</td>
        <td>0,25 €</td>
        <td><strong>3,25 €</strong> (1,63%)</td>
        <td><strong style="color: #059669;">196,75 €</strong></td>
      </tr>
    </tbody>
  </table>

  <div class="success-box no-break">
    <div class="success-title">
      💰 ¿Cuándo y Cómo se Recibe el Dinero en el Banco?
    </div>
    <div class="success-body">
      <strong>1. Ingreso inmediato en balance:</strong> Cada vez que un comprador pulsa "Pagar", el dinero neto (descontada la comisión de Stripe) se anota inmediatamente en la cuenta de Stripe de la empresa.<br>
      <strong>2. Transferencia automática a la cuenta corriente (Payout):</strong> Stripe transfiere automáticamente los fondos acumulados a la cuenta bancaria española vinculada (habitualmente en ciclos programados de cada 2 a 7 días hábiles o de forma semanal acumulada, según la preferencia elegida).<br>
      <strong>3. Sin comisiones de retirada:</strong> Stripe no cobra ninguna tarifa añadida por transferir el dinero acumulado a tu cuenta bancaria.
    </div>
  </div>

  <div class="footer-runner no-break">
    <span>PURO RESET · Tienda en línea · Loeches, Madrid (28890)</span>
    <span>Guía Operativa y Condiciones Económicas · Página 3</span>
  </div>

  <!-- ==================== PÁGINA 4: SENDCLOUD Y RESEND ==================== -->
  <div class="page-break"></div>

  <div class="header-runner">
    <span>PURO RESET · GUÍA OPERATIVA Y CONDICIONES ECONÓMICAS</span>
    <span class="brand-badge">SECCIÓN 03 / LOGÍSTICA SENDCLOUD Y COMUNICACIONES</span>
  </div>

  <h2 class="section-title">
    <span><span class="section-num">03.</span> SendCloud: Logística, Portes y Amortización</span>
    <span class="badge-primary badge-orange">Gestión de Envíos</span>
  </h2>

  <h3 class="sub-title">3.1. ¿Qué es SendCloud y Cómo Gestiona los Envíos?</h3>
  <p>
    <strong>SendCloud</strong> es la plataforma tecnológica que conecta la tienda web con las empresas de mensajería oficiales (como Correos, SEUR, InPost o GLS). En lugar de tener que contratar a cada empresa por separado, rellenar formularios manuales o llevar paquetes a la oficina postal anotando direcciones a mano, SendCloud lo unifica todo en una sola conexión digital.
  </p>

  <ul style="padding-left: 14px; margin-bottom: 7px; font-size: 7.7pt; color: #374151;">
    <li style="margin-bottom: 2px;"><strong>Coste promedio de transporte:</strong> El coste por paquete estándar ronda aproximadamente los <strong>~3,50 € por bulto</strong> (el importe exacto puede variar ligeramente dependiendo del peso real del paquete, dimensiones y transportista elegido).</li>
    <li style="margin-bottom: 2px;"><strong>Plan de inicio (Plan Gratuito):</strong> La tienda comienza con el <strong>plan gratuito de SendCloud</strong>, que cubre hasta <strong>50 envíos mensuales sin cuota de suscripción fija</strong>. Conforme el negocio crezca y se superen esos volúmenes de etiquetas al mes, la cuenta se podrá ampliar a planes profesionales superiores adaptados al ritmo de ventas.</li>
  </ul>

  <div class="disclaimer-box no-break">
    <div class="disclaimer-title">
      📦 ¿Cuándo y Cómo se Paga SendCloud? (Mecanismo y Facturación)
    </div>
    <div class="disclaimer-body">
      <strong>¿Cómo se abona?:</strong> SendCloud cobra el coste de cada etiqueta que tú imprimes a través del método de pago vinculado a su panel (mediante domiciliación bancaria SEPA o cargo automático en tarjeta de empresa).<br>
      <strong>¿Cuándo se factura?:</strong> SendCloud emite facturas periódicas consolidadas (habitualmente semanales o quincenales, o mediante recarga de saldo de etiquetas según la configuración que elijas).<br>
      <strong>¿Cómo se amortiza?:</strong> <strong style="color: #92400e;">El coste del envío está 100% amortizado por el cliente antes de que tú imprimas la etiqueta</strong>. Cuando el comprador realiza el pedido en la tienda web, el importe del envío se cobra junto con los productos en la pasarela Stripe. La empresa ya dispone de ese dinero recaudado por adelantado, por lo que el pago a SendCloud es una simple liquidación de un importe que el cliente ya te ha pagado íntegramente.
    </div>
  </div>

  <h3 class="sub-title">3.2. La Operativa en 1 Clic con el Botón "Etiqueta PDF"</h3>
  <p>
    La integración desarrollada en la plataforma está diseñada para que la administradora no tenga que configurar parámetros técnicos ni comunicarse manualmente con las empresas de transporte:
  </p>

  <div class="card-grid no-break">
    <div class="card">
      <div class="card-title">
        <span>1. Generación Instantánea</span>
        <span class="badge-primary">1 Clic</span>
      </div>
      <div class="card-desc">
        En la fila de cada pedido en el panel de control, hay un botón directo llamado <strong>"Etiqueta PDF"</strong>. Al pulsarlo, el sistema conecta con SendCloud y descarga el documento oficial de expedición con código de barras en cuestión de segundos.
      </div>
    </div>

    <div class="card">
      <div class="card-title">
        <span>2. Flexibilidad de Impresión</span>
        <span class="badge-primary">Universal</span>
      </div>
      <div class="card-desc">
        La etiqueta PDF puede imprimirse en cualquier impresora doméstica estándar (en folio DIN A4 doblado o en papel adhesivo), en una impresora térmica de etiquetas de paquetería o guardarse para enviar por correo.
      </div>
    </div>
  </div>

  <h2 class="section-title">
    <span><span class="section-num">04.</span> Resend: Notificaciones y Emails Automatizados</span>
    <span class="badge-primary badge-success">Servicio en Segundo Plano</span>
  </h2>

  <p>
    <strong>Resend</strong> es el motor tecnológico que se encarga del envío de correos electrónicos transaccionales con máxima entregabilidad (evitando que los correos acaben en la bandeja de spam). Funciona completamente en segundo plano:
  </p>

  <table class="legal-table no-break">
    <thead>
      <tr>
        <th style="width: 25%;">Destinatario</th>
        <th style="width: 28%;">Momento del Envío</th>
        <th style="width: 47%;">Contenido Informativo del Correo</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td><strong>Administradora de la Tienda</strong></td>
        <td>Instantáneo (al confirmarse la compra)</td>
        <td><strong>Alerta de nuevo pedido:</strong> Notificación con número de pedido, artículos comprados, importe total cobrado y datos de entrega del cliente.</td>
      </tr>
      <tr>
        <td><strong>Cliente Comprador</strong></td>
        <td>Instantáneo (tras el pago)</td>
        <td><strong>Confirmación de compra:</strong> Recibo detallado, desglose de IVA, dirección de envío y resumen de productos adquiridos.</td>
      </tr>
      <tr>
        <td><strong>Cliente Comprador</strong></td>
        <td>Al emitir la etiqueta PDF</td>
        <td><strong>Aviso de envío en camino:</strong> Notificación automática informando de que su paquete está preparado, incluyendo el número de seguimiento (tracking).</td>
      </tr>
    </tbody>
  </table>

  <div class="footer-runner no-break">
    <span>PURO RESET · Tienda en línea · Loeches, Madrid (28890)</span>
    <span>Guía Operativa y Condiciones Económicas · Página 4</span>
  </div>

  <!-- ==================== PÁGINA 5: MANUAL DIARIO Y CIERRE ==================== -->
  <div class="page-break"></div>

  <div class="header-runner">
    <span>PURO RESET · GUÍA OPERATIVA Y CONDICIONES ECONÓMICAS</span>
    <span class="brand-badge">SECCIÓN 04 / MANUAL DIARIO Y RESUMEN</span>
  </div>

  <h2 class="section-title">
    <span><span class="section-num">05.</span> Manual Operativo Diario en 5 Pasos</span>
    <span class="badge-primary badge-orange">Guía Rápida</span>
  </h2>

  <p>
    Toda la complejidad técnica está delegada en las plataformas integradas. Para la gestión habitual de la tienda, la administradora solo necesita seguir este sencillo ciclo de 5 pasos por cada venta:
  </p>

  <div class="no-break" style="margin-top: 6px;">
    <div class="step-item">
      <div class="step-badge">1</div>
      <div class="step-content">
        <div class="step-title">Recepción de la Notificación de Venta</div>
        <div class="step-desc">
          Entra una compra en la web y recibes un correo electrónico inmediato avisándote del nuevo pedido. Ya sabes qué producto preparar y a quién va dirigido.
        </div>
      </div>
    </div>

    <div class="step-item">
      <div class="step-badge">2</div>
      <div class="step-content">
        <div class="step-title">Acceso al Panel de Administración</div>
        <div class="step-desc">
          Entras con tu usuario y contraseña a la zona privada de administración de Puro Reset y te diriges a la sección de pedidos.
        </div>
      </div>
    </div>

    <div class="step-item">
      <div class="step-badge accent">3</div>
      <div class="step-content">
        <div class="step-title">Generación de la Etiqueta con 1 Clic ("Etiqueta PDF")</div>
        <div class="step-desc">
          En la fila del pedido, haces clic en el botón <strong>"Etiqueta PDF"</strong>. El sistema genera de forma automática la etiqueta oficial de transporte de SendCloud.
        </div>
      </div>
    </div>

    <div class="step-item">
      <div class="step-badge">4</div>
      <div class="step-content">
        <div class="step-title">Empaquetado y Entrega al Transportista</div>
        <div class="step-desc">
          Imprimes la etiqueta en tu impresora, introduces el producto en la bolsa o paquete de envío, pegas la etiqueta por fuera y se entrega al transportista o punto de recogida acordado.
        </div>
      </div>
    </div>

    <div class="step-item">
      <div class="step-badge">5</div>
      <div class="step-content">
        <div class="step-title">Sincronización Automática del Pedido</div>
        <div class="step-desc">
          Al generarse la etiqueta, el estado del pedido se actualiza automáticamente a <strong>"Enviado"</strong> en la web y el cliente recibe su código de seguimiento. El ciclo queda cerrado con éxito.
        </div>
      </div>
    </div>
  </div>

  <h2 class="section-title">
    <span><span class="section-num">06.</span> Cuadro Sinóptico de Costes y Plazos</span>
    <span class="badge-primary">Transparencia Total</span>
  </h2>

  <table class="legal-table no-break">
    <thead>
      <tr>
        <th style="width: 20%;">Concepto</th>
        <th style="width: 20%;">Proveedor</th>
        <th style="width: 25%;">Tarifa / Coste</th>
        <th style="width: 20%;">Momento de Liquidación</th>
        <th style="width: 15%;">Financiación</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td><strong>Pasarela de Cobro</strong></td>
        <td>Stripe Payments</td>
        <td>1,50% + 0,25 € (tarjeta UE)</td>
        <td>Descuento instantáneo por venta</td>
        <td><span class="badge-primary badge-success">Automática</span></td>
      </tr>
      <tr>
        <td><strong>Coste de Transporte</strong></td>
        <td>SendCloud</td>
        <td>~3,50 € / paquete (aprox.)</td>
        <td>Facturación periódica de etiquetas</td>
        <td><span class="badge-primary badge-success">Pagado por cliente</span></td>
      </tr>
      <tr>
        <td><strong>Plan de Envíos</strong></td>
        <td>SendCloud</td>
        <td>0,00 € / mes (hasta 50 envíos)</td>
        <td>Plan Gratuito inicial activo</td>
        <td><span class="badge-primary badge-success">Sin cuota fija</span></td>
      </tr>
      <tr>
        <td><strong>Emails Transaccionales</strong></td>
        <td>Resend API</td>
        <td>Incluido en infraestructura</td>
        <td>Mensajería continua en tiempo real</td>
        <td><span class="badge-primary badge-success">Sin coste directo</span></td>
      </tr>
    </tbody>
  </table>

  <div class="no-break" style="margin-top: 10px;">
    <h3 class="sub-title" style="border-bottom: 1.5px solid #0A1128; padding-bottom: 2px;">Diligencia de Entrega y Recepción del Dossier</h3>
    <p style="font-size: 7.1pt; color: #64748b; margin-top: 3px;">
      El presente dossier tiene carácter formativo y explicativo. Acredita la entrega de las pautas técnicas y económicas del ecosistema digital de Puro Reset para su correcta explotación comercial.
    </p>

    <div class="sign-grid">
      <div class="sign-box">
        <span class="sign-title">Por el Equipo de Desarrollo & Consultoría:</span>
        <div class="sign-line"></div>
        <div>
          <span class="sign-name"><strong>Fecha:</strong> Octubre de 2026</span><br>
          <span class="sign-name">Arquitectura E-Commerce & Consultoría Digital</span>
        </div>
      </div>

      <div class="sign-box">
        <span class="sign-title">Por la Dirección / Administración de Puro Reset:</span>
        <div class="sign-line"></div>
        <div>
          <span class="sign-name"><strong>Fecha:</strong> ____ / ____ / 2026</span><br>
          <span class="sign-name">Recepción de Dossier y Pautas Operativas</span>
        </div>
      </div>
    </div>
  </div>

  <div class="footer-runner no-break">
    <span>PURO RESET · Tienda en línea · Loeches, Madrid (28890)</span>
    <span>Guía Operativa y Condiciones Económicas · Página 5</span>
  </div>

</body>
</html>
`;

fs.writeFileSync(htmlSourcePath, htmlContent, 'utf8');
console.log(`[Dossier Generator] Archivo HTML guardado en: ${htmlSourcePath}`);

console.log('[Dossier Generator] Compilando PDF con Microsoft Edge...');
execFileSync(edgePath, [
  '--headless',
  '--disable-gpu',
  '--run-all-compositor-stages-before-draw',
  '--print-to-pdf-no-header',
  `--print-to-pdf=${outputPdfPath}`,
  htmlSourcePath
]);

if (fs.existsSync(outputPdfPath)) {
  const stats = fs.statSync(outputPdfPath);
  console.log(`[Dossier Generator] ¡Éxito! PDF compilado en la raíz:`);
  console.log(`  -> Nombre: Guia_Operativa_Economica.pdf`);
  console.log(`  -> Ubicación: ${outputPdfPath}`);
  console.log(`  -> Tamaño: ${(stats.size / 1024).toFixed(1)} KB`);

  // Copia a public para que también esté accesible desde el servidor web / assets
  fs.copyFileSync(outputPdfPath, publicPdfPath);
  console.log(`[Dossier Generator] Copia sincronizada en public/: ${publicPdfPath}`);
} else {
  throw new Error('El archivo PDF no se encontró tras la ejecución.');
}
