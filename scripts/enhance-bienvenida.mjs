import fs from 'fs';
import path from 'path';

const files = [
  'correos/bienvenida.html',
  'correos/bienvenida-preview.html',
  'correos/correos/bienvenida.html',
  'correos/correos/bienvenida-preview.html'
];

for (const relPath of files) {
  const fullPath = path.resolve(process.cwd(), relPath);
  if (!fs.existsSync(fullPath)) continue;

  let html = fs.readFileSync(fullPath, 'utf8');

  // 1. Add panther mascot to NOXA Atelier card if not already present
  if (!html.includes('panther_url') && !html.includes('pantera-mascota')) {
    const isPreview = relPath.includes('-preview');
    const pantherSrc = isPreview
      ? 'https://puroreset-ty.vercel.app/brand/pantera-mascota.png'
      : '{{{panther_url}}}';

    const targetNoxa = '<td class="col-stack" width="48.5%" style="vertical-align:top;background:linear-gradient(135deg, #0A1128 0%, #171333 100%);border:1px solid rgba(255,94,0,0.3);border-radius:4px;padding:26px 24px;">';
    const replacementNoxa = targetNoxa + `
                <div style="margin-bottom:12px;">
                  <img src="${pantherSrc}" alt="NOXA Atelier" width="80" style="display:block;max-width:80px;height:auto;border:0;outline:none;" />
                </div>`;

    if (html.includes(targetNoxa)) {
      html = html.replace(targetNoxa, replacementNoxa);
      console.log(`[OK] Added panther mascot to NOXA card in ${relPath}`);
    }
  }

  // 2. Replace stripped SVGs in the 7 brands section with elegant typographic badges
  const brandsTable = `<!-- FILA PANORÁMICA PARA ORDENADOR (Desktop Horizontal Spread) -->
          <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" class="desktop-only-row" style="display:table;">
            <tr>
              <td align="center" style="padding:14px 6px;background:#090E1B;border:1px solid rgba(255,255,255,0.08);border-radius:4px;" width="13.5%">
                <span style="font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:13px;font-weight:900;color:#FF4600;letter-spacing:1px;display:block;">NIKE</span>
                <span style="font-family:monospace;font-size:8px;font-weight:700;color:rgba(255,255,255,0.4);letter-spacing:1px;text-transform:uppercase;display:block;margin-top:4px;">AIR &amp; NSW</span>
              </td>
              <td width="1%">&nbsp;</td>
              <td align="center" style="padding:14px 6px;background:#090E1B;border:1px solid rgba(255,255,255,0.08);border-radius:4px;" width="13.5%">
                <span style="font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:13px;font-weight:900;color:#0072CE;letter-spacing:1px;display:block;">ADIDAS</span>
                <span style="font-family:monospace;font-size:8px;font-weight:700;color:rgba(255,255,255,0.4);letter-spacing:1px;text-transform:uppercase;display:block;margin-top:4px;">ORIGINALS</span>
              </td>
              <td width="1%">&nbsp;</td>
              <td align="center" style="padding:14px 6px;background:#090E1B;border:1px solid rgba(255,255,255,0.08);border-radius:4px;" width="13.5%">
                <span style="font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:13px;font-weight:900;color:#BA0C2F;letter-spacing:1px;display:block;">PUMA</span>
                <span style="font-family:monospace;font-size:8px;font-weight:700;color:rgba(255,255,255,0.4);letter-spacing:1px;text-transform:uppercase;display:block;margin-top:4px;">ARCHIVE</span>
              </td>
              <td width="1%">&nbsp;</td>
              <td align="center" style="padding:14px 6px;background:#090E1B;border:1px solid rgba(255,255,255,0.08);border-radius:4px;" width="13.5%">
                <span style="font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:13px;font-weight:900;color:#D81E05;letter-spacing:1px;display:block;">CONVERSE</span>
                <span style="font-family:monospace;font-size:8px;font-weight:700;color:rgba(255,255,255,0.4);letter-spacing:1px;text-transform:uppercase;display:block;margin-top:4px;">CHUCK 70</span>
              </td>
              <td width="1%">&nbsp;</td>
              <td align="center" style="padding:14px 6px;background:#090E1B;border:1px solid rgba(255,255,255,0.08);border-radius:4px;" width="13.5%">
                <span style="font-family:Georgia,serif;font-size:13px;font-weight:900;color:#06532A;letter-spacing:1px;display:block;">LACOSTE</span>
                <span style="font-family:monospace;font-size:8px;font-weight:700;color:rgba(255,255,255,0.4);letter-spacing:1px;text-transform:uppercase;display:block;margin-top:4px;">HERITAGE</span>
              </td>
              <td width="1%">&nbsp;</td>
              <td align="center" style="padding:14px 6px;background:#090E1B;border:1px solid rgba(255,255,255,0.08);border-radius:4px;" width="13.5%">
                <span style="font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:13px;font-weight:900;color:#D80027;letter-spacing:1px;display:block;">U.ARMOUR</span>
                <span style="font-family:monospace;font-size:8px;font-weight:700;color:rgba(255,255,255,0.4);letter-spacing:1px;text-transform:uppercase;display:block;margin-top:4px;">PERF</span>
              </td>
              <td width="1%">&nbsp;</td>
              <td align="center" style="padding:14px 6px;background:rgba(255,94,0,0.08);border:1px solid rgba(255,94,0,0.4);border-radius:4px;" width="13.5%">
                <span style="font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:13px;font-weight:900;color:#FF5E00;letter-spacing:2px;display:block;">NOXA</span>
                <span style="font-family:monospace;font-size:8px;font-weight:700;color:#FF5E00;letter-spacing:1px;text-transform:uppercase;display:block;margin-top:4px;">✦ ATELIER</span>
              </td>
            </tr>
          </table>`;

  const oldDesktopTableRegex = /<!-- FILA PANORÁMICA PARA ORDENADOR[\s\S]*?<\/table>/;
  if (oldDesktopTableRegex.test(html)) {
    html = html.replace(oldDesktopTableRegex, brandsTable);
    console.log(`[OK] Updated desktop brand strip in ${relPath}`);
  }

  // Update mobile brand chips too
  const mobileBrandGrid = `<!-- VERSIÓN VERTICAL PARA MÓVIL (Mobile Grid 2x2 + full) -->
          <div class="mobile-only" style="text-align:center;">
            <div class="brand-mobile-chip" style="background:#090E1B;border:1px solid rgba(255,255,255,0.08);padding:12px 8px;border-radius:4px;">
              <span style="font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:13px;font-weight:900;color:#FF4600;display:block;">NIKE</span>
              <span style="font-family:monospace;font-size:8px;font-weight:700;color:rgba(255,255,255,0.4);letter-spacing:1px;display:block;margin-top:3px;">AIR &amp; NSW</span>
            </div>
            <div class="brand-mobile-chip" style="background:#090E1B;border:1px solid rgba(255,255,255,0.08);padding:12px 8px;border-radius:4px;">
              <span style="font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:13px;font-weight:900;color:#0072CE;display:block;">ADIDAS</span>
              <span style="font-family:monospace;font-size:8px;font-weight:700;color:rgba(255,255,255,0.4);letter-spacing:1px;display:block;margin-top:3px;">ORIGINALS</span>
            </div>
            <div class="brand-mobile-chip" style="background:#090E1B;border:1px solid rgba(255,255,255,0.08);padding:12px 8px;border-radius:4px;">
              <span style="font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:13px;font-weight:900;color:#BA0C2F;display:block;">PUMA</span>
              <span style="font-family:monospace;font-size:8px;font-weight:700;color:rgba(255,255,255,0.4);letter-spacing:1px;display:block;margin-top:3px;">ARCHIVE</span>
            </div>
            <div class="brand-mobile-chip" style="background:#090E1B;border:1px solid rgba(255,255,255,0.08);padding:12px 8px;border-radius:4px;">
              <span style="font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:13px;font-weight:900;color:#D81E05;display:block;">CONVERSE</span>
              <span style="font-family:monospace;font-size:8px;font-weight:700;color:rgba(255,255,255,0.4);letter-spacing:1px;display:block;margin-top:3px;">CHUCK 70</span>
            </div>
            <div class="brand-mobile-chip" style="background:#090E1B;border:1px solid rgba(255,255,255,0.08);padding:12px 8px;border-radius:4px;">
              <span style="font-family:Georgia,serif;font-size:13px;font-weight:900;color:#06532A;display:block;">LACOSTE</span>
              <span style="font-family:monospace;font-size:8px;font-weight:700;color:rgba(255,255,255,0.4);letter-spacing:1px;display:block;margin-top:3px;">HERITAGE</span>
            </div>
            <div class="brand-mobile-chip" style="background:#090E1B;border:1px solid rgba(255,255,255,0.08);padding:12px 8px;border-radius:4px;">
              <span style="font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:13px;font-weight:900;color:#D80027;display:block;">U.ARMOUR</span>
              <span style="font-family:monospace;font-size:8px;font-weight:700;color:rgba(255,255,255,0.4);letter-spacing:1px;display:block;margin-top:3px;">PERF</span>
            </div>
            <div class="brand-mobile-chip-full" style="background:rgba(255,94,0,0.08);border:1px solid rgba(255,94,0,0.4);padding:14px 8px;border-radius:4px;">
              <span style="font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:14px;font-weight:900;color:#FF5E00;letter-spacing:2px;display:block;">NOXA ATELIER</span>
              <span style="font-family:monospace;font-size:9px;font-weight:700;color:#FF5E00;letter-spacing:1px;display:block;margin-top:3px;">✦ SELLO MATRIZ MADRID</span>
            </div>
          </div>`;

  const oldMobileDivRegex = /<!-- VERSIÓN VERTICAL PARA MÓVIL[\s\S]*?<\/div>\s*<\/div>/;
  if (oldMobileDivRegex.test(html)) {
    html = html.replace(oldMobileDivRegex, mobileBrandGrid);
    console.log(`[OK] Updated mobile brand strip in ${relPath}`);
  }

  fs.writeFileSync(fullPath, html, 'utf8');
}
