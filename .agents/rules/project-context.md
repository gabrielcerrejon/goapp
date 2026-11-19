# Contexto y Reglas Permanentes del Proyecto: VAXUR (Atelier Concept Store)

Este documento contiene las decisiones arquitectónicas, tecnológicas, de diseño y operativas que definen la plataforma de comercio electrónico **Vaxur**. Cualquier agente o desarrollador que trabaje en esta base de código debe respetar estrictamente estas directrices.

---

## 1. Misión, Identidad y Alcance

* **Vaxur / Atelier Concept Store** es una plataforma e-commerce de alta gama (moda, sastrería y accesorios contemporáneos) inspirada en directrices de lujo editorial, minimalismo arquitectónico y experiencias interactivas fluidas.
* **Internacionalización (i18n)**: Arquitectura nativa multidivisa (`EUR`, `USD`) y multi-idioma mediante `next-intl` (`es-ES`, `en-US`, `fr-FR`) bajo el prefijo de ruta `app/[locale]/`.
* **Diseño visual protegido**: Estética editorial con paletas contenidas (negros profundos `#09090b`, blancos rotos, marfiles, grises neutros), micro-interacciones suaves y tipografía con jerarquía estricta.

---

## 2. Stack Tecnológico Real

* **Framework Base**: Next.js 14.2.9 (App Router con Server Components y Client Components optimizados).
* **Entorno**: React 18 / React DOM 18.
* **Estilos**: Tailwind CSS 3.4.1 con variables CSS (`globals.css`), soporte de color primario personalizable (`--main-bg`) y diseño completamente responsivo.
* **Animaciones & Motion**:
  * **GSAP 3.15** y `@gsap/react 2.1` para animaciones orquestadas y ScrollTrigger.
  * **Lenis 1.3** (`components/motion/SmoothScroll.jsx`) para smooth scrolling inercial.
  * **Three.js 0.186** y **Vanta 0.5** (`components/motion/VantaBackground.jsx`) para canvas y fondos reactivos.
* **Constructor Visual & Drag & Drop**: `@dnd-kit/core 6.3`, `@dnd-kit/sortable 10.0`, `@dnd-kit/utilities 3.2`.
* **Base de Datos & Backend**:
  * **Firebase Client SDK 10.13**: Auth, Firestore y Storage en cliente (`lib/firebase/client.js`).
  * **Firebase Admin SDK 12.5**: Verificación de tokens y webhooks en servidor (`lib/firebase/admin.js`).
  * **Dev Adapter Reactivo**: Adaptador en memoria/navegador (`lib/dev/adapter.js`) con persistencia en `localStorage` para desarrollo sin servidor.
* **Pagos**: Stripe 22.6 (`@stripe/stripe-js 9.17`) con verificación de webhooks en `/api/stripe/webhooks`.
* **Logística & Envíos**: Módulo unificado (`services/shipping.js`) compatible con taquillas/lockers (InPost ShipX API), mensajería a domicilio multicarrier (Sendcloud API, Correos Express, SEUR, GLS) y generación automática de etiquetas PDF de expedición.
* **Iconografía & Utilidades**: `lucide-react 0.439`, `react-hot-toast 2.4`, `chart.js 4.4` / `react-chartjs-2 5.2`, `react-quill 2.0`.

---

## 3. Estructura de Carpetas

