# Elemento Complejo: Huella Jaguar Interactiva (`jaguar_paw`)

Componente interactivo complejo desacoplado creado a petición del usuario para la página de inicio de PURO RESET.

---

## 1. Propósito y Requisitos Funcionales

- **Huella de Jaguar de Perfil Lateral:** Representación gráfica vectorial en 3/4 lateral ("de lado") de una imponente garra y huella de jaguar, con sus almohadillas metacarpianas, falanges y cuatro garras curvas y afiladas ("con las garras y eso").
- **Escala Masiva de Fondo:** Diseñada en gran formato ("muy muy grande de fondo") como pieza focal de alta gama, integrada de forma orgánica en el lienzo oscuro de la plataforma (`#060A14`).
- **Bioluminiscencia y Brillo:** Filtros SVG multicapa de resplandor neón (`feGaussianBlur`, halos radiales y pulsaciones luminosas de acento).
- **Fogonazo de Luz Reactivo Direccional:**
  - Al hacer clic en cualquier área de la pantalla, se desata un fogonazo de luz ultra-intenso.
  - El haz cónico y rayo central de plasma apuntan matemáticamente hacia el vector exacto donde el usuario tiene situado el cursor del ratón ($\theta = \operatorname{atan2}(\Delta y, \Delta x)$).
  - Incluye núcleo explosivo, anillo de choque en expansión y emisión de partículas energéticas.
- **Texto Acompañante al Lado:** Tipografía editorial de alto impacto situada al lado de la huella, con metadatos interactivos de ángulo de vector.
- **Color de Destello Dinámico:** El destello, las partículas, la bioluminiscencia y los reflejos adoptan de forma reactiva el color asignado (`flashColor`, por defecto `#FF5E00`).

---

## 2. Integración en el Editor como Unidad Ineditable

- Clasificado como **Tipo B (Elemento Complejo de Código)** bajo `.agents/rules/complex-elements-architecture.md`.
- El editor lo trata como una unidad opaca no editable internamente:
  - **ÚNICOS PARÁMETROS EDITABLES DESDE EL EDITOR:**
    1. **Texto Acompañante** (`text`).
    2. **Color del Destello Interactivo** (`flashColor`).
  - No expone su geometría interna, vectores, filtros SVG, física ni trazados al Inspector.
  - El Inspector muestra su tarjeta de componente programado, selector de visibilidad por dispositivo (Escritorio, Tablet, Móvil) y conmutador maestro de activación.

---

## 3. Desacoplamiento de Código

- Ubicado de forma independiente y autocontenida en `components/custom/jaguar-paw/`.
- No importa módulos internos del editor (`components/admin/`, `components/builder/`, `lib/builder/`).
- Validado por `src/__tests__/decoupled-custom-elements.test.ts`.
