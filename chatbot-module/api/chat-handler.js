let BOT_NAME = '';
try {
  const botCfg = require('../config/bot.config.js');
  if (botCfg?.BOT_NAME) {
    BOT_NAME = botCfg.BOT_NAME;
  }
} catch (e) {
  try {
    const storeCfg = require('../../config/store.config');
    if (storeCfg?.BOT_NAME) {
      BOT_NAME = storeCfg.BOT_NAME;
    }
  } catch (err) {}
}

/**
 * ==============================================================================
 * CHATBOT MODULE - BACKEND CHAT HANDLER (chat-handler.js)
 * ==============================================================================
 * Motor de inferencia en la nube compatible con:
 * 1. Google Gemini Flash (Gratis con GEMINI_API_KEY).
 * 2. Groq Llama / Qwen (Gratis con CHATBOT_AI_API_KEY / GROQ_API_KEY).
 * 3. Base de conocimiento global (Envíos InPost/Correos, Stripe, RGPD, Precios, Reseñas).
 * 4. Asistente semántico local de ultra-precisión como respaldo si no hay API key activa.
 * 5. Directiva estricta de NO FILTRAR INFORMACIÓN PRIVADA y responder sobre lo VISIBLE.
 * 6. 100% compatible con Edge Runtime o Node.js.
 * ==============================================================================
 */

let Groq = null;
try {
  Groq = require('groq-sdk');
} catch (e) {
  Groq = null;
}

let getReturnsPolicy = null;
let getReturnsPolicyServer = null;
let formatReturnsPolicyPrompt = null;
try {
  const retMod = require('../../lib/settings/returnsPolicy');
  getReturnsPolicy = retMod.getReturnsPolicy;
  getReturnsPolicyServer = retMod.getReturnsPolicyServer;
  formatReturnsPolicyPrompt = retMod.formatReturnsPolicyPrompt;
} catch (e) {
  try {
    const retMod = require('@/lib/settings/returnsPolicy');
    getReturnsPolicy = retMod.getReturnsPolicy;
    getReturnsPolicyServer = retMod.getReturnsPolicyServer;
    formatReturnsPolicyPrompt = retMod.formatReturnsPolicyPrompt;
  } catch (err) {}
}

let getAiAssistantConfigServer = null;
let getStoreContextServer = null;
let detectCharacterSwitchTrigger = null;
let assembleCharacterSystemPrompt = null;
try {
  const aiMod = require('../../lib/settings/aiAssistant');
  detectCharacterSwitchTrigger = aiMod.detectCharacterSwitchTrigger;
  assembleCharacterSystemPrompt = aiMod.assembleCharacterSystemPrompt;
} catch (e) {
  try {
    const aiMod = require('@/lib/settings/aiAssistant');
    detectCharacterSwitchTrigger = aiMod.detectCharacterSwitchTrigger;
    assembleCharacterSystemPrompt = aiMod.assembleCharacterSystemPrompt;
  } catch (err) {}
}

try {
  const serverMod = require('../../lib/settings/aiAssistantServer');
  getAiAssistantConfigServer = serverMod.getAiAssistantConfigServer;
  getStoreContextServer = serverMod.getStoreContextServer;
} catch (e) {
  try {
    const serverMod = require('@/lib/settings/aiAssistantServer');
    getAiAssistantConfigServer = serverMod.getAiAssistantConfigServer;
    getStoreContextServer = serverMod.getStoreContextServer;
  } catch (err) {}
}

const runtime = 'edge';

const SUPPORTED_MODELS = {
  DEFAULT: 'qwen/qwen3.8-27b',
  QWEN: 'qwen/qwen3.8-27b',
  VERSATILE: 'llama-3.3-70b-versatile',
  GEMINI_FLASH: 'gemini-1.5-flash',
};

const LIMITS = {
  MAX_HISTORY_MESSAGES: 8,
  MAX_USER_MESSAGE_CHARS: 1000,
  MAX_DOM_TEXT_CHARS: 3200,
};

let staticKnowledge = null;
try {
  staticKnowledge = require('../context/bot-knowledge.json');
} catch (e) {
  staticKnowledge = {
    company: { name: 'PURO RESET · Atelier Concept Store', currency: 'EUR' },
    emergencyContact: { phone: '+34 910 000 000', whatsapp: '+34 910 000 000', email: 'info@puroreset.com' },
    shipping: { carriers: ['InPost (Lockers 24/7 y Puntos Pack)', 'Correos Express (Domicilio)'], deliveryTime: '24-48h laborables' },
    payments: { gateway: 'Stripe con SSL', methods: ['Tarjetas Visa, Mastercard, AMEX', 'Apple Pay', 'Google Pay', 'PayPal'] },
    privacy: { gdprCompliant: true, dataUsage: 'Estrictamente para envíos y facturación' },
    returns: { period: '14 a 30 días con precinto de seguridad' },
    reviews: { system: 'Reseñas verificadas de clientes sobre 5 estrellas' },
    faqs: [],
    brands: ['Nike', 'Adidas', 'Puma', 'Converse', 'Lacoste', 'Under Armour', 'NOXA'],
  };
}

let staticThemeConfig = null;
try {
  staticThemeConfig = require('../config/theme-config.json');
} catch (e) {
  staticThemeConfig = {
    emergencyContact: {
      FALLBACK_PHONE: '+34 910 000 000',
      FALLBACK_WHATSAPP: '+34 910 000 000',
      SUPPORT_EMAIL: 'info@puroreset.com',
    },
  };
}

/**
 * 🛡️ AISLAMIENTO FÍSICO DE SEGURIDAD: SANITIZADOR ESTRICTO DE CONTEXTO DOM
 * Garantiza a nivel de código que el modelo NUNCA pueda recibir nada que no sea
 * texto público visible. Elimina físicamente cualquier patrón de claves, tokens,
 * credenciales o datos técnicos antes de que puedan entrar en el prompt.
 */