```
├── .agents/                      # Configuración y skills portables del proyecto
│   ├── rules/project-context.md  # Este archivo (reglas de proyecto)
│   ├── skills/                   # Skills de diseño, GSAP y animación del proyecto
│   └── mcp_config.json           # Servidores MCP configurados para el proyecto
├── app/
│   ├── [locale]/                 # Rutas internacionalizadas
│   │   ├── (auth)/               # Login, Registro, Recuperación
│   │   ├── (checkout)/checkout/  # Pasarela de pago y selección de envío
│   │   ├── (storefront)/         # Home, Categorías, Catálogo, Producto, About
│   │   ├── account/              # Área personal, pedidos, direcciones, perfil
│   │   └── admin/                # Panel de control, catálogo, pedidos y editores
│   └── api/                      # Endpoints Next.js (Stripe webhooks, admin APIs)
├── components/
│   ├── account/                  # Vistas de pedidos y perfil del usuario
│   ├── admin/                    # Editores visuales, tablas de gestión y formularios
│   ├── builder/                  # Renderizadores del constructor (Bento, PageRenderer, etc.)
│   ├── checkout/                 # Selectores de dirección, métodos de pago y envío
│   ├── custom/                   # Elementos complejos manuales DESACOPLADOS del editor
│   ├── motion/                   # SmoothScroll (Lenis) y VantaBackground
│   ├── shared/                   # Componentes comunes (Header, Footer, DevUserSelector)
│   └── storefront/               # ProductCard, CartDrawer, OrderTrackingTimeline, etc.
├── config/                       # store.config.js (configuraciones globales de tienda)
├── docs/                         # Documentación del proyecto (DEVELOPMENT_SETUP.md)
├── lib/
│   ├── builder/                  # schema.js, shapes.js
│   ├── dev/                      # adapter.js, isDevMode.js (gestor de fallback local)
│   ├── firebase/                 # client.js, admin.js
│   ├── motion/                   # performance.js (detección de tier GPU/hardware)
│   ├── stripe/                   # client.js, server.js
│   └── utils/                    # formateo de moneda, slugs, auth
└── services/                     # Capa de acceso a datos desacoplada (products, orders, etc.)
```

---

## 4. Arquitectura de Datos Desacoplada (Regla de Oro)

1. **Dual-Mode Adapter**: La aplicación **siempre** accede a los datos a través de `services/*.js`.
2. **`isDevMode(user)` centralizado en `lib/dev/isDevMode.js`**:
   * Si las credenciales de Firebase no están configuradas en `.env.local` (`NEXT_PUBLIC_FIREBASE_API_KEY` vacía), el sistema opera en modo local con `devAdapter` sin crashear.
   * Si las credenciales están configuradas, conmuta de forma automática e íntegra a Cloud Firestore y Firebase Auth.
3. **NUNCA escribir llamadas directas a Firestore en componentes de interfaz**. Todo debe encapsularse en su servicio correspondiente (`services/products.js`, `services/orders.js`, `services/categories.js`, etc.).

---

## 5. Sistema de Admin y Editor Visual de Inicio

* La página de inicio y el catálogo cuentan con un **editor visual en tiempo real** en `/admin/homepage` y `/admin/catalog`.
* **Separación estricta entre Contenido y Presentación**:
  * Los textos, enlaces, imágenes de cabecera, visibilidad de bloques y orden son editables por el administrador y se persisten en `pages/home`.
  * La presentación visual especializada (shaders, órbitas interactivas, bento grids reactivos y layouts) reside en los componentes bajo `components/builder/`.
* **Prohibido**: No sustituir los renderizadores dinámicos (`AntigravityBentoSection`, `InteractiveGradientBackground`, etc.) por HTML plano o bloques genéricos sin animación.

---

## 6. Reglas de Diseño Visual (High-End Agency Design)

* **Anti-AI Defaults**:
  * Prohibido usar sombras predeterminadas pesadas tipo `shadow-2xl` oscuras sin desenfoque o bordes negros gruesos.
  * Prohibido usar el azul genérico de Tailwind (`bg-blue-600`) para llamadas a la acción primarias. En su lugar, usar `bg-neutral-900 text-white hover:bg-neutral-800` o contrastes elegantes.
  * Prohibido meter esquinas redondeadas exageradas `rounded-3xl` en elementos que requieren corte sastre o tipográfico sobrio.
