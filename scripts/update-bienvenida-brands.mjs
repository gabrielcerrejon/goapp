import fs from 'fs';

const files = [
  { path: 'correos/bienvenida.html', isPreview: false },
  { path: 'correos/bienvenida-preview.html', isPreview: true },
  { path: 'correos/correos/bienvenida.html', isPreview: false },
  { path: 'correos/correos/bienvenida-preview.html', isPreview: true }
];

function buildDesktopRow(isPreview) {
  const getUrl = (slug) => isPreview ? `https://puroreset-ty.vercel.app/brand/brands/${slug}.png` : `{{{${slug.replace('-', '_')}_logo_url}}}`;
  const noxaUrl = isPreview ? `https://puroreset-ty.vercel.app/brand/brands/noxa.png` : `{{{noxa_brand_logo_url}}}`;

  return `<!-- FILA PANORÁMICA PARA ORDENADOR (Desktop Horizontal Spread) -->
          <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" class="desktop-only-row" style="display:table;">
            <tr>
              <!-- 1. Nike -->
              <td align="center" style="padding:16px 8px;background:#090E1B;border:1px solid rgba(255,85,0,0.35);border-radius:6px;" width="13.5%">
                <img src="${getUrl('nike')}" alt="Nike" width="46" style="display:block;margin:0 auto 8px;height:18px;width:auto;max-width:55px;border:0;" />
                <span style="font-family:monospace,'Courier New',Courier;font-size:11px;font-weight:700;color:#FF5500;letter-spacing:1px;display:block;">
                  <span style="display:inline-block;width:5px;height:5px;border-radius:50%;background:#FF5500;margin-right:4px;vertical-align:middle;"></span>NIKE
                </span>
                <span style="font-family:monospace;font-size:8px;font-weight:700;color:rgba(255,255,255,0.45);letter-spacing:1px;text-transform:uppercase;display:block;margin-top:4px;">AIR &amp; NSW</span>
              </td>
              <td width="1%">&nbsp;</td>

              <!-- 2. Adidas -->
              <td align="center" style="padding:16px 8px;background:#090E1B;border:1px solid rgba(0,136,255,0.35);border-radius:6px;" width="13.5%">
                <img src="${getUrl('adidas')}" alt="Adidas" width="46" style="display:block;margin:0 auto 8px;height:18px;width:auto;max-width:55px;border:0;" />
                <span style="font-family:monospace,'Courier New',Courier;font-size:11px;font-weight:700;color:#0088FF;letter-spacing:1px;display:block;">
                  <span style="display:inline-block;width:5px;height:5px;border-radius:50%;background:#0088FF;margin-right:4px;vertical-align:middle;"></span>ADIDAS
                </span>
                <span style="font-family:monospace;font-size:8px;font-weight:700;color:rgba(255,255,255,0.45);letter-spacing:1px;text-transform:uppercase;display:block;margin-top:4px;">ORIGINALS</span>
              </td>
              <td width="1%">&nbsp;</td>

              <!-- 3. Puma -->
              <td align="center" style="padding:16px 8px;background:#090E1B;border:1px solid rgba(225,29,72,0.35);border-radius:6px;" width="13.5%">
                <img src="${getUrl('puma')}" alt="Puma" width="46" style="display:block;margin:0 auto 8px;height:18px;width:auto;max-width:55px;border:0;" />
                <span style="font-family:monospace,'Courier New',Courier;font-size:11px;font-weight:700;color:#E11D48;letter-spacing:1px;display:block;">
                  <span style="display:inline-block;width:5px;height:5px;border-radius:50%;background:#E11D48;margin-right:4px;vertical-align:middle;"></span>PUMA
                </span>
                <span style="font-family:monospace;font-size:8px;font-weight:700;color:rgba(255,255,255,0.45);letter-spacing:1px;text-transform:uppercase;display:block;margin-top:4px;">ARCHIVE</span>
              </td>
              <td width="1%">&nbsp;</td>

              <!-- 4. Converse -->
              <td align="center" style="padding:16px 8px;background:#090E1B;border:1px solid rgba(239,68,68,0.35);border-radius:6px;" width="13.5%">
                <img src="${getUrl('converse')}" alt="Converse" width="46" style="display:block;margin:0 auto 8px;height:18px;width:auto;max-width:55px;border:0;" />
                <span style="font-family:monospace,'Courier New',Courier;font-size:11px;font-weight:700;color:#EF4444;letter-spacing:1px;display:block;">
                  <span style="display:inline-block;width:5px;height:5px;border-radius:50%;background:#EF4444;margin-right:4px;vertical-align:middle;"></span>CONVERSE
                </span>
                <span style="font-family:monospace;font-size:8px;font-weight:700;color:rgba(255,255,255,0.45);letter-spacing:1px;text-transform:uppercase;display:block;margin-top:4px;">CHUCK 70</span>
              </td>
              <td width="1%">&nbsp;</td>

              <!-- 5. Lacoste -->
              <td align="center" style="padding:16px 8px;background:#090E1B;border:1px solid rgba(16,185,129,0.35);border-radius:6px;" width="13.5%">
                <img src="${getUrl('lacoste')}" alt="Lacoste" width="46" style="display:block;margin:0 auto 8px;height:18px;width:auto;max-width:55px;border:0;" />
                <span style="font-family:monospace,'Courier New',Courier;font-size:11px;font-weight:700;color:#10B981;letter-spacing:1px;display:block;">
                  <span style="display:inline-block;width:5px;height:5px;border-radius:50%;background:#10B981;margin-right:4px;vertical-align:middle;"></span>LACOSTE
                </span>
                <span style="font-family:monospace;font-size:8px;font-weight:700;color:rgba(255,255,255,0.45);letter-spacing:1px;text-transform:uppercase;display:block;margin-top:4px;">SPORT CHIC</span>
              </td>
              <td width="1%">&nbsp;</td>

              <!-- 6. Under Armour -->
              <td align="center" style="padding:16px 8px;background:#090E1B;border:1px solid rgba(139,92,246,0.35);border-radius:6px;" width="13.5%">
                <img src="${getUrl('under-armour')}" alt="Under Armour" width="46" style="display:block;margin:0 auto 8px;height:18px;width:auto;max-width:55px;border:0;" />
                <span style="font-family:monospace,'Courier New',Courier;font-size:11px;font-weight:700;color:#8B5CF6;letter-spacing:1px;display:block;">
                  <span style="display:inline-block;width:5px;height:5px;border-radius:50%;background:#8B5CF6;margin-right:4px;vertical-align:middle;"></span>U.ARMOUR
                </span>
                <span style="font-family:monospace;font-size:8px;font-weight:700;color:rgba(255,255,255,0.45);letter-spacing:1px;text-transform:uppercase;display:block;margin-top:4px;">PERF &amp; GYM</span>
              </td>
              <td width="1%">&nbsp;</td>

              <!-- 7. NOXA -->
              <td align="center" style="padding:16px 8px;background:rgba(255,94,0,0.1);border:1px solid rgba(255,94,0,0.55);border-radius:6px;" width="13.5%">
                <img src="${noxaUrl}" alt="NOXA" width="46" style="display:block;margin:0 auto 8px;height:18px;width:auto;max-width:55px;border:0;" />
                <span style="font-family:monospace,'Courier New',Courier;font-size:11px;font-weight:900;color:#FF5E00;letter-spacing:2px;display:block;">
                  <span style="display:inline-block;width:5px;height:5px;border-radius:50%;background:#FF5E00;margin-right:4px;vertical-align:middle;"></span>NOXA
                </span>
                <span style="font-family:monospace;font-size:8px;font-weight:700;color:#FF5E00;letter-spacing:1px;text-transform:uppercase;display:block;margin-top:4px;">✦ ATELIER</span>
              </td>
            </tr>
          </table>`;
}