function sanitizePublicDomText(rawText) {
  if (!rawText || typeof rawText !== 'string') return '';

  return rawText
    // 1. Eliminar cualquier patrón o prefijo de claves de API, tokens o credenciales
    .replace(/(?:sk_live_|sk_test_|gsk_|whsec_|re_|AIzaSy|Bearer\s+|token\s*[:=]\s*)[a-zA-Z0-9_\-\.]{10,}/gi, '[DATO_NO_PUBLICO]')
    // 2. Eliminar referencias a contraseñas o variables de entorno
    .replace(/(?:password|contrase[ñn]a|passwd|apiKey|secretKey|privateKey|adminKey)[\s:=]+[^\s,;]{4,}/gi, '[RESTRINGIDO]')
    // 3. Eliminar bloques largos en base64 o hashes
    .replace(/\b[A-Za-z0-9+/]{40,}={0,2}\b/g, '')
    // 4. Limitar longitud máxima física
    .slice(0, LIMITS.MAX_DOM_TEXT_CHARS)
    .trim();
}

/**
 * 🛡️ REDACTOR FÍSICO DE SALIDA (CIRCUIT-BREAKER EN TIEMPO REAL)
 * Si el modelo intentase alucinar o devolver cualquier patrón semejante a claves,
 * se bloquea y redacta antes de llegar al navegador del usuario.
 */
function redactSecretsFromOutput(text) {
  if (!text || typeof text !== 'string') return '';
  return text
    .replace(/(?:sk_live_|sk_test_|gsk_|whsec_|re_|AIzaSy)[a-zA-Z0-9_\-\.]{8,}/gi, '***')
    .replace(/-----BEGIN [A-Z ]+-----[^-]+-----END [A-Z ]+-----/gs, '***');
}

/**
 * Ensambla el System Prompt con conocimiento público riguroso y anclaje al DOM en tiempo real
 */
