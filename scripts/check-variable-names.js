const fs = require('fs');
const dir = 'node_modules/@fontsource-variable';
if (fs.existsSync(dir)) {
  const pkgs = fs.readdirSync(dir);
  pkgs.forEach(pkg => {
    const cssPath = dir + '/' + pkg + '/index.css';
    if (fs.existsSync(cssPath)) {
      const content = fs.readFileSync(cssPath, 'utf8');
      const m = content.match(/font-family:\s*['"]([^'"]+)['"]/);
      console.log(pkg, '-> font-family:', m ? m[1] : 'NOT FOUND');
    }
  });
}
