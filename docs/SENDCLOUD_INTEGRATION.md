# Guía Oficial de Integración de Sendcloud en Puro Reset

Esta guía detalla paso a paso cómo conectar tu cuenta oficial de Sendcloud con la tienda Puro Reset en Vercel, delegando el estado del envío en Sendcloud como **única fuente de verdad** una vez que el paquete sale de la tienda.

---

## 1. Obtención de Credenciales en Sendcloud

1. Inicia sesión en tu cuenta oficial en [panel.sendcloud.sc](https://panel.sendcloud.sc/).
2. Dirígete a **Configuración** (icono de rueda dentada) > **Integraciones**.
3. Busca la integración de tipo **Sendcloud API** (o haz clic en *Conectar* si no está creada).
4. Copia las claves generadas:
   - **Clave pública**: asignada a `SENDCLOUD_PUBLIC_KEY`.
   - **Clave secreta**: asignada a `SENDCLOUD_SECRET_KEY`.

### Configuración del Webhook oficial
1. En **Configuración** > **Integraciones**, localiza la sección **Webhooks** o entra en la integración API.
2. Añade un nuevo Webhook con los siguientes parámetros:
   - **URL del Webhook**: `https://<tu-dominio>/api/webhooks/sendcloud` (por ejemplo, `https://puroreset-ty.vercel.app/api/webhooks/sendcloud`).
   - **Eventos a escuchar**: selecciona `parcel_status_changed` (cambio de estado de paquete) y eventos de actualización de envío.
3. Guarda el webhook. Copia el secreto o token del webhook y asígnalo a `SENDCLOUD_WEBHOOK_SECRET` (si Sendcloud usa la misma clave secreta de la API para firmar las cabeceras `Sendcloud-Signature`, utiliza dicha clave).

---

## 2. Configuración de Variables de Entorno en Vercel

1. Ve a tu panel de control en [Vercel](https://vercel.com/) y abre el proyecto de Puro Reset.
2. Entra en **Settings** > **Environment Variables**.
3. Añade las siguientes 3 variables para todos los entornos (**Production**, **Preview**, **Development**):

| Variable de Entorno | Descripción | Ejemplo / Formato |
| :--- | :--- | :--- |
| `SENDCLOUD_PUBLIC_KEY` | Clave pública de la API v3/v2 de Sendcloud | UUID (ej. `373a5c58-cd9c-481f-...`) |
| `SENDCLOUD_SECRET_KEY` | Clave secreta de la API de Sendcloud | Hexadecimal / Token privado |
| `SENDCLOUD_WEBHOOK_SECRET` | Secreto HMAC-SHA256 para verificar la cabecera `Sendcloud-Signature` | Token secreto o igual a `SENDCLOUD_SECRET_KEY` |

4. Guarda los cambios y ejecuta un redespliegue (*Redeploy*) o haz un nuevo `git push` para que Vercel inyecte las variables en las funciones serverless.

---

## 3. PASO CRUCIAL: Desactivar los Correos Automáticos de Sendcloud

> [!IMPORTANT]
> **Puro Reset envía todos los correos transaccionales a los clientes a través de Resend**, utilizando plantillas de marca personalizadas, multilenguaje (español, inglés y francés), botón directo de seguimiento con el transportista real (Correos Express, InPost, etc.) y resumen de artículos. Para evitar que el cliente reciba correos duplicados o con la marca genérica de Sendcloud:

1. En el panel de Sendcloud, ve a **Configuración** > **Mensajes de seguimiento** (o **Tracking messages / E-mails de seguimiento**).
2. **Desactiva / Desmarca todos los correos electrónicos dirigidos al cliente** (estado en camino, listo para recogida, entregado, incidencia).
3. Asegúrate de que las opciones queden en estado inactivo.
4. Con este ajuste, Sendcloud únicamente informará a nuestra web mediante Webhooks criptográficos, y nuestra web enviará los correos de lujo corporativos vía Resend.

---

## 4. Facturación y Emisión de Etiquetas

- El coste de los portes y la emisión de etiquetas se factura **directamente en tu cuenta de Sendcloud**.
- Es indispensable configurar un método de pago válido (tarjeta de crédito o domiciliación SEPA) en **Configuración** > **Facturación** de Sendcloud.
- Si no hay método de pago configurado en Sendcloud, la web mostrará un aviso en el panel de admin indicando que se debe añadir un método de pago en Sendcloud para poder imprimir las etiquetas.

---

## 5. Flujo Operativo y Reglas de la Máquina de Estados

La integración sigue una arquitectura de menor privilegio con bloqueo estricto:

```
[Cliente compra] 
       │
       ▼
[pendiente / pagado]
       │
       ▼ (Admin confirma el pedido)
[confirmado / preparando] ──> [Admin genera etiqueta en Sendcloud]
       │
       ▼ (El transportista recoge el paquete y escanea el código)
[recogido por Sendcloud] ───> 🔒 CONTROL TOTAL DE SENDCLOUD
       │                       (Admin bloqueado: API devuelve 403)
       ▼ (Webhook oficial)
[en tránsito / en camino] ───> Email al cliente con enlace oficial del transportista (Resend)
       │
       ▼ (Webhook oficial)
[entregado] ───────────────> Email de confirmación de entrega (Resend)
```

1. **Antes de la recogida**: El admin puede confirmar o cancelar el pedido (con reembolso total automático en Stripe).
2. **Tras la recogida (`hasSendcloudTakenControl`)**: Ninguna acción del admin puede alterar el estado ni cancelar el pedido. Cualquier intento manual en la API devuelve un código **HTTP 403 Forbidden**. Sendcloud es la única fuente de verdad.
3. **Enlaces de transportista**: La web resuelve internamente la URL directa de la empresa logística (Correos Express, InPost, SEUR, GLS) para presentar botones limpios de seguimiento en los correos y en el panel de cliente.


---

## 6. Proceso Oficial de Devoluciones y Etiquetas de Retorno

Puro Reset integra un sistema completo de devoluciones con etiqueta prepagada o con cobro de portes al cliente:

### A. Quién paga la devolución (Configuración en Panel Admin)
- En **Panel de Administrador** > **Configuración** > **Política de Devoluciones**:
  - `Tienda (Gratuito)`: Al aprobar la devolución, Sendcloud genera la etiqueta directamente con cargo a la cuenta de Sendcloud de la tienda. El cliente recibe el enlace y PDF de la etiqueta en su email y en su panel.
  - `Comprador`: Al aprobar la devolución, la web cotiza la tarifa en Sendcloud, genera una sesión de pago seguro con Stripe Checkout y envía el aviso al cliente. Cuando el cliente paga la etiqueta, el webhook de Stripe confirma el cargo y genera y remite la etiqueta automáticamente.

### B. Recogida y Reembolso Automático
1. En cuanto Sendcloud detecta mediante Webhook (`parcel_status_changed`) que el transportista ha recogido el paquete de devolución (`picked_up` / `in_transit` / `delivered`), la plataforma lanza automáticamente la orden de reembolso en Stripe a través del mismo método de pago original.
2. Al confirmarse el reembolso por el webhook de Stripe (`charge.refunded`), el estado final pasa a `refunded` y se notifica al cliente por correo (Resend).

### C. Advertencia Legal Obligatoria (VERIFICAR CON ABOGADO)
- **Prendas personalizadas o por encargo:** Conforme al artículo 103.c del Real Decreto Legislativo 1/2007 (TRLGDCU), los bienes confeccionados conforme a las especificaciones del consumidor o claramente personalizados están estrictamente excluidos del derecho de desistimiento.
- **Plazo de reintegro:** De conformidad con el artículo 107 del TRLGDCU, todo reembolso debe efectuarse utilizando el mismo medio de pago empleado por el consumidor en un plazo máximo legal de 14 días naturales.
