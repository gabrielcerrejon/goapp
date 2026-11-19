# Regla Permanente: Desacoplamiento de Elementos Complejos Manuales

> **REGLA INVIOLABLE DEL PROYECTO:**  
> Todo elemento complejo que se añada manualmente por código a petición del usuario (por ejemplo el halo) debe vivir desacoplado del sistema de elementos del editor: en su propio directorio (por ejemplo `components/custom/`), con su propio archivo de documentación, sin registrarse en el catálogo de elementos del editor, sin reutilizar los componentes de edición ni exponerse como elemento editable, y sin que el editor pueda reproducirlo ni copiarlo. No modifiques el editor para adaptarlo a él. Si debe integrarse en una página, hazlo mediante un punto de montaje explícito y opaco que el editor trate como bloque no editable internamente.

---

## 1. Principios Fundamentales

1. **Aislamiento Absoluto de Código:**
   - Todo componente complejo creado artesanalmente por petición del usuario debe residir exclusivamente en `components/custom/<nombre-del-elemento>/` o como archivo autocontenido en `components/custom/`.
   - **Prohibido importar del editor:** Ningún archivo en `components/custom/` puede importar de `components/admin/`, `components/builder/` ni `lib/builder/`.
   - **Prohibido registrar en el catálogo:** `components/admin/ElementLibrary.jsx`, `components/admin/SectionLibrary.jsx` y `lib/builder/schema.js` tienen terminantemente prohibido importar de `components/custom/`.

2. **Inmutabilidad del Editor frente a Elementos Especiales:**
   - No se deben alterar los inspectores (`Inspector.jsx`), las barras de herramientas ni los esquemas de datos del editor para dar soporte a las particularidades de un elemento complejo manual.
   - El editor no puede clonar, duplicar ni reproducir las entrañas del elemento.

3. **Punto de Montaje Opaco (Opaque Slot):**
   - Si un elemento personalizado debe visualizarse dentro de una página gobernada por el editor (como la portada o about), se integrará únicamente mediante un **Punto de Montaje Opaco** (`opaque_slot` / `CustomElementSlot`).
   - El editor únicamente tiene potestad sobre el contenedor exterior:
     - Posicionarlo (orden o coordenadas X/Y de contenedor).
     - Mostrarlo u ocultarlo (`visibility.active` / responsive).
   - El editor **trata el interior como una caja negra inerte**: no inspecciona sus props internas, no añade controladores inline de texto, no permite arrastrar elementos dentro de él ni altera su marcado DOM.

4. **Documentación Obligatoria:**
   - Cada elemento complejo en `components/custom/` debe incluir su archivo de documentación (`README.md` o `<Elemento>.md`) detallando:
     - Propósito y origen de la petición.
     - Props de entrada aceptadas.
     - Dependencias externas (Three.js, GSAP, etc.).
     - Comportamiento responsive y accesibilidad.

---

## 2. Estructura de Directorios Canónica

```
components/custom/
├── README.md                  # Normas de arquitectura y guía de uso
├── TEMPLATE.jsx               # Plantilla modelo autocontenida
└── <nombre-elemento>/         # Directorio individual para cada elemento complejo
    ├── index.jsx              # Punto de entrada del componente
    ├── styles.module.css      # Estilos aislados (opcional si usa Tailwind)
    └── README.md              # Documentación técnica del elemento
```

---

## 3. Verificación Automatizada

El cumplimiento de esta regla está respaldado por el test automatizado `src/__tests__/decoupled-custom-elements.test.ts`, el cual se ejecuta en CI y en local (`npx vitest run`), fallando si se detectan importaciones cruzadas entre el editor y `components/custom/`.
