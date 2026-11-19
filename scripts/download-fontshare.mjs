import fs from 'fs';
import path from 'path';

const families = [
  { name: 'Clash Display', slug: 'clash-display', query: 'clash-display@400,600,700' },
  { name: 'Cabinet Grotesk', slug: 'cabinet-grotesk', query: 'cabinet-grotesk@400,700,800' },
  { name: 'Satoshi', slug: 'satoshi', query: 'satoshi@400,500,700' },
  { name: 'General Sans', slug: 'general-sans', query: 'general-sans@400,500,600' },
  { name: 'Boska', slug: 'boska', query: 'boska@400,700' },
  { name: 'Gambetta', slug: 'gambetta', query: 'gambetta@400,600,700' },
  { name: 'Zodiak', slug: 'zodiak', query: 'zodiak@400,700' },
  { name: 'Sentient', slug: 'sentient', query: 'sentient@400,700' },
  { name: 'Tanker', slug: 'tanker', query: 'tanker@400' },
];

async function run() {
  const baseDir = path.resolve('src/assets/fonts');
  if (!fs.existsSync(baseDir)) fs.mkdirSync(baseDir, { recursive: true });

  const summary = [];

  for (const fam of families) {
    const famDir = path.join(baseDir, fam.slug);
    if (!fs.existsSync(famDir)) fs.mkdirSync(famDir, { recursive: true });

    try {
      const res = await fetch(`https://api.fontshare.com/v2/css?f[]=${fam.query}`);
      if (!res.ok) {
        summary.push({ family: fam.name, status: `HTTP ${res.status}` });
        continue;
      }
      const css = await res.text();
      // Parse @font-face rules
      const fontFaceRegex = /@font-face\s*\{([^}]+)\}/g;
      let match;
      let localCss = '';
      let downloaded = 0;

      while ((match = fontFaceRegex.exec(css)) !== null) {
        const body = match[1];
        const weightMatch = body.match(/font-weight:\s*([^;]+);/);
        const styleMatch = body.match(/font-style:\s*([^;]+);/);
        const urlMatch = body.match(/url\(['"]?([^'")]+)['"]?\)\s*format\(['"]?woff2['"]?\)/);

        if (urlMatch) {
          let fontUrl = urlMatch[1];
          if (fontUrl.startsWith('//')) fontUrl = 'https:' + fontUrl;
          const weight = weightMatch ? weightMatch[1].trim() : '400';
          const fontStyle = styleMatch ? styleMatch[1].trim() : 'normal';
          const fileName = `${fam.slug}-${weight}-${fontStyle}.woff2`;
          const filePath = path.join(famDir, fileName);

          const fontRes = await fetch(fontUrl);
          if (fontRes.ok) {
            const buf = Buffer.from(await fontRes.arrayBuffer());
            fs.writeFileSync(filePath, buf);
            downloaded++;

            localCss += `@font-face {\n  font-family: '${fam.name}';\n  src: url('./${fileName}') format('woff2');\n  font-weight: ${weight};\n  font-style: ${fontStyle};\n  font-display: swap;\n}\n\n`;
          }
        }
      }

      fs.writeFileSync(path.join(famDir, 'font.css'), localCss.trim());
      fs.writeFileSync(path.join(famDir, 'LICENSE.txt'), `Font: ${fam.name}\nSource: Fontshare (Indian Type Foundry)\nLicense: Free for personal and commercial use (ITF Free Font License)\nURL: https://www.fontshare.com/fonts/${fam.slug}\n`);
      summary.push({ family: fam.name, status: 'OK', files: downloaded });
    } catch (err) {
      summary.push({ family: fam.name, status: `Error: ${err.message}` });
    }
  }

  console.log(JSON.stringify(summary, null, 2));
}

run();
