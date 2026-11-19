/**
 * @file headers.js
 * Cabeceras HTTP de seguridad y configuración CORS estricta (OWASP ASVS / Top 10)
 */

export const SECURITY_HEADERS = {
  // Previene que la aplicación sea embebida en iframes (Anti-Clickjacking)
  'X-Frame-Options': 'DENY',
  // Evita la inferencia de tipos MIME en el navegador (Anti-MIME Sniffing)
  'X-Content-Type-Options': 'nosniff',
  // Limita la información de referer enviada a dominios de terceros
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  // Bloquea capacidades innecesarias del navegador (Micrófono, cámara, geolocalización arbitraria), autorizando Stripe para Apple Pay / Web Payments API
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(self "https://js.stripe.com")',
  // Forzar HTTPS en producción (HSTS) durante 2 años, incluyendo subdominios y preload
  'Strict-Transport-Security': 'max-age=63072000; includeSubDomains; preload',
  // Content Security Policy defensivo
  'Content-Security-Policy': [
    "default-src 'self'",
    "script-src 'self' 'unsafe-eval' 'unsafe-inline' https://apis.google.com https://www.gstatic.com https://js.stripe.com",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "img-src 'self' data: blob: https://storage.googleapis.com https://*.firebasestorage.app https://images.unsplash.com https://*.stripe.com https://*.tile.openstreetmap.org",
    "font-src 'self' data: https://fonts.gstatic.com",
    "connect-src 'self' https://*.googleapis.com https://*.firebaseio.com https://*.cloudfunctions.net https://api.stripe.com https://*.algolia.net https://*.algolianet.com https://api.mymemory.translated.net https://nominatim.openstreetmap.org https://places.googleapis.com https://panel.sendcloud.sc https://*.inpost.es",
    "frame-src 'self' https://js.stripe.com https://hooks.stripe.com",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; '),
};

/**
 * Aplica cabeceras de seguridad a una respuesta de Next.js
 * @param {Response} response
 * @returns {Response}
 */
export function applySecurityHeaders(response) {
  Object.entries(SECURITY_HEADERS).forEach(([key, value]) => {
    response.headers.set(key, value);
  });
  return response;
}

/**
 * Obtiene la lista de orígenes CORS permitidos
 */
export function getAllowedOrigins() {
  const configured = process.env.ALLOWED_ORIGINS;
  if (configured) {
    return configured.split(',').map(o => o.trim().toLowerCase());
  }
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || process.env.NEXT_PUBLIC_DOMAIN;
  if (siteUrl) {
    try {
      const url = new URL(siteUrl);
      return [url.origin.toLowerCase()];
    } catch {
      // Ignorar error de parsing
    }
  }
  // En desarrollo local
  return ['http://localhost:3000', 'http://127.0.0.1:3000'];
}

/**
 * Valida si un origen HTTP está autorizado
 */
export function isOriginAllowed(origin) {
  if (!origin) return false;
  const normalized = origin.trim().toLowerCase();
  const allowed = getAllowedOrigins();
  return allowed.includes(normalized) || allowed.includes('*');
}

/**
 * Maneja cabeceras CORS en Route Handlers o Middleware
 */
export function handleCors(request, response) {
  const origin = request.headers.get('origin');
  if (origin && isOriginAllowed(origin)) {
    response.headers.set('Access-Control-Allow-Origin', origin);
    response.headers.set('Access-Control-Allow-Credentials', 'true');
    response.headers.set(
      'Access-Control-Allow-Methods',
      'GET, POST, PUT, DELETE, OPTIONS, PATCH'
    );
    response.headers.set(
      'Access-Control-Allow-Headers',
      'Content-Type, Authorization, X-Requested-With, Accept, Origin'
    );
  }
  return response;
}
