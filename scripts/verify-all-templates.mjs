import fs from 'fs';

const files = [
  'correos/admin-nuevo-pedido-preview.html',
  'correos/admin-nuevo-pedido.html',
  'correos/bienvenida-preview.html',
  'correos/bienvenida.html',
  'correos/confirmacion-pedido-preview.html',
  'correos/confirmacion-pedido.html',
  'correos/pedido-entregado-resena-preview.html',
  'correos/pedido-entregado-resena.html',
  'correos/correos/admin-nuevo-pedido-preview.html',
  'correos/correos/admin-nuevo-pedido.html',
  'correos/correos/bienvenida-preview.html',
  'correos/correos/bienvenida.html',
  'correos/correos/confirmacion-pedido-preview.html',
  'correos/correos/confirmacion-pedido.html',
  'correos/correos/pedido-entregado-resena-preview.html',
  'correos/correos/pedido-entregado-resena.html'
];

console.log('Verificando logotipo en todos los modelos de correo:');
let allGood = true;

for (const file of files) {
  const content = fs.readFileSync(file, 'utf8');
  const hasLogoImg = content.includes('logo-img') || content.includes('logo_url') || content.includes('puro-reset-logo.png');
  const hasOldSvg = content.includes('viewBox="0 0 1024 1024"') && content.includes('<svg class="logo-svg"');
  
  // Extract the exact logo img tag
  const imgMatch = content.match(/<img[^>]+logo[^>]+>/i);
  const imgTag = imgMatch ? imgMatch[0] : 'NO_IMG_FOUND';

  if (!hasLogoImg || hasOldSvg) {
    console.error(`[FAIL] ${file} -> hasLogoImg: ${hasLogoImg}, hasOldSvg: ${hasOldSvg}`);
    allGood = false;
  } else {
    console.log(`[PASS] ${file}`);
    console.log(`       Tag: ${imgTag.substring(0, 100)}...`);
  }
}

if (allGood) {
  console.log('\nTODOS LOS MODELOS (16/16) TIENEN EL LOGOTIPO IMPLEMENTADO CORRECTAMENTE.');
} else {
  console.error('\nHAY MODELOS CON ERRORES.');
  process.exit(1);
}
