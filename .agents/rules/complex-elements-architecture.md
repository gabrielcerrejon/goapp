# Regla Permanente: Arquitectura de Elementos Complejos de Código

## 1. Clasificación Arquitectónica de Elementos

Todo elemento visual o interactivo en la plataforma pertenece estrictamente a una de estas tres categorías:

1. **TIPO A — Elementos Nativos Editables:**
   - Construidos mediante el editor visual existente (`heading`, `paragraph`, `button`, `image`, `video`, `icon`, `divider`, `spacer`, `badge`, `quote`, `statistic`, `accordion`, `product_grid`, `category_grid`).
   - Conservan el 100% de capacidades del builder: edición en Inspector, selección, posicionamiento Canva (`FreeTransformWrapper`), Dual Viewport (`desktop`, `tablet`, `mobile`), capas (`LayersTree`), Undo/Redo, persistencia y publicación.

2. **TIPO B — Elementos Complejos de Código:**
   - Componentes cuyo funcionamiento, shaders WebGL, Three.js, canvas, física de partículas, animaciones GSAP orquestadas, vídeos interactivos o lógica React interna no pueden representarse fielmente mediante primitivas nativas del editor.
   - Ejemplos: Fondos interactivos con shaders, carruseles continuos de firmas de culto (`brand_marquee`), carrusel continuo 1:1 de categorías (`category_marquee`), escaparates dinámicos con filtros (`brands`), órbitas reactivas (`experience-orbit`), halos 3D.
   - Se implementan mediante código limpio, desacoplado y modular.
   - **NO se reconstruyen artificialmente** con decenas de elementos nativos.
   - **NO exponen sus parámetros internos** al Inspector ni permiten modificar su lógica desde el editor.
   - Se integran en el editor y storefront a través del Contrato de Elemento Complejo y el Adaptador Opaco.

3. **TIPO C — Interfaz Estructural:**
   - Elementos globales de navegación y marco (Header, Footer estático, indicadores de administración, modales del sistema).
   - Permanecen en su arquitectura actual; no se insertan en el árbol de páginas del builder, pero adoptan el estándar visual canónico.

---

## 2. Regla de Clasificación e Integración Automática Obligatoria

> **MANDATO INTRÍNSECO DEL PROYECTO:**  
> **Cada vez que se añada un elemento personalizado o interactivo a la web (sea en Portada, Catálogo/Categorías, Marcas, etc.), debe aparecer de forma automática en el editor (`/admin/homepage`) dentro de su sección específica, previsualizándose como BLOQUE COMPLEJO INEDITABLE, con control exclusivo para activar/desactivar y definir visibilidad independiente por tipo de dispositivo (Escritorio, Tablet y Móvil).**

Pasos obligatorios de integración:
1. **Comprobar primero** si puede construirse fielmente mediante los elementos nativos existentes.
2. Si requiere lógica personalizada, interactividad avanzada, proporciones fijas o física: **clasificarlo como ELEMENTO COMPLEJO DE CÓDIGO (Tipo B)**.
3. **Aparecer en el Canvas del Editor (`/admin/homepage`):**
   - Debe aparecer visible en la previsualización del canvas en el lugar exacto donde se añade (ej. en la pestaña de la sección correspondiente como `activePageMode === "catalog"` para Categorías/Catálogo).
   - Envoltorio de selección con borde identificativo (`ring-emerald-500`) y badge flotante: `[⚡ BLOQUE COMPLEJO: <NOMBRE>] [INEDITABLE]`.
   - Se puede seleccionar haciendo clic directo sobre él en el canvas.
   - Si está desactivado o si está oculto en el dispositivo activo (PC, Tablet o Móvil), se previsualiza atenuado (`opacity-45 grayscale`) con aviso visual de estado `(OCULTO EN <DISPOSITIVO>)` o `(DESACTIVADO EN TIENDA)`, permitiendo seleccionarlo siempre.
4. **Inspector Reducido y Visibilidad por Dispositivo:**
   - Al seleccionarlo en el canvas o lista, el Inspector muestra ÚNICAMENTE:
     * Nombre y badge de Bloque Complejo Ineditable.
     * Conmutador maestro (Activar / Desactivar en la tienda).
     * Conmutadores de visibilidad independiente: `[PC / Escritorio]`, `[Tablet]`, `[Móvil]`.
     * Aviso de protección arquitectónica.
     * **Queda estrictamente prohibido** exponer campos de edición interna (textos, fuentes, colores, dimensiones o código interno).
5. **Representación en Modo Fácil (`SimpleEditorView.jsx`) y Modo Pro (`HomepageEditor.jsx`):**
   - Aparece en el listado de módulos de su sección específica con icono distintivo, etiqueta `[COMPLEJO]` y selector de visibilidad por dispositivo.

---

## 3. Contrato de Elemento Complejo

Todo elemento complejo cumple el siguiente contrato canónico:
- `id`: Identificador único de instancia (ej. `el_comp_...`, `sec_...`, o `category_marquee`).
- `complexType`: Clave registrada en el registro controlado (`lib/complex/registry.js`).
- `name` / `title`: Nombre legible para el usuario en capas e Inspector.
- `category`: `"complex"` o `"section"`.
- `component`: Referencia segura en el registro (sin imports dinámicos de cadenas de BD ni ejecución de código arbitrario).
- `visibility`: Visibilidad canónica independiente `{ desktop: boolean, tablet: boolean, mobile: boolean, active: boolean }`.
- `viewports`: Aislamiento de visibilidad por dispositivo compatible con `viewport.js`.
- `metadata`: Objeto inerte con parámetros fijos de configuración definidos en código.

---

## 4. Integración con `components/custom/` y Reglas de Desacoplamiento

El sistema respeta rigurosamente `.agents/rules/decoupled-custom-elements.md` y el test `decoupled-custom-elements.test.ts`:
- Los componentes dentro de `components/custom/` **jamás importan del editor**.
- Los catálogos del editor (`ElementLibrary.jsx`, `SectionLibrary.jsx`, `schema.js`) **jamás importan de `components/custom/`**.
- La conexión se realiza exclusivamente mediante el adaptador opaco `components/builder/ComplexElementAdapter.jsx` o su sección controlada y el registro canónico `lib/complex/registry.js`.
