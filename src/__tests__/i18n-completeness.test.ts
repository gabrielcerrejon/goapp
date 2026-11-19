import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import { formatCurrency } from '@/lib/utils/formatCurrency';

describe('Sistema Integral de Internacionalización (i18n) - Completitud y Protección contra Regresiones', () => {
  const es = JSON.parse(fs.readFileSync(path.resolve('messages/es-ES.json'), 'utf8'));
  const en = JSON.parse(fs.readFileSync(path.resolve('messages/en-US.json'), 'utf8'));
  const fr = JSON.parse(fs.readFileSync(path.resolve('messages/fr-FR.json'), 'utf8'));

  function flattenKeys(obj: any, prefix = ''): Record<string, string> {
    let res: Record<string, string> = {};
    for (const k in obj) {
      const full = prefix ? `${prefix}.${k}` : k;
      if (obj[k] && typeof obj[k] === 'object' && !Array.isArray(obj[k])) {
        Object.assign(res, flattenKeys(obj[k], full));
      } else {
        res[full] = String(obj[k]);
      }
    }
    return res;
  }

  const esMap = flattenKeys(es);
  const enMap = flattenKeys(en);
  const frMap = flattenKeys(fr);

  const esKeys = Object.keys(esMap);
  const enKeys = Object.keys(enMap);
  const frKeys = Object.keys(frMap);

  it('1. Simetría total: en-US y fr-FR deben contener el 100% de las claves de es-ES (0 claves faltantes)', () => {
    const missingInEn = esKeys.filter((k) => !(k in enMap));
    const missingInFr = esKeys.filter((k) => !(k in frMap));

    expect(missingInEn, `Faltan claves en messages/en-US.json: ${missingInEn.join(', ')}`).toEqual([]);
    expect(missingInFr, `Faltan claves en messages/fr-FR.json: ${missingInFr.join(', ')}`).toEqual([]);
  });

  it('2. Integridad de valores: ninguna clave puede tener un valor vacío o nulo en ningún idioma', () => {
    for (const k of esKeys) {
      expect(esMap[k], `La clave es-ES [${k}] está vacía`).toBeTruthy();
      expect(enMap[k], `La clave en-US [${k}] está vacía`).toBeTruthy();
      expect(frMap[k], `La clave fr-FR [${k}] está vacía`).toBeTruthy();
    }
  });

  it('3. Formateo de moneda adaptativo por locale (EUR y USD)', () => {
    // 4400 céntimos = 44 EUR
    const eurEs = formatCurrency(4400, 'EUR', 'es-ES');
    const eurEn = formatCurrency(4400, 'EUR', 'en-US');
    const eurFr = formatCurrency(4400, 'EUR', 'fr-FR');

    expect(eurEs).toContain('44,00');
    expect(eurEs).toContain('€');

    expect(eurEn).toContain('44.00');
    expect(eurEn).toContain('€');

    expect(eurFr).toContain('44,00');
    expect(eurFr).toContain('€');

    // USD
    const usdEn = formatCurrency(4400, 'USD', 'en-US');
    expect(usdEn).toContain('$');
  });

  it('4. Cobertura de componentes clave del Storefront con hooks de traducción', () => {
    const keyComponents = [
      'components/storefront/Header.jsx',
      'components/storefront/Footer.jsx',
      'components/storefront/CartDrawer.jsx',
      'components/storefront/CartItem.jsx',
      'components/storefront/ProductCard.jsx',
      'components/storefront/BrandsShowcase.jsx',
      'app/[locale]/(auth)/forgot-password/page.jsx',
      'app/[locale]/(auth)/register/page.jsx',
    ];

    for (const compPath of keyComponents) {
      const fullPath = path.resolve(compPath);
      expect(fs.existsSync(fullPath), `El componente ${compPath} no existe`).toBe(true);
      const code = fs.readFileSync(fullPath, 'utf8');

      const usesI18n =
        code.includes('useI18n') ||
        code.includes('useTranslations') ||
        code.includes('useLocale') ||
        code.includes('translate');

      expect(usesI18n, `El componente crítico ${compPath} no integra useI18n ni useTranslations`).toBe(true);
    }
  });

  it('5. Integración de metadatos multilingües en RootLayout', () => {
    const layoutPath = path.resolve('app/[locale]/layout.js');
    const layoutCode = fs.readFileSync(layoutPath, 'utf8');

    expect(layoutCode).toContain('export async function generateMetadata({ params })');
    expect(layoutCode).toContain('descByLocale');
    expect(layoutCode).toContain('ogDescByLocale');
    expect(layoutCode).toContain('ogLocale');
  });

  it('6. Asuntos de correo transaccional localizados para clientes', () => {
    const resendPath = path.resolve('lib/email/resend.js');
    const resendCode = fs.readFileSync(resendPath, 'utf8');

    // Verifica que los subjects tengan diccionarios de locale para inglés y francés
    expect(resendCode).toContain("'en-US': `Welcome to");
    expect(resendCode).toContain("'fr-FR': `Bienvenue chez");
    expect(resendCode).toContain("'en-US': `We received your order");
    expect(resendCode).toContain("'fr-FR': `Nous avons bien reçu votre commande");
  });

  it('7. Integridad de imports: todo archivo que invoque useI18n() debe tener el import correspondiente', () => {
    const checkDirs = ['app', 'components', 'chatbot-module'];
    const missingImports = [];

    function scan(dir) {
      const items = fs.readdirSync(dir, { withFileTypes: true });
      for (const item of items) {
        const full = path.join(dir, item.name);
        if (item.isDirectory()) {
          scan(full);
        } else if (/\.(jsx?|tsx?)$/.test(item.name)) {
          const code = fs.readFileSync(full, 'utf8');
          if (code.includes('export function useI18n') || code.includes('export default function useI18n')) continue;
          if (/\buseI18n\s*\(/.test(code)) {
            const hasImport =
              code.includes("from '@/hooks/useI18n'") ||
              code.includes('from "@/hooks/useI18n"') ||
              code.includes("from '../hooks/useI18n'") ||
              code.includes('from "../hooks/useI18n"') ||
              code.includes("from '../../hooks/useI18n'") ||
              code.includes('from "../../hooks/useI18n"');
            if (!hasImport) {
              missingImports.push(full);
            }
          }
        }
      }
    }

    for (const d of checkDirs) {
      if (fs.existsSync(d)) scan(d);
    }

    expect(missingImports, `Archivos que invocan useI18n() sin import: ${missingImports.join(', ')}`).toEqual([]);
  });
});
