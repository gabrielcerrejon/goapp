# Estado de Implementación: Proceso de Devoluciones y Etiquetas de Retorno

**Fecha de pausa:** 2026-10-23
**Estado:** Pausado en punto estable y compilable (36/36 test suites pasando).

---

## 1. Parámetros Confirmados por el Usuario
- **Plazo de solicitud:** 14 días naturales desde la fecha de entrega del pedido (mínimo legal imperativo conforme al Art. 102 TRLGDCU y Directiva UE 2023/2673, editable desde Ajustes).
- **Condiciones de la prenda:** Prenda sin usar ni lavar (salvo prueba de talla), con etiquetas y precintos originales intactos, preferiblemente en su embalaje original.
- **Exclusión legal:** Prendas confeccionadas a medida o personalizadas excluidas del derecho de desistimiento (Art. 103.c TRLGDCU).
- **Plazo de reembolso:** Máximo legal de 14 días naturales por el mismo medio de pago (Stripe).

---

## 2. Componentes y Módulos Desarrollados
1. **Conector de Devoluciones de Sendcloud** (`lib/shipping/sendcloudReturn.js`):
   - `getSendcloudReturnShippingCost`: Cotización en vivo cliente -> almacén vía Shipping Options API v3 con fallback seguro (4.95 €).
   - `createSendcloudReturnShipment`: Creación oficial del envío de retorno en Sendcloud (remitente: cliente, destinatario: almacén) con `parcel_items` aduaneros.
2. **Plantillas de Correo Multidioma en Resend** (`lib/email/returnEmails.js`):
   - `sendReturnRequestedEmail` (solicitud recibida en revisión).
   - `sendReturnApprovedEmail` (aprobada con enlace de pago de etiqueta si paga cliente).
   - `sendReturnRejectedEmail` (denegada con motivo).
   - `sendReturnLabelReadyEmail` (etiqueta PDF lista para descarga + tracking + instrucciones).
   - `sendReturnReceivedEmail` (paquete recogido / en camino a almacén).
   - `sendReturnRefundedEmail` (reembolso completado).
3. **Despachador Maestro** (`lib/email/resend.js`):
   - Soporte integrado en `call_email` para todos los sucesos `return_*`.
4. **Gestor Central de Devoluciones** (`lib/returns/returnManager.js`):
   - `validateReturnEligibility`: Valida entrega, plazo de 14 días y exclusión de encargos.
   - `createReturnRequest`: Registra la devolución en Firestore (`returns` y `orders`).
   - `approveReturnRequest`: Aprobación por admin (tienda paga -> genera etiqueta Sendcloud directa; cliente paga -> genera sesión Stripe Checkout).
   - `rejectReturnRequest`: Rechazo con motivo.
   - `handleReturnLabelPaid`: Emisión tras pago de Stripe.
   - `handleReturnParcelPickedUp`: Detección de recogida en Sendcloud y disparo automático del reembolso en Stripe.
   - `handleReturnRefundCompleted`: Actualización tras confirmación de Stripe.
5. **Receptor Atómico de Stripe** (`lib/stripe/returnFulfillment.ts`):
   - Extracción de eventos y deduplicación atómica con `processed_stripe_events`.

---

## 3. Próximos Pasos al Reanudar
1. **Rutas API:**
   - Crear `app/api/user/orders/[orderId]/returns/route.js` (POST crear solicitud, GET consultar estado).
   - Crear `app/api/user/upload/route.js` (subida de fotos de prendas para usuarios autenticados).
   - Crear `app/api/admin/returns/route.js` (GET lista con filtros de estado) y `app/api/admin/returns/[returnId]/[action]/route.js` (approve / reject).
2. **Conexión de Webhooks:**
   - En `app/api/webhooks/sendcloud/route.js`: invocar `handleReturnParcelPickedUp` si el paquete es de retorno y su estado indica recogida/tránsito.
   - En `app/api/webhooks/stripe/route.ts`: enlazar `processReturnPaymentWebhook` en `checkout.session.completed` y `processReturnRefundWebhook` en `charge.refunded`.
3. **Interfaces:**
   - En `components/account/OrderDetail.jsx`: botón de solicitud y tarjeta de estado de la devolución con enlace de pago o descarga de PDF.
   - En `app/[locale]/admin/returns/page.jsx`: vista completa de gestión de devoluciones para administradores con filtros y detalle.
   - En `components/admin/AdminSidebar.jsx`: enlace a Devoluciones.
4. **Verificación y Pruebas:**
   - Suite de tests `src/__tests__/returns-and-labels.test.ts`.
   - Instrucciones manuales en `docs/SENDCLOUD_INTEGRATION.md` (configuración de facturación en panel de Sendcloud).
