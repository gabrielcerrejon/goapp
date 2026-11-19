/**
 * Utilidades para guardar y restaurar la ubicación y posición de scroll del usuario
 * cuando intenta añadir un producto a la cesta sin haber iniciado sesión.
 */

export function savePostLoginReturn(customScrollY = null) {
  if (typeof window === 'undefined') return '/';

  const scrollY = typeof customScrollY === 'number' ? customScrollY : (window.scrollY || 0);
  try {
    sessionStorage.setItem('post_login_scroll_y', String(scrollY));
  } catch (err) {
    // Modo privado o almacenamiento bloqueado
  }

  const currentPath = window.location.pathname + window.location.search + window.location.hash;
  const pathParts = window.location.pathname.split('/').filter(Boolean);
  const detectedLocale = ['es-ES', 'en-US', 'fr-FR'].includes(pathParts[0]) ? pathParts[0] : 'es-ES';

  return `/${detectedLocale}/login?redirect=${encodeURIComponent(currentPath)}`;
}

export function resolvePostLoginDestination(searchParams, locale = 'es-ES', fallback = '/account/profile') {
  const redirectParam = searchParams?.get ? searchParams.get('redirect') : null;
  if (redirectParam) {
    if (redirectParam === 'checkout') {
      return `/${locale}/checkout`;
    }
    try {
      const decoded = decodeURIComponent(redirectParam);
      // Validar que sea una ruta relativa segura para evitar vulnerabilidades de Open Redirect
      if (decoded.startsWith('/') && !decoded.startsWith('//')) {
        return decoded;
      }
    } catch (err) {
      // Ignorar fallos de decodificación y pasar al fallback
    }
  }

  const cleanFallback = fallback.startsWith('/') ? fallback : `/${fallback}`;
  return `/${locale}${cleanFallback}`;
}
