import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

describe('Firestore Security Rules (/firestore.rules)', () => {
  const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
  const rulesContent = fs.readFileSync(rulesPath, 'utf8');

  it('debe existir el archivo firestore.rules y especificar la versión 2 de reglas', () => {
    expect(fs.existsSync(rulesPath)).toBe(true);
    expect(rulesContent).toMatch(/^rules_version\s*=\s*'2';/m);
    expect(rulesContent).toContain('service cloud.firestore');
    expect(rulesContent).toContain('match /databases/{database}/documents');
  });

  it('debe mantener un balance exacto de llaves {} y paréntesis ()', () => {
    // Eliminar comentarios de una línea // ...
    const strippedLines = rulesContent
      .split('\n')
      .map(line => {
        const commentIdx = line.indexOf('//');
        return commentIdx !== -1 ? line.slice(0, commentIdx) : line;
      })
      .join('\n');

    let openBraces = 0;
    let openParens = 0;
    let inSingleQuote = false;
    let inDoubleQuote = false;

    for (let i = 0; i < strippedLines.length; i++) {
      const char = strippedLines[i];
      const prevChar = i > 0 ? strippedLines[i - 1] : '';

      if (char === "'" && prevChar !== '\\' && !inDoubleQuote) {
        inSingleQuote = !inSingleQuote;
        continue;
      }
      if (char === '"' && prevChar !== '\\' && !inSingleQuote) {
        inDoubleQuote = !inDoubleQuote;
        continue;
      }
      if (inSingleQuote || inDoubleQuote) continue;

      if (char === '{') openBraces++;
      if (char === '}') openBraces--;
      if (char === '(') openParens++;
      if (char === ')') openParens--;

      expect(openBraces).toBeGreaterThanOrEqual(0);
      expect(openParens).toBeGreaterThanOrEqual(0);
    }

    expect(openBraces).toBe(0);
    expect(openParens).toBe(0);
  });

  it('todas las declaraciones allow deben terminar con punto y coma (;)', () => {
    // Buscar todas las sentencias allow (pueden ser multilínea)
    const allowStatements = rulesContent.match(/allow\s+[^;{}]+;/g);
    expect(allowStatements).not.toBeNull();
    expect(allowStatements!.length).toBeGreaterThan(10);

    for (const stmt of allowStatements!) {
      expect(stmt.trim().endsWith(';')).toBe(true);
    }
  });

  describe('Colección /brands/{brandId} (CMS & Marcas Oficiales)', () => {
    it('debe incluir la regla match /brands/{brandId} con lectura pública acotada por límite y escritura restringida a admin', () => {
      // Verificar match para brands
      expect(rulesContent).toMatch(/match\s+\/brands\/\{brandId\}\s*\{/);

      // Extraer bloque de brands
      const brandsMatch = rulesContent.match(/match\s+\/brands\/\{brandId\}\s*\{([^}]+)\}/);
      expect(brandsMatch).not.toBeNull();
      const brandsBody = brandsMatch![1];

      // Requisito 1: allow get: if true; y allow list: if hasValidLimit();
      expect(brandsBody).toMatch(/allow\s+get:\s*if\s+true;/);
      expect(brandsBody).toMatch(/allow\s+list:\s*if\s+hasValidLimit\(\);/);

      // Requisito 2: allow write: if isAdmin(); (o false)
      expect(brandsBody).toMatch(/allow\s+write:\s*if\s+(isAdmin\(\)|false);/);
    });

    it('debe ubicarse en la sección de Catálogo Público antes de la Regla Residual por Defecto', () => {
      const cmsSectionHeaderIndex = rulesContent.indexOf('4. CATÁLOGO PÚBLICO');
      const brandsIndex = rulesContent.indexOf('/brands/{brandId}');
      const defaultDenyIndex = rulesContent.indexOf('REGLA RESIDUAL POR DEFECTO');

      expect(cmsSectionHeaderIndex).toBeGreaterThan(0);
      expect(brandsIndex).toBeGreaterThan(cmsSectionHeaderIndex);
      expect(brandsIndex).toBeLessThan(defaultDenyIndex);
    });
  });

  describe('Blindaje y Seguridad Residual (Zero-Trust & Anti-Scraping)', () => {
    it('debe poseer regla de Default Deny residual al final del archivo', () => {
      expect(rulesContent).toMatch(/match\s+\/\{document=\*\*\s*\}\s*\{\s*allow\s+read,\s*write:\s*if\s+false;\s*\}/);
    });

    it('debe proteger colecciones críticas impidiendo escritura cliente directa en orders y exigiendo limit <= 50', () => {
      expect(rulesContent).toContain('match /orders/{orderId}');
      expect(rulesContent).toMatch(/match\s+\/orders\/\{orderId\}\s*\{[\s\S]*?allow create, update, delete:\s*if false;/);
      expect(rulesContent).toContain('request.query.limit <= 50');

      expect(rulesContent).toContain('match /products/{productId}');
      expect(rulesContent).toMatch(/match\s+\/products\/\{productId\}\s*\{[\s\S]*?allow write:\s*if (isAdmin\(\)|false);/);
    });

    it('debe pasar userId explícitamente a isValidFacetDoc y isValidTaskDoc para evitar permission-denied por variable no definida', () => {
      expect(rulesContent).toMatch(/function\s+isValidFacetDoc\s*\(\s*data\s*,\s*userId\s*\)/);
      expect(rulesContent).toMatch(/function\s+isValidTaskDoc\s*\(\s*data\s*,\s*userId\s*\)/);
      expect(rulesContent).toContain('isValidFacetDoc(request.resource.data, userId)');
      expect(rulesContent).toContain('isValidTaskDoc(request.resource.data, userId)');
    });
  });
});
