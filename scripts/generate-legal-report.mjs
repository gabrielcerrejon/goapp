import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';

const edgePath = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const rootDir = process.cwd();
const htmlSourcePath = path.join(rootDir, 'scripts', 'Informe_Legal.html');
const outputPdfPath = path.join(rootDir, 'Informe_Legal.pdf');
const logoSvgPath = path.join(rootDir, 'scripts', 'logo-clean.svg');

const logoSvg = fs.readFileSync(logoSvgPath, 'utf8');

const htmlContent = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <title>Informe Técnico de Funcionalidades Implementadas y Aspectos Pendientes de Validación Legal · Puro Reset</title>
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
      line-height: 1.5;
      font-size: 8.5pt;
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
      margin-bottom: 14px;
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
      margin-top: 18px;
      padding-top: 8px;
      border-top: 1px solid #e5e7eb;
      display: flex;
      justify-content: space-between;
      font-size: 6.8pt;
      color: #9ca3af;
      font-family: 'Inter', sans-serif;
    }

    /* PORTADA */
    .cover-page {
      background: #0A1128;
      color: #ffffff;
      height: 265mm;
      padding: 32px 30px;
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
      margin-bottom: 18px;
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
      font-size: 9.5pt;
      color: #cbd5e1;
      line-height: 1.5;
      max-width: 95%;
      font-weight: 400;
    }

    .cover-meta-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 10px;
      margin: 20px 0;
      background: rgba(255, 255, 255, 0.04);
      padding: 14px;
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
      background: #2563eb;
      color: #ffffff;
      padding: 3px 8px;
      border-radius: 4px;
      font-weight: 700;
      font-size: 7pt;
      letter-spacing: 0.04em;
    }

    .disclaimer-box {
      background: #fffbeb;
      border: 1px solid #f59e0b;
      border-left: 5px solid #d97706;
      padding: 11px 13px;
      border-radius: 5px;
      margin: 10px 0 14px 0;
    }

    .disclaimer-title {
      font-size: 8.5pt;
      font-weight: 700;
      color: #92400e;
      margin-bottom: 4px;
      display: flex;
      align-items: center;
      gap: 5px;
      text-transform: uppercase;
      letter-spacing: 0.02em;
    }

    .disclaimer-body {
      font-size: 7.8pt;
      color: #78350f;
      line-height: 1.45;
    }

    .section-title {
      font-size: 12.5pt;
      color: #0A1128;
      margin-top: 14px;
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
      font-size: 9.5pt;
      color: #0A1128;
      margin: 10px 0 4px 0;
      font-weight: 700;
    }

    .badge-primary {
      display: inline-block;
      font-family: 'JetBrains Mono', monospace;
      font-size: 6.8pt;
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

    .card-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 8px;
      margin: 8px 0 12px 0;
    }

    .card {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 5px;
      padding: 9px 11px;
    }

    .card-title {
      font-size: 8.2pt;
      font-weight: 700;
      color: #0A1128;
      margin-bottom: 3px;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }

    .card-desc {
      font-size: 7.5pt;
      color: #475569;
      line-height: 1.4;
    }

    table.legal-table {
      width: 100%;
      border-collapse: collapse;
      margin: 8px 0 12px 0;
      font-size: 7.6pt;
    }

    table.legal-table th {
      background: #0A1128;
      color: #ffffff;
      text-align: left;
      padding: 6px 8px;
      font-family: 'Space Grotesk', sans-serif;
      font-size: 7.2pt;
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }

    table.legal-table td {
      padding: 6px 8px;
      border-bottom: 1px solid #e5e7eb;
      color: #374151;
      vertical-align: top;
      line-height: 1.35;
    }

    table.legal-table tr:nth-child(even) td {
      background-color: #f9fafb;
    }

    .action-item {
      display: flex;
      align-items: flex-start;
      gap: 8px;
      padding: 8px 10px;
      background: #ffffff;
      border: 1px solid #e5e7eb;
      border-radius: 5px;
      margin-bottom: 6px;
    }

    .action-checkbox {
      width: 13px;
      height: 13px;
      border: 1.5px solid #0A1128;
      border-radius: 3px;
      margin-top: 2px;
      flex-shrink: 0;
    }

    .action-content {
      flex: 1;
    }

    .action-title {
      font-size: 8pt;
      font-weight: 700;
      color: #0A1128;
      margin-bottom: 2px;
    }

    .action-desc {
      font-size: 7.4pt;
      color: #4b5563;
      line-height: 1.35;
    }

    .action-ref {
      display: inline-block;
      font-family: 'JetBrains Mono', monospace;
      font-size: 6.5pt;
      color: #d97706;
      background: #fef3c7;
      padding: 1px 4px;
      border-radius: 3px;
      margin-top: 2px;
    }

    .toc-box {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 6px;
      padding: 12px 14px;
      margin: 12px 0 16px 0;
    }

    .toc-title {
      font-size: 8.5pt;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: #0A1128;
      margin-bottom: 6px;
    }

    .toc-list {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 5px 15px;
      font-size: 7.6pt;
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
      gap: 16px;
      margin-top: 14px;
      padding-top: 10px;
      border-top: 1px solid #e2e8f0;
    }

    .sign-box {
      border: 1px dashed #cbd5e1;
      padding: 10px 12px;
      border-radius: 5px;
      background: #fafafa;
      min-height: 80px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }

    .sign-title {
      font-size: 7pt;
      font-weight: 700;
      text-transform: uppercase;
      color: #64748b;
      letter-spacing: 0.04em;
    }

    .sign-line {
      margin-top: 28px;
      border-bottom: 1px solid #94a3b8;
    }

    .sign-name {
      font-size: 7pt;
      color: #475569;
      margin-top: 3px;
    }
  </style>
