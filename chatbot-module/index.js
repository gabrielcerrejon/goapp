/**
 * ==============================================================================
 * CHATBOT MODULE - ENTRY POINT (index.js)
 * ==============================================================================
 * Punto de entrada unificado para importar utilidades, configuración y conocimiento
 * del módulo de chatbot en cualquier archivo del proyecto Next.js.
 * ==============================================================================
 */

const {
  generateAutoConfig,
  getActiveConfig,
  scanDesignMarkdown,
  scanGlobalCSS,
  scanEmergencyContacts,
  DEFAULT_THEME,
  DEFAULT_EMERGENCY_CONTACT,
} = require('./config/auto-config');

const {
  buildKnowledgeBase,
  loadKnowledgeBase,
  formatKnowledgeForPrompt,
  scanProducts,
  scanFaqs,
  scanLegalPolicies,
} = require('./context/knowledge-builder');

const {
  extractVisibleDOMContent,
  formatDOMContextForPrompt,
} = require('./context/dom-extractor');

const {
  runtime,
  POST,
  handleChatRequest,
  assembleSystemPrompt,
  parseChatStream,
  SUPPORTED_MODELS,
  LIMITS,
} = require('./api/chat-handler');

module.exports = {
  // Configuración y Diseño
  generateAutoConfig,
  getActiveConfig,
  scanDesignMarkdown,
  scanGlobalCSS,
  scanEmergencyContacts,
  DEFAULT_THEME,
  DEFAULT_EMERGENCY_CONTACT,

  // Base de Conocimiento
  buildKnowledgeBase,
  loadKnowledgeBase,
  formatKnowledgeForPrompt,
  scanProducts,
  scanFaqs,
  scanLegalPolicies,

  // Extracción del DOM
  extractVisibleDOMContent,
  formatDOMContextForPrompt,

  // Backend API Handler
  runtime,
  POST,
  handleChatRequest,
  assembleSystemPrompt,
  parseChatStream,
  SUPPORTED_MODELS,
  LIMITS,

  // Componente de Interfaz de Usuario React ("use client")
  get FloatingChatbot() {
    const comp = require('./components/FloatingChatbot.jsx');
    return comp.default || comp;
  },

  // Componente Lazy-Loaded asíncrono (next/dynamic con ssr: false)
  get LazyFloatingChatbot() {
    const comp = require('./components/LazyFloatingChatbot.jsx');
    return comp.default || comp;
  },
};