* **Estructura de Tarjetas**: Usar doble bisel sutil (`ring-1 ring-black/5` o `border border-neutral-200/80` con fondos `bg-white/95 backdrop-blur-sm`).
* **Jerarquía Tipográfica**: Titulares con `tracking-tight` y `font-semibold` / `font-bold`. Metadatos, etiquetas y badges con `uppercase text-[11px] tracking-wider text-neutral-500 font-semibold`.

---

## 7. Reglas de Rendimiento y Animación

* **Detección de Hardware (`lib/motion/performance.js`)**:
  * El sistema categoriza la máquina del usuario en tres niveles (`low`, `medium`, `high`) evaluando núcleos de CPU, memoria RAM, compatibilidad WebGL y la preferencia `prefers-reduced-motion`.
  * En dispositivos de nivel `low` ("ordenador patata" o batería baja), los shaders de Three.js/Vanta se suspenden o reducen drásticamente en cálculo de fragmentos, y los gradientes interactivos pasan a un degradado CSS ligero pero visualmente idéntico.
  * **Cualquier animación nueva debe respetar `getDevicePerformanceTier()`**.

---

## 8. Comportamiento Responsive

* La aplicación debe funcionar sin desbordamiento horizontal (`overflow-x-hidden`) en pantallas desde 320px hasta 2560px.
* En vistas móviles:
  * El Bento Grid debe degradar elegantemente a visualización en carrusel móvil o pila vertical limpia (`MobileCardCarousel.jsx`).
  * Los modales y drawers deben incluir botones accesibles de cierre y retorno al inicio.
  * El tamaño de texto y espaciados deben emplear clases adaptativas (`text-sm sm:text-base`, `p-4 sm:p-6 lg:p-8`).

---

## 9. Seguridad y Manejo de Secretos

* **Variables Públicas**: Solo aquellas precedidas de `NEXT_PUBLIC_` pueden emplearse en el código cliente.
* **Secretos Privados**: `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `FIREBASE_SERVICE_ACCOUNT_KEYS`, `SENDCLOUD_SECRET_KEY` deben residir estrictamente en el entorno de Node.js del servidor y en `.env.local` (nunca commiteadas en git).
* **Endpoints de Servidor**: Las operaciones con permisos de administrador (modificar estado de pedidos en BD, emitir reembolsos) deben validarse a través de `/api/admin/...` mediante Firebase Admin SDK o el token de sesión.

---

## 10. Directrices Estrictas para Agentes de IA

1. **NO inventar contenido ni modelos**: Utiliza siempre los campos reales definidos en `schema.js`, `store.config.js` y `services/`.
2. **NO sustituir componentes especializados por soluciones genéricas**: Si un componente tiene animaciones con GSAP o interactividad compleja, modifícalo con precisión en lugar de reemplazarlo por un `<div>` plano.
3. **NO alterar tipografías, variables globales (`--main-bg`) ni efectos visuales protegidos** sin solicitud explícita del usuario.
4. **NO añadir librerías duplicadas**: No instales librerías de animación adicionales (como `framer-motion`) cuando el proyecto ya está optimizado con `gsap`, `@gsap/react` y `lenis`.
5. **Usar la arquitectura existente**: Antes de crear un nuevo sistema o abstracción, consulta y aprovecha los servicios y adaptadores existentes.

---

## 11. Sistema de Tema (Light Theme / Dark Theme) & Regla para `design.md`

* **Conmutación Universal Reactiva**: El proyecto implementa un sistema de temas equivalente a la arquitectura de idiomas y divisas:
  * Opciones admitidas: `light`, `dark`, `system` (Auto con detección de `prefers-color-scheme`).
  * Persistencia triple: Cookie `store_theme` (duración 1 año para SSR zero-FOUC), `localStorage` y evento reactivo `theme_changed`.
  * Integración en Header desktop y menú móvil junto al selector de idioma y moneda.
* **Sustitución de Selectores Arbitrarios**:
  * Queda completamente reemplazado y prohibido el uso de selectores arbitrarios de color de fondo ("Color 'Main' de Fondo") en el panel de Ajustes.
  * Los ajustes de tienda (`admin/settings`) configuran el **Tema Predeterminado de la Web** (`light`, `dark`, `system`).
* **Obligatoriedad para `design.md` y Nuevos Componentes**:
  * Todo componente o especificación de diseño (`design.md`) debe estructurarse mediante tokens de tema (`bg-background`, `text-foreground`) y variantes de Tailwind `dark:`.
  * Prohibido el uso de colores `#050505` o `#ffffff` hardcodeados en contenedores principales de la tienda.
  * Regla completa detallada en `.agents/rules/theme-system.md`.

