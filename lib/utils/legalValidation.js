/**
 * @file lib/utils/legalValidation.js
 * Validadores y formateadores de datos legales y fiscales (LSSI-CE, RGPD, TRLGDCU).
 */

/**
 * Valida el formato de un NIF, NIE o CIF español.
 * DNI: 8 dígitos + letra
 * NIE: X/Y/Z + 7 dígitos + letra
 * CIF: Letra + 7 dígitos + carácter de control (letra o número)
 */
export function validateNIF(value) {
  if (!value || typeof value !== 'string') {
    return { valid: false, error: 'El NIF/CIF es obligatorio' };
  }

  const clean = value.trim().toUpperCase().replace(/[-\s]/g, '');

  if (clean === '[PENDIENTE]' || clean === 'POR ESTABLECER') {
    return { valid: false, isPending: true, error: 'Identificador fiscal pendiente de cumplimentar' };
  }

  // DNI: 8 números + 1 letra
  const dniRegex = /^[0-9]{8}[A-Z]$/;
  // NIE: X, Y, Z + 7 números + 1 letra
  const nieRegex = /^[XYZ][0-9]{7}[A-Z]$/;
  // CIF: 1 letra inicial + 7 números + 1 letra/número
  const cifRegex = /^[ABCDEFGHJNPQRSUVW][0-9]{7}[0-9A-J]$/;

  if (dniRegex.test(clean) || nieRegex.test(clean) || cifRegex.test(clean)) {
    return { valid: true, error: null };
  }

  return {
    valid: false,
    error: 'Formato de NIF/CIF no válido (ej. 12345678Z, B12345678 o X1234567Z)',
  };
}

/**
 * Valida un correo electrónico según especificación RFC estándar.
 */
export function validateLegalEmail(value) {
  if (!value || typeof value !== 'string') {
    return { valid: false, error: 'El correo electrónico es obligatorio' };
  }

  const clean = value.trim();
  if (clean === '[PENDIENTE]' || clean === 'POR ESTABLECER') {
    return { valid: false, isPending: true, error: 'Correo pendiente de cumplimentar' };
  }

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(clean)) {
    return { valid: false, error: 'Formato de correo electrónico no válido' };
  }

  return { valid: true, error: null };
}

/**
 * Valida un teléfono español o internacional (mínimo 9 dígitos).
 */
export function validateLegalPhone(value) {
  if (!value || typeof value !== 'string') {
    return { valid: true, error: null }; // Opcional según LSSI si hay email activo
  }

  const clean = value.trim();
  if (!clean || clean === '[PENDIENTE]' || clean === 'POR ESTABLECER') {
    return { valid: true, error: null };
  }

  // Permite prefijo internacional opcional (+34, 0034) y números de 9 a 15 dígitos
  const phoneDigits = clean.replace(/[^0-9]/g, '');
  if (phoneDigits.length < 9 || phoneDigits.length > 15) {
    return { valid: false, error: 'El teléfono debe contener entre 9 y 15 dígitos' };
  }

  return { valid: true, error: null };
}

/**
 * Determina si un valor legal está ausente, vacío o contiene un marcador provisional ([PENDIENTE], Por establecer, etc.)
 */
export function isMissingLegalValue(val) {
  if (val === null || val === undefined) return true;
  if (typeof val !== 'string') return false;
  const v = val.trim().toLowerCase();
  return (
    v === '' ||
    v === '[pendiente]' ||
    v === 'pendiente' ||
    v === 'por establecer' ||
    v === 'por determinar' ||
    v === 'n/a'
  );
}

/**
 * Evalúa el estado de cumplimiento legal de la configuración de la tienda.
 * Revisa si faltan datos esenciales exigidos por la LSSI-CE y el TRLGDCU.
 */
export function getLegalDataStatus(data) {
  const missing = [];
  const warnings = [];

  const isPendingOrEmpty = isMissingLegalValue;

  if (isPendingOrEmpty(data?.legalName)) {
    missing.push({ field: 'legalName', label: 'Razón Social / Nombre del Titular' });
  }

  if (isPendingOrEmpty(data?.cif)) {
    missing.push({ field: 'cif', label: 'NIF / DNI / CIF' });
  } else {
    const nifCheck = validateNIF(data.cif);
    if (!nifCheck.valid) {
      warnings.push({ field: 'cif', label: 'NIF / CIF', error: nifCheck.error });
    }
  }

  if (isPendingOrEmpty(data?.fiscalAddress)) {
    missing.push({ field: 'fiscalAddress', label: 'Domicilio Fiscal Completo' });
  }

  if (isPendingOrEmpty(data?.legalEmail) && isPendingOrEmpty(data?.contactEmail)) {
    missing.push({ field: 'legalEmail', label: 'Email de Contacto y Soporte' });
  } else {
    const emailCheck = validateLegalEmail(data.legalEmail || data.contactEmail);
    if (!emailCheck.valid) {
      warnings.push({ field: 'legalEmail', label: 'Email de Contacto', error: emailCheck.error });
    }
  }

  if (isPendingOrEmpty(data?.returnAddress)) {
    missing.push({ field: 'returnAddress', label: 'Dirección de Devoluciones' });
  }

  if (isPendingOrEmpty(data?.footerLocationText)) {
    missing.push({ field: 'footerLocationText', label: 'Ubicación para Footer (ej. "Loeches, Madrid, 28890")' });
  }

  return {
    isComplete: missing.length === 0 && warnings.length === 0,
    hasMissing: missing.length > 0,
    missingFields: missing,
    warnings,
  };
}

/**
 * Formatea una fecha de actualización para los encabezados legales.
 * Genera textos adaptados al idioma:
 * es-ES -> "22 de octubre de 2026"
 * en-US -> "October 22, 2026"
 * fr-FR -> "22 octobre 2026"
 */
export function formatLegalDate(dateInput, locale = 'es-ES') {
  let dateObj;

  if (!dateInput) {
    dateObj = new Date();
  } else if (typeof dateInput === 'string' || typeof dateInput === 'number') {
    dateObj = new Date(dateInput);
  } else if (dateInput && typeof dateInput.toDate === 'function') {
    dateObj = dateInput.toDate();
  } else if (dateInput instanceof Date) {
    dateObj = dateInput;
  } else {
    dateObj = new Date();
  }

  if (isNaN(dateObj.getTime())) {
    dateObj = new Date();
  }

  try {
    return new Intl.DateTimeFormat(locale, {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(dateObj);
  } catch (e) {
    return dateObj.toLocaleDateString('es-ES');
  }
}

export { validateReturnsPolicy, getReturnsPolicy } from '@/lib/settings/returnsPolicy';
