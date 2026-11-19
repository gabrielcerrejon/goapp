import fs from 'fs';
import path from 'path';

const files = [
  'correos/confirmacion-pedido.html',
  'correos/bienvenida.html',
  'correos/admin-nuevo-pedido.html',
  'correos/pedido-entregado-resena.html',
  'correos/confirmacion-pedido-preview.html',
  'correos/bienvenida-preview.html',
  'correos/admin-nuevo-pedido-preview.html',
  'correos/pedido-entregado-resena-preview.html',
  'correos/correos/confirmacion-pedido.html',
  'correos/correos/bienvenida.html',
  'correos/correos/admin-nuevo-pedido.html',
  'correos/correos/pedido-entregado-resena.html',
  'correos/correos/confirmacion-pedido-preview.html',
  'correos/correos/bienvenida-preview.html',
  'correos/correos/admin-nuevo-pedido-preview.html',
  'correos/correos/pedido-entregado-resena-preview.html',
];

const svgHeaderRegex = /<svg\s+version="1\.2"[\s\S]*?aria-label="PURO RESET"[\s\S]*?<\/svg>/g;

for (const relPath of files) {
  const fullPath = path.resolve(process.cwd(), relPath);
  if (fs.existsSync(fullPath)) {
    let content = fs.readFileSync(fullPath, 'utf8');
    const isPreview = relPath.includes('-preview');
    const logoSrc = isPreview
      ? 'https://puroreset-ty.vercel.app/brand/puro-reset-logo.png'
      : '{{{logo_url}}}';
    const storeName = isPreview ? 'PURO RESET' : '{{store_name}}';

    const imgTag = `<img src="${logoSrc}" alt="${storeName}" class="logo-img" width="220" style="display:block;max-width:220px;width:100%;height:auto;border:0;outline:none;text-decoration:none;" />`;

    if (svgHeaderRegex.test(content)) {
      content = content.replace(svgHeaderRegex, imgTag);
      console.log(`[OK] Replaced SVG logo with <img> in ${relPath}`);
    } else {
      console.log(`[SKIP / ALREADY REPLACED] SVG logo in ${relPath}`);
    }

    if (!content.includes('.logo-img')) {
      content = content.replace(/\.logo-svg\s*\{/g, '.logo-svg, .logo-img {');
    }

    fs.writeFileSync(fullPath, content, 'utf8');
  }
}
