import { describe, it, expect, beforeEach } from 'vitest';
import {
  getReturnsPolicy,
  validateReturnsPolicy,
  formatReturnsPolicyPrompt,
  DEFAULT_RETURNS_POLICY,
} from '@/lib/settings/returnsPolicy';
import {
  assembleSystemPrompt,
  generateSmartLocalAnswer,
} from '@/chatbot-module/api/chat-handler';
import storeConfig, { defaultStoreConfig } from '@/config/store.config';
import fs from 'fs';
import path from 'path';

describe('Sistema Centralizado de Política de Devoluciones (Única Fuente de Verdad)', () => {
  beforeEach(() => {
    // Resetear storeConfig a valores por defecto
    storeConfig.withdrawalDays = 14;
    storeConfig.returnCostPolicy = 'customer';
    storeConfig.refundTimeframeDays = 14;
    storeConfig.refundMethod = 'Mismo medio de pago utilizado en la transacción original (Stripe)';
    storeConfig.customOrdersExcluded = true;
    storeConfig.returnsPolicy = { ...DEFAULT_RETURNS_POLICY };
  });

  it('1. getReturnsPolicy() normaliza campos estructurados y garantiza el mínimo legal de 14 días', () => {
    const policy = getReturnsPolicy({
      withdrawalDays: 14,
      returnCostPolicy: 'customer',
      itemConditions: 'Sin usar con etiquetas',
      refundTimeframeDays: 14,
      returnAddress: 'Almacén Central Madrid',
    });

    expect(policy.withdrawalDays).toBe(14);
    expect(policy.returnCostPolicy).toBe('customer');
    expect(policy.refundTimeframeDays).toBe(14);
    expect(policy.itemConditions).toBe('Sin usar con etiquetas');
    expect(policy.returnAddress).toBe('Almacén Central Madrid');
    expect(policy.customOrdersExcluded).toBe(true);

    // Si alguien intenta pasar menos de 14 días a getReturnsPolicy, se eleva automáticamente al mínimo legal de 14
    const clampedPolicy = getReturnsPolicy({ withdrawalDays: 7 });
    expect(clampedPolicy.withdrawalDays).toBe(14);
  });

  it('2. validateReturnsPolicy() rechaza plazos inferiores a 14 días naturales (Art. 102 TRLGDCU)', () => {
    const invalidResult = validateReturnsPolicy({
      withdrawalDays: 10,
    });
    expect(invalidResult.valid).toBe(false);
    expect(invalidResult.error).toContain('mínimo legal de 14 días');

    const valid14 = validateReturnsPolicy({
      withdrawalDays: 14,
      refundTimeframeDays: 14,
      returnCostPolicy: 'customer',
    });
    expect(valid14.valid).toBe(true);

    const valid30 = validateReturnsPolicy({
      withdrawalDays: 30,
      refundTimeframeDays: 7,
      returnCostPolicy: 'store',
    });
    expect(valid30.valid).toBe(true);

    // Reembolso > 14 días es rechazado
    const invalidRefund = validateReturnsPolicy({
      withdrawalDays: 14,
      refundTimeframeDays: 20,
    });
    expect(invalidRefund.valid).toBe(false);
    expect(invalidRefund.error).toContain('14 días naturales');
  });

  it('3. Cambio de configuración: cambia el plazo y pagador de portes sin tocar código e impacta el prompt de la IA', () => {
    // Configuración A: 14 días, comprador paga
    const policyA = getReturnsPolicy({
      withdrawalDays: 14,
      returnCostPolicy: 'customer',
      returnAddress: 'Calle Real 1, Loeches',
      contactEmail: 'devoluciones@puroreset.com',
    });

    const promptA = assembleSystemPrompt({
      currentUrl: '/es-ES/checkout',
      visibleDomText: 'Página de pago',
      returnsPolicy: policyA,
      locale: 'es-ES',
    });

    expect(promptA).toContain('EXACTAMENTE 14 DÍAS NATURALES');
    expect(promptA).toContain('a cargo del comprador');
    expect(promptA).toContain('[Política de Devoluciones](/returns)');

    // Configuración B: 30 días, tienda asume portes (Gratis)
    const policyB = getReturnsPolicy({
      withdrawalDays: 30,
      returnCostPolicy: 'store',
      returnAddress: 'Hub Logístico Madrid Norte',
      contactEmail: 'concierge@puroreset.com',
    });

    const promptB = assembleSystemPrompt({
      currentUrl: '/es-ES/checkout',
      visibleDomText: 'Página de pago',
      returnsPolicy: policyB,
      locale: 'es-ES',
    });

    expect(promptB).toContain('EXACTAMENTE 30 DÍAS NATURALES');
    expect(promptB).toContain('100% GRATUITOS y asumidos por la tienda');
    expect(promptB).not.toContain('EXACTAMENTE 14 DÍAS NATURALES');
  });

  it('4. Asistente IA (generador local): responde SOLO con los datos configurados y enlaza a /returns en su idioma', () => {
    // Caso 1: En español con política estándar (14 días, paga cliente)
    const policyStd = getReturnsPolicy({
      withdrawalDays: 14,
      returnCostPolicy: 'customer',
      refundTimeframeDays: 14,
      itemConditions: 'Sin usar y con precinto',
    });

    const answerEs = generateSmartLocalAnswer('¿Cómo devuelvo una prenda y cuántos días tengo?', '', 'es-ES', policyStd);
    expect(answerEs).toContain('14 días naturales');
    expect(answerEs).toContain('a cargo del comprador');
    expect(answerEs).toContain('[Política de Devoluciones](/returns)');
    expect(answerEs).not.toContain('30 días');

    // Caso 2: En español tras ampliar plazo a 30 días y portes gratuitos
    const policyCustom = getReturnsPolicy({
      withdrawalDays: 30,
      returnCostPolicy: 'store',
      refundTimeframeDays: 7,
      itemConditions: 'Impecable con embalaje',
    });

    const answerEs30 = generateSmartLocalAnswer('¿Cómo devuelvo mi pedido?', '', 'es-ES', policyCustom);
    expect(answerEs30).toContain('30 días naturales');
    expect(answerEs30).toContain('asumidos por la tienda');
    expect(answerEs30).toContain('7 días naturales');
    expect(answerEs30).not.toContain('14 días naturales');

    // Caso 3: Multidioma inglés (en-US)
    const answerEn = generateSmartLocalAnswer('How can I return an item?', '', 'en-US', policyStd);
    expect(answerEn).toContain('14 calendar days');
    expect(answerEn).toContain('paid by the customer');
    expect(answerEn).toContain('[Returns Policy](/en-US/returns)');

    // Caso 4: Multidioma francés (fr-FR)
    const answerFr = generateSmartLocalAnswer('Je veux faire un retour', '', 'fr-FR', policyStd);
    expect(answerFr).toContain('14 jours calendaires');
    expect(answerFr).toContain('à la charge du client');
    expect(answerFr).toContain('[Politique de Retours](/fr-FR/returns)');
  });

  it('5. Excepción de prendas por encargo y a medida: la IA informa sobre exclusión del desistimiento (Art. 103.c TRLGDCU)', () => {
    const policy = getReturnsPolicy({
      withdrawalDays: 14,
      customOrdersExcluded: true,
    });

    const answer = generateSmartLocalAnswer('Quiero devolver una sudadera personalizada que encargué a medida', '', 'es-ES', policy);
    expect(answer).toContain('no admiten desistimiento (art. 103.c TRLGDCU)');
    expect(answer).toContain('[Política de Devoluciones](/returns)');
  });

  it('6. Documento de Devoluciones (/returns/page.jsx): integra getReturnsPolicy y cuenta con advertencia legal para abogado', () => {
    const returnsPagePath = path.resolve('app/[locale]/(storefront)/returns/page.jsx');
    const returnsPageCode = fs.readFileSync(returnsPagePath, 'utf8');

    expect(returnsPageCode).toContain('getReturnsPolicy');
    expect(returnsPageCode).toContain('VERIFICAR CON ABOGADO');
    expect(returnsPageCode).toContain('Directiva (UE) 2023/2673');
    expect(returnsPageCode).toContain('withdrawalDays');
    expect(returnsPageCode).toContain('returnCostPolicy');
    expect(returnsPageCode).toContain('refundTimeframeDays');
  });

  it('7. Panel de Administrador (admin/settings/page.jsx): incluye tarjeta estructurada de devoluciones y validación de 14 días', () => {
    const adminPagePath = path.resolve('app/[locale]/admin/settings/page.jsx');
    const adminPageCode = fs.readFileSync(adminPagePath, 'utf8');

    expect(adminPageCode).toContain('Política Oficial de Devoluciones y Desistimiento');
    expect(adminPageCode).toContain('Art. 102 a 108 TRLGDCU');
    expect(adminPageCode).toContain('IA Pant Conectada');
    expect(adminPageCode).toContain('Única Fuente de Verdad');
    expect(adminPageCode).toContain('name="withdrawalDays"');
    expect(adminPageCode).toContain('name="returnCostPolicy"');
    expect(adminPageCode).toContain('name="itemConditions"');
    expect(adminPageCode).toContain('name="refundTimeframeDays"');
    expect(adminPageCode).toContain('mínimo legal de 14 días');
  });

  it('8. Endpoint de Administración (app/api/admin/settings/route.js): valida la política y ejecuta revalidaciones automáticas', () => {
    const routePath = path.resolve('app/api/admin/settings/route.js');
    const routeCode = fs.readFileSync(routePath, 'utf8');

    expect(routeCode).toContain('validateReturnsPolicy');
    expect(routeCode).toContain("revalidateTag('returns_policy')");
    expect(routeCode).toContain("'returns'");
    expect(routeCode).toContain("revalidatePath(`/${loc}/${page}`)");
  });
});
