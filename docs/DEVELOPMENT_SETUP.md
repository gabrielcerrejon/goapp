# Guía de Configuración y Puesta en Marcha (Clean Setup)

Esta guía documenta los pasos necesarios para descargar y poner en marcha el proyecto **Vaxur (Atelier Concept Store)** en cualquier ordenador limpio o instalación independiente de Google Antigravity, garantizando total portabilidad sin depender de configuraciones globales de una máquina específica.

---

## 1. Requisitos del Sistema

Antes de comenzar, asegúrate de contar con el siguiente software instalado en tu equipo:

* **Node.js**: Versión `>= 18.17.0` (recomendado **Node.js 20 LTS**).
  * Verificar en terminal: `node -v`
* **NPM**: Versión `>= 9.x` o `>= 10.x` (incluido con Node.js).
  * Verificar en terminal: `npm -v`
* **Git**: (Opcional, si se clona desde repositorio de control de versiones).
* **Navegador Web**: Chrome, Edge, Safari o Firefox actualizado.
* **Google Antigravity**: Cualquier versión compatible con workspaces de la carpeta `.agents/`.

---

## 2. Descarga del Proyecto

Puedes transferir el proyecto descargándolo como archivo ZIP (por ejemplo, desde Google Drive) o mediante Git:

```bash
# Si usas Git:
git clone <URL_DEL_REPOSITORIO> vaxur-ecommerce
cd vaxur-ecommerce

# Si lo descargas como ZIP:
# Descomprime la carpeta y accede al directorio raíz en tu terminal.
```

---

## 3. Instalación de Dependencias

Todas las dependencias de producción y desarrollo están declaradas en `package.json` y fijadas de forma exacta en `package-lock.json`. No se requiere ningún paquete global.

Ejecuta en la raíz del proyecto:

```bash
npm install
```
*(O de manera limpia y determinista con: `npm ci`)*

---

## 4. Configuración de Variables de Entorno

El proyecto incluye un archivo de plantilla documentado: [`.env.example`](../.env.example).

Copia el archivo de ejemplo para generar tu configuración local:

```bash
# En Windows (PowerShell):
Copy-Item .env.example .env.local

# En Linux / macOS / Bash:
cp .env.example .env.local
```

### Modos de Funcionamiento:

1. **Modo Desarrollo / Simulado (Inmediato - Sin Claves)**:
   * Si dejas las variables de `.env.local` vacías o no configuras claves en la nube, el sistema **arranca de forma autónoma**.
   * La base de datos opera con el adaptador local `lib/dev/adapter.js` (persistido en el `localStorage` del navegador), con usuarios de prueba, catálogo completo de productos, simulación de pasarela de pago y generación local de etiquetas de envío.
2. **Modo Producción (Conectado a la Nube)**:
   * Para conectar una tienda real, introduce en `.env.local`:
     * **Pilar 1 (Firebase)**: `NEXT_PUBLIC_FIREBASE_*` y `FIREBASE_SERVICE_ACCOUNT_KEYS`.
     * **Pilar 2 (Stripe)**: `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`, `STRIPE_SECRET_KEY` y `STRIPE_WEBHOOK_SECRET`.
     * **Pilar 3 (Logística)**: `SENDCLOUD_*` o `INPOST_*`.
   * El sistema conmuta automáticamente de forma transparente a Firestore y APIs reales.

> ⚠️ **IMPORTANTE DE SEGURIDAD**: Nunca añadas credenciales ni claves privadas a archivos commiteados en Git. Mantén `.env.local` siempre en tu `.gitignore`.

---

## 5. Ejecución Local

Para levantar el servidor de desarrollo de Next.js:

```bash
npm run dev
```

El servidor estará disponible en:
👉 **`http://localhost:3000`** (o `http://localhost:3000/es-ES`)

### Comandos Adicionales:
* `npm run build`: Compila la aplicación para producción.
* `npm run start`: Inicia el servidor optimizado tras compilar.
* `npm run lint`: Ejecuta el análisis estático de código.

---

## 6. Apertura y Trabajo con Antigravity

Para trabajar en este proyecto con el asistente de IA Google Antigravity:

1. Abre Antigravity en tu ordenador.
2. Selecciona **Open Folder / Abrir Espacio de Trabajo** y apunta a la carpeta raíz de este repositorio (`ecommercep`).
3. Antigravity detectará automáticamente la carpeta de configuración del workspace:
   * **`.agents/rules/project-context.md`**: Reglas permanentes del proyecto, arquitectura desacoplada, restricciones de diseño de lujo y directrices para no romper la estética ni los componentes especializados.
   * **`.agents/skills/`**: Habilidades de diseño visual, GSAP ScrollTrigger, ingeniería de animación y motion.
   * **`.agents/mcp_config.json`**: Servidor MCP de Playwright listo para pruebas visuales en navegador mediante `npx`.

---

## 7. Matriz de Capacidades: Proyecto vs Global

### Capacidades Incluidas DENTRO del Proyecto (Portables):
| Capacidad | Ubicación | Descripción |
| :--- | :--- | :--- |
| **Reglas de Proyecto** | `.agents/rules/project-context.md` | Convenciones de arquitectura, seguridad, diseño y restricciones para el agente. |
| **Skills de Diseño & Motion** | `.agents/skills/` | `high-end-visual-design`, `gsap-scrolltrigger`, `emil-design-eng`, `animate`, `review-animations`, `improve-animations`, `frontend-design`, `apple-design`. |
| **Herramientas MCP** | `.agents/mcp_config.json` | Servidor de Playwright para automatización y testing visual mediante comando portable `npx`. |
| **Persistencia & Mock Local** | `lib/dev/` | Capacidad de probar el catálogo, compras, checkout y panel de administración sin servidores externos. |
| **Módulo de Logística** | `services/shipping.js` | Soporte para taquillas InPost, domicilios (Correos Express/Sendcloud) e impresión de etiquetas. |

### Capacidades que Siguen Siendo Globales (Dependen de la Máquina):
| Capacidad | Origen | Motivo por el que no está en el proyecto |
| :--- | :--- | :--- |
| **Instalación de Node.js / NPM** | Sistema Operativo | Depende de los binarios y arquitectura del procesador (x64 / ARM) del equipo receptor. |
| **Credenciales y Secretos de Cloud** | `.env.local` de cada usuario | Las API keys privadas nunca deben almacenarse dentro del código fuente compartido. |
| **Servidores MCP Privados** | `~/.gemini/config/mcp_config.json` | Servidores locales específicos del usuario (como túneles locales tipo `omniroute`). |
| **Plugins Globales de Antigravity** | `~/.gemini/config/plugins/` | Herramientas como `android-cli-plugin` o `gemini-api` que corresponden a la instalación global del desarrollador. |
