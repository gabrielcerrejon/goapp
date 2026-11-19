/**
 * @file lib/security/crypto.js
 * Motor de Cifrado Autenticado AES-256-GCM con soporte de rotación limpia.
 *
 * Protege datos personales sensibles (PII: direcciones exactas, teléfonos, DNI/NIF)
 * almacenados en Firestore utilizando ENCRYPTION_MASTER_KEY desde el env-guard.
 *
 * Formato del payload cifrado:
 *   "enc:v1:<iv_base64>:<authTag_base64>:<ciphertext_base64>"
 *
 * Si un documento histórico en Firestore aún está en texto plano, `decryptField`
 * lo devuelve de forma transparente para no romper lecturas, mientras que toda
 * escritura cifra obligatoriamente con la clave activa.
 */

import crypto from 'crypto';
import { requireEncryptionEnv } from '@/lib/config/env';

const ENCRYPTION_PREFIX = 'enc:v1:';
const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12; // 96 bits recomendados por NIST para GCM

let cachedKeyBuffer = null;
let cachedRawMasterKey = null;

/**
 * Deriva una clave simétrica de 256 bits (32 bytes) a partir de ENCRYPTION_MASTER_KEY.
 * Si la clave es de 64 caracteres hexadecimales (32 bytes exactos), la decodifica como hex;
 * si es base64 de 32 bytes, la decodifica como base64; de lo contrario, deriva 32 bytes
 * deterministas mediante SHA-256 para soportar cualquier clave secreta introducida en .env.
 */
function getMasterKeyBuffer() {
  const { masterKey } = requireEncryptionEnv();

  if (cachedKeyBuffer && cachedRawMasterKey === masterKey) {
    return cachedKeyBuffer;
  }

  let keyBuf;
  if (/^[0-9a-fA-F]{64}$/.test(masterKey)) {
    keyBuf = Buffer.from(masterKey, 'hex');
  } else {
    const b64Candidate = Buffer.from(masterKey, 'base64');
    if (b64Candidate.length === 32 && b64Candidate.toString('base64').replace(/=+$/, '') === masterKey.replace(/=+$/, '')) {
      keyBuf = b64Candidate;
    } else {
      keyBuf = crypto.createHash('sha256').update(masterKey, 'utf8').digest();
    }
  }

  cachedRawMasterKey = masterKey;
  cachedKeyBuffer = keyBuf;
  return keyBuf;
}

/**
 * Comprueba si un valor de texto ya se encuentra cifrado bajo el esquema AES-256-GCM.
 */
export function isEncryptedValue(value) {
  return typeof value === 'string' && value.startsWith(ENCRYPTION_PREFIX);
}

/**
 * Cifra un string mediante AES-256-GCM autenticado.
 * Si el valor ya está cifrado con la clave actual, lo descifra y vuelve a cifrar (o lo preserva).
 *
 * @param {string|null|undefined} plaintext
 * @returns {string}
 */
