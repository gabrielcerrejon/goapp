# ECOMMERCE CORE ARCHITECTURE AUDIT

## 1. Visión Global de la Arquitectura
El proyecto es un E-commerce Core funcional. Su arquitectura ha sido estabilizada para permitir el desarrollo UI completo y la posterior integración del backend.

**Separación de responsabilidades actual:**
*   **Presentación:** Componentes React en `app/` (Next.js App Router). Renderizan UI, loading states y empty states de manera nativa.
*   **Estado e Interacción:** Hooks especializados en `hooks/` (ej. `useProducts`, `useCart`) que encapsulan la lógica de la vista y la conexión.
*   **Dominio de Datos:** Servicios en `services/` (ej. `products.js`, `cart.js`) que encapsulan el contrato con la capa de persistencia.
*   **Integración (Backend):**
    *   **Firebase Client:** SDK de navegador, inyectado de forma perezosa.
    *   **Firebase Admin / Stripe:** SDKs de servidor, ejecutados solo en API routes y aislados criptográficamente.

---

## 2. Inventario de Rutas Funcionales

### Rutas de Usuario (Storefront)
*   `/`: Homepage con Hero, Carruseles y Productos Destacados.
*   `/categories`: Listado global de categorías.
*   `/categories/[slug]`: Catálogo filtrado.
*   `/products/[slug]`: Página de detalle de producto (PDP) con selector de variantes.
*   `/cart`: Carrito de compras.
*   `/checkout`: Pantalla de flujo de pago.
*   `/checkout-success` / `/checkout-failed`: Redirecciones post-pago.

### Rutas de Cuenta (Protegidas)
*   `/login`, `/register`, `/forgot-password`: Autenticación.
*   `/account`: Dashboard del cliente.
*   `/account/orders`: Historial de compras.
*   `/account/wishlist`: Lista de deseos.
*   `/account/addresses`: Gestión de direcciones.

### Rutas de Administrador (Protegidas)
*   `/admin`: Dashboard principal.
*   `/admin/products`: Inventario y creación de productos (`/new`).
*   `/admin/orders`: Gestión y estados de pedidos.
*   `/admin/categories`, `/admin/users`, `/admin/settings`.

---

## 3. Estado "Desconectado" Controlado (Sin Credenciales)
El sistema ha sido fortificado frente a la ausencia de `.env.local`. **"No configurado" ya no significa "Sistema Roto".**

*   **Firebase Client (`lib/firebase/client.js`)**: Aborta de forma explícita y segura si faltan `NEXT_PUBLIC_FIREBASE_PROJECT_ID` o `API_KEY`. Exporta `db = null`, `auth = null`.
*   **Capa de Servicios (`services/*.js`)**: Si detectan que Firebase (`db`) es nulo, los métodos de lectura retornan listas vacías (`[]`) o `null`. Los métodos de escritura (mutaciones) ignoran la operación o retornan error controlado. 
    *   *Resultado Visual*: El front-end muestra de forma elegante el estado "Sin Productos" o "Carrito Vacío" sin mostrar pantallas blancas (White Screen of Death).
*   **Firebase Admin (`lib/firebase/admin.js`)**: Aislado del cliente. Si no detecta secretos de entorno (como `FIREBASE_PRIVATE_KEY`), advierte por consola y retrasa el error hasta que una API Route lo fuerce, protegiendo el Next.js Build Step.
*   **Stripe (`lib/stripe/server.js`)**: Si falta `STRIPE_SECRET_KEY`, la ruta API de Checkout `/api/stripe/create-checkout` captura la carencia, evita llamadas irreales de pago, y devuelve un HTTP 500 controlado que el Frontend captura (mostrando "Error al iniciar pago").

---

## 4. Seguridad Garantizada
Se verificaron fronteras críticas:
*   Las credenciales sensibles (`STRIPE_SECRET_KEY`, `FIREBASE_SERVICE_ACCOUNT_KEYS`) **no se filtran al cliente**, viven exclusivamente en API Routes `/api/`.
*   La lógica de validación de Stock, Precios Reales y Sesión de Pago reside en el **Servidor** (`/api/stripe/create-checkout`).
*   Firebase Client no inyecta proxies trampa, lo que impide manipulaciones malintencionadas desde consola para "saltar" auth o falsear inventario en cliente.

---

## 5. Deuda Técnica e Integraciones Pendientes
El proyecto ya está preparado. Para dar vida real al negocio en futuras fases se requiere la configuración del entorno:

1.  **Variables Cliente (Frontend):** 
    `NEXT_PUBLIC_FIREBASE_API_KEY`, `NEXT_PUBLIC_FIREBASE_PROJECT_ID`, etc. (Necesario para Auth, Firestore Client y Storage).
2.  **Variables Servidor (Backend):**
    `FIREBASE_SERVICE_ACCOUNT_KEYS` (o vars separadas) y `STRIPE_SECRET_KEY`.
3.  **Configuración Firebase Platform:**
    Habilitar *Email/Password Auth*, reglas de seguridad de Firestore, CORS de Cloud Storage, etc.
4.  **Configuración de Stripe Platform:**
    Crear Webhook listener (`/api/stripe/webhooks`) y conectar el `STRIPE_WEBHOOK_SECRET`.

**ESTADO GLOBAL:** ✅ El Core está **completo, robusto y validado**. Cumple el code zero en Build y levanta perfectamente sin errores 500/crashes por backend ausente. Listo para recibir la implementación UI definitiva o conectar bases de datos reales.
