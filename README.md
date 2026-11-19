# YOU GOT THIS — Personal Progress & Habit Tracking Platform

Plataforma de seguimiento de progreso personal, auditoría de hábitos y niveles reales desarrollada con **Next.js 14 (App Router)**, **Firebase**, **Stripe API oficial** (planes Premium) y **Tailwind CSS**.

---

## ⚡ Arquitectura y Tecnologías

### 1. Frontend & Renderizado
- **Framework**: [Next.js 14.2](https://nextjs.org/) con App Router y React 18.
- **Renderizado**: Server-Side Rendering (SSR), React Server Components (RSC) y optimización en el Edge.
- **Estilos**: [Tailwind CSS 3](https://tailwindcss.com/) con sistema de diseño a medida.
- **Animaciones e Interacciones**: [GSAP 3](https://gsap.com/) con ScrollTrigger, [Lenis](https://lenis.darkroom.engineering/) para smooth scrolling, y efectos 3D mediante Three.js / Vanta.
- **Internacionalización (i18n)**: [next-intl](https://next-intl-docs.vercel.app/) con soporte multilingüe completo (Español `es-ES`, Inglés `en-US`, Francés `fr-FR`).

### 2. Backend & Base de Datos
- **Arquitectura**: Serverless API Routes sobre Node.js (listo para despliegue global en Vercel o AWS Lambda).
- **Base de Datos Principal**: [Google Cloud Firestore](https://firebase.google.com/docs/firestore) (NoSQL en la nube en tiempo real).
- **Autenticación**: Firebase Authentication con soporte para Google OAuth y Email/Password con previsualización segura de credenciales.
- **SDK Privilegiado**: `firebase-admin` para operaciones de servidor, verificación de tokens JWT y mutaciones atómicas (`batch`).
- **Buscador & Filtrado**: [Algolia](https://www.algolia.com/) Search SDK para catalogación y búsqueda predictiva instantánea.

### 3. Pasarela de Pagos (Stripe API)
- **Bloque oficial Stripe Elements**: Integración embebida de `@stripe/react-stripe-js` (`<PaymentElement />`) con soporte para tarjetas de crédito/débito, Apple Pay, Google Pay y Bizum.
- **Gestión de métodos de pago**: Uso de `SetupIntent` para registrar tarjetas de cliente directamente en Stripe y sincronización bidireccional en Firestore.
- **Cobro seguro y 3D Secure**: `PaymentIntent` con confirmación inmediata y soporte nativo para desafíos bancarios 3DS.
- **Webhooks con firma criptográfica**: Escucha y reconciliación de eventos `payment_intent.succeeded`, `setup_intent.succeeded`, `checkout.session.completed` con creación automática de pedidos y deducción de stock.

### 4. Logística y Envíos
- **Integración InPost**: Búsqueda geográfica y selección interactiva de Puntos Pack y Taquillas automatizadas (Lockers).
- **Envíos a Domicilio**: Soporte para entrega estándar con tarifas dinámicas.
- **Regla de Envío Gratuito**: Descuento automático del 100% de los portes para carritos con importe igual o superior a 100 €.

---

## 🔒 Seguridad y Cumplimiento Normativo

- **Cumplimiento PCI-DSS Nivel 1**: Los números de tarjeta y códigos CVC nunca tocan el servidor ni la base de datos de la aplicación; son tokenizados directamente por los iframes seguros de Stripe.
- **Verificación criptográfica de Webhooks**: Cada webhook entrante se valida con `STRIPE_WEBHOOK_SECRET` para prevenir falsificación de estados de pago.
- **Control de Acceso basado en Roles (RBAC)**: Endpoints protegidos mediante verificación de tokens con `firebase-admin` (`verifyAuthToken`).
- **Cabeceras HTTP de Seguridad Estricta**:
  - `X-Frame-Options: DENY` (prevención de Clickjacking).
  - `X-Content-Type-Options: nosniff` (prevención de MIME sniffing).
  - `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload` (forzado HTTPS).
  - `poweredByHeader: false` (ocultamiento de huella de servidor).
- **Protección de Datos y Secretos**: Configuración estricta en `.gitignore` para bloquear la subida accidental de credenciales (`.env*.local`, claves privadas `.pem`, cuentas de servicio de Google, etc.).

---

## 📁 Estructura del Proyecto

```text
├── app/                        # Rutas de Next.js App Router
│   ├── [locale]/               # Vistas localizadas (es-ES, en-US, fr-FR)
│   │   ├── (checkout)/checkout # Proceso de pago con Stripe y dirección
│   │   ├── cart/               # Carrito interactivo con caducidad de 7 días
│   │   ├── categories/         # Catálogo y filtros de productos
│   │   ├── my-account/         # Área privada (perfil, direcciones, tarjetas)
│   │   └── page.jsx            # Página de inicio
│   └── api/                    # Rutas API del servidor (Serverless)
│       ├── stripe/             # payment-intent, setup-intent, webhooks, payment-methods
│       ├── shipping/           # inpost-points y tarifas
│       └── user/               # profile, orders, addresses
├── components/                 # Componentes de React
│   ├── account/                # Formularios de cuenta, direcciones, Google Autocomplete
│   ├── checkout/               # Selectores de dirección, métodos de envío, cupones
│   ├── stripe/                 # StripeCheckoutForm, StripeAddPaymentMethod
│   └── ui/                     # Componentes de diseño compartidos
├── config/                     # Configuraciones centrales (Stripe, tarifas, temas)
├── contexts/                   # Contextos de React (AuthContext, CartContext)
├── lib/                        # Clientes de Firebase, Stripe y utilidades de seguridad
└── services/                   # Capa de datos y llamadas a Firestore
```

---

## 🚀 Puesta en Marcha Local

### 1. Requisitos Previos
- Node.js 18.17 o superior
- Cuenta de Firebase con Firestore y Authentication habilitados
- Cuenta de Stripe con claves de prueba (API Keys)

### 2. Instalación de Dependencias
```bash
npm install
```

### 3. Variables de Entorno
Crea un archivo `.env.local` en la raíz del proyecto (este archivo nunca se sube al repositorio) con las siguientes variables:

```env
# Firebase Client SDK
NEXT_PUBLIC_FIREBASE_API_KEY="..."
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN="..."
NEXT_PUBLIC_FIREBASE_PROJECT_ID="..."
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET="..."
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID="..."
NEXT_PUBLIC_FIREBASE_APP_ID="..."
NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID="..."

# Firebase Admin SDK (Servidor)
FIREBASE_PROJECT_ID="..."
FIREBASE_CLIENT_EMAIL="..."
FIREBASE_PRIVATE_KEY="..."

# Stripe Gateway
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY="pk_test_..."
STRIPE_SECRET_KEY="sk_test_..."
STRIPE_WEBHOOK_SECRET="whsec_..."
```

### 4. Ejecución en Desarrollo
```bash
npm run dev
```
La aplicación estará disponible en [http://localhost:3000](http://localhost:3000).

### 5. Escucha de Webhooks en Local (Stripe CLI)
```bash
npm run stripe:listen
```

---

## 📦 Despliegue en Producción (Vercel)

1. Conecta el repositorio de GitHub a tu panel de **Vercel**.
2. Vercel detectará automáticamente Next.js 14.
3. Añade las variables de entorno de `.env.local` en la sección **Settings > Environment Variables** de tu proyecto en Vercel.
4. Despliega con un clic o mediante `git push origin main`.

---

## 🛡️ Estándares de Rendimiento y Firestore
Todo desarrollo en este repositorio está sujeto al cumplimiento estricto de [FIRESTORE_STANDARDS.md](./FIRESTORE_STANDARDS.md).
Las 5 leyes inviolables son:
1. **PROHIBIDO EL FETCH SIN LÍMITE:** Toda consulta de lectura a colecciones debe llevar obligatoriamente la cláusula `limit()`.
2. **DESUSCRIPCIÓN MANDATORIA:** Todo `onSnapshot` debe retornar obligatoriamente su función de limpieza (`return () => unsubscribe()`).
3. **AISLAMIENTO DE ESTADO:** Jamás ejecutar consultas a Firestore dentro de un `useEffect` cuyo `setState` posterior forme parte de las dependencias.
4. **CACHÉ POR DEFECTO:** Los datos no críticos o estáticos deben servirse a través de caché en memoria o contexto singleton.
5. **AUDITORÍA DE RED PRE-COMMIT:** Validar en DevTools Network que el número de peticiones a Firestore sea constante ($O(1)$).

---

## 📄 Licencia

**Privado y Propietario (`"private": true`)**.  
Todos los derechos reservados. Queda prohibida la reproducción, distribución o modificación no autorizada de este código fuente.
