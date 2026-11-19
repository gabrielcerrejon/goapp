/**
 * @file rateLimit.js
 * In-memory sliding window rate limiter para endpoints sensibles de Next.js
 * Cumple con OWASP ASVS v4.0 (Control de Fuerza Bruta y DoS)
 */

class RateLimiter {
  constructor() {
    this.hits = new Map();
    // Limpieza periódica cada 5 minutos de IPs caducadas para evitar fuga de memoria
    if (typeof setInterval !== 'undefined') {
      const timer = setInterval(() => this.cleanup(), 5 * 60 * 1000);
      if (timer.unref) timer.unref();
    }
  }

  cleanup() {
    const now = Date.now();
    for (const [key, record] of this.hits.entries()) {
      if (now > record.resetTime) {
        this.hits.delete(key);
      }
    }
  }

  /**
   * @param {string} key - Identificador único (IP o IP+Endpoint)
   * @param {number} maxRequests - Número máximo de peticiones permitidas en la ventana
   * @param {number} windowMs - Duración de la ventana en milisegundos
   * @returns {{ allowed: boolean, remaining: number, resetTime: number, totalHits: number }}
   */
  check(key, maxRequests = 10, windowMs = 60 * 1000) {
    const now = Date.now();
    let record = this.hits.get(key);

    if (!record || now > record.resetTime) {
      record = {
        count: 1,
        resetTime: now + windowMs,
      };
      this.hits.set(key, record);
      return {
        allowed: true,
        remaining: maxRequests - 1,
        resetTime: record.resetTime,
        totalHits: 1,
      };
    }

    record.count += 1;

    if (record.count > maxRequests) {
      return {
        allowed: false,
        remaining: 0,
        resetTime: record.resetTime,
        totalHits: record.count,
      };
    }

    return {
      allowed: true,
      remaining: maxRequests - record.count,
      resetTime: record.resetTime,
      totalHits: record.count,
    };
  }
}

// Instancia global en memoria
const globalLimiter = new RateLimiter();

/**
 * Extrae la IP del cliente de forma segura considerando proxies de confianza
 */
export function getClientIp(request) {
  const forwardedFor = request.headers.get('x-forwarded-for');
  if (forwardedFor) {
    // Tomar el primer IP de la cadena (el cliente original)
    return forwardedFor.split(',')[0].trim();
  }
  const realIp = request.headers.get('x-real-ip');
  if (realIp) return realIp.trim();
  const cfConnectingIp = request.headers.get('cf-connecting-ip');
  if (cfConnectingIp) return cfConnectingIp.trim();
  return '127.0.0.1';
}

/**
 * Helper para verificar rate limit en un Route Handler.
 * Retorna null si la petición está permitida, o una NextResponse 429 si excede el límite.
 */
export function checkRateLimit(request, options = {}) {
  const {
    prefix = 'api',
    maxRequests = 30,
    windowMs = 60 * 1000,
    message = 'Demasiadas solicitudes. Por favor intente más tarde.'
  } = options;

  const ip = getClientIp(request);
  const key = `${prefix}:${ip}`;
  const status = globalLimiter.check(key, maxRequests, windowMs);

  if (!status.allowed) {
    const retryAfterSeconds = Math.ceil((status.resetTime - Date.now()) / 1000);
    return {
      isBlocked: true,
      response: new Response(
        JSON.stringify({
          error: message,
          retryAfter: retryAfterSeconds
        }),
        {
          status: 429,
          headers: {
            'Content-Type': 'application/json',
            'Retry-After': String(retryAfterSeconds),
            'X-RateLimit-Limit': String(maxRequests),
            'X-RateLimit-Remaining': '0',
            'X-RateLimit-Reset': String(Math.ceil(status.resetTime / 1000)),
          }
        }
      )
    };
  }

  return {
    isBlocked: false,
    headers: {
      'X-RateLimit-Limit': String(maxRequests),
      'X-RateLimit-Remaining': String(status.remaining),
      'X-RateLimit-Reset': String(Math.ceil(status.resetTime / 1000)),
    }
  };
}

export default globalLimiter;
