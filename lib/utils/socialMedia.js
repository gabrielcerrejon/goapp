/**
 * Utilidades para la gestión de Redes Sociales y Comunidad Digital.
 * Normalización de usuarios, generación de URLs y filtrado de redes activas.
 */

export const SOCIAL_NETWORKS_META = [
  {
    id: 'instagram',
    name: 'Instagram',
    placeholder: 'puroreset.atelier',
    domainPrefix: 'instagram.com/',
    color: '#E1306C',
    description: 'Feed oficial, drops exclusivos y menciones de clientes.',
  },
  {
    id: 'tiktok',
    name: 'TikTok',
    placeholder: 'puroreset',
    domainPrefix: 'tiktok.com/@',
    color: '#00F2FE',
    description: 'Videos cortos, unboxing de prendas y clips virales.',
  },
  {
    id: 'x',
    name: 'X (Twitter)',
    placeholder: 'puroreset',
    domainPrefix: 'x.com/',
    color: '#FFFFFF',
    description: 'Anuncios inmediatos de restocks y conversación directa.',
  },
  {
    id: 'facebook',
    name: 'Facebook',
    placeholder: 'puroreset',
    domainPrefix: 'facebook.com/',
    color: '#1877F2',
    description: 'Página oficial de la tienda y novedades comunitarias.',
  },
  {
    id: 'youtube',
    name: 'YouTube',
    placeholder: 'puroreset',
    domainPrefix: 'youtube.com/@',
    color: '#FF0000',
    description: 'Lookbooks editoriales, directos y contenido de archivo.',
  },
  {
    id: 'threads',
    name: 'Threads',
    placeholder: 'puroreset',
    domainPrefix: 'threads.net/@',
    color: '#FFFFFF',
    description: 'Microblogging y reflexiones editoriales.',
  },
];

/**
 * Limpia el input del usuario eliminando prefijos de protocolo, dominio o la arroba '@'.
 */
export function cleanSocialHandle(network, input) {
  if (!input || typeof input !== 'string') return '';
  let str = input.trim();

  // Eliminar protocolos y nombres de dominio si el usuario pegó la URL completa
  str = str.replace(/^https?:\/\/(www\.)?instagram\.com\//i, '');
  str = str.replace(/^https?:\/\/(www\.)?tiktok\.com\/@?/i, '');
  str = str.replace(/^https?:\/\/(www\.)?x\.com\//i, '');
  str = str.replace(/^https?:\/\/(www\.)?twitter\.com\//i, '');
  str = str.replace(/^https?:\/\/(www\.)?facebook\.com\//i, '');
  str = str.replace(/^https?:\/\/(www\.)?youtube\.com\/(@)?/i, '');
  str = str.replace(/^https?:\/\/(www\.)?threads\.net\/@?/i, '');

  // Limpiar arrobas iniciales, barras finales y parámetros de búsqueda (?...)
  str = str.replace(/^@+/, '').replace(/\/+$/, '').split('?')[0];
  return str.trim();
}

/**
 * Construye la URL externa completa y oficial de la red social.
 */
export function getSocialUrl(network, handleOrUrl) {
  if (!handleOrUrl || typeof handleOrUrl !== 'string') return '';
  const trimmed = handleOrUrl.trim();
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    return trimmed;
  }
  const handle = cleanSocialHandle(network, trimmed);
  if (!handle) return '';

  switch (network.toLowerCase()) {
    case 'instagram':
      return `https://instagram.com/${handle}`;
    case 'tiktok':
      return `https://tiktok.com/@${handle}`;
    case 'x':
    case 'twitter':
      return `https://x.com/${handle}`;
    case 'facebook':
      return `https://facebook.com/${handle}`;
    case 'youtube':
      return `https://youtube.com/@${handle}`;
    case 'threads':
      return `https://threads.net/@${handle}`;
    default:
      return `https://${network}.com/${handle}`;
  }
}

/**
 * Retorna el handle formateado para mostrar en pantalla (ej: '@puroreset.atelier').
 */
export function getSocialDisplayHandle(network, handleOrUrl) {
  if (!handleOrUrl || typeof handleOrUrl !== 'string') return '';
  const handle = cleanSocialHandle(network, handleOrUrl);
  if (!handle) return '';
  return `@${handle}`;
}

/**
 * Retorna la lista de redes sociales que tienen un usuario configurado.
 */
export function getActiveSocialNetworks(socialMedia = {}) {
  if (!socialMedia || typeof socialMedia !== 'object') return [];
  const list = [];
  for (const meta of SOCIAL_NETWORKS_META) {
    const rawVal = socialMedia[meta.id];
    if (rawVal && typeof rawVal === 'string' && rawVal.trim().length > 0) {
      const handle = cleanSocialHandle(meta.id, rawVal);
      if (handle) {
        list.push({
          ...meta,
          handle,
          displayHandle: getSocialDisplayHandle(meta.id, rawVal),
          url: getSocialUrl(meta.id, rawVal),
        });
      }
    }
  }
  return list;
}
