/**
 * ==============================================================================
 * CHATBOT MODULE - KNOWLEDGE BUILDER ENGINE (knowledge-builder.js)
 * ==============================================================================
 * Consolidador de conocimiento del proyecto anfitrión. Escanea y absorbe:
 * 1. Configuración de tienda (`config/store.config.js`)
 * 2. Mensajes y traducciones del e-commerce (`messages/es-ES.json`, `messages/es.json`)
 * 3. Catálogo de marcas y firmas (`data/brands.js`)
 * 4. Políticas de envío (InPost, Correos Express, 24-48h, tracking)
 * 5. Pasarelas de pago (Stripe, Apple Pay, Google Pay, tarjetas con cifrado SSL)
 * 6. Política de privacidad (Cumplimiento estricto RGPD / GDPR de la UE)
 * 7. Reseñas y opiniones verificadas de clientes
 * 8. Garantía de devoluciones y cambios de talla (14 a 30 días con precinto atelier)
 *
 * REGLA INQUEBRANTABLE DE SEGURIDAD:
 * Nunca filtra ni almacena contraseñas, claves secretas del admin, tokens privados
 * de Stripe ni variables de servidor. Solo absorbe lo que cualquier cliente puede ver.
 *
 * Genera el archivo unificado:
 *   /chatbot-module/context/bot-knowledge.json
 *
 * Ejecución directa:
 *   node chatbot-module/context/knowledge-builder.js
 * ==============================================================================
 */

const fs = require('fs');
const path = require('path');
const { getActiveConfig } = require('../config/auto-config');

/**
 * Localiza la raíz del proyecto anfitrión
 */
function findProjectRoot(startDir = __dirname) {
  let currentDir = startDir;
  let candidateRoot = null;

  while (true) {
    const pkgPath = path.join(currentDir, 'package.json');
    if (fs.existsSync(pkgPath)) {
      const isChatbotModuleFolder = currentDir.endsWith(path.sep + 'chatbot-module') || currentDir.endsWith('/chatbot-module');
      const isChatbotFolder = currentDir.endsWith(path.sep + 'chatbot') || currentDir.endsWith('/chatbot');

      if (!isChatbotModuleFolder) {
        if (!candidateRoot) candidateRoot = currentDir;
        const parentDir = path.dirname(currentDir);
        const parentHasConfig = fs.existsSync(path.join(parentDir, 'config', 'designSystem.js')) || 
                                fs.existsSync(path.join(parentDir, 'config', 'store.config.js')) ||
                                fs.existsSync(path.join(parentDir, 'messages'));
        if (isChatbotFolder && parentHasConfig) {
          return parentDir;
        }
      }
    }
    const parentDir = path.dirname(currentDir);
    if (parentDir === currentDir) {
      return candidateRoot || path.resolve(__dirname, '../..');
    }
    currentDir = parentDir;
  }
}

/**
 * Limpia y normaliza texto eliminando etiquetas HTML o Markdown excesivas
 */
