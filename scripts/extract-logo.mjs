import fs from 'fs';

const jsx = fs.readFileSync('components/brand/PuroResetLogo.jsx', 'utf8');

// Extraer el contenido del SVG
const svgMatch = jsx.match(/<svg[\s\S]*?<\/svg>/);
if (!svgMatch) {
  console.error('No se encontró el SVG');
  process.exit(1);
}

let svg = svgMatch[0];

// Reemplazos para convertir JSX en SVG HTML puro estático
// En dark theme:
// topColor (#de5c23)
// bottomColor (#ffcb42)
svg = svg.replace(/className=\{[^}]+\}/g, '');
svg = svg.replace(/\{appliedClass\}/g, '');
svg = svg.replace(/style=\{[^}]+\}/g, '');
svg = svg.replace(/\{ariaLabel\}/g, 'Logo Puro Reset');
svg = svg.replace(/\{topColor\}/g, '');
svg = svg.replace(/\{bottomColor\}/g, '');

// Reemplazar los className en paths
// En JSX: className={bottomColor} o className={topColor}
svg = svg.replace(/className=""/g, '');
svg = svg.replace(/stroke="currentColor"/g, '');

// El SVG original de PuroResetLogo tiene paths con topColor (#de5c23) y bottomColor (#ffcb42)
// Vamos a reconstruir los fills según el JSX:
// Líneas con topColor llevan fill="#de5c23" stroke="#de5c23"
// Líneas con bottomColor llevan fill="#ffcb42" stroke="#ffcb42"
const lines = jsx.split('\n');
const pathLines = lines.filter(l => l.includes('<path'));

const coloredPaths = pathLines.map(l => {
  let isTop = l.includes('topColor');
  let fill = isTop ? '#de5c23' : '#ffcb42';
  let strokeWidth = isTop ? '1.5' : '0.5';
  let dMatch = l.match(/d="([^"]+)"/);
  let d = dMatch ? dMatch[1] : '';
  return `  <path fill="${fill}" stroke="${fill}" stroke-width="${strokeWidth}" stroke-linejoin="round" d="${d}" />`;
});

const finalSvg = `<svg version="1.2" xmlns="http://www.w3.org/2000/svg" viewBox="55 190 392 128" style="width: 220px; height: 72px; display: block;" role="img" aria-label="Logo Puro Reset">
${coloredPaths.join('\n')}
</svg>`;

fs.writeFileSync('scripts/logo-clean.svg', finalSvg, 'utf8');
console.log('Logo generado con', coloredPaths.length, 'paths');
