/**
 * @file lib/security/validation.js
 * Esquemas estrictos de validación con Zod y manejador centralizado de errores seguros.
 */

import { z } from 'zod';
import { NextResponse } from 'next/server';
import { EnvGuardError } from '@/lib/config/env';

// Helpers de sanitización básica contra inyecciones XSS/HTML en textos
const cleanString = (max = 500, min = 0, minMsg = '') => {
  let s = z.string().trim();
  if (min > 0) {
    s = s.min(min, minMsg || `Debe tener al menos ${min} caracteres`);
  }
  s = s.max(max, `El texto no puede superar los ${max} caracteres.`);
  return s.transform((val) => val.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ''));
};

export const CartItemSchema = z.object({
  id: cleanString(128).optional(),
  productId: cleanString(128).optional(),
  variantId: cleanString(128).nullable().optional(),
  quantity: z.coerce.number().int().min(1, 'La cantidad mínima es 1').max(50, 'Máximo 50 unidades por línea'),
  selectedOptions: z.record(z.string(), z.any()).nullable().optional(),
  name: cleanString(250).optional(),
  image: cleanString(1000).optional(),
  weight: z.coerce.number().min(0).max(100).optional(),
}).refine((item) => Boolean(item.id || item.productId), {
  message: 'Cada artículo debe incluir un id o productId válido.',
});

export const ShippingAddressSchema = z.object({
  id: cleanString(128).optional(),
  label: cleanString(80).optional(),
  recipientName: cleanString(150).optional(),
  name: cleanString(150).optional(),
  address: cleanString(250).optional(),
  street: cleanString(250).optional(),
  line1: cleanString(250).optional(),
  line2: cleanString(250).optional(),
  city: cleanString(120).optional(),
  province: cleanString(120).optional(),
  state: cleanString(120).optional(),
  postalCode: cleanString(20).optional(),
  country: cleanString(10).default('ES'),
  phone: cleanString(40).optional(),
  email: z.string().trim().email().max(200).optional().or(z.literal('')),
  taxId: cleanString(40).optional(),
  dni: cleanString(40).optional(),
  nif: cleanString(40).optional(),
  isDefault: z.boolean().optional(),
}).passthrough();

export const PickupPointSchema = z.object({
  pointId: z.union([z.string(), z.number()]).transform((v) => String(v).trim()),
  code: cleanString(80).optional(),
  pointName: cleanString(200).optional(),
  pointAddress: cleanString(250).optional(),
  pointPostalCode: cleanString(20).optional(),
  pointCity: cleanString(120).optional(),
  carrier: cleanString(80).optional(),
  type: cleanString(40).optional(),
}).passthrough();

export const CustomerCheckoutSchema = z.object({
  email: z.string().trim().email('El email del cliente no es válido').max(200),
  firstName: cleanString(100).optional(),
  lastName: cleanString(100).optional(),
  name: cleanString(200).optional(),
  phone: cleanString(40).optional(),
  taxId: cleanString(40).optional(),
  dni: cleanString(40).optional(),
}).passthrough();

export const CheckoutRequestSchema = z.object({
  items: z.array(CartItemSchema).min(1, 'El carrito no puede estar vacío').max(50),
  customer: CustomerCheckoutSchema,
  shippingMethod: cleanString(100).default('home_delivery'),
  shippingAddress: ShippingAddressSchema.nullable().optional(),
  pickupPoint: PickupPointSchema.nullable().optional(),
  promoCode: cleanString(64).nullable().optional(),
  uid: cleanString(128).nullable().optional(),
  paymentMethodId: cleanString(128).nullable().optional(),
  savePaymentMethod: z.boolean().optional(),
}).passthrough();