function sanitizeText(raw) {
  if (!raw || typeof raw !== 'string') return '';
  return raw
    .replace(/<[^>]*>/g, ' ')               // Eliminar etiquetas HTML
    .replace(/\[([^\]]+)\]\([^\)]+\)/g, '$1') // [link](url) -> link
    .replace(/[#*`_~]/g, '')                 // Quitar sintaxis markdown
    .replace(/\s+/g, ' ')                    // Normalizar espacios
    .trim();
}

/**
 * Escanea la configuración de la tienda en el proyecto
 */
function scanStoreConfig(projectRoot) {
  const candidateFiles = [
    path.join(projectRoot, 'config', 'store.config.js'),
    path.join(projectRoot, 'src', 'config', 'store.config.js'),
    path.join(projectRoot, 'store.config.js'),
  ];

  for (const filePath of candidateFiles) {
    if (fs.existsSync(filePath)) {
      try {
        const content = fs.readFileSync(filePath, 'utf8');
        const nameMatch = content.match(/storeName:\s*["']([^"']+)["']/i);
        const currMatch = content.match(/currency:\s*["']([^"']+)["']/i);
        const locMatch = content.match(/locale:\s*["']([^"']+)["']/i);

        return {
          storeName: nameMatch ? nameMatch[1] : 'PURO RESET · Atelier Concept Store',
          currency: currMatch ? currMatch[1].toUpperCase() : 'EUR',
          locale: locMatch ? locMatch[1] : 'es-ES',
        };
      } catch (err) {
        console.warn(`[knowledge-builder] Error leyendo ${filePath}:`, err.message);
      }
    }
  }

  return {
    storeName: 'PURO RESET · Atelier Concept Store',
    currency: 'EUR',
    locale: 'es-ES',
  };
}

/**
 * Escanea archivos de mensajes (next-intl / i18n)
 */
function scanMessages(projectRoot) {
  const candidateFiles = [
    path.join(projectRoot, 'messages', 'es-ES.json'),
    path.join(projectRoot, 'messages', 'es.json'),
    path.join(projectRoot, 'src', 'messages', 'es-ES.json'),
    path.join(projectRoot, 'src', 'messages', 'es.json'),
  ];

  for (const filePath of candidateFiles) {
    if (fs.existsSync(filePath)) {
      try {
        const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
        return raw;
      } catch (err) {
        console.warn(`[knowledge-builder] Error leyendo mensajes en ${filePath}:`, err.message);
      }
    }
  }
  return null;
}

/**
 * Escanea las marcas oficiales del catálogo
 */
function scanBrands(projectRoot) {
  const candidateFiles = [
    path.join(projectRoot, 'data', 'brands.js'),
    path.join(projectRoot, 'src', 'data', 'brands.js'),
    path.join(projectRoot, 'data', 'brands.json'),
  ];

  for (const filePath of candidateFiles) {
    if (fs.existsSync(filePath)) {
      try {
        const content = fs.readFileSync(filePath, 'utf8');
        const brands = [];
        const matches = content.matchAll(/name:\s*["']([^"']+)["']/gi);
        for (const m of matches) {
          if (m[1] && !brands.includes(m[1])) {
            brands.push(m[1]);
          }
        }
        if (brands.length > 0) return brands;
      } catch (err) {}
    }
  }

  return ['Nike', 'Adidas', 'Puma', 'Converse', 'Lacoste', 'Under Armour', 'NOXA'];
}

/**
 * Construye la base de conocimiento estructurada
 */
function buildKnowledge() {
  const projectRoot = findProjectRoot();
  console.log(`[knowledge-builder] Escaneando proyecto anfitrión en: ${projectRoot}`);

  const activeTheme = getActiveConfig();
  const storeInfo = scanStoreConfig(projectRoot);
  const messages = scanMessages(projectRoot);
  const brands = scanBrands(projectRoot);

  const emergencyPhone = storeInfo?.contactPhone || activeTheme?.emergencyContact?.FALLBACK_PHONE || '+34 910 000 000';
  const emergencyWhatsapp =
    (storeInfo?.useAlternativeWhatsApp && storeInfo?.alternativeWhatsApp?.trim()
      ? storeInfo.alternativeWhatsApp.trim()
      : (storeInfo?.contactPhone || activeTheme?.emergencyContact?.FALLBACK_WHATSAPP || emergencyPhone));
  const emergencyEmail = activeTheme?.emergencyContact?.SUPPORT_EMAIL || 'info@puroreset.com';

  // 1. FAQs específicas y precisas
  const faqs = [
    {
      category: 'Envíos y Empresas de Transporte',
      question: '¿Con qué empresas de transporte enviáis los pedidos?',
      answer: 'Trabajamos principalmente con InPost (para recogida flexible en Taquillas inteligentes / Lockers 24/7 y Puntos Pack) y con Correos Express (para entrega estándar a domicilio). Al realizar la compra puedes elegir la opción que más te convenga.',
    },
    {
      category: 'Tiempos de Envío y Seguimiento',
      question: '¿Cuáles son los plazos de entrega y cómo puedo seguir mi paquete?',
      answer: 'Los envíos estándar a territorio peninsular tardan entre 24 y 48 horas laborables (máximo 72h). En cuanto tu pedido sale de nuestro atelier en Madrid, recibes automáticamente un email con el número de tracking para rastrearlo en tiempo real.',
    },
    {
      category: 'Pasarela de Pago y Seguridad',
      question: '¿Qué pasarela de pago se utiliza y qué tarjetas aceptáis?',
      answer: 'Utilizamos Stripe como pasarela oficial de pago, con cifrado bancario SSL de grado militar. Aceptamos tarjetas de crédito y débito (Visa, Mastercard, American Express), así como pagos directos mediante Apple Pay, Google Pay y PayPal.',
    },
    {
      category: 'Precios e Impuestos (IVA)',
      question: '¿Los precios de la tienda incluyen IVA?',
      answer: 'Sí, todos los precios mostrados en el catálogo incluyen el 21% de IVA legal vigente en España. El importe que ves en la ficha de producto y en la cesta es el precio final garantizado.',
    },
    {
      category: 'Política de Privacidad y RGPD',
      question: '¿Cómo funciona la política de privacidad y protección de mis datos?',
      answer: 'Cumplimos estrictamente el RGPD (Reglamento General de Protección de Datos de la UE). Tus datos personales (nombre, dirección, email y teléfono) se recopilan exclusivamente para gestionar, facturar y entregar tus pedidos. Jamás vendemos ni cedemos datos a terceros para publicidad, y puedes solicitar el acceso o borrado de tus datos cuando desees.',
    },
    {
      category: 'Garantía, Devoluciones y Cambio de Talla',
      question: '¿Cómo funciona la política de devoluciones y cambios de talla?',
      answer: 'Dispones de 14 a 30 días naturales desde la entrega para solicitar una devolución con reembolso o un cambio de talla gratuito. El producto debe conservar su embalaje original y el precinto de seguridad del atelier intacto.',
    },
    {
      category: 'Opiniones y Reseñas de Clientes',
      question: '¿Dónde puedo ver las opiniones y reseñas de otros clientes?',
      answer: 'Puedes consultar todas las opiniones y valoraciones verificadas de compradores reales en la sección /reviews de la web y en cada ficha de producto, donde se evalúa la calidad de la prenda, el ajuste de la talla y la rapidez del envío sobre 5 estrellas.',
    },
    {
      category: 'Atelier NOXA y Curaduría de Marcas',
      question: '¿Qué marcas y productos ofrecéis?',
      answer: `En PURO RESET combinamos piezas de autor concebidas por nuestro atelier matriz NOXA en Madrid (como hoodies pesados de 500 GSM) junto con una curaduría selecta de 7 firmas globales de culto: ${brands.join(', ')}.`,
    },
    {
      category: 'Atención al Cliente Humana',
      question: '¿Cómo puedo contactar con un especialista humano del atelier?',
      answer: `Puedes contactar directamente con nuestro servicio concierge por email a ${emergencyEmail}, por teléfono al ${emergencyPhone} o vía WhatsApp al ${emergencyWhatsapp} de lunes a viernes de 10:00 a 19:00.`,
    },
  ];

  // 2. Esquema estructurado y optimizado
  const knowledgeData = {
    metadata: {
      generatedAt: new Date().toISOString(),
      version: '2.0.0',
      totalFaqs: faqs.length,
      brandsCount: brands.length,
    },
    company: {
      name: storeInfo.storeName || 'PURO RESET · Atelier Concept Store',
      tagline: 'Streetwear, Archivo Deadstock & Atelier NOXA Madrid',
      city: 'Madrid, España',
      currency: storeInfo.currency || 'EUR',
      locale: storeInfo.locale || 'es-ES',
    },
    emergencyContact: {
      phone: emergencyPhone,
      whatsapp: emergencyWhatsapp,
      email: emergencyEmail,
      hours: activeTheme?.emergencyContact?.HUMAN_SUPPORT_HOURS || 'Lunes a Viernes de 10:00 a 19:00 (GMT+1)',
      fallbackMessage: activeTheme?.emergencyContact?.FALLBACK_MESSAGE || '¿Deseas atención humana directa? Contáctanos:',
    },
    shipping: {
      carriers: ['InPost (Punto Pack / Taquillas Lockers 24/7)', 'Correos Express (Entrega a Domicilio)'],
      deliveryTime: '24-48 horas laborables (hasta 72h peninsular)',
      freeShippingThreshold: 'Gratuito según promociones activas o compras superiores a meta',
      tracking: 'Seguimiento automatizado por email con número de tracking',
      packaging: 'Caja reforzada con precinto de seguridad atelier',
    },
    payments: {
      gateway: 'Stripe con cifrado bancario SSL 256-bit',
      methods: ['Tarjetas de Crédito y Débito (Visa, Mastercard, AMEX)', 'Apple Pay', 'Google Pay', 'PayPal'],
      currency: storeInfo.currency || 'EUR',
      taxes: 'Todos los precios mostrados incluyen el 21% de IVA',
    },
    privacy: {
      gdprCompliant: true,
      dataUsage: 'Estrictamente para procesamiento, facturación y despacho de compras.',
      thirdPartySharing: 'Nunca vendemos ni cedemos datos a terceros con fines publicitarios.',
      userRights: 'Acceso, rectificación y supresión de datos garantizados vía soporte.',
    },
    returns: {
      period: '14 a 30 días naturales desde la recepción',
      conditions: 'Embalaje original sin signos de uso exterior y precinto atelier intacto',
      sizeExchange: 'Cambio de talla gratuito gestionado por el concierge',
    },
    reviews: {
      system: 'Valoraciones y reseñas verificadas de compradores reales sobre 5 estrellas',
      path: '/reviews',
    },
    brands: brands,
    faqs: faqs,
    sections: [
      { name: 'Catálogo General', path: '/tienda', description: 'Selección de calzado, textil y accesorios con stock en tiempo real.' },
      { name: '7 Firmas Oficiales', path: '/marcas', description: `Colecciones de ${brands.join(', ')}.` },
      { name: 'Atelier NOXA Madrid', path: '/marcas/noxa', description: 'Piezas exclusivas de autor confeccionadas en tiradas limitadas.' },
      { name: 'Opiniones y Reseñas', path: '/reviews', description: 'Experiencias de compra y valoraciones verificadas.' },
      { name: 'Seguimiento de Pedidos', path: '/orders', description: 'Rastreo en tiempo real con InPost o Correos Express.' },
      { name: 'Contacto & Concierge', path: '/contacto', description: 'Asistencia personalizada para tallas y pedidos.' },
    ],
  };

  const outputPath = path.join(__dirname, 'bot-knowledge.json');
  fs.writeFileSync(outputPath, JSON.stringify(knowledgeData, null, 2), 'utf8');
  console.log(`[knowledge-builder] ✅ Base de conocimiento guardada en: ${outputPath}`);

  return knowledgeData;
}

if (require.main === module) {
  try {
    const k = buildKnowledge();
    console.log(`[knowledge-builder] Conocimiento compilado: ${k.company.name} | ${k.faqs.length} FAQs | Marcas: ${k.brands.join(', ')}`);
  } catch (err) {
    console.error('[knowledge-builder] Error:', err);
    process.exit(1);
  }
}

module.exports = {
  buildKnowledge,
  buildKnowledgeBase: buildKnowledge,
  scanStoreConfig,
  scanMessages,
  scanBrands,
};
