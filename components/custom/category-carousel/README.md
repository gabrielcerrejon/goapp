# Elemento Complejo: Carrusel de Categorías 1:1 (`category_marquee`)

Componente interactivo complejo desacoplado creado a petición del usuario para la sección de Categorías de la cabecera / catálogo de PURO RESET.

---

## 1. Propósito y Requisitos Funcionales

- **Proporción 1:1:** Cada tarjeta de categoría posee una relación de aspecto cuadrada exacta (`aspect-square`).
- **Capacidad de Frame:** En cualquier ancho de pantalla (desktop, tablet, mobile o simuladores de viewport del editor), entran **exactamente 2 imágenes de categoría 1:1** (`width: 50%`).
- **Auto-deslizamiento Continuo (Marquee):** Se desplaza suavemente de **izquierda a derecha** a 60 FPS utilizando `requestAnimationFrame` y control subpixelar.
- **Tratamiento Visual Editorial:** Las imágenes aparecen ligeramente oscurecidas (`bg-black/40` con atenuación en hover) para garantizar máxima legibilidad y sofisticación.
- **Titulares Centrados:** El nombre de la categoría aparece centrado sobre la imagen en tipografía editorial de alto impacto (`font-heading font-black tracking-widest`).
- **Navegabilidad Total:** Pulsar sobre cualquier categoría redirige inmediatamente a la misma (`/categories/${slug}`). Cuenta con detección de arrastre para evitar clics accidentales durante el swipe táctil o con ratón.

---

## 2. Integración en el Editor como Elemento Interactivo Complejo

- Clasificado como **Tipo B (Elemento Complejo de Código)** bajo `.agents/rules/complex-elements-architecture.md`.
- El editor lo trata como una unidad opaca no editable internamente:
  - No expone tipografías, colores, textos ni selectores internos al Inspector.
  - El Inspector muestra exclusivamente su tarjeta informativa de componente programado y el conmutador de **Activar / Desactivar** en la tienda, exactamente como ocurre con el Carrusel de Marcas (`brand_marquee`).

---

## 3. Desacoplamiento de Código

- Ubicado de forma independiente en `components/custom/category-carousel/`.
- No importa módulos internos del editor (`components/admin/`, `components/builder/`, `lib/builder/`).
- Verificado y protegido por `src/__tests__/decoupled-custom-elements.test.ts`.