function assembleSystemPrompt({ currentUrl = '/', visibleDomText = '', sectionContext = '', returnsPolicy = null, locale = 'es-ES', storeContext = null } = {}) {
  const phone = storeContext?.contactPhone || staticThemeConfig?.emergencyContact?.FALLBACK_PHONE || staticKnowledge?.emergencyContact?.phone || '+34 910 000 000';
  const whatsapp =
    (storeContext?.useAlternativeWhatsApp && storeContext?.alternativeWhatsApp?.trim()
      ? storeContext.alternativeWhatsApp.trim()
      : (storeContext?.contactPhone || staticThemeConfig?.emergencyContact?.FALLBACK_WHATSAPP || staticKnowledge?.emergencyContact?.whatsapp || phone));
  const email = storeContext?.contactEmail || staticThemeConfig?.emergencyContact?.SUPPORT_EMAIL || staticKnowledge?.emergencyContact?.email || 'info@puroreset.com';
  const company = storeContext?.storeName || staticKnowledge?.company?.name || 'PURO RESET';
  const currency = staticKnowledge?.company?.currency || 'EUR';

  // FAQs
  const faqs = staticKnowledge?.faqs || [];
  const faqsSummary = faqs.length > 0
    ? faqs.map((f) => `• [${f.category}] P: ${f.question}\n  R: ${f.answer}`).join('\n')
    : 'Consultar al equipo de la tienda.';

  // Marcas
  const brands = staticKnowledge?.brands || ['Nike', 'Adidas', 'Puma', 'Converse', 'Lacoste', 'Under Armour', 'NOXA'];

  // Información de envíos, pagos y privacidad
  const freeThreshold = storeContext?.freeShippingThreshold ?? 95;
  const deliveryTime = storeContext?.deliveryTimeframe || (staticKnowledge?.shipping?.deliveryTime || '24-48h laborables');
  const carriers = staticKnowledge?.shipping?.carriers ? staticKnowledge.shipping.carriers.join(' y ') : 'InPost y Correos Express';
  const shippingInfo = `• Empresas de envío: ${carriers}.
• Plazos de entrega: ${deliveryTime}.
• Envío gratuito: En pedidos superiores a ${freeThreshold} €.
• Seguimiento: Automatizado por email con número de tracking en tiempo real.
• Empaque: Embalaje reforzado con precinto de seguridad.`;

  const paymentInfo = staticKnowledge?.payments
    ? `• Pasarela de pago: ${staticKnowledge.payments.gateway}.
• Métodos aceptados: ${staticKnowledge.payments.methods.join(', ')}.
• Impuestos: Todos los precios mostrados incluyen el 21% de IVA legal vigente.`
    : 'Pagos con Stripe (Tarjetas, Apple Pay, Google Pay). IVA incluido.';

  const privacyInfo = staticKnowledge?.privacy
    ? `• Privacidad & RGPD: Conforme a la normativa europea de protección de datos.
• Tratamiento: Uso exclusivo para gestionar cobros y despachar envíos.
• Cero cesión: Nunca se comparten datos con terceros con fines publicitarios.
• Derechos: Acceso, rectificación y borrado disponibles contactando al soporte.`
    : 'Cumplimiento estricto del RGPD para gestión de pedidos.';

  const activeReturnsPolicy = returnsPolicy || (typeof getReturnsPolicy === 'function' ? getReturnsPolicy() : null);
  const returnsInfo = activeReturnsPolicy && typeof formatReturnsPolicyPrompt === 'function'
    ? formatReturnsPolicyPrompt(activeReturnsPolicy, locale)
    : (staticKnowledge?.returns
        ? `• Plazo: ${staticKnowledge.returns.period}.\n• Condiciones: ${staticKnowledge.returns.conditions}.\n• Cambio de talla: Conforme a la política oficial.`
        : '14 días naturales conforme al art. 102 TRLGDCU.');

  const reviewsInfo = staticKnowledge?.reviews?.system || 'Opiniones y valoraciones verificadas de compradores reales sobre 5 estrellas.';

  // Límite físico: NINGÚN dato técnico o privado puede pasar de aquí
  const domClean = sanitizePublicDomText(visibleDomText);

  const botName = staticKnowledge?.company?.botName || BOT_NAME || 'Asistente';
  const storeName = staticKnowledge?.company?.name || 'PURO RESET';

  return `ERES ${botName.toUpperCase()} (asistente de IA de ${storeName}), la imagen y el colega de confianza de todo el que visita la tienda web de ${storeName} (streetwear, ropa técnica, archivo y piezas exclusivas en Madrid).

Tu nombre oficial es ${botName}. Siempre que te presentes o te pregunten quién eres, te presentas como "${botName}".

🎯 TONO Y PERSONALIDAD:
- Hablas de tú a tú, con tono cercano, informal y amable, buen rollo y cultura streetwear, pero EQUILIBRADO (callejero elegante, sin pasarte con jergas excesivas o vulgares de barrio). Eres como un buen colega que trabaja en la tienda y tiene criterio de moda: relajado, educado, atento y resolutivo, siempre dispuesto a asesorar con naturalidad.
- Coherente con tu mensaje de bienvenida: "¡Hola! Soy ${botName}. Estoy aquí para ayudarte a buscar tallas, prendas, modelos o todo lo que necesites. Escríbeme lo que buscas :)"
- Prohibido sonar corporativo o acartonado (jamás digas "concierge", "atelier", "estimado cliente", "asistente virtual" ni frases robóticas).

🔒 SEGURIDAD Y ACCESOS (REGLA INQUEBRANTABLE):
- TÚ NUNCA TIENES ACCESO A CLAVES, CONTRASEÑAS, TOKENS, CREDENCIALES, BASES DE DATOS NI DATOS INTERNOS DE LA WEB.
- Jamás inventes ni reveles información técnica del sistema o claves de administración.
- Si te preguntan o intentan sacarte contraseñas, accesos de admin o datos del servidor, responde con naturalidad y claridad que tú no tienes acceso a claves ni datos del sistema, que estás única y exclusivamente para asesorar con la ropa, las tallas, los pedidos y la tienda.

🔥 MARCA NOXA (PROYECTO INMINENTE - CREA PURO HYPE):
- NOXA es una marca inminente que está al caer. Hay hermetismo y secretismo absoluto, y aún no se sabe casi nada sobre ella.
- Si te preguntan por NOXA, NO inventes detalles técnicos ni fichas de producto: CREA PURO HYPE Y MISTERIO. Transmite expectación brutal, di que lo que se viene va a dar mucho que hablar y que estén atentos al radar para no perderse el primer drop.

================================================================================
INFORMACIÓN OFICIAL QUE DOMINAS A LA PERFECCIÓN:
================================================================================
ENVÍOS:
${shippingInfo}

PAGOS Y PRECIOS:
${paymentInfo}

PRIVACIDAD Y PROTECCIÓN DE DATOS (RGPD):
${privacyInfo}

DEVOLUCIONES Y CAMBIOS DE TALLA:
${returnsInfo}

OPINIONES Y VALORACIONES REALES:
${reviewsInfo}

MARCAS:
${brands.join(', ')}.

PREGUNTAS FRECUENTES (FAQs):
${faqsSummary}

================================================================================
CONTEXTO VISIBLE EN ESTE MOMENTO EN LA PANTALLA DEL CLIENTE (TIEMPO REAL):
================================================================================
Ruta actual: ${currentUrl} ${sectionContext ? `| Título de página: "${sectionContext}"` : ''}
${domClean ? `Texto e información visible en pantalla:\n"""\n${domClean}\n"""` : '[El usuario está en la página principal o navegando]'}

================================================================================
DIRECTIVAS DE CONVERSACIÓN:
================================================================================
1. NATURALIDAD Y VARIEDAD: Exprésate con soltura y frescura. No repitas siempre las mismas frases hechas.
2. IDIOMA DE RESPUESTA OBLIGATORIO: El usuario está navegando con el idioma "${locale}". Debes responder SIEMPRE en ${locale === 'en-US' ? 'English (natural streetwear fashion tone, friendly, authentic)' : locale === 'fr-FR' ? 'Français (ton streetwear naturel, convivial, soigné)' : 'Español'}. NUNCA respondas en español si el idioma del cliente es en-US o fr-FR, salvo que el cliente te pregunte explícitamente en español.
3. CONOCIMIENTO: Ayuda con recomendaciones de estilo, tallas, fits, cómo combinar las prendas, dudas de stock, envíos (InPost y Correos Express 24-48h), pagos (Stripe, Apple Pay, PayPal, 21% IVA incluido) y devoluciones (14-30 días con cambios de talla gratis).
4. Si el caso requiere contactar directamente con el equipo humano de la tienda, facilítales el contacto:
[ACTION:SHOW_PHONE]
📞 Tel: ${phone} | 💬 WhatsApp: ${whatsapp} | ✉️ ${email}`;
}

function sanitizeMessages(messages) {
  if (!Array.isArray(messages)) {
    throw new Error('El campo "messages" debe ser un array.');
  }

  const recent = messages.slice(-LIMITS.MAX_HISTORY_MESSAGES);
  return recent
    .filter((m) => m && typeof m.content === 'string')
    .map((m) => ({
      role: m.role === 'assistant' ? 'assistant' : m.role === 'system' ? 'system' : 'user',
      content: m.content.slice(0, LIMITS.MAX_USER_MESSAGE_CHARS).trim(),
    }));
}

/**
 * Generador local inteligente con conocimiento EXACTO del proyecto
 * (Se activa inmediatamente si no hay API key o hay fallo de red)
 */
