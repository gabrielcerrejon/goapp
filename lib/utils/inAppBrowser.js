/**
 * @file lib/utils/inAppBrowser.js
 * Detección de navegadores integrados (in-app WebViews de Instagram, Facebook, TikTok, etc.)
 * y mensajes localizados de ayuda para redirigir al navegador nativo del sistema.
 */

export function detectInAppBrowser(customUserAgent = null) {
  let ua = customUserAgent;
  if (!ua) {
    if (typeof window !== 'undefined' && window.navigator) {
      ua = window.navigator.userAgent || window.navigator.vendor || window.opera || '';
    } else if (typeof navigator !== 'undefined' && navigator.userAgent) {
      ua = navigator.userAgent;
    }
  }

  if (!ua || typeof ua !== 'string') {
    return { isInApp: false, appName: null };
  }

  if (/Instagram/i.test(ua)) return { isInApp: true, appName: 'Instagram' };
  if (/FBAN|FBAV|FB_IAB/i.test(ua)) return { isInApp: true, appName: 'Facebook' };
  if (/TikTok|musical_ly|Bytedance/i.test(ua)) return { isInApp: true, appName: 'TikTok' };
  if (/Twitter|Tweetbot/i.test(ua)) return { isInApp: true, appName: 'Twitter / X' };
  if (/Snapchat/i.test(ua)) return { isInApp: true, appName: 'Snapchat' };
  if (/Line\//i.test(ua)) return { isInApp: true, appName: 'LINE' };
  if (/LinkedInApp/i.test(ua)) return { isInApp: true, appName: 'LinkedIn' };
  if (/Pinterest/i.test(ua)) return { isInApp: true, appName: 'Pinterest' };

  // WebView genérico de Android
  if (/Android/i.test(ua) && /wv|Version\/.*Chrome/i.test(ua) && !/Mobile Safari/i.test(ua)) {
    return { isInApp: true, appName: 'Navegador integrado' };
  }

  return { isInApp: false, appName: null };
}

/**
 * Mensaje de advertencia amigable y traducido para usuarios que navegan desde una app.
 */
export function getInAppBrowserNotice(locale = 'es-ES', appName = 'la aplicación') {
  const effectiveApp = appName || 'la aplicación';

  if (locale === 'fr-FR') {
    return {
      title: 'Navigateur intégré détecté',
      message: `Vous naviguez depuis ${effectiveApp}. Google n'autorise pas la connexion dans les applications. Pour vous connecter, appuyez sur les trois points (⋮ ou ⋯) et choisissez "Ouvrir dans le navigateur" (Safari ou Chrome).`,
      action: 'Ouvrir dans le navigateur externe'
    };
  }

  if (locale === 'en-US') {
    return {
      title: 'In-app browser detected',
      message: `You are browsing inside ${effectiveApp}. Google does not support sign-in within embedded apps. Please tap the three dots (⋮ ou ⋯) and select "Open in browser" (Safari or Chrome).`,
      action: 'Open in external browser'
    };
  }

  // es-ES (por defecto)
  return {
    title: 'Navegador integrado detectado',
    message: `Estás navegando desde ${effectiveApp}. Por motivos de seguridad, Google no permite iniciar sesión en navegadores integrados. Pulsa en los tres puntos (⋮ o ⋯) y selecciona "Abrir en el navegador" (Safari o Chrome).`,
    action: 'Abrir en navegador externo'
  };
}