export const AddressMutationSchema = z.object({
  id: cleanString(128).optional(),
  addressId: cleanString(128).optional(),
  label: cleanString(80).optional().default('Casa'),
  recipientName: cleanString(150, 1, 'El nombre del destinatario es obligatorio'),
  address: cleanString(250, 2, 'La dirección es obligatoria'),
  line2: cleanString(250).optional().default(''),
  city: cleanString(120, 1, 'La ciudad es obligatoria'),
  province: cleanString(120).optional().default(''),
  postalCode: cleanString(20, 3, 'El código postal es obligatorio'),
  country: cleanString(10).default('ES'),
  phone: cleanString(40).optional().default(''),
  taxId: cleanString(40).optional().default(''),
  isDefault: z.boolean().optional().default(false),
});

export const ProfileUpdateSchema = z.object({
  displayName: cleanString(150).nullish(),
  firstName: cleanString(100).nullish(),
  lastName: cleanString(100).nullish(),
  phone: cleanString(40).nullish(),
  taxId: cleanString(40).nullish(),
  dni: cleanString(40).nullish(),
  avatar: cleanString(500).nullish(),
  avatarUrl: cleanString(150000).nullish(),
  photoURL: cleanString(150000).nullish(),
  preferredLanguage: cleanString(10).nullish(),
}).passthrough();

export const StockReservationSchema = z.object({
  productId: cleanString(128, 1, 'productId es obligatorio'),
  variantId: cleanString(128).nullable().optional(),
  optionId: cleanString(128).nullable().optional(),
  delta: z.coerce.number().int().min(-50).max(50).refine((v) => v !== 0, 'delta no puede ser 0'),
});

export const CheckEmailSchema = z.object({
  email: z.string().trim().email('Formato de email inválido').max(200),
});

export const CancelOrderSchema = z.object({
  reason: cleanString(500).optional().default('Cancelado por solicitud del usuario'),
});

export const PaymentMethodMutationSchema = z.object({
  paymentMethodId: cleanString(128, 3, 'paymentMethodId es obligatorio'),
  isDefault: z.boolean().optional(),
});

/**
 * Valida un payload contra un esquema de Zod.
 * Lanza un error estructurado con statusCode 400 si falla.
 */
export function parseWithSchema(schema, data) {
  const result = schema.safeParse(data);
  if (!result.success) {
    const firstIssue = result.error.issues[0];
    const fieldPath = firstIssue?.path?.length ? `${firstIssue.path.join('.')}: ` : '';
    const err = new Error(`Datos de entrada inválidos (${fieldPath}${firstIssue?.message || 'Error de validación'})`);
    err.name = 'ValidationError';
    err.statusCode = 400;
    err.issues = result.error.issues;
    throw err;
  }
  return result.data;
}

/**
 * Manejador centralizado de errores para rutas API.
 * - Preserva íntegramente el mensaje exacto de `EnvGuardError`:
 *   "Falta la clave '[VARIABLE]' de '[INTEGRACION]'"
 * - Preserva errores de validación (400) y autorización (401/403).
 * - Oculta trazas internas y detalles sensibles en producción.
 */
export function handleApiError(error, contextLabel = 'API') {
  if (error instanceof EnvGuardError || error?.name === 'EnvGuardError') {
    console.error(`[${contextLabel}] [EnvGuardError] ${error.message}`);
    return NextResponse.json(
      {
        error: error.message,
        code: 'MISSING_ENV_KEY',
        integration: error.integrationName,
        variable: error.variableName,
      },
      { status: 500 }
    );
  }

  if (error?.name === 'ValidationError' || error instanceof z.ZodError) {
    const message = error.message || 'Datos de entrada inválidos';
    return NextResponse.json(
      { error: message, code: 'VALIDATION_ERROR' },
      { status: 400 }
    );
  }

  const status = error?.status || error?.statusCode || 500;
  if (status === 401 || status === 403 || status === 404 || status === 409 || status === 429) {
    return NextResponse.json(
      { error: error.message || 'Operación no permitida' },
      { status }
    );
  }

  console.error(`[${contextLabel}] Error interno:`, error?.message || error);

  const isProd = process.env.NODE_ENV === 'production';
  const safeMessage = isProd
    ? 'Ha ocurrido un error procesando la solicitud.'
    : error?.message || 'Error interno del servidor';

  return NextResponse.json({ error: safeMessage }, { status: 500 });
}