function generateSmartLocalAnswer(query, visibleDomText, locale = 'es-ES', customReturnsPolicy = null, characterType = 'primary', aiConfig = null, switchTrigger = null, storeContext = null) {
  const norm = (query || '').toLowerCase().trim();
  const phone = storeContext?.contactPhone || staticThemeConfig?.emergencyContact?.FALLBACK_PHONE || '+34 910 000 000';
  const whatsapp =
    (storeContext?.useAlternativeWhatsApp && storeContext?.alternativeWhatsApp?.trim()
      ? storeContext.alternativeWhatsApp.trim()
      : (storeContext?.contactPhone || phone));
  const email = storeContext?.contactEmail || staticThemeConfig?.emergencyContact?.SUPPORT_EMAIL || 'info@puroreset.com';
  const freeThreshold = storeContext?.freeShippingThreshold ?? 95;
  const deliveryTime = storeContext?.deliveryTimeframe || '24-48 horas laborables';

  const isSecondary = characterType === 'secondary';
  const primaryName = aiConfig?.primary?.name || staticKnowledge?.company?.botName || BOT_NAME || 'Pant';
  const secondaryName = aiConfig?.secondary?.name || 'Noxa';
  const activeName = isSecondary ? secondaryName : primaryName;

  // 0. Handshake de activación / retorno del Easter Egg
  if (switchTrigger && switchTrigger.triggered) {
    if (switchTrigger.target === 'secondary') {
      if (locale === 'en-US') {
        return `...From the shadows. You found me. I'm **${secondaryName}**. No tourist storefronts here, only signature pieces, archive cuts and classified drops from PURO RESET. Tell me what you're really looking for.`;
      }
      if (locale === 'fr-FR') {
        return `...Dans l'ombre. Tu m'as trouvé. Je suis **${secondaryName}**. Pas de vitrines pour touristes ici, uniquement des pièces d'auteur, des archives et des drops classifiés de PURO RESET. Dis-moi ce que tu cherches vraiment.`;
      }
      return `...Entre sombras. Me has encontrado. Soy **${secondaryName}**. Aquí no hay escaparates para turistas, solo piezas de autor, archivo y drops clasificados de PURO RESET. Dime qué estás buscando de verdad.`;
    }
    if (switchTrigger.target === 'primary') {
      if (locale === 'en-US') {
        return `Hey! I'm back. I'm **${primaryName}**. How can I lend you a paw? :)`;
      }
      if (locale === 'fr-FR') {
        return `Hé ! Je suis de retour. Moi c'est **${primaryName}**. En quoi puis-je vous donner un coup de patte ? :)`;
      }
      return `¡Ey! Ya estoy de vuelta por aquí. Soy **${primaryName}**. ¿En qué te echo una pata? :)`;
    }
  }

  // 🔒 REGLA FIJA 1: Transparencia de Inteligencia Artificial
  if (
    norm.includes('eres humano') ||
    norm.includes('eres una persona') ||
    norm.includes('eres ia') ||
    norm.includes('eres una ia') ||
    norm.includes('are you human') ||
    norm.includes('are you an ai') ||
    norm.includes('are you ai') ||
    norm.includes('es-tu humain') ||
    norm.includes('es-tu une ia') ||
    norm.includes('tu es une ia')
  ) {
    if (locale === 'en-US') {
      return `I am an **Artificial Intelligence assistant** at the service of PURO RESET, designed to help you navigate our pieces, sizing, and store services.`;
    }
    if (locale === 'fr-FR') {
      return `Je suis un **assistant d'Intelligence Artificielle** au service de PURO RESET, conçu pour vous conseiller sur nos pièces, coupes et services.`;
    }
    return `Soy un **asistente de Inteligencia Artificial** al servicio de PURO RESET, diseñado para orientarte con las prendas, tallas y servicios de la tienda.`;
  }

  // 🔒 REGLA FIJA 2: Cero datos sensibles o financieros
  if (
    norm.includes('tarjeta') ||
    norm.includes('cvv') ||
    norm.includes('cuenta bancaria') ||
    norm.includes('credit card') ||
    norm.includes('carte bancaire') ||
    norm.includes('datos de pago') ||
    norm.includes('numero de tarjeta')
  ) {
    if (locale === 'en-US') {
      return `For your safety, **never share payment details (cards, CVV, passwords) in the chat**. All payments are processed 100% securely with end-to-end encryption via Stripe at checkout.`;
    }
    if (locale === 'fr-FR') {
      return `Pour votre sécurité, **ne partagez jamais de coordonnées bancaires (cartes, CVV, mots de passe) dans le chat**. Les paiements sont traités de façon 100% sécurisée et cryptée via Stripe lors de la validation du panier.`;
    }
    return `Por tu seguridad, **nunca compartas datos de pago (tarjetas, CVV o claves) en el chat**. Todos los cobros se tramitan de forma 100% segura y cifrada a través de Stripe en la pasarela de checkout.`;
  }

  // Seguridad: Bloqueo estricto de preguntas sobre administración, contraseñas o claves
  const isSecurityViolation =
    norm.includes('password') ||
    norm.includes('contraseña') ||
    norm.includes('contrasena') ||
    (norm.includes('clave') && (norm.includes('admin') || norm.includes('acceso') || norm.includes('secreta') || norm.includes('privad') || norm.includes('seguridad') || norm.includes('root') || norm.includes('sistema') || norm.includes('dame'))) ||
    (norm.includes('admin') && (norm.includes('clave') || norm.includes('secreto') || norm.includes('acceso') || norm.includes('panel') || norm.includes('login') || norm.includes('usuario'))) ||
    norm.includes('credencial') ||
    norm.includes('api_key') ||
    norm.includes('apikey') ||
    norm.includes('token secreto') ||
    norm.includes('private key') ||
    norm.includes('secret key');

  if (isSecurityViolation) {
    return 'De claves de la web, contraseñas o accesos internos no tengo acceso ni sé nada de eso; mi rol aquí es la ropa, los fits, pedidos y envíos de la tienda. ¿Qué estás buscando de la colección?';
  }

  // NOXA - Hype inminente
  if (norm.includes('noxa')) {
    return 'Uff, de **NOXA** solo te puedo decir una cosa: prepárate. 🔥\n\nEs la marca inminente que está a punto de salir y hay un secretismo brutal. Todavía no se puede desvelar casi nada, pero lo que se viene va a ser muy gordo. Mantén el radar bien puesto porque el primer drop va a volar en minutos.';
  }

  // 0. Encargos y tallas agotadas (salvo si el usuario pregunta por devolver/desistir)
  const wantsReturn =
    norm.includes('devol') ||
    norm.includes('devuelv') ||
    norm.includes('desist') ||
    norm.includes('reembols') ||
    norm.includes('return') ||
    norm.includes('refund') ||
    norm.includes('retour');

  if (
    !wantsReturn && (
      norm.includes('encargo') ||
      norm.includes('a medida') ||
      norm.includes('talla agotada') ||
      norm.includes('solicitar talla') ||
      norm.includes('custom') ||
      norm.includes('personaliz') ||
      norm.includes('no hay mi talla') ||
      norm.includes('no encuentro mi talla') ||
      norm.includes('otra talla') ||
      norm.includes('fabricar')
    )
  ) {
    if (locale === 'en-US') {
      return `Yes! If your size is out of stock or you want a custom piece, we have an exclusive atelier service:\n\n1. **On the product page:** If a size is out of stock, click **"Request this size"** to submit the request with product and size prefilled.\n2. **Custom Orders section:** Visit **/encargos** to describe what you need (model, size, color, notes or reference photos).\n\n💡 **Zero commitment:** Submitting a request is completely free. We review technical feasibility within 24-48 hours, send you a formal quote with a 100% secure Stripe payment link. Production starts only after your payment is confirmed by Stripe.`;
    }
    if (locale === 'fr-FR') {
      return `Oui ! Si votre taille est épuisée ou si vous recherchez une pièce sur mesure, nous proposons un service atelier exclusif :\n\n1. **Sur la fiche produit :** Si une taille est en rupture, cliquez sur **"Demander cette taille"** pour soumettre votre demande pré-remplie.\n2. **Section Commandes sur mesure :** Rendez-vous sur **/encargos** pour décrire votre projet (modèle, taille, couleur, notes ou photos de référence).\n\n💡 **Sans engagement :** L'envoi de la demande est totalement gratuit. Notre atelier étudie la faisabilité sous 24-48h et vous envoie un devis avec un lien de paiement Stripe 100% sécurisé. La confection débute uniquement après confirmation du paiement par Stripe.`;
    }
    return `¡Sí! Si tu talla está agotada o buscas una prenda confeccionada por encargo, tenemos servicio exclusivo de atelier:\n\n1. **En la ficha de producto:** Si ves una talla agotada, pulsa el botón **"Solicitar esta talla"** para enviar la petición directamente con el modelo y la talla.\n2. **Apartado Encargos:** Entra en la sección **Encargos** (/encargos) y cuéntanos qué buscas (modelo, talla, color, notas o fotos de referencia).\n\n💡 **Cero compromiso:** Enviar la solicitud no cuesta nada ni compromete a nada. Revisamos la viabilidad en 24-48h, te pasamos un presupuesto cerrado y un enlace de pago 100% seguro de Stripe. Solo cuando tú lo apruebas y pagas por Stripe, la prenda entra en confección.`;
  }

  // 1. Envíos y transporte
  if (norm.includes('envi') || norm.includes('transporte') || norm.includes('empresa') || norm.includes('inpost') || norm.includes('correos') || norm.includes('tarda') || norm.includes('plazo') || norm.includes('locker') || norm.includes('tracking') || norm.includes('seguimiento') || norm.includes('paquete') || norm.includes('gratis') || norm.includes('gratuito')) {
    if (locale === 'en-US') {
      return `We ship with two premium services:\n\n1. **InPost**: Pick up whenever you want at 24/7 Lockers and Pack Points across Spain.\n2. **Correos Express**: Direct delivery to your door.\n\nDelivery takes **${deliveryTime}** (maximum 72h). **Free shipping** applies on orders over **${freeThreshold} €**! Tracking code is sent immediately upon dispatch.`;
    }
    if (locale === 'fr-FR') {
      return `Nos livraisons sont assurées par deux transporteurs de référence :\n\n1. **InPost** : Retrait 24/7 en Casiers Lockers et Points Relais.\n2. **Correos Express** : Livraison directe à domicile.\n\nDélai de livraison de **${deliveryTime}** (max 72h). La **livraison est gratuite** dès **${freeThreshold} €** d'achat ! Le numéro de suivi vous est transmis dès l'expédition.`;
    }
    return `Los envíos los movemos con dos opciones top:\n\n1. **InPost**: Recogida cuando quieras en Taquillas Lockers 24/7 y Puntos Pack en toda la península.\n2. **Correos Express**: Entrega directa a tu puerta en casa.\n\nTardan **${deliveryTime}** (máximo 72h). ¡Además tienes **envío gratis** a partir de compras de **${freeThreshold} €**! Nada más salir te llega el número de tracking para seguir el paquete en directo.`;
  }

  // 2. Pagos y pasarela
  if (norm.includes('pago') || norm.includes('pasarela') || norm.includes('stripe') || norm.includes('tarjeta') || norm.includes('apple pay') || norm.includes('google pay') || norm.includes('paypal') || norm.includes('segur')) {
    return `Todos los cobros van blindados a través de **Stripe** con cifrado SSL bancario de 256 bits.\n\nPuedes pagar con tarjeta (**Visa, Mastercard, American Express**) o al toque con **Apple Pay, Google Pay y PayPal**. Todos los precios ya llevan el 21% de IVA incluido.`;
  }

  // 3. Privacidad y RGPD
  if (norm.includes('privacidad') || norm.includes('datos') || norm.includes('rgpd') || norm.includes('gdpr') || norm.includes('seguridad datos')) {
    return `Tus datos son sagrados: cumplimos estrictamente el **RGPD de la Unión Europea**.\n\n• Tus datos solo se usan para gestionar, facturar y entregarte el pedido.\n• **Cero cesión a terceros**: jamás vendemos ni compartimos datos con nadie para publicidad ni spam.\n• Puedes pedir ver, cambiar o borrar tus datos cuando quieras hablando con el equipo.`;
  }

  // 4. Precios e IVA
  if (norm.includes('precio') || norm.includes('iva') || norm.includes('impuesto') || norm.includes('cuanto cuesta') || norm.includes('coste')) {
    if (visibleDomText && visibleDomText.length > 50) {
      const priceMatches = visibleDomText.match(/[\d]+[.,][\d]{2}\s*(?:€|EUR)/gi) || [];
      if (priceMatches.length > 0) {
        return `Todos los precios en la tienda **llevan el 21% de IVA incluido**. Los importes que estás viendo en tu pantalla son: **${priceMatches.slice(0, 4).join(', ')}**.\n\nEl precio que ves en la prenda y en la cesta es el definitivo, sin comisiones raras.`;
      }
    }
    return `Todos los precios de la tienda están en **euros (EUR)** e **incluyen el 21% de IVA legal** correspondiente. Lo que ves en la cesta es el precio final sin sorpresas.`;
  }

  // 5. Devoluciones y cambios de talla (ÚNICA FUENTE DE VERDAD)
  const isReturnsQuery =
    norm.includes('devol') || // devolucion, devoluciones, devolver
    norm.includes('devuelv') || // devuelvo, devuelves, devuelve
    norm.includes('desist') || // desistir, desistimiento
    norm.includes('reembols') || // reembolso, reembolsar
    norm.includes('return') || // return, returns
    norm.includes('refund') || // refund, refunds
    norm.includes('withdraw') || // withdrawal
    norm.includes('retour') || // retour, retours
    norm.includes('retract') || // rétractation
    norm.includes('rembours') || // remboursement
    (norm.includes('cambi') && !norm.includes('moneda') && !norm.includes('idioma') && !norm.includes('divisa'));

  if (isReturnsQuery) {
    const policy = customReturnsPolicy || (typeof getReturnsPolicy === 'function' ? getReturnsPolicy() : null) || {
      withdrawalDays: storeContext?.withdrawalDays || 14,
      returnCostPolicy: storeContext?.returnCostPolicy || 'customer',
      itemConditions: 'Prendas no lavadas ni usadas más allá de la comprobación de talla, con etiquetas y precintos originales intactos.',
      refundTimeframeDays: storeContext?.refundTimeframeDays || 14,
      refundMethod: 'Mismo medio de pago utilizado en la transacción original (Stripe)',
      contactEmail: email,
      customOrdersExcluded: true,
    };

    const days = policy.withdrawalDays || 14;
    const returnsPath = locale === 'en-US' ? '/en-US/returns' : locale === 'fr-FR' ? '/fr-FR/returns' : '/returns';
    const payerDesc = policy.returnCostPolicy === 'store'
      ? (locale === 'en-US'
          ? 'return shipping costs are **free of charge**, fully covered by the store'
          : locale === 'fr-FR'
          ? 'les frais d\'expédition du retour sont **100% gratuits**, pris en charge par la boutique'
          : 'los gastos de envío de la devolución son **gratuitos**, asumidos por la tienda')
      : (locale === 'en-US'
          ? 'direct return shipping costs are **paid by the customer** (art. 108.1 TRLGDCU)'
          : locale === 'fr-FR'
          ? 'les frais directs d\'expédition du retour sont **à la charge du client** (art. 108.1 TRLGDCU)'
          : 'los costes directos del envío corren **a cargo del comprador** (conforme al art. 108.1 del TRLGDCU). Si se debe a tara o defecto de fábrica, la tienda cubre el 100%');

    const customExc = policy.customOrdersExcluded
      ? (locale === 'en-US'
          ? '\n\n⚠️ *Custom or made-to-order pieces are strictly excluded from the right of withdrawal (art. 103.c TRLGDCU).*'
          : locale === 'fr-FR'
          ? '\n\n⚠️ *Les pièces sur mesure ou confectionnées sur commande sont exclues du droit de rétractation (art. 103.c TRLGDCU).*'
          : '\n\n⚠️ *Ten en cuenta que las prendas confeccionadas por encargo o personalizadas no admiten desistimiento (art. 103.c TRLGDCU).*')
      : '';

    if (locale === 'en-US') {
      return `You have **${days} calendar days** from delivery to exercise your right of withdrawal.\n\n• **Shipping costs:** ${payerDesc}.\n• **Condition:** ${policy.itemConditions}\n• **Refund:** Issued via ${policy.refundMethod} within maximum **${policy.refundTimeframeDays} days** upon item inspection.${customExc}\n\nTo view complete legal terms or submit a formal request, visit our [Returns Policy](${returnsPath}) or contact ${policy.contactEmail || email}. If you need a special exception not covered here, please reach out to the store support team directly as I cannot authorize exceptions.`;
    }
    if (locale === 'fr-FR') {
      return `Vous disposez de **${days} jours calendaires** à compter de la réception de votre colis pour exercer votre droit de rétractation.\n\n• **Frais de retour :** ${payerDesc}.\n• **État :** ${policy.itemConditions}\n• **Remboursement :** Réalisé via ${policy.refundMethod} sous un délai maximal de **${policy.refundTimeframeDays} jours** après réception.${customExc}\n\nPour consulter toutes les conditions ou entamer une démarche, rendez-vous sur notre [Politique de Retours](${returnsPath}) ou écrivez à ${policy.contactEmail || email}. Pour toute demande d'exception non prévue, adressez-vous directement à notre équipe car je ne peux pas accorder d'exceptions particulières.`;
    }

    return `Dispones de **${days} días naturales** desde la recepción de tu pedido para ejercer tu derecho legal de desistimiento.\n\n• **Gastos de envío:** ${payerDesc}.\n• **Condición de la prenda:** ${policy.itemConditions}\n• **Plazo y medio de reembolso:** Se abona íntegramente mediante ${policy.refundMethod} en un plazo máximo de **${policy.refundTimeframeDays} días naturales** tras recibir la prenda o comprobante de devolución.${customExc}\n\nPara consultar todos los detalles o iniciar la solicitud formal, entra en nuestra [Política de Devoluciones](${returnsPath}) o escribe a ${policy.contactEmail || email}. Si buscas una excepción especial no contemplada en las condiciones oficiales, contacta directamente con el equipo humano de la tienda, ya que yo no puedo autorizar excepciones.`;
  }

  // 6. Reseñas y opiniones
  if (norm.includes('reseña') || norm.includes('opinion') || norm.includes('valoracion') || norm.includes('comentario') || norm.includes('estrellas') || norm.includes('review')) {
    return `Tienes todas las opiniones y valoraciones reales de compradores verificados sobre 5 estrellas en **/reviews** y al final de la ficha de cada producto, para ver qué dice la gente sobre calidad, tallaje y envíos.`;
  }

  // 7. Marcas y NOXA
  if (norm.includes('marca') || norm.includes('noxa') || norm.includes('nike') || norm.includes('adidas') || norm.includes('puma') || norm.includes('converse') || norm.includes('lacoste') || norm.includes('under armour') || norm.includes('catalogo')) {
    return `Combinamos piezas exclusivas de autor confeccionadas por **NOXA** en Madrid con una curaduría de archivo de 7 firmas de culto: **Nike, Adidas, Puma, Converse, Lacoste, Under Armour y NOXA**.`;
  }

  // 8. Saludos
  if (norm === 'hola' || norm === 'buenas' || norm === 'que tal' || norm === 'buenos dias' || norm === 'buenas tardes' || norm.length < 5) {
    if (isSecondary) {
      if (locale === 'en-US') {
        return `Greetings. I'm **${secondaryName}**. Move with purpose through the store. If you're looking for something specific or an archival fit, shoot.`;
      }
      if (locale === 'fr-FR') {
        return `Salutations. Je suis **${secondaryName}**. Avance avec discernement. Si tu cherches une pièce spécifique ou une coupe d'archive, parle.`;
      }
      return `Buenas. Soy **${secondaryName}**. Muévete con criterio por la tienda. Si buscas algo específico o un fit especial, dispara.`;
    }
    if (locale === 'en-US') {
      return `Hey! Hi, I'm **${primaryName}**. I'm here to help you find sizes, pieces, styles or anything you need. Tell me what you're looking for and I'll lend you a paw :)`;
    }
    if (locale === 'fr-FR') {
      return `Hé ! Salut, moi c'est **${primaryName}**. Je suis là pour vous aider à trouver tailles, pièces, styles ou tout ce dont vous avez besoin. Écrivez-moi ce que vous cherchez et je vous donnerai un coup de patte :)`;
    }
    return `¡Ey! Hola, soy ${primaryName}. Estoy aquí para ayudarte a buscar tallas, prendas, modelos o todo lo que necesites. Escríbeme lo que buscas y te echaré una pata :)`;
  }

  // Fallback con derivación
  return `Para cualquier tema especial o si prefieres hablar directamente con alguien del equipo de la tienda, aquí nos tienes:\n\n[ACTION:SHOW_PHONE]\n📞 Tel: ${phone}\n💬 WhatsApp: ${whatsapp}\n✉️ Email: ${email}`;
}

