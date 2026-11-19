# 🤖 Chatbot Module - Fase 1 (Portable & Autocontenido)

Módulo de chatbot modular, 100% desacoplado y portable, diseñado para ser copiado y pegado directamente en la raíz de cualquier proyecto **Next.js (App Router o Pages Router)** sin interferir con sus dependencias existentes (Firebase, Stripe, Tailwind CSS, etc.).

---

## 📁 Estructura del Módulo (`/chatbot-module`)

```text
chatbot-module/
├── api/
│   └── chat-handler.js      # Motor backend de inferencia ultra-rápida (Groq / Llama 3.3)
├── components/
│   └── FloatingChatbot.jsx  # Componente React ("use client") para el widget flotante
├── config/
│   ├── auto-config.js       # Motor de ingesta y lectura de estilos y contacto
│   └── theme-config.json    # Tokens activos (colores, fuentes, bordes, contacto)
├── context/
│   ├── dom-extractor.js     # Extractor limpio del DOM visible en el navegador
│   ├── knowledge-builder.js # Consolidador de productos, FAQs y políticas
│   └── bot-knowledge.json   # Base de conocimiento unificada para el LLM
├── index.js                 # Barrel export unificado de utilidades
├── setup.js                 # Script ejecutable de inicialización e instalación
└── README.md                # Documentación técnica de arquitectura
```

---

## 🚀 Instalación en un Proyecto Anfitrión

Solo necesitas copiar la carpeta `chatbot-module` en la raíz de tu proyecto Next.js y ejecutar:

```bash
node chatbot-module/setup.js
```

### ¿Qué hace `setup.js` automáticamente?
1. **Detección inteligente de la raíz**: Encuentra el `package.json` del proyecto anfitrión sin importar desde qué subcarpeta se ejecute.
2. **Detección de Package Manager**: Identifica si el proyecto usa `pnpm`, `bun`, `yarn` o `npm` inspeccionando sus lockfiles.
3. **Instalación no invasiva**: Revisa qué dependencias faltan entre:
   - `groq-sdk` (cliente de inferencia de IA)
   - `lucide-react` (iconografía ligera del widget)
   - `clsx` (utilidad de clases CSS dinámicas)
   - `tailwind-merge` (resolución segura de clases Tailwind)
   Solo instala las que no estén presentes, preservando intactas las demás dependencias y versiones de tu `package.json`.
4. **Auto-disparo de Ingesta**: Ejecuta `auto-config.js` y `knowledge-builder.js` para dejar el sistema listo para operar.

---

## 🎨 Motor de Autoconfiguración (`config/auto-config.js`)

Analiza el proyecto anfitrión de forma jerárquica para mimetizar la interfaz del chatbot con la web anfitriona sin requerir configuración manual:

1. **Lectura de `design.md`**:
   - Detecta colores primario, secundario, acento y fondo (códigos Hexadecimales o HSL).
   - Extrae tipografías y `border-radius`.
   - Identifica el estilo visual (`modern`, `glassmorphism`, `minimal`, `neo-brutalist`).
2. **Lectura de Variables CSS (`app/globals.css`, `src/app/globals.css`, etc.)**:
   - Parsea variables de `:root` o `@theme` como `--primary`, `--secondary`, `--accent`, `--radius`, `--font-sans`.
3. **Canales de Emergencia y Derivación Humana**:
   - Prioridad 1: Variables de entorno (`NEXT_PUBLIC_CHATBOT_FALLBACK_PHONE`, `NEXT_PUBLIC_CHATBOT_FALLBACK_WHATSAPP`, `FALLBACK_PHONE`, etc.).
   - Prioridad 2: Escaneo de enlaces `tel:` o `wa.me/` en componentes de pie de página (`Footer.tsx`, `layout.tsx`, `Contact.tsx`).
   - Prioridad 3: Fallbacks predeterminados editables.
4. **Resultado**: Genera `config/theme-config.json` listo para ser consumido por el widget en la Fase 2 mediante variables CSS en línea (`--chat-primary`, etc.).

---

## 🧠 Base de Conocimiento (`context/knowledge-builder.js`)

Consolida la información del negocio en un esquema JSON compacto y optimizado (`context/bot-knowledge.json`):

- **Productos / Servicios**: Detecta `data/products.json`, archivos en `content/` o genera catálogo con soporte de precio, stock, descripción y URL.
- **FAQs**: Ingiere archivos JSON o Markdown de preguntas y respuestas.
- **Políticas Legales**: Extrae textos de Privacidad, Términos del Servicio y Devoluciones.
- **Resumen del Sitio**: Ingiere secciones clave de navegación.
- **Optimizador de Tokens**: La función `formatKnowledgeForPrompt()` condensa todo en un texto estructurado de mínimo consumo de tokens para el System Prompt del modelo Groq.

---

