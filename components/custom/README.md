# Directorio de Elementos Personalizados (`components/custom/`)

Este directorio contiene todos los componentes visuales, interactivos y de animación complejos añadidos manualmente mediante código a petición del usuario.

> **REGLA FUNDAMENTAL:**  
> **Todo elemento complejo que se añada manualmente por código a petición del usuario (por ejemplo el halo) debe vivir desacoplado del sistema de elementos del editor: en su propio directorio (por ejemplo `components/custom/`), con su propio archivo de documentación, sin registrarse en el catálogo de elementos del editor, sin reutilizar los componentes de edición ni exponerse como elemento editable, y sin que el editor pueda reproducirlo ni copiarlo. No modifiques el editor para adaptarlo a él. Si debe integrarse en una página, hazlo mediante un punto de montaje explícito y opaco que el editor trate como bloque no editable internamente.**

---

## 1. Normas Inviolables de Desacoplamiento

1. **Aislamiento de Código:**
   - Cada componente debe ser 100% autocontenido.
   - **PROHIBIDO IMPORTAR DEL EDITOR:** No se permite importar desde `components/admin/`, `components/builder/` ni `lib/builder/`.
   - **PROHIBIDO REGISTRAR EN EL CATÁLOGO:** `components/admin/ElementLibrary.jsx`, `components/admin/SectionLibrary.jsx` y `lib/builder/schema.js` no deben importar nada de este directorio.
2. **Sin Inspector Ni Deformación Interna:**
   - El editor no debe modificarse para añadir controles ni pestañas especiales para estos componentes.
   - El editor no puede clonar, descomponer ni reproducir los elementos internos del componente.
3. **Punto de Montaje Opaco (Opaque Slot):**
   - Si un elemento debe mostrarse dentro de una página editable, el editor solo tiene acceso al contenedor externo para:
     - Posicionarlo (coordenadas X/Y o bloque).
     - Mostrarlo u ocultarlo (`hidden` / responsive).
   - El editor **no inspecciona ni edita el interior**, que funciona como una caja negra inerte.
4. **Documentación Obligatoria:**
   - Cada elemento debe crearse en su propio subdirectorio (`components/custom/<nombre>/`) o archivo autocontenido acompañado de un `README.md` o documentación clara con sus props y dependencias.

---

## 2. Cómo Añadir un Nuevo Elemento Complejo

1. **Duplica la plantilla:** Copia `components/custom/TEMPLATE.jsx` a `components/custom/<tu-elemento>/index.jsx`.
2. **Crea su documentación:** Crea `components/custom/<tu-elemento>/README.md` detallando props, dependencias (p. ej. Three.js, GSAP) y requerimientos de renderizado.
3. **Verifica el desacoplamiento:** Asegúrate de que no existan imports hacia el editor ni desde el editor hacia tu componente. Ejecuta:
   ```bash
   npx vitest run src/__tests__/decoupled-custom-elements.test.ts
   ```
4. **Integración opaca (si aplica):** Si debe aparecer en una página pública, móntalo en la página pública directamente o mediante el punto de montaje opaco aprobado.
