/**
 * cropUtils.js
 * Utilidades compartidas para recorte no destructivo de imágenes (react-easy-crop)
 * Garantiza paridad 1:1 entre el editor visual y la web pública sin alterar
 * las imágenes originales ni generar archivos nuevos.
 */

/**
 * Obtiene los datos de recorte correspondientes al viewport activo ('desktop' | 'mobile')
 */
export function getCropData(item, viewport = 'desktop') {
  if (!item) return null;
  const vpObj = viewport === 'mobile'
    ? item.viewports?.mobile
    : viewport === 'tablet'
    ? item.viewports?.tablet
    : item.viewports?.desktop;
  const style = item.style || {};

  // 1. Lectura por viewport específico
  const vpCrop = vpObj?.crop;
  if (vpCrop && vpCrop.percentCrop) return vpCrop;

  // 2. Lectura en style específico por dispositivo
  const styleCrop = viewport === 'mobile'
    ? style.cropMobile
    : viewport === 'tablet'
    ? (style.cropTablet || style.cropDesktop)
    : style.cropDesktop;
  if (styleCrop && styleCrop.percentCrop) return styleCrop;

  // 3. Fallback unificado si existe
  if (style.crop && style.crop.percentCrop) return style.crop;

  return null;
}

/**
 * Calcula los estilos CSS puros (width, height, left, top) requeridos para que
 * el área recortada en porcentajes rellene exactamente el marco del contenedor.
 */
export function computeCropStyles(percentCrop) {
  if (!percentCrop || typeof percentCrop !== 'object') return null;
  let { x = 0, y = 0, width = 100, height = 100 } = percentCrop;

  // Conversión numérica y fallback seguro
  width = typeof width === 'number' ? width : parseFloat(width) || 100;
  height = typeof height === 'number' ? height : parseFloat(height) || 100;
  x = typeof x === 'number' ? x : parseFloat(x) || 0;
  y = typeof y === 'number' ? y : parseFloat(y) || 0;

  // Si los datos contienen dimensiones en píxeles (> 100) de un recorte anómalo previo,
  // NO desplazar la imagen al -100%. Devolver posición neutral (0, 0, 100%, 100%) para evitar que desaparezca.
  if (width > 100 || height > 100 || x > 100 || y > 100) {
    return {
      scaleW: '100%',
      scaleH: '100%',
      left: '0%',
      top: '0%',
    };
  }

  // Si el recorte abarca el 100% exacto, no requiere transformación de recorte
  if (width >= 99.8 && height >= 99.8 && x <= 0.2 && y <= 0.2) {
    return null;
  }

  const safeW = Math.max(1, Math.min(100, width));
  const safeH = Math.max(1, Math.min(100, height));
  const safeX = Math.max(0, Math.min(100, x));
  const safeY = Math.max(0, Math.min(100, y));

  // Factor de escala: (100 / ancho_recorte) * 100%
  const scaleWPercent = (100 / safeW) * 100;
  const scaleHPercent = (100 / safeH) * 100;

  // Desplazamiento negativo: -(x_recorte / ancho_recorte) * 100%
  const leftPercent = -(safeX / safeW) * 100;
  const topPercent = -(safeY / safeH) * 100;

  return {
    scaleW: `${scaleWPercent}%`,
    scaleH: `${scaleHPercent}%`,
    left: `${leftPercent}%`,
    top: `${topPercent}%`,
  };
}

/**
 * Genera el objeto de estilos CSS inline aplicable al elemento <img>
 * tanto en el Editor como en la Web Pública.
 */
export function getCroppedImageStyle({
  cropData,
  isEditMode = false,
  viewport = 'desktop',
  desktopCrop = null,
  tabletCrop = null,
  mobileCrop = null,
  baseStyle = {},
}) {
  const activeCrop = cropData || (viewport === 'mobile' ? mobileCrop : viewport === 'tablet' ? (tabletCrop || desktopCrop) : desktopCrop);

  // En modo edición o cuando se renderiza para un viewport específico:
  if (isEditMode || viewport === 'mobile' || viewport === 'tablet' || viewport === 'desktop') {
    const computed = activeCrop?.percentCrop ? computeCropStyles(activeCrop.percentCrop) : null;
    if (computed) {
      return {
        ...baseStyle,
        position: 'absolute',
        width: computed.scaleW,
        height: computed.scaleH,
        left: computed.left,
        top: computed.top,
        maxWidth: 'none',
        maxHeight: 'none',
        objectFit: 'cover',
      };
    }
  }

  // Si no hay recorte activo, devolver estilos base limpios
  return baseStyle;
}