</head>
<body>

  <!-- ==================== PÁGINA 1: PORTADA ==================== -->
  <div class="cover-page">
    <div class="cover-accent-bar"></div>

    <div class="cover-header">
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px;">
        <div style="width: 220px; height: 72px;">
          ${logoSvg}
        </div>
        <span class="cover-status-badge">ENTREGA TÉCNICA · REVISIÓN PENDIENTE</span>
      </div>

      <div class="cover-tagline">INFORME TÉCNICO DE ARQUITECTURA Y CUMPLIMIENTO DIGITAL</div>
      <h1 class="cover-title">INFORME TÉCNICO DE <span>FUNCIONALIDADES IMPLEMENTADAS</span> Y ASPECTOS PENDIENTES DE VALIDACIÓN</h1>
      <p class="cover-subtitle">
        Memoria técnica de las adaptaciones de software, flujos de contratación, avisos informativos y plantillas preparadas para la tienda en línea <strong>Puro Reset</strong>, con desglose de comprobaciones pendientes ante asesoría jurídica y gestoría fiscal.
      </p>
    </div>

    <div>
      <div class="cover-meta-grid">
        <div class="meta-item">
          <span class="meta-label">Plataforma Digital</span>
          <span class="meta-val">Puro Reset · Tienda en línea Next.js</span>
        </div>
        <div class="meta-item">
          <span class="meta-label">Marco Normativo de Trabajo</span>
          <span class="meta-val">España y Derecho de la UE</span>
        </div>
        <div class="meta-item">
          <span class="meta-label">Lugar de Operaciones Indicado</span>
          <span class="meta-val">Loeches, Madrid (28890)</span>
        </div>
        <div class="meta-item">
          <span class="meta-label">Domicilio Social / Fiscal</span>
          <span class="meta-val">[Pendiente de carga en panel de admin]</span>
        </div>
      </div>

      <div class="cover-footer">
        <div>
          <p style="color: #cbd5e1; font-weight: 600; font-size: 7.5pt; margin-bottom: 1px;">Desarrollo e Ingeniería de Software</p>
          <p style="color: #64748b; font-size: 6.8pt; margin-bottom: 0;">Destinatario: Titular de la plataforma Puro Reset</p>
        </div>
        <div style="text-align: right;">
          <p style="color: #cbd5e1; font-weight: 600; font-size: 7.5pt; margin-bottom: 1px;">Fechas del Documento</p>
          <p style="color: #64748b; font-size: 6.8pt; margin-bottom: 0;">Elaboración: 20/10/2026 · Entrega: 20/10/2026</p>
        </div>
      </div>
    </div>
  </div>

  <!-- ==================== PÁGINA 2: ÍNDICE, ALCANCE Y LIMITACIONES ==================== -->
  <div class="page-break"></div>

  <div class="header-runner">
    <span>PURO RESET · INFORME TÉCNICO Y ASPECTOS PENDIENTES</span>
    <span class="brand-badge">SECCIÓN 01 / ALCANCE Y LIMITACIONES</span>
  </div>

  <div class="disclaimer-box no-break">
    <div class="disclaimer-title">
      ⚠️ ADVERTENCIA SOBRE LA NATURALEZA DE ESTE INFORME
    </div>
    <div class="disclaimer-body">
      <p style="margin-bottom: 4px; font-weight: 600; color: #92400e;">
        ESTE DOCUMENTO ES UN INFORME DE DESARROLLO DE SOFTWARE Y NO CONSTITUYE DICTAMEN, CERTIFICACIÓN JURÍDICA NI ASESORAMIENTO LEGAL VINCULANTE.
      </p>
      <p style="margin-bottom: 4px;">
        1. <strong>Naturaleza de los trabajos:</strong> La labor técnica ejecutada se limita a implementar funcionalidades interactivas (selectores de cookies, desmarcado de casillas, endpoints de borrado de cuenta, botones en pedidos y plantillas de texto parametrizadas). La existencia de estas herramientas técnicas en el código <em>no equivale a una certificación de conformidad jurídica</em> de la empresa.
      </p>
      <p style="margin-bottom: 4px;">
        2. <strong>Exclusión de responsabilidad:</strong> Los redactores de este informe y desarrolladores de la web no asumen responsabilidad civil, mercantil, laboral, fiscal ni administrativa si los borradores suministrados, las bases jurídicas propuestas o los términos comerciales no concuerdan exactamente con la operativa material, la forma societaria o las obligaciones fiscales concretas del titular.
      </p>
      <p style="margin-bottom: 0;">
        3. <strong>Deber de validación profesional preceptivo:</strong> Para publicar cláusulas legales definitivas y operar en el mercado, el titular debe someter la totalidad de los textos y flujos a la <strong>revisión y visto bueno vinculante de un abogado colegiado en España y de su gestoría contable-fiscal</strong>.
      </p>
    </div>
  </div>

  <div class="toc-box no-break">
    <div class="toc-title">Índice de Contenidos del Informe</div>
    <ul class="toc-list">
      <li><span>01. Alcance técnico y advertencias generales</span> <span>Pág. 2</span></li>
      <li><span>02. Funcionalidades de tienda y gestión dinámica</span> <span>Pág. 2</span></li>
      <li><span>03. Documentos e información legal preparada</span> <span>Pág. 3</span></li>
      <li><span>04. Flujo de compraventa y checkout</span> <span>Pág. 3</span></li>
      <li><span>05. Función de desistimiento y devoluciones</span> <span>Pág. 4</span></li>
      <li><span>06. Transparencia de IA y reducción de precios</span> <span>Pág. 4</span></li>
      <li><span>07. Aspectos a verificar obligatoriamente con gestoría/abogado</span> <span>Pág. 5</span></li>
      <li><span>08. Anexo técnico de pruebas y acta de entrega</span> <span>Pág. 6</span></li>
    </ul>
  </div>

  <h2 class="section-title">
    <span><span class="section-num">01.</span> Funcionalidades Técnicas Implementadas y Gestión de Datos</span>
    <span class="badge-primary">Alcance y Límites</span>
  </h2>

  <h3 class="sub-title">1.1. Modificaciones en el Pie de Página (Footer) y Requisitos del Art. 10 LSSI-CE</h3>
  <p>
    <strong>Qué se ha implementado en código:</strong> Se han suprimido del pie de página público todas las cadenas correspondientes a DNI/NIF (incluyendo versiones previas que mostraban caracteres ofuscados como <code>xxx</code>). En su lugar, el footer muestra la población y código postal indicada por el cliente (<strong>"Loeches, Madrid, 28890"</strong>), junto a un enlace de correo y un campo dinámico de teléfono (<code>+34 910 000 000</code> como marcador de posición provisional).
  </p>
  <p>
    <strong>Alcance y limitaciones legales:</strong> El artículo 10 de la Ley 34/2002 (LSSI-CE) exige que los prestadores de servicios ofrezcan a los destinatarios y a los órganos competentes un acceso permanente, fácil, directo y gratuito a su nombre o denominación social, domicilio de establecimiento, dirección de correo electrónico y NIF. La mención exclusiva de "Loeches, Madrid, 28890" en el footer <em>no satisface por sí sola este deber legal</em>; por ello, la identificación fiscal íntegra debe figurar en el Aviso Legal enlazado permanentemente desde dicho pie de página.
  </p>

  <h3 class="sub-title">1.2. Panel de Administración de Parámetros de Tienda (<code>/admin/settings</code>)</h3>
  <p>
    <strong>Funcionamiento real del sistema:</strong> Los campos de Razón Social (<code>legalName</code>), NIF (<code>legalNif</code>), Domicilio (<code>fullAddress</code>), Teléfono (<code>contactPhone</code>), Email (<code>legalEmail</code>), Dirección de devoluciones (<code>returnAddress</code>), Umbral de envío gratuito (<code>freeShippingThreshold</code>) y Política de costes (<code>returnCostPolicy</code>) se gestionan en base de datos Firestore (<code>settings/store_config</code>).
  </p>
  <p>
    <strong>Límites y tiempos de propagación:</strong> Al guardar cambios en el panel, el servidor invoca <code>revalidateTag('store_config')</code> y <code>revalidatePath('/', 'layout')</code>. En páginas estáticas renderizadas por servidor (ISR), la actualización se sirve en la siguiente petición tras la revalidación. Los correos salientes leen directamente la base de datos en tiempo de envío. Si un campo no ha sido rellenado en el panel, el sistema recurre a los marcadores de posición neutros ("Por establecer") definidos en <code>config/store.config.js</code>.
  </p>

  <!-- ==================== PÁGINA 3: TEXTOS PREPARADOS Y CHECKOUT ==================== -->
  <div class="page-break"></div>

  <div class="header-runner">
    <span>PURO RESET · INFORME TÉCNICO Y ASPECTOS PENDIENTES</span>
    <span class="brand-badge">SECCIÓN 02 / DOCUMENTOS Y CHECKOUT</span>
  </div>

  <h2 class="section-title">
    <span><span class="section-num">02.</span> Documentos e Información Legal Preparada</span>
    <span class="badge-primary">Borradores en Tienda</span>
  </h2>

  <p>
    No todos los textos desplegados son exigidos por la legislación como documentos aislados o independientes. Determinadas informaciones son mandatorias por ley, otras dependen del modelo operativo y otras responden a pautas técnicas de buena práctica:
  </p>

  <table class="legal-table no-break">
    <thead>
      <tr>
        <th style="width: 28%;">Documento / URL</th>
        <th style="width: 22%;">Naturaleza</th>
        <th style="width: 25%;">Base Normativa</th>
        <th style="width: 25%;">Estado y Dependencia</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td><strong>Aviso Legal</strong><br><span style="font-size: 6.8pt; color: #6b7280;"><code>/aviso-legal</code> (v1.0 - 20/10/2026)</span></td>
        <td><span class="badge-primary badge-alert">Obligación Legal</span></td>
        <td>Art. 10 LSSI-CE (Ley 34/2002)</td>
        <td>Requiere introducir NIF y domicilio completo en el panel para ser plenamente operativo.</td>
      </tr>
      <tr>
        <td><strong>Política de Privacidad</strong><br><span style="font-size: 6.8pt; color: #6b7280;"><code>/privacy</code> (v1.0 - 20/10/2026)</span></td>
        <td><span class="badge-primary badge-alert">Obligación Legal</span></td>
        <td>Arts. 12, 13 y 14 RGPD (UE 2016/679); LOPDGDD 3/2018</td>
        <td>Informativa por capas. Debe validarse si existen tratamientos no declarados.</td>
      </tr>
      <tr>
        <td><strong>Política de Cookies</strong><br><span style="font-size: 6.8pt; color: #6b7280;"><code>/cookies</code> (v1.0 - 20/10/2026)</span></td>
        <td><span class="badge-primary badge-alert">Obligación Legal</span></td>
        <td>Art. 22.2 LSSI-CE; Guía Cookies AEPD</td>
        <td>Auditada: solo cookies técnicas de sesión y cesta. Sin rastreadores analíticos activos.</td>
      </tr>
      <tr>
        <td><strong>Condiciones Generales de Venta</strong><br><span style="font-size: 6.8pt; color: #6b7280;"><code>/terms</code> (v1.0 - 20/10/2026)</span></td>
        <td><span class="badge-primary badge-alert">Obligación Legal</span></td>
        <td>TRLGDCU (RDL 1/2007, Arts. 80 y 97)</td>
        <td>Regula contrato a distancia, precios, plazos y garantía legal de conformidad.</td>
      </tr>
      <tr>
        <td><strong>Desistimiento y Devoluciones</strong><br><span style="font-size: 6.8pt; color: #6b7280;"><code>/returns</code> (v1.0 - 20/10/2026)</span></td>
        <td><span class="badge-primary badge-alert">Obligación Legal</span></td>
        <td>Arts. 102 a 108 TRLGDCU</td>
        <td>Informa plazo de 14 días y costes directos. Incluye formulario modelo copiable.</td>
      </tr>
      <tr>
        <td><strong>Cancelación de Pedidos</strong><br><span style="font-size: 6.8pt; color: #6b7280;"><code>/cancellations</code> (v1.0 - 20/10/2026)</span></td>
        <td><span class="badge-primary badge-amber">Operativa / Comercial</span></td>
        <td>Regulación contractual privada</td>
        <td>Regula la anulación voluntaria antes de que el paquete salga de almacén.</td>
      </tr>
      <tr>
        <td><strong>Política de Envíos y Logística</strong><br><span style="font-size: 6.8pt; color: #6b7280;"><code>/shipping</code> (v1.0 - 20/10/2026)</span></td>
        <td><span class="badge-primary badge-amber">Operativa / Comercial</span></td>
        <td>Art. 66 ter TRLGDCU (Riesgo transporte)</td>
        <td>Informa transportistas (InPost/Correos), plazos estimados y umbral de 95 €.</td>
      </tr>
      <tr>
        <td><strong>Atención y Reclamaciones</strong><br><span style="font-size: 6.8pt; color: #6b7280;"><code>/claims</code> (v1.0 - 20/10/2026)</span></td>
        <td><span class="badge-primary badge-success">Buena Práctica</span></td>
        <td>Art. 21 TRLGDCU; normativa autonómica</td>
        <td>Canal de incidencias y hojas oficiales. Suprimido enlace a la ODR europea clausurada.</td>
      </tr>
    </tbody>
  </table>

  <h2 class="section-title">
    <span><span class="section-num">03.</span> Mecánica del Checkout y Separación de Bases Jurídicas</span>
    <span class="badge-primary">Contratación</span>
  </h2>

  <h3 class="sub-title">3.1. Separación de la Aceptación Contractual y la Información de Privacidad</h3>
  <p>
    <strong>Ajuste realizado:</strong> La aceptación de la política de privacidad no debe exigirse como condición de compra sin base legítima. En el checkout de Puro Reset se ha separado la mecánica:
  </p>
  <ul style="padding-left: 15px; margin-bottom: 8px; font-size: 7.8pt; color: #374151;">
    <li style="margin-bottom: 3px;"><strong>Casilla de aceptación contractual (no premarcada):</strong> El usuario debe marcar expresamente: <em>"He leído y acepto expresamente las Condiciones Generales de Venta y la Información sobre el Derecho de Desistimiento y Devoluciones"</em>. Su base jurídica es el consentimiento contractual conforme a los artículos 97 y 98 del TRLGDCU.</li>
    <li style="margin-bottom: 3px;"><strong>Información sobre protección de datos (sin casilla forzada):</strong> Justo bajo la casilla, se facilita un bloque informativo claro (Art. 13 RGPD) explicando que sus datos identificativos y postales serán tratados sobre la base legal de la <strong>ejecución del contrato de compraventa (Art. 6.1.b RGPD)</strong> para gestionar el pedido y envío, con enlace a la Política de Privacidad para el ejercicio de derechos.</li>
    <li style="margin-bottom: 3px;"><strong>Leyenda del botón de pago:</strong> El botón contiene la leyenda <em>"Pagar ahora · [importe total]"</em> para cumplir la exigencia de advertencia explícita sobre la obligación de pago (Art. 98.2 TRLGDCU). No obstante, esta leyenda no convalida por sí sola omisiones en la información precontractual obligatoria.</li>
  </ul>

  <h3 class="sub-title">3.2. Configuración Fiscal y Cálculo del IVA</h3>
  <p>
    El resumen económico desglosa a título informativo el <strong>IVA (21%)</strong> calculado como parte integrante del precio total de venta (<code>Total - (Total / 1.21)</code>). Esta regla responde a la configuración actual para entregas a consumidores en la península ibérica bajo el régimen general. Si el titular estuviera sometido al <em>régimen especial del recargo de equivalencia</em> o realizara ventas a otros países que deban acogerse a la ventanilla única (OSS) con tipos impositivos de destino, la gestoría fiscal deberá definir las adaptaciones de facturación pertinentes.
  </p>

  <!-- ==================== PÁGINA 4: DESISTIMIENTO, IA Y PRECIOS ==================== -->
  <div class="page-break"></div>

  <div class="header-runner">
    <span>PURO RESET · INFORME TÉCNICO Y ASPECTOS PENDIENTES</span>
    <span class="brand-badge">SECCIÓN 03 / OPERATIVA Y CONSUMO</span>
  </div>

  <h2 class="section-title">
    <span><span class="section-num">04.</span> Derecho de Desistimiento y Devoluciones Comerciales</span>
    <span class="badge-primary">TRLGDCU</span>
  </h2>

  <h3 class="sub-title">4.1. Distinción entre Desistimiento Legal y Devolución Comercial</h3>
  <p>
    Es fundamental no equiparar el ejercicio del derecho legal de desistimiento con las devoluciones comerciales ordinarias:
  </p>
  <ul style="padding-left: 15px; margin-bottom: 8px; font-size: 7.8pt; color: #374151;">
    <li style="margin-bottom: 3px;"><strong>Desistimiento Legal (Arts. 102 a 108 TRLGDCU):</strong> Plazo de <strong>14 días naturales</strong> desde la recepción física del bien. No requiere alegar motivo ni soportar penalizaciones. El consumidor asume únicamente los costes directos de devolución si el comerciante le informó formalmente de ello antes de la compra (Art. 108.1 TRLGDCU).</li>
    <li style="margin-bottom: 3px;"><strong>Garantía Legal de Conformidad (Arts. 114 a 124 TRLGDCU):</strong> Aplica a faltas de conformidad del producto (defectos de fábrica, taras, no adecuación a la descripción) durante un plazo legal de <strong>3 años</strong> desde la entrega. No es una cobertura incondicional frente a desgaste ordinario, mal uso o daños sobrevenidos.</li>
  </ul>

  <h3 class="sub-title">4.2. Función de Desistimiento en Línea (Ámbito y Estado Normativo)</h3>
  <p>
    La <strong>Directiva (UE) 2023/2673</strong> del Parlamento Europeo y del Consejo, de 22 de noviembre de 2023, introdujo el artículo 11 bis en la Directiva 2011/83/UE, estableciendo que los comerciantes deberán garantizar una función de desistimiento en línea de fácil acceso cuando los contratos se celebren a través de una interfaz digital. Su fecha de aplicación comunitaria fijada es el <strong>19 de junio de 2026</strong>. Como directiva europea, requiere su incorporación al ordenamiento jurídico español para ser exigible internamente. En Puro Reset se ha anticipado técnicamente esta funcionalidad:
  </p>
  <div class="card-grid no-break">
    <div class="card">
      <div class="card-title">1. Botón en Historial de Pedidos</div>
      <div class="card-desc">El usuario dispone en su cuenta del botón <em>«Ejercer Desistimiento Legal (14 días)»</em> en pedidos entregados, abriendo el formulario guiado (<code>WithdrawalModal.jsx</code>).</div>
    </div>
    <div class="card">
      <div class="card-title">2. Acuse de Recibo en Soporte Duradero</div>
      <div class="card-desc">Tras confirmar la solicitud, el endpoint (<code>/api/user/orders/[orderId]/withdrawal</code>) registra la petición y envía un correo con fecha, hora e instrucciones de remisión.</div>
    </div>
  </div>

  <h3 class="sub-title">4.3. Excepción al Desistimiento: Alcance Preciso del Art. 103.c TRLGDCU</h3>
  <p>
    El hecho de que una prenda se fabrique o confeccione "por encargo" tras recibir el pedido <em>no suspende automáticamente el derecho de desistimiento</em> si el artículo responde a un patrón o tallaje estándar del catálogo. El artículo 103.c del TRLGDCU excluye únicamente los <strong>«bienes confeccionados conforme a las especificaciones del consumidor y usuario o claramente personalizados»</strong> (por ejemplo: bordados con nombres propios, modificaciones a medidas corporales exactas facilitadas por el cliente o diseños exclusivos no estandarizados). Los textos de la web han sido restringidos a esta definición exacta.
  </p>

  <h3 class="sub-title">4.4. Procedimiento de Cancelación de Pedidos y Reembolsos</h3>
  <p>
    El cliente puede solicitar la cancelación de un pedido que aún no haya sido expedido. El reembolso a través de Stripe se inicia inmediatamente por vía telemática desde el servidor (<code>/api/user/orders/[orderId]/cancel</code>); no obstante, la acreditación efectiva en la cuenta bancaria o tarjeta del comprador depende de los circuitos de compensación bancaria de la entidad emisora (habitualmente entre 3 y 5 días hábiles).
  </p>

  <h2 class="section-title">
    <span><span class="section-num">05.</span> Asistente Virtual IA y Regla de Reducción de Precios</span>
    <span class="badge-primary">Transparencia</span>
  </h2>

  <h3 class="sub-title">5.1. Asistente con Inteligencia Artificial ("Pant") y Reglamento UE 2024/1689</h3>
  <p>
    <strong>Aviso desplegado:</strong> El chatbot muestra un banner visible conforme al deber de transparencia del artículo 50 del Reglamento Europeo de IA (AI Act UE 2024/1689), informando de su condición de sistema automatizado.
  </p>
  <p>
    <strong>Alcance y verificación técnica:</strong> Se ha revisado el manejador backend (<code>chatbot-module/api/chat-handler.js</code>). El código incluye una función de filtrado previo (<code>sanitizePublicDomText</code>) y recurre a proveedores externos (Google Generative AI / Groq SDK). La aplicación de la tienda no almacena las conversaciones en base de datos local (memoria volátil a nivel de aplicación); no obstante, el titular debe revisar la política de retención de registros de la API de Groq o Google en sus paneles de desarrollador.
  </p>

  <h3 class="sub-title">5.2. Información sobre Precios de Referencia (Art. 20 LOCM / Ley 7/1996)</h3>
  <p>
    En el editor de productos (<code>ProductForm.jsx</code> y <code>VariantForm.jsx</code>), se ha sustituido la etiqueta genérica por un aviso legal: <em>«Aviso informativo sobre reducción de precios (Art. 20 LOCM reformado): si se indica un precio anterior tachado, la normativa exige que corresponda al precio más bajo aplicado durante los últimos 30 días»</em>.
  </p>
  <p>
    <strong>Límites:</strong> Este aviso en el panel es una guía para el operador humano; la aplicación no comprueba de forma automatizada el histórico de precios de cada variante en los 30 días previos. La responsabilidad de fijar un precio de referencia fidedigno recae en la gestión de precios del titular.
  </p>

  <!-- ==================== PÁGINA 5: VERIFICACIONES OBLIGATORIAS ==================== -->
  <div class="page-break"></div>

  <div class="header-runner">
    <span>PURO RESET · INFORME TÉCNICO Y ASPECTOS PENDIENTES</span>
    <span class="brand-badge">SECCIÓN 04 / COMPROBACIONES PENDIENTES</span>
  </div>

  <h2 class="section-title">
    <span><span class="section-num">06.</span> Aspectos a Verificar Obligatoriamente con tu Gestoría y Asesoría Jurídica</span>
    <span class="badge-primary badge-alert">Acción Previa Requerida</span>
  </h2>

  <p>
    Para transformar los borradores técnicos en condiciones jurídicamente vinculantes y seguras, el titular debe encomendar a sus profesionales colegiados las siguientes revisiones:
  </p>

  <div class="action-item no-break">
    <div class="action-checkbox"></div>
    <div class="action-content">
      <div class="action-title">1. Identificación del Titular y Datos Registrales (Art. 10 LSSI-CE)</div>
      <div class="action-desc">
        <strong>A verificar con tu gestor o abogado:</strong> Si operas como autónomo (persona física), basta tu nombre completo, NIF y domicilio fiscal. Si operas mediante sociedad de capital (S.L.), es obligatorio incluir los datos de inscripción registral (Tomo, Libro, Folio, Sección y Hoja del Registro Mercantil). Debes introducirlos en <code>/admin/settings</code>.
      </div>
      <span class="action-ref">Art. 10.1 Ley 34/2002 (LSSI-CE)</span>
    </div>
  </div>

  <div class="action-item no-break">
    <div class="action-checkbox"></div>
    <div class="action-content">
      <div class="action-title">2. Régimen de Tributación del IVA y Ventas a Otros Países de la UE</div>
      <div class="action-desc">
        <strong>A verificar con tu asesor fiscal / gestoría:</strong> La web aplica el 21% general. Si eres persona física que revende prendas sin transformar, confirma si estás sujeto obligatoriamente al <em>Régimen Especial del Recargo de Equivalencia</em>. Si vendes a particulares en otros Estados miembros de la UE, revisa si superas el umbral de 10.000 € anuales para acojerte al régimen de ventanilla única (OSS).
      </div>
      <span class="action-ref">Ley 37/1992 del IVA / Directiva (UE) 2017/2455</span>
    </div>
  </div>

  <div class="action-item no-break">
    <div class="action-checkbox"></div>
    <div class="action-content">
      <div class="action-title">3. Contratos de Encargo de Tratamiento de Datos (Art. 28 RGPD)</div>
      <div class="action-desc">
        <strong>A verificar con tu asesor de protección de datos / proveedor:</strong> Debes constatar la existencia de los Acuerdos de Tratamiento de Datos (DPA) con Stripe (pagos), Google Firebase (servidores y base de datos), Resend (correo transaccional) y Sendcloud (etiquetado de envíos), disponibles para su aceptación en los paneles de dichos proveedores.
      </div>
      <span class="action-ref">Art. 28 Reglamento (UE) 2016/679 (RGPD)</span>
    </div>
  </div>

  <div class="action-item no-break">
    <div class="action-checkbox"></div>
    <div class="action-content">
      <div class="action-title">4. Ratificación de la Asunción de Gastos de Devolución</div>
      <div class="action-desc">
        <strong>A decidir por la dirección comercial:</strong> La tienda está configurada bajo la opción de que los costes directos de envío en caso de desistimiento corresponden al comprador (Art. 108.1 TRLGDCU). Si deseas ofrecer devoluciones sin coste para el cliente, debe modificarse en <code>/admin/settings</code>.
      </div>
      <span class="action-ref">Art. 108.1 RDL 1/2007 (TRLGDCU)</span>
    </div>
  </div>

  <div class="action-item no-break">
    <div class="action-checkbox"></div>
    <div class="action-content">
      <div class="action-title">5. Etiquetado Físico Textil y Normativa de Seguridad de Productos (GPSR)</div>
      <div class="action-desc">
        <strong>A verificar con tus fabricantes o importadores textiles:</strong> El Reglamento (UE) 1007/2011 regula las denominaciones y etiquetado de la composición de fibras textiles (debe constar en castellano). Las instrucciones de conservación no emanan de este reglamento general sino de normas UNE o exigencias de etiquetado de seguridad. El Reglamento GPSR (UE) 2023/988 exige además la indicación del responsable establecido en la Unión Europea.
      </div>
      <span class="action-ref">Reglamento (UE) 1007/2011 / Reglamento GPSR (UE) 2023/988</span>
    </div>
  </div>

  <div class="action-item no-break">
    <div class="action-checkbox"></div>
    <div class="action-content">
      <div class="action-title">6. Gestión de Riesgos: Seguro de Responsabilidad Civil de Producto</div>
      <div class="action-desc">
        <strong>Recomendación de gestión comercial (con tu corredor de seguros):</strong> Se aconseja contratar una póliza de responsabilidad civil de producto y de ciberriesgo adaptada al volumen de facturación previsto para la venta electrónica.
      </div>
      <span class="action-ref">Gestión de Riesgo Operativo</span>
    </div>
  </div>

  <!-- ==================== PÁGINA 6: PRUEBAS TÉCNICAS Y ACTA ==================== -->
  <div class="page-break"></div>

  <div class="header-runner">
    <span>PURO RESET · INFORME TÉCNICO Y ASPECTOS PENDIENTES</span>
    <span class="brand-badge">SECCIÓN 05 / EVIDENCIAS TÉCNICAS Y ACTA</span>
  </div>

  <h2 class="section-title">
    <span><span class="section-num">07.</span> Evidencia Técnica de las Pruebas de Software Realizadas</span>
    <span class="badge-primary badge-success">Banco de Pruebas</span>
  </h2>

  <p>
    A continuación se detallan las comprobaciones técnicas automatizadas ejecutadas en el entorno de desarrollo para validar la estabilidad funcional del software. <em>Estas pruebas acreditan el funcionamiento del código, pero no constituyen por sí solas prueba de cumplimiento legal corporativo:</em>
  </p>

  <table class="legal-table no-break">
    <thead>
      <tr>
        <th style="width: 25%;">Prueba / Comando</th>
        <th style="width: 25%;">Entorno y Fecha</th>
        <th style="width: 20%;">Resultado</th>
        <th style="width: 30%;">Alcance Verificado</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td><strong>next build</strong><br><span style="font-size: 6.8pt; color: #6b7280;">Compilación de producción</span></td>
        <td>Next.js 14.2.9 / Node v24<br>20/10/2026 18:14 UTC+2</td>
        <td><span class="badge-primary badge-success">Código 0 · Éxito</span></td>
        <td>147 rutas compiladas. Verificada generación de páginas estáticas e ISR sin errores sintácticos.</td>
      </tr>
      <tr>
        <td><strong>vitest run</strong><br><span style="font-size: 6.8pt; color: #6b7280;">Batería de pruebas unitarias</span></td>
        <td>Vitest v5.0.5<br>20/10/2026 18:38 UTC+2</td>
        <td><span class="badge-primary badge-success">18 archivos / 121 tests pasados</span></td>
        <td>Integridad de órdenes, deduplicación de pedidos, rate limits, webhooks Sendcloud y fondo dinámico.</td>
      </tr>
      <tr>
        <td><strong>Exportación JSON RGPD</strong><br><span style="font-size: 6.8pt; color: #6b7280;">GET /api/user/profile</span></td>
        <td>Entorno local simulado</td>
        <td><span class="badge-primary badge-success">Funcional</span></td>
        <td>Genera archivo JSON con datos de cuenta, pedidos y direcciones del usuario autenticado.</td>
      </tr>
      <tr>
        <td><strong>Desistimiento en línea</strong><br><span style="font-size: 6.8pt; color: #6b7280;">POST /api/user/orders/[id]/withdrawal</span></td>
        <td>Entorno local simulado</td>
        <td><span class="badge-primary badge-success">Funcional</span></td>
        <td>Registra solicitud y dispara plantilla de confirmación de acuse con fecha y dirección.</td>
      </tr>
    </tbody>
  </table>

  <h3 class="sub-title">Inventario de Estado de Parámetros de Tienda</h3>
  <table class="legal-table no-break">
    <thead>
      <tr>
        <th style="width: 35%;">Parámetro Legal</th>
        <th style="width: 35%;">Estado Actual en Base de Datos</th>
        <th style="width: 30%;">Acción Requerida</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td>Nombre / Razón Social (<code>legalName</code>)</td>
        <td>"Por establecer"</td>
        <td>Cargar nombre real o sociedad en <code>/admin/settings</code></td>
      </tr>
      <tr>
        <td>NIF / CIF (<code>legalNif</code>)</td>
        <td>"Por establecer"</td>
        <td>Cargar NIF/CIF fiscal en <code>/admin/settings</code></td>
      </tr>
      <tr>
        <td>Domicilio Social Completo (<code>fullAddress</code>)</td>
        <td>"Por establecer"</td>
        <td>Cargar dirección física completa en <code>/admin/settings</code></td>
      </tr>
      <tr>
        <td>Teléfono de Contacto (<code>contactPhone</code>)</td>
        <td>"+34 910 000 000" (Provisional)</td>
        <td>Sustituir por el número corporativo definitivo</td>
      </tr>
      <tr>
        <td>Dirección de Devoluciones (<code>returnAddress</code>)</td>
        <td>"Por establecer (Loeches, Madrid, 28890)"</td>
        <td>Indicar dirección exacta de recepción de paquetes</td>
      </tr>
    </tbody>
  </table>

  <div class="no-break" style="margin-top: 15px;">
    <h3 class="sub-title" style="border-bottom: 1.5px solid #0A1128; padding-bottom: 3px;">Acta de Entrega de Funcionalidades Técnicas</h3>
    <p style="font-size: 7.2pt; color: #64748b; margin-top: 4px;">
      El presente acto acredita la recepción técnica de las funcionalidades descritas en este informe. La firma no certifica la conformidad jurídica global de la actividad comercial, quedando condicionada la puesta en explotación a la convalidación de los textos y regímenes fiscales por los asesores del titular.
    </p>

    <div class="sign-grid">
      <div class="sign-box">
        <span class="sign-title">Por el Equipo Técnico / Desarrollo:</span>
        <div class="sign-line"></div>
        <div>
          <span class="sign-name"><strong>Fecha:</strong> 20 de Octubre de 2026</span><br>
          <span class="sign-name">Consultoría de Desarrollo & Arquitectura E-Commerce</span>
        </div>
      </div>

      <div class="sign-box">
        <span class="sign-title">Por la Dirección / Titular de Puro Reset:</span>
        <div class="sign-line"></div>
        <div>
          <span class="sign-name"><strong>Fecha:</strong> ____ / ____ / 2026</span><br>
          <span class="sign-name">Representante Legal / Titular del Negocio</span>
        </div>
      </div>
    </div>
  </div>

  <div class="footer-runner no-break">
    <span>PURO RESET · Tienda en línea · Loeches, Madrid (28890)</span>
    <span>Informe Técnico y Memoria de Entregables · Versión 2.0 (Revisada)</span>
  </div>

</body>
</html>
`;

fs.writeFileSync(htmlSourcePath, htmlContent, 'utf8');

console.log('[PDF Generator] Compilando PDF revisado con Microsoft Edge...');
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
  console.log(`[PDF Generator] ¡Éxito! PDF actualizado en la raíz:`);
  console.log(`  -> Nombre: Informe_Legal.pdf`);
  console.log(`  -> Ubicación: ${outputPdfPath}`);
  console.log(`  -> Tamaño: ${(stats.size / 1024).toFixed(1)} KB`);
} else {
  throw new Error('El archivo PDF no se encontró tras la ejecución.');
}