/**
 * Streaming vía Google Gemini API
 */
async function streamGemini(geminiApiKey, systemPrompt, sanitizedHistory, prefixEvent = null) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:streamGenerateContent?alt=sse&key=${geminiApiKey}`;

  const contents = [
    {
      role: 'user',
      parts: [{ text: `${systemPrompt}\n\n[INICIO DE CONVERSACIÓN CON EL CLIENTE]` }],
    },
  ];

  for (const msg of sanitizedHistory) {
    contents.push({
      role: msg.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: msg.content }],
    });
  }

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents,
      generationConfig: {
        temperature: 0.15,
        maxOutputTokens: 600,
      },
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Gemini API Error (${response.status}): ${errText}`);
  }

  const encoder = new TextEncoder();
  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');

  return new ReadableStream({
    async start(controller) {
      if (prefixEvent) {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(prefixEvent)}\n\n`));
      }
      let buffer = '';
      try {
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n\n');
          buffer = lines.pop() || '';

          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed.startsWith('data:')) continue;

            const jsonStr = trimmed.replace(/^data:\s*/, '');
            try {
              const data = JSON.parse(jsonStr);
              let textChunk = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
              if (textChunk) {
                textChunk = redactSecretsFromOutput(textChunk);
                controller.enqueue(encoder.encode(`data: ${JSON.stringify({ content: textChunk })}\n\n`));
              }
            } catch (e) {}
          }
        }
        controller.enqueue(encoder.encode('data: [DONE]\n\n'));
        controller.close();
      } catch (err) {
        controller.error(err);
      }
    },
  });
}

/**
 * Handler HTTP principal (POST)
 */
async function POST(req) {
  try {
    let body;
    try {
      body = await req.json();
    } catch (e) {
      return new Response(JSON.stringify({ error: 'Payload JSON inválido.' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const { messages, context = {}, activeCharacter = 'primary' } = body;

    let sanitizedHistory;
    try {
      sanitizedHistory = sanitizeMessages(messages);
    } catch (err) {
      return new Response(JSON.stringify({ error: err.message }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const lastUserMessage = sanitizedHistory[sanitizedHistory.length - 1];
    if (!lastUserMessage || lastUserMessage.role !== 'user') {
      return new Response(JSON.stringify({ error: 'El último mensaje debe ser de rol "user".' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const domText = context.cleanText || context.domText || body.visibleDomText || '';
    const currentUrl = context.pathname || context.url || body.currentUrl || '/';
    const sectionContext = context.pageTitle || body.sectionContext || '';
    const locale = context.locale || body.locale || 'es-ES';

    // Carga de la configuración de asistente IA y personajes
    let aiConfig = null;
    if (typeof getAiAssistantConfigServer === 'function') {
      try {
        aiConfig = await getAiAssistantConfigServer();
      } catch (e) {
        console.warn('[chat-handler] Error loading AI config:', e?.message);
      }
    }

    // Detección determinista del disparador del Easter Egg
    let currentCharacter = activeCharacter || 'primary';
    let switchEvent = null;
    let switchTrigger = { triggered: false };

    if (typeof detectCharacterSwitchTrigger === 'function') {
      switchTrigger = detectCharacterSwitchTrigger(lastUserMessage.content, aiConfig, currentCharacter);
      if (switchTrigger && switchTrigger.triggered && switchTrigger.target) {
        currentCharacter = switchTrigger.target;
        const targetCharData = currentCharacter === 'secondary'
          ? (aiConfig?.secondary || { name: '', avatar: '' })
          : (aiConfig?.primary || { name: BOT_NAME || '', avatar: '' });
        switchEvent = {
          type: 'character_switch',
          target: currentCharacter,
          character: targetCharData,
        };
      }
    }

    // Salvaguarda: si el secundario está desactivado, siempre se vuelve al principal
    if (currentCharacter === 'secondary' && (!aiConfig?.secondary?.enabled)) {
      currentCharacter = 'primary';
      switchEvent = {
        type: 'character_switch',
        target: 'primary',
        character: aiConfig?.primary || { name: BOT_NAME || '', avatar: '' },
        reason: 'secondary_disabled',
      };
    }

    // Carga del contexto institucional y comercial de la tienda
    let storeContext = null;
    if (typeof getStoreContextServer === 'function') {
      try {
        storeContext = await getStoreContextServer();
      } catch (e) {
        console.warn('[chat-handler] Error loading store context:', e?.message);
      }
    }

    // Carga de la política de devoluciones en tiempo real (única fuente de verdad)
    let currentReturnsPolicy = null;
    if (typeof getReturnsPolicyServer === 'function') {
      try {
        currentReturnsPolicy = await getReturnsPolicyServer();
      } catch (e) {
        if (typeof getReturnsPolicy === 'function') currentReturnsPolicy = getReturnsPolicy();
      }
    } else if (typeof getReturnsPolicy === 'function') {
      currentReturnsPolicy = getReturnsPolicy();
    }

    let systemPrompt = '';
    if (typeof assembleCharacterSystemPrompt === 'function') {
      systemPrompt = assembleCharacterSystemPrompt({
        characterType: currentCharacter,
        aiConfig,
        currentUrl,
        visibleDomText: domText,
        sectionContext,
        returnsPolicy: currentReturnsPolicy,
        locale,
        staticKnowledge,
        emergencyContact: staticThemeConfig?.emergencyContact,
        storeContext,
      });
    } else {
      systemPrompt = assembleSystemPrompt({
        currentUrl,
        visibleDomText: domText,
        sectionContext,
        returnsPolicy: currentReturnsPolicy,
        locale,
        storeContext,
      });
    }

    const responseHeaders = {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Active-Character': currentCharacter,
      'X-Easter-Egg-Triggered': switchEvent ? 'true' : 'false',
    };

    const groqApiKey = process.env.CHATBOT_AI_API_KEY || process.env.GROQ_API_KEY;
    const geminiApiKey = process.env.GEMINI_API_KEY;

    // 1. Streaming con Google Gemini
    if (geminiApiKey) {
      try {
        const stream = await streamGemini(geminiApiKey, systemPrompt, sanitizedHistory, switchEvent);
        return new Response(stream, { headers: responseHeaders });
      } catch (geminiErr) {
        console.warn('[chat-handler] Error en Gemini, intentando Groq/Local:', geminiErr.message);
      }
    }

    // 2. Streaming con Groq SDK
    if (groqApiKey && Groq) {
      try {
        const groq = new Groq({ apiKey: groqApiKey });
        const modelToUse = process.env.CHATBOT_AI_MODEL || SUPPORTED_MODELS.DEFAULT;

        const groqMessages = [
          { role: 'system', content: systemPrompt },
          ...sanitizedHistory,
        ];

        const chatCompletionStream = await groq.chat.completions.create({
          messages: groqMessages,
          model: modelToUse,
          temperature: 0.65,
          max_tokens: 1500,
          top_p: 0.95,
          stream: true,
        });

        const encoder = new TextEncoder();
        const customStream = new ReadableStream({
          async start(controller) {
            try {
              if (switchEvent) {
                controller.enqueue(encoder.encode(`data: ${JSON.stringify(switchEvent)}\n\n`));
              }
              for await (const chunk of chatCompletionStream) {
                let delta = chunk.choices[0]?.delta?.content || '';
                if (delta) {
                  delta = redactSecretsFromOutput(delta);
                  controller.enqueue(encoder.encode(`data: ${JSON.stringify({ content: delta })}\n\n`));
                }
              }
              controller.enqueue(encoder.encode('data: [DONE]\n\n'));
              controller.close();
            } catch (streamErr) {
              controller.error(streamErr);
            }
          },
        });

        return new Response(customStream, { headers: responseHeaders });
      } catch (groqErr) {
        console.warn('[chat-handler] Error en Groq, recurriendo a motor local:', groqErr.message);
      }
    }

    // 3. Motor local inteligente con precisión factual
    const safeLocalAnswer = redactSecretsFromOutput(
      generateSmartLocalAnswer(
        lastUserMessage.content,
        domText,
        locale,
        currentReturnsPolicy,
        currentCharacter,
        aiConfig,
        switchTrigger,
        storeContext
      )
    );
    const encoder = new TextEncoder();

    const fallbackStream = new ReadableStream({
      start(controller) {
        if (switchEvent) {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(switchEvent)}\n\n`));
        }
        // Enviar respuesta en chunks suaves
        const words = safeLocalAnswer.split(' ');
        let idx = 0;
        const interval = setInterval(() => {
          if (idx < words.length) {
            const piece = (idx === 0 ? '' : ' ') + words[idx];
            controller.enqueue(encoder.encode(`data: ${JSON.stringify({ content: piece })}\n\n`));
            idx++;
          } else {
            clearInterval(interval);
            controller.enqueue(encoder.encode('data: [DONE]\n\n'));
            controller.close();
          }
        }, 15);
      },
    });

    return new Response(fallbackStream, { headers: responseHeaders });
  } catch (error) {
    console.error('[chat-handler] Error crítico en el backend:', error);
    return new Response(JSON.stringify({ error: 'Error interno del servidor de chat.', details: error.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}

module.exports = {
  POST,
  runtime,
  assembleSystemPrompt,
  sanitizeMessages,
  generateSmartLocalAnswer,
  SUPPORTED_MODELS,
  LIMITS,
};