---

## 12. Estándares Inviolables de Rendimiento en Firestore (`FIRESTORE_STANDARDS.md`)

Todo agente o desarrollador que modifique o cree archivos que interactúen con Firestore (Client SDK o Firebase Admin SDK) debe acatar incondicionalmente las 5 leyes documentadas en `FIRESTORE_STANDARDS.md`:

1. **PROHIBIDO EL FETCH SIN LÍMITE:** Toda consulta de lectura a colecciones o `collectionGroup` DEBE llevar obligatoriamente la cláusula `limit()`. Queda terminantemente vetado hacer `getDocs` o `onSnapshot` a colecciones abiertas sin límite.
2. **DESUSCRIPCIÓN MANDATORIA:** Todo `onSnapshot` debe retornar obligatoriamente su función de limpieza en la fase de desmontaje del componente (`return () => unsubscribe()`).
3. **AISLAMIENTO DE ESTADO & DEPENDENCIAS ESTABLES:** Jamás se ejecutará una consulta directa a Firestore dentro de un `useEffect` cuyo `setState` posterior forme parte de las dependencias. Las dependencias deben ser identificadores primitivos estables (`[user?.uid]`), nunca objetos complejos (`[user]`).
4. **CACHÉ POR DEFECTO:** Los datos compartidos (como el carrito de compras) DEBEN gestionarse a través de providers singleton (`CartProvider`), y datos analíticos/estáticos con caché en memoria con TTL, jamás abriendo listeners redundantes por cada tarjeta o componente de la pantalla.
5. **AUDITORÍA DE RED PRE-COMMIT:** Antes de dar por finalizado un feature, es imperativo validar en la pestaña Red (`Network`) del navegador que el número de peticiones a Firestore sea constante ($O(1)$) y no creciente respecto al tiempo en pantalla.

---

## 13. Regla Permanente: Desacoplamiento de Elementos Complejos Manuales (`components/custom/`)

Todo elemento complejo que se añada manualmente por código a petición del usuario (por ejemplo el halo) debe vivir desacoplado del sistema de elementos del editor: en su propio directorio (por ejemplo `components/custom/`), con su propio archivo de documentación, sin registrarse en el catálogo de elementos del editor, sin reutilizar los componentes de edición ni exponerse como elemento editable, y sin que el editor pueda reproducirlo ni copiarlo. No modifiques el editor para adaptarlo a él. Si debe integrarse en una página, hazlo mediante un punto de montaje explícito y opaco que el editor trate como bloque no editable internamente.
Regla completa detallada en `.agents/rules/decoupled-custom-elements.md`.

---

## 14. Regla Permanente: Arquitectura y Contrato de Elementos Complejos de Código

Todo elemento complejo nuevo debe registrarse e integrarse en el editor como unidad no editable internamente, con visibilidad independiente para desktop, tablet y mobile.
Regla completa detallada en `.agents/rules/complex-elements-architecture.md`.

---

## 15. Regla Permanente: Estándar Visual y Sistema de Diseño Canónico

Todo componente visual nuevo debe utilizar el sistema de diseño compartido y consultar las skills relevantes.
Regla completa detallada en `.agents/rules/visual-design-system.md`.

---

## 16. Regla Permanente: Protección de Sistemas Comerciales

Los sistemas comerciales quedan fuera de las modificaciones visuales salvo autorización explícita.
Regla completa detallada en `.agents/rules/commercial-boundaries.md`.



