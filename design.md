# Sistema de Diseño Canónico: PURO RESET (Streetwear & Performance Gear · BY NOXA)

Este documento define la identidad visual, tokens de diseño y especificaciones estéticas para cada sección de **PURO RESET**, extraídos y sincronizados directamente del proyecto oficial de Google Stitch (`projects/13129275637329178532` y `projects/15941033818452503690`) y del archivo maestro `puroreset-main`.

---

## 1. Identidad de Marca y Filosofía Visual
* **Nombre:** PURO RESET
* **Eslogan y Manifiesto:** *"WE SELL GANGAS."* · *"NO ES LUJO. ES ASTUCIA."* · *"CURATED STREETWEAR · BY NOXA"*
* **Concepto:** E-commerce de moda urbana, drop platform y streetwear de archivo de alta gama (estilo Grailed, Kith, JD Sports, Snipes). Ropa y zapatillas de máxima calidad (Nike, Adidas, Puma, New Balance, Stüssy, Noxa) a precios accesibles de oportunidad/outlet.
* **Estilo Visual:** Urbano de alta tensión (*High-Octane Streetwear*), fusionando la agresividad cinética del motorsport con el minimalismo de galería blanca (*White-Cube Gallery*). Alternancia entre fondos oscuros inmersivos (*Midnight Navy* `#0A1128` / `#0A0E17`) y tarjetas de producto limpias y de alta legibilidad.

---

## 2. Tokens de Color (Color Palette & Chromatic Energy Matrix)

### Fondos y Superficies (Canvas & Surfaces)
* **Canvas Light (Tienda y Fichas de producto):** `#FFFFFF` (Blanco puro)
* **Canvas Light Subtle (Fondos alternos y bandejas):** `#F4F5F7` / `#F8F9FA` (Gris neutro de estudio)
* **Canvas Dark / Hero / Footer (Midnight Ink):** `#0A1128` (Azul marino profundo casi negro) y `#0A0E17` / `#0B111A`
* **Surface Dark (Tarjetas oscuras y Admin):** `#121826`
* **Surface Pitch:** `#000000` (Negro absoluto para acentos y terminales)
* **Surface Hover:** `#1A2234`
* **Surface Border (Línea técnica 1px):** `#23273A` (Dark) y `#E5E7EB` (Light)

### Textos y Contraste (Typography Colors)
* **Text Main (Fondos claros):** `#0A1128` (Azul marino boutique de alto contraste)
* **Text Main (Fondos oscuros):** `#FFFFFF` / `#FDFDFD` (Blanco nítido)
* **Text Muted / Subtítulos:** `#6B7280` (Gris asfalto) y `#A0AABF` (Gris técnico)

### Acentos de Energía Cinética (The Flame & Speed Matrix)
* **Street Orange (Kinetic Core / Primario):** `#FF5E00` (Naranja enérgico de seguridad y alertas de drop)
* **Speed Yellow / Marigold (Secundario):** `#FFC000` / `#FFC107` / `#FBBA42` (Amarillo oro de velocidad)
* **Flame Vermilion:** `#DE5C23` / `#DE5D35` (Tono de fuego del vector oficial)
* **Neon Cyan (Tech telemetry):** `#00F0FF`
* **Strike Red (Stock crítico / Outlet):** `#E32B2B`
* **Primary Gradient (Firma de Marca):**
  `linear-gradient(135deg, #FF5E00 0%, #FFC000 100%)`

---

## 3. Tipografía y Jerarquía (Google Fonts)

* **Display & Headline Font (`Space Grotesk` & `Exo 2`):**
  * Pesos: Bold (700), ExtraBold Italic (800i), Black Italic (900i)
  * Uso: H1, H2, banners de drop ("WE SELL GANGAS", "NO ES LUJO. ES ASTUCIA."), titulares de producto. Skew sutil o itálica agresiva para proyectar velocidad.
* **Subtítulos, Telemetría & Badges (`Chivo`):**
  * Pesos: Bold (700), ExtraBold (800)
  * Uso: Etiquetas de categoría, stock badges (`-50%`), contadores de flash drop, etiquetas técnicas con tracking ancho en mayúsculas (`tracking-wider`).
* **Cuerpo de Texto, UI y Microtipografía (`Google Sans` & `Inter`):**
  * Pesos: Regular (400), Medium (500), SemiBold (600), Bold (700)
  * Uso: Navegación, descripciones de material, precios, selectores de talla, formularios y checkout.

---

## 4. Especificaciones de Diseño Sección por Sección

### 4.1 Header Principal (Storefront Header)
* **Estética:** Fondo vidriado `backdrop-blur-md` blanco/oscuro con transición sutil hacia el contenido inferior.
* **Logotipo:** Componente vectorial oficial `<PuroResetLogo size="md" />` en la izquierda con enlace a `/`.
* **Navegación:** Enlaces en mayúsculas/minúsculas sutiles (`Inicio`, `Categorías`, `Marcas`, `Sobre Nosotros`) con microinteracción táctil en hover.
* **Selectores:** Dropdowns discretos para Idioma (Castellano 🇪🇸, English 🇬🇧, Français 🇫🇷) y Moneda (€ EUR, $ USD).
* **Botón de Carrito:** Con badge dinámico e indicador numérico en color `#FF5E00` con animación táctil de pulso al añadir prendas.
* **Modo Oscuro / Claro:** Alternancia rápida sol/luna sin romper la paleta corporativa.
* **Móvil:** Menú responsive con cabecera de marca y firma `PURO RESET // BY NOXA`.