export function encryptField(plaintext) {
  if (plaintext === null || plaintext === undefined) return '';
  const str = String(plaintext).trim();
  if (!str) return '';

  // Si ya viene cifrado, primero intentamos obtener su texto plano para no hacer doble cifrado
  const rawPlain = isEncryptedValue(str) ? decryptField(str) : str;

  const key = getMasterKeyBuffer();
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);

  const encrypted = Buffer.concat([cipher.update(rawPlain, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return `${ENCRYPTION_PREFIX}${iv.toString('base64')}:${authTag.toString('base64')}:${encrypted.toString('base64')}`;
}

/**
 * Descifra en memoria un campo cifrado con AES-256-GCM.
 * Soporta compatibilidad hacia atrás con datos en texto plano y rotación de claves.
 *
 * @param {string|null|undefined} value
 * @returns {string}
 */
export function decryptField(value) {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (!str.startsWith(ENCRYPTION_PREFIX)) {
    return str;
  }

  // Asegurar que la clave maestra existe antes de descifrar
  const key = getMasterKeyBuffer();

  const payload = str.slice(ENCRYPTION_PREFIX.length);
  const parts = payload.split(':');
  if (parts.length !== 3) {
    return str;
  }

  const [ivB64, authTagB64, ciphertextB64] = parts;

  try {
    const iv = Buffer.from(ivB64, 'base64');
    const authTag = Buffer.from(authTagB64, 'base64');
    const ciphertext = Buffer.from(ciphertextB64, 'base64');

    const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
    decipher.setAuthTag(authTag);

    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    return decrypted.toString('utf8');
  } catch (err) {
    // Si la clave maestra rotó y el registro antiguo estaba cifrado con una clave previa:
    if (process.env.ENCRYPTION_PREVIOUS_MASTER_KEY) {
      try {
        const prevRaw = process.env.ENCRYPTION_PREVIOUS_MASTER_KEY.trim();
        const prevKey = /^[0-9a-fA-F]{64}$/.test(prevRaw)
          ? Buffer.from(prevRaw, 'hex')
          : crypto.createHash('sha256').update(prevRaw, 'utf8').digest();
        const iv = Buffer.from(ivB64, 'base64');
        const authTag = Buffer.from(authTagB64, 'base64');
        const ciphertext = Buffer.from(ciphertextB64, 'base64');
        const decipher = crypto.createDecipheriv(ALGORITHM, prevKey, iv);
        decipher.setAuthTag(authTag);
        const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
        return decrypted.toString('utf8');
      } catch {
        // Continúa al retorno seguro
      }
    }
    console.warn('[Crypto] No se pudo descifrar un campo con la clave maestra activa (¿rotación de clave sin re-cifrar?).');
    return '[Dato protegido - Clave rotada]';
  }
}

/**
 * Cifra los campos sensibles de una dirección postal antes de guardarla en Firestore.
 */
export function encryptAddressPII(address = {}) {
  if (!address || typeof address !== 'object') return address;
  const out = { ...address };

  const sensitiveKeys = [
    'address',
    'street',
    'line1',
    'line2',
    'phone',
    'recipientPhone',
    'taxId',
    'dni',
    'nif',
  ];

  for (const key of sensitiveKeys) {
    if (typeof out[key] === 'string' && out[key].trim() !== '') {
      out[key] = encryptField(out[key]);
    }
  }

  return out;
}

/**
 * Descifra en memoria los campos sensibles de una dirección postal leída de Firestore.
 */
export function decryptAddressPII(address = {}) {
  if (!address || typeof address !== 'object') return address;
  const out = { ...address };

  const sensitiveKeys = [
    'address',
    'street',
    'line1',
    'line2',
    'phone',
    'recipientPhone',
    'taxId',
    'dni',
    'nif',
  ];

  for (const key of sensitiveKeys) {
    if (typeof out[key] === 'string' && isEncryptedValue(out[key])) {
      out[key] = decryptField(out[key]);
    }
  }

  return out;
}

/**
 * Cifra los campos PII de un perfil de usuario antes de guardarlo en Firestore.
 */
export function encryptUserProfilePII(profile = {}) {
  if (!profile || typeof profile !== 'object') return profile;
  const out = { ...profile };

  const sensitiveKeys = ['phone', 'taxId', 'dni', 'nif', 'address'];
  for (const key of sensitiveKeys) {
    if (typeof out[key] === 'string' && out[key].trim() !== '') {
      out[key] = encryptField(out[key]);
    }
  }

  return out;
}

/**
 * Descifra en memoria los campos PII de un perfil de usuario leído de Firestore.
 */
export function decryptUserProfilePII(profile = {}) {
  if (!profile || typeof profile !== 'object') return profile;
  const out = { ...profile };

  const sensitiveKeys = ['phone', 'taxId', 'dni', 'nif', 'address'];
  for (const key of sensitiveKeys) {
    if (typeof out[key] === 'string' && isEncryptedValue(out[key])) {
      out[key] = decryptField(out[key]);
    }
  }

  return out;
}

/**
 * Cifra los campos PII de un pedido (`orders` / `order_cancellations`) antes de persistir en Firestore.
 */
export function encryptOrderPII(orderData = {}) {
  if (!orderData || typeof orderData !== 'object') return orderData;
  const out = { ...orderData };

  if (typeof out.customerPhone === 'string' && out.customerPhone.trim() !== '') {
    out.customerPhone = encryptField(out.customerPhone);
  }
  if (typeof out.customerTaxId === 'string' && out.customerTaxId.trim() !== '') {
    out.customerTaxId = encryptField(out.customerTaxId);
  }

  if (out.customer && typeof out.customer === 'object') {
    out.customer = { ...out.customer };
    if (typeof out.customer.phone === 'string' && out.customer.phone.trim() !== '') {
      out.customer.phone = encryptField(out.customer.phone);
    }
    if (typeof out.customer.taxId === 'string' && out.customer.taxId.trim() !== '') {
      out.customer.taxId = encryptField(out.customer.taxId);
    }
    if (typeof out.customer.dni === 'string' && out.customer.dni.trim() !== '') {
      out.customer.dni = encryptField(out.customer.dni);
    }
  }

  if (out.shippingAddress && typeof out.shippingAddress === 'object') {
    out.shippingAddress = encryptAddressPII(out.shippingAddress);
  }

  return out;
}

/**
 * Descifra en memoria los campos PII de un pedido leído de Firestore (para enviar a Sendcloud, Stripe o mostrar al dueño).
 */
export function decryptOrderPII(orderData = {}) {
  if (!orderData || typeof orderData !== 'object') return orderData;
  const out = { ...orderData };

  if (typeof out.customerPhone === 'string' && isEncryptedValue(out.customerPhone)) {
    out.customerPhone = decryptField(out.customerPhone);
  }
  if (typeof out.customerTaxId === 'string' && isEncryptedValue(out.customerTaxId)) {
    out.customerTaxId = decryptField(out.customerTaxId);
  }

  if (out.customer && typeof out.customer === 'object') {
    out.customer = { ...out.customer };
    if (typeof out.customer.phone === 'string' && isEncryptedValue(out.customer.phone)) {
      out.customer.phone = decryptField(out.customer.phone);
    }
    if (typeof out.customer.taxId === 'string' && isEncryptedValue(out.customer.taxId)) {
      out.customer.taxId = decryptField(out.customer.taxId);
    }
    if (typeof out.customer.dni === 'string' && isEncryptedValue(out.customer.dni)) {
      out.customer.dni = decryptField(out.customer.dni);
    }
  }

  if (out.shippingAddress && typeof out.shippingAddress === 'object') {
    out.shippingAddress = decryptAddressPII(out.shippingAddress);
  }

  return out;
}
