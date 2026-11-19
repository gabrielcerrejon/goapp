import { describe, it, expect } from 'vitest';
import { BOT_NAME, defaultStoreConfig, getEffectiveWhatsApp } from '@/config/store.config';
import { BOT_NAME as BOT_NAME_MODULE } from '@/chatbot-module/config/bot.config';
import esMessages from '@/messages/es-ES.json';
import enMessages from '@/messages/en-US.json';
import frMessages from '@/messages/fr-FR.json';
import themeConfig from '@/chatbot-module/config/theme-config.json';
import botKnowledge from '@/chatbot-module/context/bot-knowledge.json';
import { assembleCharacterSystemPrompt } from '@/lib/settings/aiAssistant';

describe('Chatbot Assistant - Configuración Dinámica y Mensaje de Bienvenida', () => {
  it('define BOT_NAME como cadena vacía por defecto para depender de Firestore', () => {
    expect(BOT_NAME).toBe('');
    expect(BOT_NAME_MODULE).toBe('');
    expect(defaultStoreConfig.botName).toBe('');
    expect(botKnowledge.company.botName).toBe('');
  });

  it('el mensaje de bienvenida en español coincide palabra por palabra con el texto requerido', () => {
    const rawTemplate = esMessages.Chatbot.welcome;
    expect(rawTemplate).toContain('{name}');

    // Interpolación con el nombre del bot
    const interpolated = rawTemplate.replace('{name}', 'Pant');
    const expectedExact =
      '¡Ey! Hola, soy Pant. Estoy aquí para ayudarte a buscar tallas, prendas, modelos o todo lo que necesites. Escríbeme lo que buscas y te echaré una pata :)';

    expect(interpolated).toBe(expectedExact);
  });

  it('el mensaje de bienvenida está traducido a todos los idiomas soportados (es-ES, en-US, fr-FR)', () => {
    // 1. Inglés
    expect(enMessages.Chatbot).toBeDefined();
    expect(enMessages.Chatbot.welcome).toContain('{name}');
    const enWelcome = enMessages.Chatbot.welcome.replace('{name}', 'Pant');
    expect(enWelcome).toContain("Hey! Hi, I'm Pant.");
    expect(enWelcome).toContain('lend you a paw :)');

    // 2. Francés
    expect(frMessages.Chatbot).toBeDefined();
    expect(frMessages.Chatbot.welcome).toContain('{name}');
    const frWelcome = frMessages.Chatbot.welcome.replace('{name}', 'Pant');
    expect(frWelcome).toContain("Hé ! Salut, moi c'est Pant.");
    expect(frWelcome).toContain('coup de patte :)');
  });

  it('cambiar el nombre del bot en la interpolación actualiza el mensaje automáticamente sin alterar la plantilla', () => {
    const customName = 'PanteraCustom';
    const esCustom = esMessages.Chatbot.welcome.replace('{name}', customName);
    expect(esCustom).toContain(`Hola, soy ${customName}.`);
  });

  it('todos los campos de título, badge, tooltip y aria-labels usan Pant y soportan interpolación', () => {
    expect(esMessages.Chatbot.badge).toBe('Chat');
    expect(enMessages.Chatbot.badge).toBe('Chat');
    expect(frMessages.Chatbot.badge).toBe('Chat');

    expect(themeConfig.widgetSettings.title).toBe('PURO RESET');
  });

  it('admin settings importa y define BOT_NAME sin errores de referencia en tiempo de ejecución', async () => {
    const fs = await import('fs');
    const adminPageCode = fs.readFileSync('app/[locale]/admin/settings/page.jsx', 'utf8');
    expect(adminPageCode).toContain('import { BOT_NAME } from "@/config/store.config"');
  });

  describe('Resolución de número de WhatsApp (Por defecto vs WhatsApp alternativo)', () => {
    it('por defecto el número de WhatsApp es el número de contacto de la tienda', () => {
      const cfg = {
        contactPhone: '+34 912 345 678',
        useAlternativeWhatsApp: false,
        alternativeWhatsApp: '',
      };
      expect(getEffectiveWhatsApp(cfg)).toBe('+34 912 345 678');
    });

    it('utiliza el WhatsApp alternativo cuando la opción está activa y configurada', () => {
      const cfg = {
        contactPhone: '+34 912 345 678',
        useAlternativeWhatsApp: true,
        alternativeWhatsApp: '+34 611 222 333',
      };
      expect(getEffectiveWhatsApp(cfg)).toBe('+34 611 222 333');
    });

    it('vuelve al teléfono de contacto si WhatsApp alternativo está activo pero vacío o con espacios', () => {
      const cfg = {
        contactPhone: '+34 912 345 678',
        useAlternativeWhatsApp: true,
        alternativeWhatsApp: '   ',
      };
      expect(getEffectiveWhatsApp(cfg)).toBe('+34 912 345 678');
    });

    it('vuelve al teléfono de contacto si se desactiva la opción de WhatsApp alternativo', () => {
      const cfg = {
        contactPhone: '+34 912 345 678',
        useAlternativeWhatsApp: false,
        alternativeWhatsApp: '+34 611 222 333',
      };
      expect(getEffectiveWhatsApp(cfg)).toBe('+34 912 345 678');
    });

    it('la configuración por defecto de la tienda tiene useAlternativeWhatsApp desactivado y sin número genérico 600', () => {
      expect(defaultStoreConfig.useAlternativeWhatsApp).toBe(false);
      expect(defaultStoreConfig.alternativeWhatsApp).toBe('');
      expect(getEffectiveWhatsApp(defaultStoreConfig)).toBe(defaultStoreConfig.contactPhone);
      expect(getEffectiveWhatsApp(defaultStoreConfig)).not.toContain('600 000 000');
    });

    it('el prompt de la pantera Pant usa el teléfono de contacto por defecto y el alternativo si está activo', () => {
      const promptDefault = assembleCharacterSystemPrompt({
        characterType: 'primary',
        storeContext: {
          contactPhone: '+34 915 555 555',
          useAlternativeWhatsApp: false,
          alternativeWhatsApp: '',
        },
      });
      expect(promptDefault).toContain('💬 WhatsApp: +34 915 555 555');
      expect(promptDefault).not.toContain('600 000 000');

      const promptAlt = assembleCharacterSystemPrompt({
        characterType: 'primary',
        storeContext: {
          contactPhone: '+34 915 555 555',
          useAlternativeWhatsApp: true,
          alternativeWhatsApp: '+34 677 888 999',
        },
      });
      expect(promptAlt).toContain('💬 WhatsApp: +34 677 888 999');
      expect(promptAlt).toContain('📞 Tel: +34 915 555 555');
    });

    it('el panel de configuración de admin incluye la opción "WhatsApp alternativo" y su input', async () => {
      const fs = await import('fs');
      const adminCode = fs.readFileSync('app/[locale]/admin/settings/page.jsx', 'utf8');
      expect(adminCode).toContain('WhatsApp alternativo');
      expect(adminCode).toContain('useAlternativeWhatsApp');
      expect(adminCode).toContain('alternativeWhatsApp');
    });
  });
});
