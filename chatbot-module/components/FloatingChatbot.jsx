'use client';

/**
 * ==============================================================================
 * CHATBOT MODULE - FLOATING CHATBOT COMPONENT (FloatingChatbot.jsx)
 * ==============================================================================
 * Componente de interfaz de usuario React ("use client") para Next.js.
 * Optimizado para MÁXIMA VELOCIDAD Y CERO LATENCIA:
 *
 * Mejoras aplicadas:
 * 1. Caché instantánea de FAQs (0ms TTFT): Las preguntas frecuentes y saludos
 *    se resuelven inmediatamente sin petición de red.
 * 2. Desbloqueo del streaming SSE con requestAnimationFrame (renderizado a 60fps
 *    sin saturar el hilo principal de React).
 * 3. Medidor de rendimiento en consola: Registra el TTFT exacto (ms).
 * 4. Extracción del DOM comprimida y cacheada por URL (dom-extractor.js).
 * 5. Tarjeta interactiva de derivación telefónica ([ACTION:SHOW_PHONE]).
 * ==============================================================================
 */

import React, { useState, useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import {
  MessageCircle,
  X,
  Send,
  Phone,
  MessageSquare,
  Sparkles,
  RotateCcw,
  ExternalLink,
  ChevronDown,
  Bot,
  User,
  AlertCircle,
  HelpCircle,
  Zap,
} from 'lucide-react';
import { extractVisibleDOMContent } from '../context/dom-extractor';
import { useI18n } from '@/hooks/useI18n';
import { useStoreConfig } from '@/contexts/StoreConfigContext';
import { BOT_NAME } from '@/config/store.config';

// Carga estática de configuración y base de conocimiento
let defaultGeneratedConfig = {
  theme: {
    colors: {
      primary: '#0f172a',
      primaryForeground: '#ffffff',
      secondary: '#f1f5f9',
      secondaryForeground: '#0f172a',
      background: '#ffffff',
      foreground: '#0f172a',
      muted: '#64748b',
      accent: '#2563eb',
      border: '#e2e8f0',
    },
    borderRadius: { widget: '16px', bubble: '12px', button: '9999px' },
    typography: { fontFamily: 'inherit' },
  },
  emergencyContact: {
    FALLBACK_PHONE: '+34 910 000 000',
    FALLBACK_WHATSAPP: '+34 910 000 000',
  },
  widgetSettings: {
    title: 'PURO RESET',
    subtitle: 'Asistente de la tienda • Activo',
    welcomeMessage: '¡Hola! Estoy aquí para ayudarte a buscar tallas, prendas, modelos o resolver cualquier duda sobre tus pedidos.',
    suggestedQuestions: [
      '¿Con qué empresas de transporte enviáis?',
      '¿Cómo pago con Stripe o Apple Pay?',
      '¿Cómo cuidáis mi privacidad (RGPD)?',
      '¿Cuánto tardan los envíos y cómo devolver?',
      '¿Dónde ver las opiniones de otros clientes?',
    ],
  },
};

let defaultKnowledge = { faqs: [], products: [] };

try {
  const loadedConfig = require('../config/theme-config.json');
  if (loadedConfig && loadedConfig.theme) {
    defaultGeneratedConfig = loadedConfig;
  }
} catch (e) {}

try {
  const loadedKnowledge = require('../context/bot-knowledge.json');
  if (loadedKnowledge && loadedKnowledge.faqs) {
    defaultKnowledge = loadedKnowledge;
  }
} catch (e) {}

/**
 * Normalizador de consultas para búsqueda en caché local (0ms)
 */
function normalizeQuery(text) {
  return (text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[¿?¡!.,:;]/g, '')
    .trim();
}

/**
 * Busca respuestas instantáneas en la caché de FAQs y catálogo (0ms)
 */
function findInstantFaqAnswer(query, faqs = [], emergencyPhone, emergencyWhatsapp) {
  const normalized = normalizeQuery(query);
  if (!normalized || normalized.length < 5) return null;

  // 1. Coincidencia exacta con la pregunta de la FAQ (chips rápidos)
  for (const faq of faqs) {
    const qNorm = normalizeQuery(faq.question);
    if (qNorm === normalized) {
      return faq.answer;
    }
    if (normalized.length >= 15 && normalized.includes(qNorm)) {
      return faq.answer;
    }
  }

  // 2. Coincidencias temáticas explícitas (0ms TTFT)
  if (normalized.length >= 8) {
    if (normalized.includes('tiempo de envio') || normalized.includes('cuanto tarda el envio') || normalized.includes('plazos de entrega') || normalized.includes('empresa de envio') || normalized.includes('empresas de transporte')) {
      return 'Los envíos los movemos con dos opciones top:\n\n1. **InPost**: Recogida cuando quieras en Taquillas Lockers 24/7 y Puntos Pack.\n2. **Correos Express**: Directo a tu puerta en casa.\n\nTardan entre **24 y 48h laborables** y te pasamos el tracking para que lo tengas fichado en todo momento.';
    }
    if (normalized.includes('politica de devoluc') || normalized.includes('como devolver') || normalized.includes('devolver un producto') || normalized.includes('cambio de talla')) {
      return 'Tranqui: dispones de **14 a 30 días** desde que te llega para devolverlo o pedir un **cambio de talla gratuito**. Solo asegúrate de conservar el embalaje y el precinto intacto.';
    }
    if (normalized.includes('formas de pago') || normalized.includes('metodos de pago') || normalized.includes('pasarela de pago') || normalized.includes('como puedo pagar') || normalized.includes('tarjetas aceptadas')) {
      return 'Los cobros van blindados mediante **Stripe** con cifrado SSL bancario. Puedes pagar con tarjeta (**Visa, Mastercard, American Express**) o al instante con **Apple Pay, Google Pay y PayPal**. Todos los precios ya llevan el 21% de IVA incluido.';
    }
    if (normalized.includes('politica de privacidad') || normalized.includes('proteccion de datos') || normalized.includes('rgpd') || normalized.includes('gdpr')) {
      return 'Tus datos son sagrados: cumplimos estrictamente el **RGPD de la UE**. Solo usamos tus datos para hacerte llegar el paquete y facturar. Jamás le vendemos ni cedemos datos a nadie para publicidad ni spam.';
    }
    if (normalized.includes('resenas') || normalized.includes('opiniones') || normalized.includes('valoraciones') || normalized.includes('estrellas')) {
      return 'Puedes ver todas las opiniones reales de la gente en **/reviews** o al final de la ficha de cualquier producto, con valoraciones sobre 5 estrellas de compradores de verdad.';
    }
  }

  return null;
}

/**
 * Evalúa si una ruta coincide con los patrones de `allowedSections`
 */
function isPathAllowed(currentPath, allowedSections) {
  if (!allowedSections || !Array.isArray(allowedSections) || allowedSections.length === 0) {
    return true;
  }
  return allowedSections.some((pattern) => {
    if (pattern === currentPath) return true;
    if (pattern.endsWith('*')) {
      const prefix = pattern.slice(0, -1);
      return currentPath.startsWith(prefix);
    }
    return false;
  });
}

/**
 * Saludo contextual según la sección actual
 */
function getContextualGreeting(pathname, customWelcome) {
  if (customWelcome) return customWelcome;
  if (!pathname) return defaultGeneratedConfig.widgetSettings.welcomeMessage;

  const lower = pathname.toLowerCase();
  if (lower.includes('product') || lower.includes('tienda') || lower.includes('catalogo')) {
    return '¡Hola! Veo que estás explorando la colección. Si tienes dudas con la talla, el corte o la disponibilidad, dímelo y te oriento al momento.';
  }
  if (lower.includes('cart') || lower.includes('carrito') || lower.includes('checkout')) {
    return '¿Tienes alguna duda antes de cerrar tu pedido? Te ayudo con los envíos o los métodos de pago.';
  }
  if (lower.includes('faq') || lower.includes('ayuda') || lower.includes('support')) {
    return 'Si no ves lo que buscas en las preguntas frecuentes, pregúntame directamente y te respondo al instante.';
  }
  if (lower.includes('contact') || lower.includes('contacto')) {
    return 'Si necesitas contactar con el equipo de la tienda, puedo ayudarte ahora mismo o facilitarte su teléfono o WhatsApp.';
  }
  return defaultGeneratedConfig.widgetSettings.welcomeMessage;
}

/**
 * Parser ligero para formatear markdown básico
 */
function formatMessageContent(content) {
  if (!content) return null;

  const cleanContent = content.replace(/\[ACTION:SHOW_PHONE\]/g, '').trim();
  const paragraphs = cleanContent.split('\n\n');

  return (
    <div className="space-y-2 text-sm leading-relaxed text-slate-800 dark:text-neutral-100">
      {paragraphs.map((p, idx) => {
        if (p.includes('\n- ') || p.startsWith('- ') || p.startsWith('* ')) {
          const items = p.split(/\n[-*]\s+/).filter(Boolean);
          return (
            <ul key={idx} className="list-disc pl-4 space-y-1 my-1.5 marker:text-slate-400 dark:marker:text-neutral-500">
              {items.map((item, itemIdx) => (
                <li key={itemIdx} dangerouslySetInnerHTML={{ __html: inlineMarkdown(item) }} />
              ))}
            </ul>
          );
        }

        return (
          <p key={idx} dangerouslySetInnerHTML={{ __html: inlineMarkdown(p.replace(/\n/g, '<br/>')) }} />
        );
      })}
    </div>
  );
}

function inlineMarkdown(text) {
  if (!text) return '';
  return text
    .replace(/\*\*(.*?)\*\*/g, '<strong class="font-semibold text-slate-900 dark:text-white">$1</strong>')
    .replace(/`([^`]+)`/g, '<code class="px-1 py-0.5 rounded bg-black/10 dark:bg-white/15 text-slate-900 dark:text-neutral-100 text-xs font-mono">$1</code>')
    .replace(
      /\[([^\]]+)\]\(([^)]+)\)/g,
      '<a href="$2" class="inline-flex items-center gap-0.5 underline font-medium text-orange-500 hover:text-orange-600 dark:text-orange-400 dark:hover:text-orange-300 transition-colors">$1</a>'
    );
}

export default function FloatingChatbot({
  theme = {},
  allowedSections = null,
  apiEndpoint = '/api/chat',
  initialOpen = false,
  welcomeMessage = null,
  fallbackPhone = null,
  fallbackWhatsapp = null,
}) {
  const storeConfig = useStoreConfig?.() || {};
  const aiAssistantConfig = storeConfig?.aiAssistant || {};
  const primaryConfig = aiAssistantConfig?.primary || {
    name: storeConfig?.botName || BOT_NAME || '',
    avatar: '',
  };
  const secondaryConfig = aiAssistantConfig?.secondary || {
    enabled: false,
    name: '',
    avatar: '',
  };

  const [activeCharacterType, setActiveCharacterType] = useState('primary');
  const [isMorphing, setIsMorphing] = useState(false);

  // Historiales de mensajes separados para cada personaje
  const [primaryMessages, setPrimaryMessages] = useState([]);
  const [secondaryMessages, setSecondaryMessages] = useState([]);

  // Si el secundario se desactiva con una conversación activa, volver al principal sin errores
  useEffect(() => {
    if (activeCharacterType === 'secondary' && !secondaryConfig.enabled) {
      setActiveCharacterType('primary');
    }
  }, [secondaryConfig.enabled, activeCharacterType]);

  const isSecondaryActive = activeCharacterType === 'secondary' && Boolean(secondaryConfig.enabled);
  const activeChar = isSecondaryActive ? secondaryConfig : primaryConfig;
  const activeBotName = (activeChar?.name || storeConfig?.botName || BOT_NAME || '').trim();
  const activeAvatar = (activeChar?.avatar || '').trim();

  const messages = isSecondaryActive ? secondaryMessages : primaryMessages;
  const setMessages = (updater) => {
    if (activeCharacterType === 'secondary') {
      setSecondaryMessages(updater);
    } else {
      setPrimaryMessages(updater);
    }
  };

  const triggerCharacterSwitch = (targetType) => {
    if (targetType === activeCharacterType) return;
    if (targetType === 'secondary' && !secondaryConfig.enabled) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (!prefersReducedMotion) {
      setIsMorphing(true);
      setTimeout(() => {
        setActiveCharacterType(targetType);
        setTimeout(() => setIsMorphing(false), 350);
      }, 200);
    } else {
      setActiveCharacterType(targetType);
    }
  };

  const botName = activeBotName;
  const storeName = storeConfig?.storeName || 'PURO RESET';
  const { t, translate, locale } = useI18n('Chatbot');

  const [isOpen, setIsOpen] = useState(initialOpen);
  const [input, setInput] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [currentPath, setCurrentPath] = useState('/');
  const [errorMessage, setErrorMessage] = useState(null);
  const [hasEntered, setHasEntered] = useState(false);
  const [hasInteracted, setHasInteracted] = useState(false);
  const [isClosing, setIsClosing] = useState(false);

  // Entrada progresiva suave desde el lateral al acceder a la página
  useEffect(() => {
    const timer = setTimeout(() => {
      setHasEntered(true);
    }, 350);
    return () => clearTimeout(timer);
  }, []);

  const handleOpenChat = () => {
    setHasInteracted(true);
    setIsClosing(false);
    setIsOpen(true);
  };

  const handleCloseChat = () => {
    setIsClosing(true);
    setTimeout(() => {
      setIsOpen(false);
      setIsClosing(false);
    }, 360);
  };

  const messagesEndRef = useRef(null);
  const messagesContainerRef = useRef(null);
  const inputRef = useRef(null);
  const windowRef = useRef(null);
  const accumulatedRef = useRef('');
  const rafIdRef = useRef(null);

  // Fusión de estilos
  const colors = {
    ...defaultGeneratedConfig.theme.colors,
    ...(theme.colors || {}),
  };
  const borderRadius = {
    ...defaultGeneratedConfig.theme.borderRadius,
    ...(theme.borderRadius || {}),
  };
  const emergencyPhone =
    fallbackPhone ||
    storeConfig?.contactPhone ||
    defaultGeneratedConfig.emergencyContact?.FALLBACK_PHONE ||
    '';
  const emergencyWhatsapp =
    fallbackWhatsapp ||
    (storeConfig?.useAlternativeWhatsApp && storeConfig?.alternativeWhatsApp?.trim()
      ? storeConfig.alternativeWhatsApp.trim()
      : (storeConfig?.contactPhone?.trim() || ''));
  const suggestedFaqs = defaultGeneratedConfig.widgetSettings?.suggestedQuestions || [];

  // Rastrear ruta en el cliente
  useEffect(() => {
    if (typeof window !== 'undefined') {
      setCurrentPath(window.location.pathname);
      const handleLocationChange = () => setCurrentPath(window.location.pathname);
      window.addEventListener('popstate', handleLocationChange);
      return () => window.removeEventListener('popstate', handleLocationChange);
    }
  }, []);

  // Auto-scroll
  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isStreaming, isOpen]);

  // Aislar el scroll de la conversación para que NUNCA mueva el resto de la web
  useEffect(() => {
    const win = windowRef.current;
    const msgEl = messagesContainerRef.current;
    if (!win || !isOpen) return;

    const handleWheel = (e) => {
      e.stopPropagation();

      if (!msgEl) {
        e.preventDefault();
        return;
      }

      // Si el evento ocurre fuera del contenedor de mensajes (p. ej. cabecera, input), bloquear scroll exterior
      if (!msgEl.contains(e.target) && e.target !== msgEl) {
        e.preventDefault();
        return;
      }

      const { scrollTop, scrollHeight, clientHeight } = msgEl;
      const isAtTop = scrollTop <= 0;
      const isAtBottom = scrollHeight - clientHeight - scrollTop <= 1;

      // Si se encuentra en los topes de scroll (arriba o abajo), evitar que el scroll salte a la página web externa
      if ((isAtTop && e.deltaY < 0) || (isAtBottom && e.deltaY > 0)) {
        e.preventDefault();
      }
    };

    const handleTouchMove = (e) => {
      e.stopPropagation();
    };

    win.addEventListener('wheel', handleWheel, { passive: false });
    win.addEventListener('touchmove', handleTouchMove, { passive: true });

    return () => {
      win.removeEventListener('wheel', handleWheel);
      win.removeEventListener('touchmove', handleTouchMove);
    };
  }, [isOpen]);

  // Enfocar input
  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 150);
    }
  }, [isOpen]);

  // Minimizar al presionar Escape o al hacer clic fuera de la ventana
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };

    const handleClickOutside = (e) => {
      if (windowRef.current && !windowRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    const timer = setTimeout(() => {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('touchstart', handleClickOutside);
    }, 50);

    return () => {
      clearTimeout(timer);
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
    };
  }, [isOpen]);

  const pathname = usePathname();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const activePath = (pathname || currentPath || '').toLowerCase();

  // 🚫 REGLA ESTRICTA: El chat de IA NO debe salir en el área personal de admin o de user
  const isExcludedArea =
    activePath.includes('/admin') ||
    activePath.includes('/account') ||
    activePath.includes('/user');

  if (isExcludedArea) {
    return null;
  }

  if (allowedSections && !isPathAllowed(activePath, allowedSections)) {
    return null;
  }

  const handleReset = () => {
    if (activeCharacterType === 'secondary') {
      setSecondaryMessages([]);
    } else {
      setPrimaryMessages([]);
    }
    setErrorMessage(null);
    setInput('');
  };

  const handleSendMessage = async (textToSend) => {
    const isChipClick = Boolean(textToSend);
    const query = (textToSend || input).trim();
    if (!query || isStreaming) return;

    setInput('');
    setErrorMessage(null);

    const userMessage = { role: 'user', content: query };

    // Solo si el usuario hace clic en un chip predefinido usamos la respuesta instantánea
    if (isChipClick) {
      const instantAnswer = findInstantFaqAnswer(
        query,
        defaultKnowledge.faqs,
        emergencyPhone,
        emergencyWhatsapp
      );

      if (instantAnswer) {
        const localizedAnswer = locale !== 'es-ES' && translate ? translate(instantAnswer) : instantAnswer;
        if (locale === 'es-ES' || localizedAnswer !== instantAnswer) {
          setMessages((prev) => [
            ...prev,
            userMessage,
            { role: 'assistant', content: localizedAnswer, fromCache: true },
          ]);
          return;
        }
      }
    }

    // Para mensajes escritos por el usuario: LIBERTAD TOTAL A LA IA
    const newHistory = [...messages, userMessage];
    setMessages(newHistory);

    // Extracción comprimida y cacheada del DOM
    let visibleDomText = '';
    let pageTitle = '';
    if (typeof window !== 'undefined') {
      const domResult = extractVisibleDOMContent({ maxLength: 2500 });
      if (domResult && domResult.success) {
        visibleDomText = domResult.cleanText;
        pageTitle = domResult.pageTitle;
      }
    }

    setIsStreaming(true);
    const assistantIndex = newHistory.length;
    accumulatedRef.current = '';

    setMessages((prev) => [...prev, { role: 'assistant', content: '' }]);

    const startTime = performance.now();
    let firstTokenLogged = false;

    try {
      const response = await fetch(apiEndpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'no-cache, no-transform',
        },
        body: JSON.stringify({
          messages: newHistory,
          currentUrl: currentPath,
          visibleDomText,
          sectionContext: pageTitle,
          activeCharacter: activeCharacterType,
          locale: locale || 'es-ES',
        }),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || `Error del servidor (${response.status})`);
      }

      const responseActiveChar = response.headers?.get ? response.headers.get('x-active-character') : null;
      if (
        responseActiveChar &&
        (responseActiveChar === 'primary' || responseActiveChar === 'secondary') &&
        responseActiveChar !== activeCharacterType
      ) {
        triggerCharacterSwitch(responseActiveChar);
      }

      const activeModel = response.headers?.get ? (response.headers.get('X-Response-Model') || 'llama-3.1-8b-instant') : 'llama-3.1-8b-instant';
      const reader = response.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buffer = '';

      // Función de renderizado por requestAnimationFrame para 60fps sin stutter
      const scheduleUpdate = () => {
        if (!rafIdRef.current) {
          rafIdRef.current = requestAnimationFrame(() => {
            setMessages((prev) => {
              const updated = [...prev];
              if (updated[assistantIndex]) {
                updated[assistantIndex] = {
                  role: 'assistant',
                  content: accumulatedRef.current,
                };
              }
              return updated;
            });
            rafIdRef.current = null;
          });
        }
      };

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split('\n\n');
        buffer = events.pop() || '';

        for (const event of events) {
          const line = event.trim();
          if (!line.startsWith('data:')) continue;

          const dataContent = line.replace(/^data:\s*/, '');
          if (dataContent === '[DONE]') break;

          try {
            const parsed = JSON.parse(dataContent);
            if (parsed.type === 'character_switch') {
              const target = parsed.target;
              if (target === 'secondary' || target === 'primary') {
                triggerCharacterSwitch(target);
              }
              continue;
            }
            if (parsed.content) {
              // Medición del Time To First Token (TTFT)
              if (!firstTokenLogged) {
                firstTokenLogged = true;
                const ttft = performance.now() - startTime;
                console.log(
                  `%c⚡ [Chatbot Performance] TTFT (Time To First Token): ${ttft.toFixed(1)}ms | Modelo: ${activeModel}`,
                  'color: #3b82f6; font-weight: bold;'
                );
              }

              accumulatedRef.current += parsed.content;
              scheduleUpdate();
            } else if (parsed.error) {
              setErrorMessage(parsed.error);
              accumulatedRef.current = `⚠️ ${parsed.error}`;
              scheduleUpdate();
            }
          } catch (e) {}
        }
      }

      // Flush final del stream
      if (rafIdRef.current) cancelAnimationFrame(rafIdRef.current);
      setMessages((prev) => {
        const updated = [...prev];
        if (updated[assistantIndex]) {
          updated[assistantIndex] = {
            role: 'assistant',
            content: accumulatedRef.current,
          };
        }
        return updated;
      });

      const totalDuration = performance.now() - startTime;
      console.log(
        `%c⏱️ [Chatbot Performance] Stream finalizado en ${totalDuration.toFixed(1)}ms (${accumulatedRef.current.length} caracteres)`,
        'color: #64748b;'
      );
    } catch (err) {
      console.error('[FloatingChatbot] Error de conexión:', err);
      setErrorMessage(err.message || 'No se pudo conectar con el asistente.');
      setMessages((prev) => {
        const updated = [...prev];
        if (updated[assistantIndex] && !updated[assistantIndex].content) {
          updated[assistantIndex] = {
            role: 'assistant',
            content: 'Disculpa, ha ocurrido un error al conectar. Por favor intenta de nuevo o comunícate vía teléfono directo.',
          };
        }
        return updated;
      });
    } finally {
      setIsStreaming(false);
    }
  };

  const defaultWelcomeTemplate = botName
    ? '¡Hola! Soy {name}. Estoy aquí para ayudarte a buscar tallas, prendas, modelos o todo lo que necesites. Escríbeme lo que buscas :)'
    : '¡Hola! Estoy aquí para ayudarte a buscar tallas, prendas, modelos o resolver cualquier duda sobre tus pedidos.';
  const activeGreeting = (welcomeMessage || defaultWelcomeTemplate)
    .replace(/\{name\}/g, botName || 'Asistente')
    .replace(/\{storeName\}/g, storeName);

  const badgeLabel = botName ? botName : t('badge_default', 'Chat');
  const openChatAria = botName
    ? `Hablar con ${botName} de ${storeName}`
    : `Hablar con el asistente de ${storeName}`;
  const tooltipLabel = botName ? `Pregúntale a ${botName}` : 'Preguntar al asistente';
  const avatarAlt = botName ? `${botName} ${storeName}` : `Asistente ${storeName}`;
  const dialogAria = botName ? `Ventana de chat de ${botName}` : 'Ventana de chat con el asistente';
  const chatHeaderTitle = botName ? `${botName} · ${storeName}` : storeName;
  const chatHeaderSubtitle = t('subtitle', 'Asistente de la tienda • Activo');
  const typingIndicator = botName ? `${botName} está respondiendo...` : 'Escribiendo respuesta...';
  const inputPlaceholder = t('input_placeholder', 'Escribe tu mensaje...');
  const sendAria = t('send', 'Enviar mensaje');
  const resetTitle = t('reset_chat', 'Reiniciar conversación');
  const minimizeTitle = t('minimize', 'Minimizar (Esc)');
  const closeTitle = t('close', 'Cerrar ventana (Esc)');
  const quickFaqsTitle = t('quick_faqs_title', 'Preguntas rápidas (Respuesta 0ms)');

  return (
    <div
      id="pantera-assistant-root"
      data-lenis-prevent="true"
      data-pantera-ignore="true"
      data-chatbot-ignore="true"
      className={`fixed bottom-7 right-7 sm:bottom-9 sm:right-9 z-[9999] font-sans antialiased text-slate-800 pointer-events-none transition-all duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] ${
        hasEntered ? 'translate-x-0 opacity-100' : 'translate-x-28 opacity-0 pointer-events-none'
      }`}
      style={{
        position: 'fixed',
        bottom: '28px',
        right: '28px',
        zIndex: 99999,
        '--cb-primary': colors.primary,
        '--cb-primary-fg': colors.primaryForeground,
        '--cb-accent': colors.accent,
        '--cb-border': colors.border,
        '--cb-radius': borderRadius.widget,
      }}
    >
      {/* Botón Flotante Toggle con la Pantera (Avatar 2 Oficial) */}
      {!isOpen && !isClosing && (
        <div className={`flex items-center gap-3 transition-transform duration-300 ${!hasInteracted ? 'pant-bounce-2s' : ''}`}>
          {/* Bocadillo interactivo de Pant con rabillo indicador */}
          <div className="relative pointer-events-auto">
            <button
              type="button"
              onClick={handleOpenChat}
              className="relative flex items-center gap-2 px-3.5 py-2 rounded-2xl bg-[#0A1128]/95 dark:bg-[#070D1E]/95 backdrop-blur-md text-white text-xs font-semibold shadow-2xl border border-white/20 hover:border-white/40 hover:scale-105 active:scale-95 transition-all select-none cursor-pointer group"
            >
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
              </span>
              <span className="tracking-wide text-white/95 font-medium">{badgeLabel}</span>

              {/* Rabillo de bocadillo apuntando hacia la pantera */}
              <span
                aria-hidden="true"
                className="absolute top-1/2 -right-[7px] -translate-y-1/2 w-0 h-0 border-t-[5px] border-t-transparent border-b-[5px] border-b-transparent border-l-[7px] border-l-[#0A1128] dark:border-l-[#070D1E] drop-shadow-sm pointer-events-none"
              />
            </button>
          </div>

          <button
            type="button"
            onClick={handleOpenChat}
            aria-label={openChatAria}
            title={tooltipLabel}
            className="pointer-events-auto group relative flex items-center justify-center w-16 h-16 rounded-full transition-all duration-300 hover:scale-105 active:scale-95 focus:outline-none cursor-pointer"
            style={{ width: '64px', height: '64px', minWidth: '64px', minHeight: '64px' }}
          >
            {/* Contenedor circular con marco sutil */}
            <div className={`relative w-full h-full rounded-full overflow-hidden border border-neutral-700/60 dark:border-white/20 shadow-[0_10px_25px_rgba(0,0,0,0.45)] bg-neutral-900 flex items-center justify-center group-hover:border-neutral-500 transition-all ${isMorphing ? 'scale-90 rotate-12 opacity-80' : ''}`}>
              {activeAvatar ? (
                <img
                  src={activeAvatar}
                  alt={avatarAlt}
                  className="w-full h-full object-cover object-center select-none transition-transform duration-300 group-hover:scale-105"
                />
              ) : (
                <Bot className="w-7 h-7 text-white" />
              )}
            </div>

            {/* Punto verde que SOBRESALE claramente del marco */}
            <span className="absolute -top-1 -right-1 flex h-4.5 w-4.5 z-20 pointer-events-none">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-4.5 w-4.5 bg-emerald-500 border-2 border-white dark:border-neutral-950 shadow-md" />
            </span>
          </button>
        </div>
      )}

      {/* Ventana Flotante del Chat con Apertura Fluida (expansión radial desde la esquina) */}
      {(isOpen || isClosing) && (
        <div
          ref={windowRef}
          role="dialog"
          data-lenis-prevent="true"
          onWheel={(e) => e.stopPropagation()}
          aria-label={dialogAria}
          className={`pointer-events-auto flex flex-col w-[390px] max-w-[calc(100vw-2.5rem)] bg-white dark:bg-[#0A1128] rounded-2xl shadow-2xl border border-slate-200/90 dark:border-white/10 overflow-hidden ${
            isClosing ? 'pant-collapse-fluid' : 'pant-expand-fluid'
          }`}
          style={{
            borderRadius: borderRadius.widget,
            height: '540px',
            maxHeight: 'min(580px, calc(100dvh - 5.5rem))',
          }}
        >
          {/* Encabezado */}
          <header
            className={`shrink-0 flex items-center justify-between px-4 py-3 text-white select-none shadow-sm transition-colors duration-500 border-b border-white/10 ${
              isSecondaryActive
                ? 'bg-gradient-to-r from-neutral-950 via-[#1a0b2e] to-neutral-950'
                : 'bg-[#0A1128] dark:bg-neutral-950'
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="relative flex items-center justify-center w-10 h-10 rounded-full shrink-0">
                <div className={`w-full h-full rounded-full overflow-hidden border border-white/20 shadow-sm bg-neutral-900 transition-transform duration-300 ${isMorphing ? 'scale-75' : ''} flex items-center justify-center`}>
                  {activeAvatar ? (
                    <img
                      src={activeAvatar}
                      alt={avatarAlt}
                      className="w-full h-full object-cover object-center select-none"
                    />
                  ) : (
                    <Bot className="w-5 h-5 text-white" />
                  )}
                </div>
                <span className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-[#0A1128] shadow-xs ${isSecondaryActive ? 'bg-purple-400' : 'bg-emerald-400'}`} />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-semibold leading-tight truncate flex items-center gap-1.5">
                  <span>{chatHeaderTitle}</span>
                </h3>
                <p className="text-[11px] text-white/80 flex items-center gap-1 truncate">
                  <span className={`inline-block w-1.5 h-1.5 rounded-full shrink-0 ${isSecondaryActive ? 'bg-purple-400' : 'bg-emerald-400'}`} />
                  {chatHeaderSubtitle}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0 ml-2">
              {isSecondaryActive && (
                <button
                  type="button"
                  onClick={() => triggerCharacterSwitch('primary')}
                  title={t('back_to', `Volver a ${primaryConfig.name || 'Asistente'}`).replace('{name}', primaryConfig.name || 'Asistente')}
                  aria-label={t('back_to', `Volver a ${primaryConfig.name || 'Asistente'}`).replace('{name}', primaryConfig.name || 'Asistente')}
                  className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/15 hover:bg-white/25 text-[10px] text-white font-medium border border-white/20 transition-all active:scale-95 shadow-2xs mr-1"
                >
                  <RotateCcw className="w-2.5 h-2.5" />
                  <span className="hidden sm:inline">{t('back_to', `Volver a ${primaryConfig.name || 'Asistente'}`).replace('{name}', primaryConfig.name || 'Asistente')}</span>
                  <span className="sm:hidden">{primaryConfig.name || 'Asistente'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleReset}
                title={resetTitle}
                aria-label={resetTitle}
                className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-white/10 active:scale-95 transition-all"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleCloseChat}
                title={minimizeTitle}
                aria-label={minimizeTitle}
                className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-white/10 active:scale-95 transition-all"
              >
                <ChevronDown className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={handleCloseChat}
                title={closeTitle}
                aria-label={closeTitle}
                className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-white/10 active:scale-95 transition-all"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </header>

          {/* Banner de Transparencia de IA (Art. 50 Reglamento IA UE 2024/1689 & RGPD) */}
          <div className="shrink-0 bg-neutral-100 dark:bg-neutral-900 border-b border-neutral-200 dark:border-neutral-800 px-3.5 py-2 text-[11px] text-neutral-600 dark:text-neutral-400 flex items-start gap-2">
            <span className="text-xs shrink-0 mt-0.5">🤖</span>
            <div className="leading-snug min-w-0 flex-1">
              <span>
                {t('privacy_notice', `Asistente de Inteligencia Artificial de ${storeName}. Por tu seguridad, no introduzcas datos de pago ni personales sensibles. Memoria volátil no persistida en base de datos.`).replace('{storeName}', storeName)}{' '}
              </span>
              <a
                href={`/${locale || 'es-ES'}/privacy`}
                target="_blank"
                rel="noopener noreferrer"
                className="underline hover:text-neutral-900 dark:hover:text-white font-medium"
              >
                {t('privacy_link', 'Privacidad')}
              </a>
            </div>
          </div>

          {/* Área Central de Mensajes */}
          <div
            ref={messagesContainerRef}
            data-lenis-prevent="true"
            className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 space-y-4 bg-slate-50/70 dark:bg-[#060A17]"
            style={{ minHeight: 0, overscrollBehavior: 'contain' }}
            onWheel={(e) => e.stopPropagation()}
          >
            {/* Mensaje de bienvenida inicial */}
            <div className="flex gap-2.5 items-start">
              <div className="w-8 h-8 rounded-full overflow-hidden border border-orange-500/60 shadow-sm shrink-0 bg-neutral-900 flex items-center justify-center">
                {activeAvatar ? (
                  <img src={activeAvatar} alt={avatarAlt} className="w-full h-full object-cover scale-110 select-none" />
                ) : (
                  <Bot className="w-4 h-4 text-white" />
                )}
              </div>
              <div className="flex-1 bg-white dark:bg-[#111827] p-3.5 rounded-2xl rounded-tl-sm border border-slate-200/80 dark:border-white/10 shadow-sm text-sm text-slate-800 dark:text-neutral-100">
                <p className="leading-relaxed">{activeGreeting}</p>

                {/* Botonera de Preguntas Frecuentes Rápidas (Chips de 0ms) */}
                {messages.length === 0 && suggestedFaqs.length > 0 && (
                  <div className="mt-3 pt-3 border-t border-slate-100 dark:border-white/10">
                    <p className="text-[11px] font-semibold text-slate-400 dark:text-neutral-400 uppercase tracking-wider mb-2 flex items-center gap-1">
                      <Zap className="w-3 h-3 text-amber-500" />
                      {quickFaqsTitle}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {suggestedFaqs.map((faq, idx) => (
                        <button
                          key={idx}
                          onClick={() => handleSendMessage(faq)}
                          className="text-left text-xs px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-white/10 hover:bg-orange-50 dark:hover:bg-orange-500/20 text-slate-700 dark:text-neutral-200 hover:text-orange-600 dark:hover:text-orange-400 border border-slate-200/70 dark:border-white/10 transition-all font-medium flex items-center gap-1.5"
                        >
                          <span>{translate ? translate(faq) : faq}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Historial de Mensajes */}
            {messages.map((msg, idx) => {
              const isUser = msg.role === 'user';
              const hasPhoneAction = !isUser && msg.content.includes('[ACTION:SHOW_PHONE]');

              return (
                <div key={idx} className={`flex gap-2.5 items-start ${isUser ? 'flex-row-reverse' : ''}`}>
                  <div
                    className={`flex items-center justify-center w-8 h-8 rounded-full text-xs shrink-0 shadow-sm overflow-hidden ${
                      isUser ? 'bg-[#FF5E00] text-white' : 'border border-orange-500/60 bg-neutral-900 flex items-center justify-center'
                    }`}
                  >
                    {isUser ? (
                      <User className="w-4 h-4" />
                    ) : activeAvatar ? (
                      <img src={activeAvatar} alt={avatarAlt} className="w-full h-full object-cover scale-110 select-none" />
                    ) : (
                      <Bot className="w-4 h-4 text-white" />
                    )}
                  </div>

                  <div
                    className={`max-w-[82%] p-3.5 rounded-2xl shadow-sm text-sm leading-relaxed ${
                      isUser
                        ? 'bg-[#FF5E00] text-white rounded-tr-sm font-medium'
                        : 'bg-white dark:bg-[#111827] text-slate-800 dark:text-neutral-100 border border-slate-200/80 dark:border-white/10 rounded-tl-sm'
                    }`}
                  >
                    {/* Contenido formateado */}
                    {isUser ? (
                      <p className="whitespace-pre-wrap">{msg.content}</p>
                    ) : (
                      formatMessageContent(msg.content)
                    )}

                    {/* Tarjeta Destacada de Contacto */}
                    {hasPhoneAction && (
                      <div className="mt-3 p-3 rounded-xl border border-amber-200 dark:border-amber-500/30 bg-gradient-to-br from-amber-50 to-orange-50/50 dark:from-amber-950/40 dark:to-orange-950/30 shadow-sm text-slate-800 dark:text-neutral-200">
                        <div className="flex items-center gap-1.5 mb-1.5 text-xs font-semibold text-amber-900 dark:text-amber-300">
                          <Phone className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                          <span>{t('contact_team', 'Contacto con el Equipo')}</span>
                        </div>
                        <p className="text-xs text-slate-600 dark:text-neutral-300 mb-2.5">
                          {t('contact_desc', 'Si prefieres hablar con alguien del equipo de la tienda:')}
                        </p>
                        <div className="flex flex-col gap-1.5">
                          {emergencyPhone && (
                            <a
                              href={`tel:${emergencyPhone.replace(/\s+/g, '')}`}
                              className="inline-flex items-center justify-center gap-2 px-3 py-2 bg-slate-900 dark:bg-neutral-800 hover:bg-slate-800 dark:hover:bg-neutral-700 text-white rounded-lg text-xs font-medium transition-colors shadow-sm"
                            >
                              <Phone className="w-3.5 h-3.5 text-emerald-400" />
                              <span>{t('call', 'Llamar')} ({emergencyPhone})</span>
                            </a>
                          )}
                          {emergencyWhatsapp && (
                            <a
                              href={`https://wa.me/${emergencyWhatsapp.replace(/[^0-9]/g, '')}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center justify-center gap-2 px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-medium transition-colors shadow-sm"
                            >
                              <MessageSquare className="w-3.5 h-3.5" />
                              <span>{t('whatsapp', 'WhatsApp')} ({emergencyWhatsapp})</span>
                            </a>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {/* Indicador de escritura durante streaming */}
            {isStreaming && messages[messages.length - 1]?.role === 'assistant' && !messages[messages.length - 1]?.content && (
              <div className="flex gap-2.5 items-center text-slate-500 dark:text-neutral-400 text-xs pl-9">
                <span className="flex gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#FF5E00] animate-bounce" />
                  <span className="w-1.5 h-1.5 rounded-full bg-[#FF5E00] animate-bounce [animation-delay:0.2s]" />
                  <span className="w-1.5 h-1.5 rounded-full bg-[#FF5E00] animate-bounce [animation-delay:0.4s]" />
                </span>
                <span>{typingIndicator}</span>
              </div>
            )}

            {/* Aviso de error */}
            {errorMessage && (
              <div className="flex items-center gap-2 p-2.5 rounded-xl bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 text-xs border border-red-200 dark:border-red-900/50">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Formulario de Entrada */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSendMessage();
            }}
            className="shrink-0 p-3 bg-white dark:bg-[#0A1128] border-t border-slate-200 dark:border-white/10 flex items-center gap-2"
          >
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={inputPlaceholder}
              disabled={isStreaming}
              className="flex-1 px-3.5 py-2 text-sm bg-slate-100 dark:bg-white/10 hover:bg-slate-100/80 dark:hover:bg-white/15 focus:bg-white dark:focus:bg-[#111827] border border-transparent focus:border-[#FF5E00] dark:focus:border-[#FF5E00] rounded-xl outline-none transition-all placeholder:text-slate-400 dark:placeholder:text-neutral-400 text-slate-800 dark:text-white disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={!input.trim() || isStreaming}
              aria-label={sendAria}
              className="flex items-center justify-center w-9 h-9 rounded-xl bg-[#FF5E00] hover:bg-[#e05300] active:scale-95 text-white transition-all disabled:opacity-40 disabled:cursor-not-allowed shadow-sm shrink-0"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
