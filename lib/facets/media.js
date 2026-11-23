/**
 * Validación, sanitización y preparación de imágenes para secciones/facetas.
 * Solo permite archivos `.png` con fondo transparente (sin fondo) o `.svg` limpios.
 */

export const MAX_FACET_IMAGE_DATA_LENGTH = 220000;
const MAX_SVG_SOURCE_CHARS = 120000;

function encodeUtf8Base64(str) {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(str, 'utf8').toString('base64');
  }
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function decodeUtf8Base64(b64) {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(b64, 'base64').toString('utf8');
  }
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

/**
 * Limpia un SVG eliminando scripts, foreignObject, manejadores on* y URIs javascript:.
 */
export function sanitizeSvgMarkup(rawSvg = '') {
  const trimmed = String(rawSvg || '').trim();
  if (!trimmed || trimmed.length > MAX_SVG_SOURCE_CHARS) {
    throw new Error('El archivo .svg está vacío o supera el tamaño máximo permitido.');
  }
  if (!/<svg[\s>]/i.test(trimmed) || !/<\/svg>/i.test(trimmed)) {
    throw new Error('El archivo .svg no es válido.');
  }

  let cleaned = trimmed
    .replace(/<\?xml[\s\S]*?\?>/gi, '')
    .replace(/<!DOCTYPE[\s\S]*?>/gi, '')
    .replace(/<script\b[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject\b[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/<(iframe|object|embed)\b[\s\S]*?(?:<\/\1>|\/?>)/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(href|xlink:href)\s*=\s*(?:"\s*(?:javascript|vbscript|data:text\/html)[^"]*"|'\s*(?:javascript|vbscript|data:text\/html)[^']*')/gi, '')
    .trim();

  if (!/<svg[\s>]/i.test(cleaned) || !/<\/svg>/i.test(cleaned)) {
    throw new Error('El archivo .svg contiene contenido no permitido.');
  }

  return cleaned;
}

export function svgToDataUrl(svgText) {
  const clean = sanitizeSvgMarkup(svgText);
  const dataUrl = `data:image/svg+xml;base64,${encodeUtf8Base64(clean)}`;
  if (dataUrl.length > MAX_FACET_IMAGE_DATA_LENGTH) {
    throw new Error('El archivo .svg es demasiado grande. Usa un icono más ligero.');
  }
  return dataUrl;
}

/**
 * Comprueba que los píxeles RGBA de un PNG realmente contienen transparencia de fondo
 * (no un fondo sólido blanco/negro exportado como .png).
 */
export function hasTransparentBackground(rgbaData, width, height) {
  if (!rgbaData || !width || !height || rgbaData.length < width * height * 4) {
    return false;
  }

  const totalPixels = width * height;
  let transparentTotal = 0;
  let perimeterTotal = 0;
  let perimeterTransparent = 0;

  const alphaAt = (x, y) => rgbaData[(y * width + x) * 4 + 3];

  const corners = [
    alphaAt(0, 0),
    alphaAt(width - 1, 0),
    alphaAt(0, height - 1),
    alphaAt(width - 1, height - 1),
  ];
  const hasTransparentCorner = corners.some((a) => a < 250);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const a = alphaAt(x, y);
      const isTransparent = a < 250;
      if (isTransparent) transparentTotal++;
      if (x === 0 || y === 0 || x === width - 1 || y === height - 1) {
        perimeterTotal++;
        if (isTransparent) perimeterTransparent++;
      }
    }
  }

  const totalRatio = transparentTotal / totalPixels;
  const perimeterRatio = perimeterTotal > 0 ? perimeterTransparent / perimeterTotal : 0;

  return (hasTransparentCorner || perimeterRatio >= 0.01) && totalRatio >= 0.005;
}

/**
 * Valida y sanitiza un valor de imagen de faceta para persistencia segura en cliente y servidor.
 * Solo acepta vacío (''), `data:image/png;base64,...` o `data:image/svg+xml;base64,...`.
 */
export function sanitizeFacetImageData(rawValue) {
  const val = String(rawValue || '').trim();
  if (!val) return '';
  if (val.length > MAX_FACET_IMAGE_DATA_LENGTH) return '';

  if (/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(val)) {
    return val;
  }

  const svgB64Match = val.match(/^data:image\/svg\+xml;base64,([A-Za-z0-9+/=]+)$/);
  if (svgB64Match) {
    try {
      const decoded = decodeUtf8Base64(svgB64Match[1]);
      return svgToDataUrl(decoded);
    } catch {
      return '';
    }
  }

  return '';
}

function loadFileAsImage(file) {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('No se pudo leer la imagen seleccionada.'));
    };
    img.src = objectUrl;
  });
}

function renderPngToDataUrl(img, maxDim) {
  const srcW = img.naturalWidth || img.width || 1;
  const srcH = img.naturalHeight || img.height || 1;
  const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
  const w = Math.max(1, Math.round(srcW * scale));
  const h = Math.max(1, Math.round(srcH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    throw new Error('Tu navegador no soporta el procesado de imágenes PNG.');
  }
  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);
  const imageData = ctx.getImageData(0, 0, w, h);
  return {
    rgba: imageData.data,
    width: w,
    height: h,
    dataUrl: canvas.toDataURL('image/png'),
  };
}

/**
 * Valida en cliente que el archivo subido sea estrictamente un `.png` sin fondo o un `.svg`
 * y devuelve un data URL limpio y compacto listo para guardar en la faceta.
 */
export async function validateAndPrepareFacetImageFile(file) {
  if (!file) {
    throw new Error('Selecciona un archivo .png sin fondo o .svg.');
  }

  const name = String(file.name || '').toLowerCase();
  const type = String(file.type || '').toLowerCase();

  const isSvg = type === 'image/svg+xml' || name.endsWith('.svg');
  const isPng = type === 'image/png' || name.endsWith('.png');

  if (!isSvg && !isPng) {
    throw new Error('Formato no válido: solo se admiten archivos .png sin fondo o .svg.');
  }

  if (isSvg) {
    const text = await file.text();
    return svgToDataUrl(text);
  }

  const img = await loadFileAsImage(file);
  const firstPass = renderPngToDataUrl(img, 256);

  if (!hasTransparentBackground(firstPass.rgba, firstPass.width, firstPass.height)) {
    throw new Error(
      'Este archivo .png tiene fondo opaco. Debes subir un .png sin fondo (transparente) o un .svg.'
    );
  }

  let finalDataUrl = firstPass.dataUrl;
  for (const fallbackDim of [192, 128, 96]) {
    if (finalDataUrl.length <= MAX_FACET_IMAGE_DATA_LENGTH) break;
    finalDataUrl = renderPngToDataUrl(img, fallbackDim).dataUrl;
  }

  if (finalDataUrl.length > MAX_FACET_IMAGE_DATA_LENGTH) {
    throw new Error('La imagen PNG es demasiado pesada. Prueba con un icono más compacto o un .svg.');
  }

  return finalDataUrl;
}
