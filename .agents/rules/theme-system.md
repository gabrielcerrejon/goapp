# Regla del Proyecto: Sistema de Tema (Light Theme / Dark Theme) & Directrices para `design.md`

## 1. Principio Fundamental
El proyecto cuenta con un sistema reactivo y persistente de conmutación de tema (**Light**, **Dark**, **Sistema**), homólogo en arquitectura al sistema de internacionalización (`locale`) y multimoneda (`currency`).

Queda **terminantemente prohibido** utilizar selectores arbitrarios de color de fondo (como el antiguo "Color Main de Fondo" hex picker) que rompan la coherencia del diseño editorial. En su lugar, el aspecto visual se rige estrictamente por la clase `.dark` en el elemento raíz `<html>` y variables semánticas de Tailwind / CSS.

Cualquier especificación de diseño futura (incluyendo archivos `design.md`, nuevos componentes o rediseños de secciones) **DEBE** adherirse obligatoriamente a este sistema de temas.

---

## 2. Arquitectura Técnica del Sistema de Tema

1. **Tokens Semánticos Globales (`app/globals.css`)**:
   - Variables CSS raíz (`:root`) para el modo claro:
     - `--background: 0 0% 100%`
     - `--foreground: 240 10% 3.9%`
     - `--card: 0 0% 100%`
     - `--border: 240 5.9% 90%`
     - `--main-bg: #ffffff`
     - `--main-fg: #09090b`
   - Tokens para el modo oscuro (`.dark`):
     - `--background: 240 10% 3.9%`
     - `--foreground: 0 0% 98%`
     - `--card: 240 10% 4.9%`
     - `--border: 240 3.7% 15.9%`
     - `--main-bg: #09090b`
     - `--main-fg: #f4f4f5`
   - Clases de superficies de lujo y Liquid Glass:
     - `.surface-liquid-glass` y `.surface-translucent` cuentan con variantes adaptativas para `.dark`.
   - Transiciones suaves aplicadas a `body` (`transition: background-color 0.3s ease, color 0.3s ease`).

2. **Contexto & Hook (`contexts/ThemeContext.jsx` y `hooks/useTheme.js`)**:
   - Valores admitidos: `'light'`, `'dark'`, `'system'`.
   - `resolvedTheme`: Resuelve automáticamente `'system'` a `'light'` o `'dark'` según `window.matchMedia('(prefers-color-scheme: dark)')` con escucha en tiempo real.
   - Sincronización simultánea en:
     - Cookie `store_theme` (duración 1 año, `SameSite=Lax`, `path=/`) para renderizado del servidor (SSR) sin FOUC.
     - `localStorage.getItem('store_theme')`.
     - Evento global de ventana `theme_changed` para sincronización multi-pestaña y multi-componente.
     - Sincronización en perfil de usuario si está autenticado (`services/users.js`).

3. **Prevención de FOUC (Flash of Unstyled Content) (`app/[locale]/layout.js`)**:
   - El layout raíz extrae la cookie `store_theme` durante el SSR e inserta un script síncrono inline de bloqueo antes del renderizado del body para aplicar la clase `.dark` inmediatamente a `document.documentElement` según la preferencia guardada o el sistema.

4. **Configuración de Tienda en Admin (`app/[locale]/admin/settings/page.jsx`)**:
   - La opción de "Tema Predeterminado de la Web" sustituye al selector hex de color de fondo. Permite al administrador definir el tema predeterminado (`light`, `dark`, `system`) para visitantes nuevos que no tengan cookie persistida.
   - Persistido a través de `services/settings.js` en `storeConfig.defaultTheme`.

---

## 3. Reglas de Implementación en Componentes & `design.md`

Toda nueva sección, pantalla o especificación en `design.md` debe seguir estas directrices:

1. **Uso de Clases Semánticas o Variantes `dark:` de Tailwind**:
   - **Fondos de contenedor**: Usar `bg-background` o `bg-white dark:bg-neutral-900` / `bg-neutral-50 dark:bg-neutral-950`.
   - **Textos**: Usar `text-foreground` o contrastes escalonados `text-neutral-900 dark:text-neutral-100` (titulares), `text-neutral-600 dark:text-neutral-400` (cuerpo), `text-neutral-400 dark:text-neutral-500` (metadatos/subtítulos).
   - **Bordes & Separadores**: Usar `border-border` o `border-neutral-200/70 dark:border-neutral-800`.
   - **Tarjetas & Paneles**: Usar `bg-white dark:bg-neutral-900` con `border dark:border-neutral-800`.
   - **Botones Primarios**: Usar `bg-neutral-900 text-white dark:bg-white dark:text-neutral-900 hover:bg-neutral-800 dark:hover:bg-neutral-100`.
   - **Superficies translúcidas**: Usar `surface-liquid-glass` o `bg-white/90 dark:bg-neutral-900/90 backdrop-blur-md`.

2. **Prohibido Hardcodear Colores de Fondo en Storefront**:
   - Nunca aplicar estilos en línea `style={{ backgroundColor: '#050505' }}` ni clases fijas como `bg-black` a contenedores principales de la tienda sin contemplar su variante de modo claro.

3. **Selectores de Interfaz**:
   - En cabeceras o menús, el selector de tema debe ubicarse junto a los selectores de idioma (`locale`) y moneda (`currency`), ofreciendo opciones claras (`Claro`, `Oscuro`, `Sistema` / Auto) o pulsador toggle reactivo.
