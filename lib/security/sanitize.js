/**
 * @file sanitize.js
 * Sanitización de datos, mitigación de XSS e inyecciones NoSQL / Prototype Pollution.
 * Sanitización de logs (Prevención de fuga de PII y secretos en telemetría).
 */

/**
 * Caracteres peligrosos para XSS
 */
const HTML_REPLACE_REGEX = /[&<>"'`=\/]/g;
const HTML_REPLACEMENTS = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#x27;',
  '/': '&#x2F;',
  '`': '&#x60;',
  '=': '&#x3D;'
};

/**
 * Escapa cadenas HTML para prevenir inyección XSS reflejada o almacenada
 */
export function escapeHtml(str) {
  if (typeof str !== 'string') return str;
  return str.replace(HTML_REPLACE_REGEX, match => HTML_REPLACEMENTS[match] || match);
}

/**
 * Sanitiza recursivamente objetos y arrays eliminando claves maliciosas
 * como __proto__, constructor y prototype (Prototype Pollution).
 */
export function sanitizeInput(input, options = { stripHtml: false }) {
  if (input === null || input === undefined) return input;
  
  if (typeof input === 'string') {
    const trimmed = input.trim();
    return options.stripHtml ? escapeHtml(trimmed) : trimmed;
  }

  if (Array.isArray(input)) {
    return input.map(item => sanitizeInput(item, options));
  }

  if (typeof input === 'object') {
    const cleanObj = {};
    for (const [key, value] of Object.entries(input)) {
      // Bloquear claves de contaminación de prototipo
      if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
        continue;
      }
      cleanObj[key] = sanitizeInput(value, options);
    }
    return cleanObj;
  }

  return input;
}

/**
 * Palabras clave sensibles para enmascarar en logs
 */
const SENSITIVE_KEYS = [
  'password',
  'token',
  'secret',
  'authorization',
  'privatekey',
  'private_key',
  'apikey',
  'api_key',
  'cvv',
  'creditcard',
  'cardnumber',
  'card_number',
  'code',
  'codes',
  'clave1',
  'clave2',
  'clave3',
  'clave4',
];

/**
 * Sanitiza objetos antes de imprimir en logs para nunca exponer contraseñas, tokens o secretos
 */
export function sanitizeForLogs(data) {
  if (data === null || data === undefined) return data;

  if (typeof data === 'string') {
    // Si parece un token JWT o clave privada, ocultar
    if (data.startsWith('Bearer ') || data.startsWith('eyJ') || data.includes('PRIVATE KEY')) {
      return '[REDACTED_SECRET]';
    }
    return data;
  }

  if (Array.isArray(data)) {
    return data.map(item => sanitizeForLogs(item));
  }

  if (typeof data === 'object') {
    const sanitized = {};
    for (const [k, v] of Object.entries(data)) {
      const lower = k.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (SENSITIVE_KEYS.some(sk => lower.includes(sk))) {
        sanitized[k] = '[REDACTED]';
      } else {
        sanitized[k] = sanitizeForLogs(v);
      }
    }
    return sanitized;
  }

  return data;
}

/**
 * Logger seguro que nunca imprime credenciales ni stack traces en producción
 */
export const secureLogger = {
  info: (msg, meta) => {
    if (meta) {
      console.log(`[INFO] ${msg}`, sanitizeForLogs(meta));
    } else {
      console.log(`[INFO] ${msg}`);
    }
  },
  warn: (msg, meta) => {
    if (meta) {
      console.warn(`[WARN] ${msg}`, sanitizeForLogs(meta));
    } else {
      console.warn(`[WARN] ${msg}`);
    }
  },
  error: (msg, error) => {
    const isProd = process.env.NODE_ENV === 'production';
    if (isProd) {
      // En producción nunca exponer el stack trace o detalles internos
      console.error(`[ERROR] ${msg}: ${error?.message || error || 'Unknown Error'}`);
    } else {
      console.error(`[ERROR] ${msg}:`, error);
    }
  }
};