### 4.2 Hero Section (Drop Arena)
* **Contenedor:** Canvas inmersivo oscuro `#0A111C` / `#0A1128` con difuminado perimetral.
* **Ticker de Estado:** Píldora de estado con indicador luminoso verde pulsante: `DROP EN VIVO // PURO RESET · BY NOXA`.
* **Titular Principal:** Fuente display enérgica (`Space Grotesk` / `Exo 2`) en mayúsculas itálicas de gran escala.
* **Subtítulo:** Color de acento `#FF5E00` destacando el lema de astucia urbana.
* **Botones de Acción (CTAs):**
  * CTA Primario: Botón en degradado llama `linear-gradient(135deg, #FF5E00 0%, #FFC000 100%)` o fondo blanco de alto contraste con texto negro.
  * CTA Secundario: Botón oscuro con borde técnico `#23273A` hacia el Manifiesto / Sobre Nosotros.

### 4.3 Tarjetas de Producto (Product Cards)
* **Contenedor:** Superficie `#FFFFFF` (o `#121826` en tema oscuro) con bordes precisos de 1px en `#E5E7EB` / `#23273A`.
* **Caja de Imagen:** Fondo gris de estudio `#F4F5F7` donde el calzado o prenda flota centrado.
* **Badge de Descuento:** Esquina superior izquierda con fondo en degradado de fuego (`#FF5E00` a `#FFC000`), texto negro ultra-negrita (ej. `-40%`).
* **Etiqueta de Marca / Categoría:** En tipografía `Inter` semibold en mayúsculas con espaciado amplio.
* **Nombre de Producto:** En negrita con hover a color naranja `#FF5E00`.
* **Precio:** Destacado con precio tachado comparativo en `#6B7280`.
* **Botón Quick Add:** Interacción instantánea que añade la prenda o redirige a la selección de variantes.

### 4.4 Ficha de Detalle de Producto (Product Detail Page)
* **Galería:** Carrusel multicámara con soporte de deslizamiento táctil (swipe), flechas flotantes y miniaturas sincronizadas.
* **Panel de Selección:**
  * Selectores de talla modulares en cuadrícula.
  * Talla seleccionada: Relleno sólido `#FF5E00` o `#0A1128` con texto contrastado.
  * Agotados: Opacidad al 40% con línea diagonal o tachado sutil.
* **Botón de Compra:** Botón prominente en degradado llama o azul marino noche con texto en blanco/negro y hover luminoso.
* **Garantía y Confianza:** Sellos de autenticidad, envío express y política de devoluciones.

### 4.5 Desplegable de Cesta (Cart Drawer)
* **Diseño:** Slide-over lateral desde la derecha sobre fondo oscurecido difuminado.
* **Barra de Envío Gratis:** Barra de progreso dinámica rellenada con el degradado `#FF5E00` -> `#FFC000` conforme el subtotal se acerca al umbral gratuito.
* **Botón de Checkout:** Botón principal con degradado oficial de alta visibilidad para maximizar la conversión.

### 4.6 Header y Proceso de Checkout (Checkout Header)
* **Estilo:** Cabecera limpia y enfocada en la seguridad, con el logo oficial `<PuroResetLogo />` a la izquierda y el enlace "Volver al carrito" a la derecha.
* **Sellos de Seguridad:** Encriptación TLS de 256 bits y pasarela oficial de Stripe.

### 4.7 Pantallas de Autenticación (Login, Registro, Recuperación)
* **Estructura:** Tarjeta central sobria y moderna con el logo grande de Puro Reset centrado arriba, campos de formulario con borde `#23273A` / `#E5E7EB` y botón de envío en `#0A1128` con hover a `#FF5E00`.

### 4.8 Directorio de Marcas (Brands Showcase & Marquee)
* **Carrusel Marquee:** Ticker continuo en la home con los logos vectoriales auténticos en monocromo (Nike, Adidas, Puma, Converse, Noxa, New Balance, Under Armour, Asics, Champion, etc.).
* **Página de Marcas (`/marcas`):** Grid editorial con tarjetas dedicadas para cada firma deportiva y de streetwear con paleta cromática personalizada, historia, origen y etiquetas.

### 4.9 Manifiesto & Sobre Nosotros (About Page)
* **Fondo:** Dark Canvas `#0B111A` con efecto Halo reactivo.
* **Titulares:** *"NO ES LUJO. ES ASTUCIA."*
* **Bento Grid:** Módulos de historia, autenticación de prendas y filosofía de drop.

### 4.10 Panel de Administración (Back-Office Admin)
* **Estética:** Dark luxury theme (`#0B111A` / `#121826` con bordes `#1F2937`).
* **Sidebar:** `<PuroResetLogo theme="light" />` en la parte superior, enlaces con iconos monocromáticos y perfil activo del administrador.
* **Insignia:** `PURO RESET · BY NOXA` con pill de versión verificada.

### 4.11 Footer de la Tienda
* **Fondo:** `#0A1128` Midnight Navy con borde superior `#1F2937`.
* **Banner Superior:** Ticker continuo `PURO RESET // VERIFICADO · BY NOXA` — `WE SELL GANGAS. NO ES LUJO. ES ASTUCIA.`
* **Contenido:** Columna con el logotipo oficial vectorial y bio de la marca, columnas de navegación rápida (Catálogo, Marcas, Sobre Nosotros, Contacto, Políticas).
* **Legal:** Identificación fiscal completa (CIF/NIF, domicilio), aviso legal, cookies y copyright.