## 👁️ Extractor del DOM Visible (`context/dom-extractor.js`)

Utilidad de JavaScript puro pensada para ejecutarse en el navegador (`'use client'`):

- **Inviolabilidad del DOM**: Clona el contenedor principal (`<main>` o `<body>`) mediante `cloneNode(true)`, garantizando cero interferencia visual o reactiva con la aplicación anfitriona.
- **Filtrado de Ruido**: Elimina de la copia clonada scripts, estilos, SVGs, vídeos, audios, menús de navegación (`<nav>`, `<header>`, `<footer>`) y el propio widget del chat (`#chatbot-floating-root`, `[data-chatbot-ignore]`).
- **Contexto en Tiempo Real**: Devuelve un objeto con la ruta activa (`pathname`), query params, título de página, metadescripción y el `innerText` limpio de lo que el usuario está viendo en ese momento exacto.
- **Compatibilidad SSR**: Si se ejecuta accidentalmente en el servidor durante el render de Next.js, degrada de forma segura retornando `null` sin lanzar excepciones.

---

## ⚡ Motor Backend e Inferencia Ultra-Rápida (`api/chat-handler.js`)

Exportable en cualquier Route Handler de Next.js (`app/api/chat/route.js` o `pages/api/chat.js`) con una sola línea de código:

```javascript
// app/api/chat/route.js
export { POST } from '@/chatbot-module/api/chat-handler';
```

### Características Técnicas del Backend:
- **Inferencia Instantánea**: SDK oficial `groq-sdk` ejecutando `llama-3.3-70b-versatile` (>250 tokens/segundo).
- **Streaming SSE Nativo**: Devuelve un `ReadableStream` con eventos estándar `data: {"content": "..."}\n\n` y finaliza con `data: [DONE]\n\n`.
- **Contexto Híbrido**: Fusiona automáticamente la base de conocimiento global (`bot-knowledge.json`) con el texto del DOM visible en tiempo real enviado por el cliente.
- **Temperatura Calibrada**: Fijada en `0.15` para máxima precisión factual y cero alucinaciones.
- **Derivación Telefónica Obligatoria**: Ante preguntas desconocidas, quejas o casos complejos, emite el token de acción `[ACTION:SHOW_PHONE]` seguido del número y WhatsApp configurados.
- **Seguridad**: Lee la API Key estrictamente desde `process.env.CHATBOT_AI_API_KEY`. Nunca expone claves de Firebase, Stripe u otras variables de entorno.

---

## 🎨 Componente Visual Flotante (`components/FloatingChatbot.jsx`)

Componente React (`"use client"`) optimizado para Next.js App Router y Pages Router:

```javascript
// app/layout.jsx (o en cualquier página específica)
import FloatingChatbot from '@/chatbot-module/components/FloatingChatbot';

export default function RootLayout({ children }) {
  return (
    <html lang="es">
      <body>
        {children}
        <FloatingChatbot 
          allowedSections={['/tienda', '/productos/*', '/faq']} 
        />
      </body>
    </html>
  );
}
```

### Características de la Interfaz:
- **Carga Diferida y Cero Errores de Hidratación**: Se provee `LazyFloatingChatbot.jsx` con `next/dynamic({ ssr: false })` y guardas internas de montaje en el cliente (`mounted`). Cero impacto en métricas Core Web Vitals (LCP/FCP).
- **No Interferencia Garantizada (Firebase / Stripe / Móvil)**: El contenedor raíz tiene `pointer-events-none` y `z-40`, asegurando que no capture eventos de ratón en zonas vacías ni tape modales de autenticación de Firebase, pasarelas de pago de Stripe o menús móviles.
- **Adaptación Automática a `design.md`**: Inyecta tokens de color, bordes y fuentes del host para no parecer un widget externo genérico.
- **FAQs Interactivas a 0ms**: Chips clicables que disparan consultas instantáneas sobre envíos, devoluciones y stock sin esperar llamadas de red.
- **Streaming en Vivo a 60 FPS**: Consume SSE con `requestAnimationFrame` y pinta las respuestas fluidamente sin bloquear el render de React.
- **Tarjeta de Derivación Telefónica**: Ante consultas complejas o desconocidas (`[ACTION:SHOW_PHONE]`), renderiza una tarjeta destacada con botones directos para llamar (`tel:`) o escribir por WhatsApp (`wa.me`).
- **Control de Rutas (`allowedSections`)**: Permite activar el chatbot únicamente en rutas seleccionadas o secciones de tienda mediante patrones con comodín.

---

## 🧪 Comandos Rápidos de Verificación

```bash
# Ejecutar setup completo
node chatbot-module/setup.js

# Regenerar solo tokens de diseño y contacto
node chatbot-module/config/auto-config.js

# Regenerar solo base de conocimiento
node chatbot-module/context/knowledge-builder.js
```