function buildMobileSection(isPreview) {
  const getUrl = (slug) => isPreview ? `https://puroreset-ty.vercel.app/brand/brands/${slug}.png` : `{{{${slug.replace('-', '_')}_logo_url}}}`;
  const noxaUrl = isPreview ? `https://puroreset-ty.vercel.app/brand/brands/noxa.png` : `{{{noxa_brand_logo_url}}}`;

  return `<!-- VERSIÓN VERTICAL PARA MÓVIL (Mobile Grid 2x2 + full) -->
          <div class="mobile-only" style="text-align:center;">
            <div class="brand-mobile-chip" style="background:#090E1B;border:1px solid rgba(255,85,0,0.35);padding:14px 8px;border-radius:6px;">
              <img src="${getUrl('nike')}" alt="Nike" width="44" style="display:block;margin:0 auto 6px;height:16px;width:auto;max-width:50px;border:0;" />
              <span style="font-family:monospace,'Courier New',Courier;font-size:11px;font-weight:700;color:#FF5500;display:block;">
                <span style="display:inline-block;width:5px;height:5px;border-radius:50%;background:#FF5500;margin-right:3px;vertical-align:middle;"></span>NIKE
              </span>
              <span style="font-family:monospace;font-size:8px;font-weight:700;color:rgba(255,255,255,0.45);letter-spacing:1px;display:block;margin-top:2px;">AIR &amp; NSW</span>
            </div>
            <div class="brand-mobile-chip" style="background:#090E1B;border:1px solid rgba(0,136,255,0.35);padding:14px 8px;border-radius:6px;">
              <img src="${getUrl('adidas')}" alt="Adidas" width="44" style="display:block;margin:0 auto 6px;height:16px;width:auto;max-width:50px;border:0;" />
              <span style="font-family:monospace,'Courier New',Courier;font-size:11px;font-weight:700;color:#0088FF;display:block;">
                <span style="display:inline-block;width:5px;height:5px;border-radius:50%;background:#0088FF;margin-right:3px;vertical-align:middle;"></span>ADIDAS
              </span>
              <span style="font-family:monospace;font-size:8px;font-weight:700;color:rgba(255,255,255,0.45);letter-spacing:1px;display:block;margin-top:2px;">ORIGINALS</span>
            </div>
            <div class="brand-mobile-chip" style="background:#090E1B;border:1px solid rgba(225,29,72,0.35);padding:14px 8px;border-radius:6px;">
              <img src="${getUrl('puma')}" alt="Puma" width="44" style="display:block;margin:0 auto 6px;height:16px;width:auto;max-width:50px;border:0;" />
              <span style="font-family:monospace,'Courier New',Courier;font-size:11px;font-weight:700;color:#E11D48;display:block;">
                <span style="display:inline-block;width:5px;height:5px;border-radius:50%;background:#E11D48;margin-right:3px;vertical-align:middle;"></span>PUMA
              </span>
              <span style="font-family:monospace;font-size:8px;font-weight:700;color:rgba(255,255,255,0.45);letter-spacing:1px;display:block;margin-top:2px;">ARCHIVE</span>
            </div>
            <div class="brand-mobile-chip" style="background:#090E1B;border:1px solid rgba(239,68,68,0.35);padding:14px 8px;border-radius:6px;">
              <img src="${getUrl('converse')}" alt="Converse" width="44" style="display:block;margin:0 auto 6px;height:16px;width:auto;max-width:50px;border:0;" />
              <span style="font-family:monospace,'Courier New',Courier;font-size:11px;font-weight:700;color:#EF4444;display:block;">
                <span style="display:inline-block;width:5px;height:5px;border-radius:50%;background:#EF4444;margin-right:3px;vertical-align:middle;"></span>CONVERSE
              </span>
              <span style="font-family:monospace;font-size:8px;font-weight:700;color:rgba(255,255,255,0.45);letter-spacing:1px;display:block;margin-top:2px;">CHUCK 70</span>
            </div>
            <div class="brand-mobile-chip" style="background:#090E1B;border:1px solid rgba(16,185,129,0.35);padding:14px 8px;border-radius:6px;">
              <img src="${getUrl('lacoste')}" alt="Lacoste" width="44" style="display:block;margin:0 auto 6px;height:16px;width:auto;max-width:50px;border:0;" />
              <span style="font-family:monospace,'Courier New',Courier;font-size:11px;font-weight:700;color:#10B981;display:block;">
                <span style="display:inline-block;width:5px;height:5px;border-radius:50%;background:#10B981;margin-right:3px;vertical-align:middle;"></span>LACOSTE
              </span>
              <span style="font-family:monospace;font-size:8px;font-weight:700;color:rgba(255,255,255,0.45);letter-spacing:1px;display:block;margin-top:2px;">SPORT CHIC</span>
            </div>
            <div class="brand-mobile-chip" style="background:#090E1B;border:1px solid rgba(139,92,246,0.35);padding:14px 8px;border-radius:6px;">
              <img src="${getUrl('under-armour')}" alt="Under Armour" width="44" style="display:block;margin:0 auto 6px;height:16px;width:auto;max-width:50px;border:0;" />
              <span style="font-family:monospace,'Courier New',Courier;font-size:11px;font-weight:700;color:#8B5CF6;display:block;">
                <span style="display:inline-block;width:5px;height:5px;border-radius:50%;background:#8B5CF6;margin-right:3px;vertical-align:middle;"></span>U.ARMOUR
              </span>
              <span style="font-family:monospace;font-size:8px;font-weight:700;color:rgba(255,255,255,0.45);letter-spacing:1px;display:block;margin-top:2px;">PERF &amp; GYM</span>
            </div>
            <div class="brand-mobile-chip-full" style="background:rgba(255,94,0,0.1);border:1px solid rgba(255,94,0,0.55);padding:16px 8px;border-radius:6px;">
              <img src="${noxaUrl}" alt="NOXA" width="46" style="display:block;margin:0 auto 6px;height:18px;width:auto;max-width:55px;border:0;" />
              <span style="font-family:monospace,'Courier New',Courier;font-size:12px;font-weight:900;color:#FF5E00;letter-spacing:2px;display:block;">
                <span style="display:inline-block;width:5px;height:5px;border-radius:50%;background:#FF5E00;margin-right:4px;vertical-align:middle;"></span>NOXA ATELIER
              </span>
              <span style="font-family:monospace;font-size:9px;font-weight:700;color:#FF5E00;letter-spacing:1px;display:block;margin-top:2px;">✦ SELLO MATRIZ MADRID</span>
            </div>
          </div>`;
}

for (const { path: file, isPreview } of files) {
  let content = fs.readFileSync(file, 'utf8');

  // Replace desktop row
  const desktopRegex = /<!-- FILA PANORÁMICA PARA ORDENADOR[\s\S]*?<\/table>/;
  if (desktopRegex.test(content)) {
    content = content.replace(desktopRegex, buildDesktopRow(isPreview));
    console.log(`[OK] Replaced desktop brands in ${file}`);
  } else {
    console.warn(`[WARN] Desktop brands not found in ${file}`);
  }

  // Replace mobile section
  const mobileRegex = /<!-- VERSIÓN VERTICAL PARA MÓVIL[\s\S]*?<\/div>/;
  if (mobileRegex.test(content)) {
    content = content.replace(mobileRegex, buildMobileSection(isPreview));
    console.log(`[OK] Replaced mobile brands in ${file}`);
  } else {
    console.warn(`[WARN] Mobile brands not found in ${file}`);
  }

  fs.writeFileSync(file, content, 'utf8');
}

console.log('\n¡Todas las plantillas de bienvenida han sido actualizadas con la estética de marcas oficial!');
