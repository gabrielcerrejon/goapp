# 🚀 Antigravity E-Commerce Boilerplate — Master Architecture & Deployment Guide

> **Guía Maestra de Arquitectura, Rendimiento, Seguridad y Puesta en Producción (Vaxur / Atelier Concept Store).**  
> Diseñada para que cualquier desarrollador o agente de Inteligencia Artificial (Antigravity) comprenda la arquitectura completa del proyecto y pueda conectar **Firebase** y **Stripe** en cuestión de minutos simplemente configurando las variables de entorno.

---

## 📑 Índice de Contenidos

1. [Filosofía y Arquitectura Dual (Dev Adapter vs Producción)](#1-filosofía-y-arquitectura-dual)
2. [Motor de Rendimiento y Adaptación Gráfica](#2-motor-de-rendimiento-y-adaptación-gráfica)
3. [Seguridad, Aislamiento de Usuarios y Control de Roles](#3-seguridad-aislamiento-de-usuarios-y-control-de-roles)
4. [Carrito de Compras Reactivo y Persistente](#4-carrito-de-compras-reactivo-y-persistente)
5. [Checkout, Métodos de Envío y Logística Automatizada (InPost PUDO & Domicilio)](#5-checkout-métodos-de-envío-y-logística-automatizada)
6. [Internacionalización, Divisas y Traducciones Dinámicas (i18n)](#6-internacionalización-divisas-y-traducciones-dinámicas)
7. [Ficha de Producto, Características Técnicas y Reseñas Auténticas](#7-ficha-de-producto-características-técnicas-y-reseñas-auténticas)
8. [Guía de Integración: Cloud Firebase (Firestore, Auth, Storage)](#8-guía-de-integración-cloud-firebase)
9. [Guía de Integración: Pasarela de Pagos Stripe & Webhooks](#9-guía-de-integración-pasarela-de-pagos-stripe--webhooks)
10. [Resumen de Variables de Entorno (`.env.local`)](#10-resumen-de-variables-de-entorno-envlocal)

---

## 1. Filosofía y Arquitectura Dual

El proyecto está diseñado bajo el principio de **desacoplamiento total entre la lógica de negocio y la persistencia física**. Opera mediante una arquitectura dual gestionada por `lib/dev/isDevMode.js`:

```mermaid
flowchart TD
    UI[Componentes UI / Storefront / Admin] --> Services[Capa de Servicios /services/*.js]
    Services --> Router{¿isDevMode?}
    Router -- Si (Sin credenciales / Modo Local) --> DevAdapter[Dev Adapter: LocalStorage + Memoria + Eventos]
    Router -- No (Credenciales en .env.local) --> Cloud[Firebase Cloud Firestore / Auth / Admin SDK]
```

* **Modo Desarrollo / Simulación (Zero-Config):** Si el proyecto no tiene credenciales en `.env.local`, el sistema arranca al 100% sin crasheos usando `lib/dev/adapter.js`. Almacena datos en `localStorage`, emite eventos reactivos en el navegador (`dev_user_changed`, `store_settings_updated`, etc.) y permite probar todo el flujo de compra, administración, logística y reseñas sin costes de infraestructura.
* **Modo Producción Real:** Al añadir las claves de Firebase y Stripe en `.env.local`, el sistema conmuta automáticamente a la base de datos Firestore, Firebase Auth en tiempo real y la pasarela de pagos de Stripe. **No es necesario modificar ni una sola línea de código en los componentes.**

---

## 2. Motor de Rendimiento y Adaptación Gráfica

Para garantizar una experiencia visual *Awwwards/Editorial de Lujo* que no degrade la fluidez en ordenadores de recursos limitados, se integran dos pilares de rendimiento:

### A. Detección Inteligente de Hardware y Tiers (`lib/motion/performance.js`)
Evalúa en el cliente las capacidades del dispositivo (`hardwareConcurrency`, memoria RAM, soporte WebGL, cabecera `Save-Data` y `prefers-reduced-motion`):
* **Tier `low` (Equipos de bajos recursos / modo ahorro):**
  * Desactiva canvas WebGL pesados y Three.js.
  * Sustituye los desenfoques intensivos (`blur-[120px]`) por degradados elípticos ligeros optimizados por GPU.
  * Reduce la intensidad de los tickers de GSAP y ajusta `lagSmoothing(500, 33)`.
  * Garantiza la visibilidad inmediata de elementos interactivos (bento grids y tarjetas) sin esperas de scroll.
* **Tiers `medium` / `high`:**
  * Activa la experiencia completa de físicas de scroll inercial suave (**Lenis** sincronizado con **GSAP ScrollTrigger**), micro-animaciones fluidas y gradientes reactivos.

### B. Normalización Viewport Fluid Width
* Las etiquetas raíz `html` y `body` en [`app/globals.css`](file:///c:/Users/University/OneDrive%20-%20Universidad%20Rey%20Juan%20Carlos/Documentos/Antigravity/ecommercep/app/globals.css) y [`app/[locale]/layout.js`](file:///c:/Users/University/OneDrive%20-%20Universidad%20Rey%20Juan%20Carlos/Documentos/Antigravity/ecommercep/app/%5Blocale%5D/layout.js) cuentan con `width: 100%`, `min-width: 100%` y `overflow-x: hidden`.
* Todos los layouts (Storefront, Checkout, Área de Cliente y Admin) implementan contenedores fluidos `w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8`, eliminando el encajonamiento en pantallas de escritorio y ajustándose dinámicamente a cualquier resolución.

---

## 3. Seguridad, Aislamiento de Usuarios y Control de Roles

### A. Gestión de Identidad y Sesión (`contexts/AuthContext.jsx`)
* **Tres perfiles diferenciados:**
  1. `guest`: Usuario anónimo. Dispone de carrito y wishlist locales con persistencia aislada bajo su identificador `guest`.
  2. `user`: Cliente autenticado. Puede gestionar direcciones, guardar métodos de pago, ver pedidos y emitir opiniones.
  3. `admin`: Administrador de la tienda. Acceso al panel `/admin`, edición de catálogos, pedidos, homepage y logística.

### B. Seguridad en Servidor y Verificación de Tokens (`lib/utils/auth.js`)
* **`verifyAuthToken(request)`**: Extrae el encabezado `Authorization: Bearer <token>`, valida el JWT criptográfico con Firebase Admin SDK y devuelve el UID decodificado.
* **`verifyAdmin(request)`**: Comprueba estrictamente el Custom Claim `admin === true` en el token de Firebase. Cualquier acceso no autorizado a rutas de `/api/admin/*` devuelve `403 Forbidden`.

### C. Aislamiento Estricto de Datos
Cada usuario dispone de subcolecciones y documentos propios:
* Carrito: `/users/{uid}/cart/items/{variantId}`
* Direcciones guardadas: `/users/{uid}/addresses/{addressId}`
* Métodos de pago: `/users/{uid}/paymentMethods/{methodId}`
* Ningún usuario puede consultar o alterar documentos pertenecientes a otro UID.

---

## 4. Carrito de Compras Reactivo y Persistente

Implementado en [`services/cart.js`](file:///c:/Users/University/OneDrive%20-%20Universidad%20Rey%20Juan%20Carlos/Documentos/Antigravity/ecommercep/services/cart.js) y [`hooks/useCart.js`](file:///c:/Users/University/OneDrive%20-%20Universidad%20Rey%20Juan%20Carlos/Documentos/Antigravity/ecommercep/hooks/useCart.js):

* **Arquitectura Snapshot:** Cada producto añadido al carrito guarda una captura de sus datos esenciales (`productId`, `variantId`, `price`, `name`, `image`, `options`, `quantity`). Esto evita múltiples lecturas y consultas complejas a la base de datos al abrir el carrito o en el checkout.
* **Sincronización en Tiempo Real:** Utiliza listeners reactivos (`onSnapshot` en Firestore o `devAdapter.subscribe` en local). Si el usuario abre la web en otra pestaña, el carrito se actualiza al instante.
* **Drawer Global Unificado (`CartDrawer.jsx`):** Dispone de controladores globales `openCart(autoCloseSeconds)`, `closeCart()` y `toggleCart()` con física de pulsación en el icono de cesta al añadir productos.
* **Validación de Inventario:** Controla el stock disponible por talla u opción antes de permitir el incremento de unidades.

---

## 5. Checkout, Métodos de Envío y Logística Automatizada

El checkout ([`app/[locale]/(checkout)/checkout/page.jsx`](file:///c:/Users/University/OneDrive%20-%20Universidad%20Rey%20Juan%20Carlos/Documentos/Antigravity/ecommercep/app/%5Blocale%5D/%28checkout%29/checkout/page.jsx)) integra un sistema logístico completo y automatizado:

```mermaid
sequenceDiagram
    actor Cliente
    participant Checkout as Checkout Page
    participant Stripe as Stripe Checkout
    participant Webhook as Webhook /api/stripe/webhooks
    participant Shipping as services/shipping.js
    participant DB as Firestore / Orders

    Cliente->>Checkout: Selecciona "Taquilla InPost" (3,99 €)
    Cliente->>Checkout: Elige taquilla por Código Postal
    Cliente->>Stripe: Paga Total (Subtotal + 3,99 €)
    Stripe-->>Webhook: Evento checkout.session.completed
    Webhook->>Shipping: createShipment({ orderId, pickupPoint, ... })
    Shipping-->>Webhook: trackingNumber + shippingLabelUrl (PDF)
    Webhook->>DB: Actualiza status: 'paid', shippingStatus: 'label_created'
    DB-->>Cliente: Visible en Área de Cliente con botón de Tracking InPost
```

### A. Tarifas Logísticas Oficiales (`SHIPPING_RATES` en `services/shipping.js`)
* **`inpost_pudo` (3,99 €):** Recogida en Punto Pack o Taquilla 24/7 InPost. Económico y ecológico.
* **`home_delivery` (5,99 €):** Envío estándar a domicilio con entrega por mensajero (48-72h).

### B. Selector de Taquillas InPost (`PickupPointSelector.jsx`)
* Búsqueda por código postal en tiempo real.
* Muestra nombre del locker/establecimiento, dirección, distancia en km, horarios de apertura y distintivo del punto.

### C. Emisión de Etiquetas y Seguimiento
* **Generación de Envíos (`createShipment`):**
  * Conexión preparada con **InPost ShipX API** para taquillas.
  * Conexión preparada con **Sendcloud API** para multicarrier (Correos Express, SEUR, GLS).
  * Generador de contingencia con tracking válido y enlace a etiqueta PDF oficial.
* **Área de Cliente ([`OrderDetail.jsx`](file:///c:/Users/University/OneDrive%20-%20Universidad%20Rey%20Juan%20Carlos/Documentos/Antigravity/ecommercep/components/account/OrderDetail.jsx)):** Muestra el punto asignado, instrucciones de código PIN por SMS, número de seguimiento y enlace directo al rastreo oficial en la web del transportista.
* **Panel de Administración ([`OrderDetailAdmin.jsx`](file:///c:/Users/University/OneDrive%20-%20Universidad%20Rey%20Juan%20Carlos/Documentos/Antigravity/ecommercep/components/admin/OrderDetailAdmin.jsx)):** Incluye botón directo **«Imprimir Etiqueta»** para abrir el PDF listo para pegar en el paquete, y control de estados logísticos (`label_created` ➔ `in_transit` ➔ `ready_for_pickup` ➔ `delivered`).

---

## 6. Internacionalización, Divisas y Traducciones Dinámicas

El proyecto opera con soporte nativo multi-idioma y multidivisa:

* **Locales soportados:** `es-ES` (Español, por defecto), `en-US` (English) y `fr-FR` (Français) bajo rutas `app/[locale]/...`.
* **Persistencia:** Almacena la preferencia del cliente en la cookie `NEXT_LOCALE` y `localStorage.getItem('preferred_locale')`.
* **Traducciones Híbridas (`hooks/useI18n.js`):**
  * `t(key, defaultVal)`: Diccionarios estructurados en `messages/*.json`.
  * `translate(text)`: Diccionario en memoria exhaustivo (`TRANSLATIONS_MAP`) que traduce textos dinámicos, títulos de productos, categorías y especificaciones instantáneamente, con caché persistente en navegador (`app_dynamic_translations`).
* **Multidivisa (`CurrencyContext.jsx`):** Soporta `EUR` y `USD` con conversión en tiempo real (`USD_EXCHANGE_RATE`) y almacenamiento de precios siempre en **céntimos** en la base de datos.

---

## 7. Ficha de Producto, Características Técnicas y Reseñas Auténticas

### A. Dual Architecture de Productos
1. **Producto Simple (`hasVariants: false`):** Todo se almacena en el documento raíz de `products`: precio, stock global y array de opciones (ej. tallas con su propio stock).
2. **Producto Complejo (`hasVariants: true`):** El documento `products/{productId}` actúa como contenedor (marca, categoría, descripción). Las variantes individuales residen en la subcolección `products/{productId}/variants/{variantId}` con precio, fotos, color y tallas independientes.

### B. Especificaciones y Características Técnicas
Cada producto soporta dos niveles de detalle técnico que se renderizan automáticamente en [`ProductDetail.jsx`](file:///c:/Users/University/OneDrive%20-%20Universidad%20Rey%20Juan%20Carlos/Documentos/Antigravity/ecommercep/components/storefront/ProductDetail.jsx):
* **`characteristics` (Objeto clave-valor):** `material`, `corte`, `temporada`, etc., presentados en cuadrícula técnica elegante.
* **`features` (Array de strings):** Viñetas destacadas con los puntos clave de diseño o fabricación.

### C. Sistema de Reseñas Auténticas (`services/reviews.js`)
* **Subcolección Firestore:** `products/{productId}/reviews/{reviewId}`.
* **Prohibición de reseñas falsas:** La tienda arranca con contador a cero y solo muestra opiniones reales emitidas por compradores.
* **Recálculo Atómico de Media y Contador:** Al añadir una reseña, la función `updateProductRatingAverage(productId)` calcula la nueva media de estrellas (1 a 5) y el número total de reseñas, actualizándolos atómicamente en el documento del producto padre para que los listados y tarjetas no requieran lecturas adicionales.
* **Respuestas Oficiales del Administrador:** Soporta réplicas oficiales de la tienda (`adminReply`, `adminAuthor`, `repliedAt`).
* **Feedback Post-Entrega:** Cuando un pedido alcanza el estado `delivered` o `ready_for_pickup`, el área de cliente muestra un bloque interactivo invitando a calificar los artículos del pedido con un clic.

---

## 8. Guía de Integración: Cloud Firebase

Cuando vayas a desplegar la tienda en un proyecto real de Firebase, sigue estos pasos:

### Paso 1: Crear el Proyecto en Firebase Console
1. Accede a [Firebase Console](https://console.firebase.google.com/) y crea un nuevo proyecto.
2. Añade una **Web App** y copia los valores del objeto `firebaseConfig`.
3. Activa **Authentication** con proveedor **Email/Contraseña** (y opcionalmente Google).
4. Activa **Cloud Firestore** en modo de producción.
5. Activa **Cloud Storage** para la subida de imágenes de productos y catálogos.
6. En *Configuración del Proyecto > Cuentas de servicio*, genera una nueva clave privada (Service Account JSON).

### Paso 2: Esquema de Colecciones en Firestore
El sistema espera la siguiente estructura de colecciones:

| Colección / Ruta | Descripción | Campos Clave |
| :--- | :--- | :--- |
| `products/{productId}` | Catálogo de productos | `name`, `slug`, `price` (céntimos), `stock`, `hasVariants`, `featured`, `active`, `characteristics`, `features`, `rating`, `reviewCount` |
| `products/{productId}/variants/{variantId}` | Variantes de producto | `price`, `stock`, `sku`, `colorHex`, `options: [{ name, value, stock }]`, `stripePriceId` |
| `products/{productId}/reviews/{reviewId}` | Reseñas de clientes | `authorName`, `rating` (1-5), `comment`, `verifiedPurchase`, `createdAt`, `adminReply` |
| `categories/{categoryId}` | Categorías del catálogo | `name`, `slug`, `image`, `order`, `active` |
| `users/{uid}` | Perfil de usuario | `email`, `role` ('user'/'admin'), `stripeCustomerId`, `createdAt` |
| `users/{uid}/cart/items/{variantId}` | Carrito del usuario | `productId`, `variantId`, `name`, `price`, `image`, `quantity`, `options` |
| `users/{uid}/addresses/{addressId}` | Direcciones guardadas | `firstName`, `lastName`, `address`, `city`, `postalCode`, `phone`, `isDefault` |
| `orders/{orderId}` | Historial de pedidos | `uid`, `items`, `subtotal`, `shippingCost`, `total`, `shippingMethod`, `pickupPoint`, `shippingAddress`, `status`, `shippingStatus`, `trackingNumber`, `shippingLabelUrl` |
| `settings/{configId}` | Configuración global | Documentos: `store_config`, `catalog_config`, `homepage_config` |
| `processedEvents/{eventId}` | Control de webhooks | `processedAt`: evita procesar dos veces el mismo evento de pago de Stripe |

### Paso 3: Asignar Rol de Administrador
Para otorgar acceso a la zona `/admin`, asigna el Custom Claim de administrador al UID de tu usuario con el script de Firebase Admin o mediante la API `/api/admin/set-admin`:

```javascript
// Script Node.js de inicialización admin
const admin = require('firebase-admin');
// Inicializa con tu service account...
await admin.auth().setCustomUserClaims('TU_USER_UID', { admin: true });
```

---

## 9. Guía de Integración: Pasarela de Pagos Stripe & Webhooks

### Paso 1: Obtener Credenciales de Stripe
1. Inicia sesión en el [Dashboard de Stripe](https://dashboard.stripe.com/).
2. En la sección **Claves de API**, copia la *Clave publicable* y la *Clave secreta*.

### Paso 2: Configurar el Endpoint de Webhook
El endpoint de webhook del proyecto es:
`https://tu-dominio.com/api/stripe/webhooks`

En el panel de Stripe (*Desarrolladores > Webhooks*), añade este endpoint y selecciona el evento:
* `checkout.session.completed`

Copia el **Secreto de firma del Webhook** (`whsec_...`) en `STRIPE_WEBHOOK_SECRET`.

### Paso 3: Probar Pagos y Webhooks en Local (Automatizado 100% para Antigravity)
El proyecto incluye un script inteligente (`scripts/stripe-listen.mjs`) que **automatiza por completo la conexión local**:

```bash
npm run stripe:listen
# o directamente: node scripts/stripe-listen.mjs
```

**Comportamiento automático del script para Antigravity / Desarrollador:**
1. Lee `STRIPE_SECRET_KEY` directamente de `.env.local`.
2. Utiliza Stripe CLI pasando `--api-key` (evitando cualquier bloqueo de login en navegador o firewall).
3. Obtiene el secreto de firma mediante `stripe listen --print-secret`.
4. **Auto-inyecta / actualiza `STRIPE_WEBHOOK_SECRET="whsec_..."` en `.env.local` automáticamente**.
5. Inicia la escucha y reenvío de eventos hacia `localhost:3000/api/stripe/webhook`.
6. Si Antigravity detecta un nuevo proyecto con `STRIPE_SECRET_KEY` configurado en `.env.local` pero sin webhook, Antigravity puede ejecutar `node scripts/stripe-listen.mjs` para completar la configuración de forma 100% desatendida.

---

## 10. Resumen de Variables de Entorno (`.env.local`)

Copia este bloque en `.env.local` cuando vayas a conectar los servicios de producción:

```env
# ==============================================================================
# FIREBASE CLIENTE (Público)
# ==============================================================================
NEXT_PUBLIC_FIREBASE_API_KEY="AIzaSy..."
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN="tu-proyecto.firebaseapp.com"
NEXT_PUBLIC_FIREBASE_PROJECT_ID="tu-proyecto"
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET="tu-proyecto.appspot.com"
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID="123456789"
NEXT_PUBLIC_FIREBASE_APP_ID="1:123456789:web:abcdef"
NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID="G-XXXXXXXXXX"

# ==============================================================================
# FIREBASE ADMIN SDK (Servidor Privado)
# ==============================================================================
FIREBASE_PROJECT_ID="tu-proyecto"
FIREBASE_CLIENT_EMAIL="firebase-adminsdk-...@tu-proyecto.iam.gserviceaccount.com"
FIREBASE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n"

# ==============================================================================
# STRIPE PAGOS
# ==============================================================================
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY="pk_test_..."
STRIPE_SECRET_KEY="sk_test_..."
STRIPE_WEBHOOK_SECRET="whsec_..."

# ==============================================================================
# LOGÍSTICA & ETIQUETAS DE ENVÍO
# ==============================================================================
DEFAULT_HOME_CARRIER="Correos Express"
# Opción InPost Directo:
INPOST_API_KEY=""
INPOST_ORGANIZATION_ID=""
# Opción Sendcloud Multicarrier:
SENDCLOUD_PUBLIC_KEY=""
SENDCLOUD_SECRET_KEY=""

# ==============================================================================
# DOMINIO GENERAL
# ==============================================================================
NEXT_PUBLIC_SITE_URL="http://localhost:3000"
NEXT_PUBLIC_DOMAIN="http://localhost:3000"
```

---

*Documento auditado y actualizado para la arquitectura Vaxur / Atelier Concept Store.*
