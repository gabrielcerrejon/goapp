# Guía de Configuración y Reciclabilidad de Stripe en 5 Minutos

Este sistema ha sido diseñado bajo arquitectura **Zero-Trust** e **Inmutabilidad Económica**. Stripe es la **única fuente de la verdad** financiera y Firestore actúa como espejo verificado.

Para reciclar esta web y conectarla a cualquier otra cuenta de Stripe (o alternar entre Modo Pruebas y Modo Real), solo es necesario cambiar las variables de entorno y configurar el webhook. **No se requiere modificar ni una sola línea de código.**

---

## 1. Variables de Entorno Requeridas

Configura las siguientes variables en tu panel de **Vercel** (`Settings > Environment Variables`) o en tu archivo `.env.local` local:

| Variable | Descripción | Formato Esperado |
| :--- | :--- | :--- |
| `STRIPE_SECRET_KEY` | Clave secreta de la API de Stripe | `sk_live_...` (Producción) o `sk_test_...` (Pruebas) |
| `STRIPE_WEBHOOK_SECRET` | Secreto de firma del Webhook | `whsec_...` |
| `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` | Clave pública para el cliente | `pk_live_...` (Producción) o `pk_test_...` (Pruebas) |
| `CRON_SECRET` | Token Bearer para el cron de conciliación | Clave aleatoria de 32+ caracteres |

> **Principio Fail-Closed**: El sistema valida automáticamente el prefijo de cada clave al arrancar. Si las claves son incoherentes (por ejemplo, mezclar una clave pública de test con una secreta de live), el checkout se bloquea con HTTP 503 para evitar cobros no verificados.

---

## 2. Configuración del Webhook en Stripe (Paso a Paso)

1. Inicia sesión en tu [Dashboard de Stripe](https://dashboard.stripe.com/).
2. Asegúrate de estar en el modo correcto (**Modo Producción** o **Modo de Prueba** en la esquina superior derecha).
3. Dirígete a **Desarrolladores > Webhooks** (`Developers > Webhooks`).
4. Haz clic en **Añadir endpoint** (`Add endpoint`).
5. En **URL del endpoint**, introduce:
   ```text
   https://tudominio.com/api/webhooks/stripe
   ```
6. En **Versión de la API**, selecciona la versión más reciente o déjala por defecto.
7. En **Eventos que se deben escuchar**, suscribe **exactamente** los siguientes 6 eventos obligatorios:
   - `checkout.session.completed` (Confirmación inicial del pago)
   - `checkout.session.async_payment_succeeded` (Pagos asíncronos autorizados)
   - `checkout.session.async_payment_failed` (Fallo en pagos asíncronos)
   - `checkout.session.expired` (Cancelación automática por tiempo agotado)
   - `charge.refunded` (Reembolsos totales o parciales)
   - `charge.dispute.created` (Disputas y contracargos bancarios)
8. Guarda el webhook.
9. En la pantalla del webhook recién creado, localiza el apartado **Secreto de firma** (`Signing secret`), haz clic en **Revelar** y copia el valor (empieza por `whsec_...`).
10. Pégalo en la variable de entorno `STRIPE_WEBHOOK_SECRET` en Vercel.

---

## 3. Verificación de Salud Automática

Una vez configuradas las variables y el webhook, puedes verificar que todo está 100% operativo sin revisar logs:

1. Inicia sesión como administrador en tu tienda.
2. Abre la ruta de diagnóstico:
   ```text
   https://tudominio.com/api/admin/payments-health
   ```
3. La respuesta JSON verificará:
   - `ok`: `true`
   - `livemode`: `true` o `false`
   - `secretKeyValid`: `true` (conexión en vivo con Stripe)
   - `webhookSecretConfigured`: `true`
   - `webhookEndpointConfigured`: `true`
   - `missingEvents`: `[]` (cero eventos pendientes)
   - `latestWebhookAt`: Fecha del último webhook procesado

---

## 4. Reglas del Modelo Económico

1. **Eje doble independiente**:
   - `order.status`: Ciclo logístico (`pending` → `paid` → `processing` → `shipped` → `delivered` / `canceled`).
   - `order.payment`: Objeto financiero verificado (`status`, `capturedCents`, `feeCents`, `refunds`, `livemode`, `stripeSessionId`, `stripePaymentIntentId`, `paidAt`).
2. **Inmutabilidad de Cancelados**:
   - Una vez que un pedido pasa a `canceled`, es terminal e inmutable en todas las capas (Dominio, Transacciones Firestore, Reglas de Seguridad y UI).
   - Un administrador **nunca** puede marcar manualmente un pedido como pagado ni des-cancelarlo.
3. **Reembolsos**:
   - Al cancelar un pedido pagado, el administrador emite el reembolso en Stripe (con idempotencia). El estado del pedido en la web solo transiciona a `canceled` cuando Stripe envía el evento verificado `charge.refunded`.
4. **Modo Prueba Aislado**:
   - Los pedidos guardan el campo `livemode`. El panel de administración solo agrega datos que coinciden con el modo de la clave activa. Los pedidos de prueba nunca contaminan las cifras reales de ingresos.

---

## 5. Cron de Conciliación Automática

El cron `/api/cron/reconcile-payments` está programado en `vercel.json` para ejecutarse diariamente:
- Localiza pedidos `pending` con más de 35 minutos de antigüedad.
- Comprueba su estado directamente en la API de Stripe:
  - Si el cliente pagó pero el webhook falló, lo confirma y reconcilia.
  - Si no hubo pago o la sesión expiró, cancela el pedido en Firestore y libera el stock.
- Monitorea y alerta al administrador por correo ante cualquier descuadre superior a 5 € entre los cobros de Stripe y los pedidos de la base de datos.
