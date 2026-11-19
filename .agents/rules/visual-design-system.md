# Regla Permanente: Estándar Visual y Sistema de Diseño Canónico

## 1. Dirección Artística Canónica: Architectural Editorial Minimalism

Todo componente de la plataforma (tienda, navegación, bloques del editor y elementos complejos) responde a una dirección artística singular y unificada: **Minimalismo Editorial Arquitectónico con Tactilidad de Liquid Glass**.

> **MANDATO OBLIGATORIO:**  
> **Todo componente visual nuevo debe utilizar el sistema de diseño compartido y consultar las skills relevantes.**

---

## 2. Prohibición Estricta de Estética Genérica de IA (Anti-AI Defaults)

Quedan expresamente vetados los clichés visuales de interfaces generadas por IA:
- **PROHIBIDO** el botón tipo SaaS con degradados estridentes, brillos fosforitos o bordes pesados.
- **PROHIBIDO** aplicar sombras oscuras difusas `shadow-2xl` o `rgba(0,0,0,0.3)`.
- **PROHIBIDO** el resplandor artificial (glow) aplicado indiscriminadamente.
- **PROHIBIDO** esquinas redondeadas exageradas `rounded-3xl` en elementos que demandan corte sastre sobrio o editorial.
- **PROHIBIDO** repetir tarjetas idénticas y simétricas sin ritmo visual.
- **PROHIBIDO** abusar de Liquid Glass en todas las superficies: el vidrio translúcido se reserva estrictamente para la capa de control/navegación y tarjetas seleccionadas.

---

## 3. Jerarquía y Principios Estéticos

1. **Tipografía Refinada:**
   - Titulares de gran impacto con proporciones condensadas o grotescas elegantes (`tracking-tight`, escala fluida).
   - Cuerpo de texto con línea de lectura cómoda (<80 caracteres, `leading-relaxed` o 1.6).
   - Metadatos, etiquetas y telemetría en microtipografía mayúscula (`uppercase tracking-[0.2em] font-semibold text-[10px]`).
2. **Superficies y Doble Bisel (Double-Bezel):**
   - Envolvente exterior con borde fino (`ring-1 ring-border/50` o `border border-border/80`) y fondo neutro.
   - Núcleo interior con curvatura concéntrica calculada.
3. **Controles Táctiles y Microinteracciones (Inspiración Apple HIG / Emil Kowalski):**
   - Zonas de toque accesibles (mínimo 44x44pt en móviles y 28x28pt en desktop).
   - Microfeedback táctil al presionar: `active:scale-[0.98]`.
   - Transiciones fluidas con curvas cúbicas precisas `cubic-bezier(0.32, 0.72, 0, 1)`.
4. **Sistema de Tema Claro / Oscuro Coherente:**
   - Respetar `.dark` en `<html>` y variables de `globals.css` (`--background`, `--foreground`, `--border`, `--card`).
   - Sin hardcodear colores fijos (`#000000` o `#ffffff`) en contenedores principales de la tienda.

---

## 4. Skills Obligatorias para Trabajo Visual

Antes de crear o modificar componentes visuales, el agente debe consultar las skills instaladas según la naturaleza de la tarea:
- **`frontend-design`**: Para composición editorial, dirección artística, tipografía y erradicación de plantillas cliché.
- **`high-end-visual-design`**: Para acabados de lujo, arquitectura Double-Bezel, ritmo espacial y geometría.
- **`apple-design`**: Para superficies Liquid Glass, ergonomía táctil y diseño centrado en el usuario.
- **`emil-design-eng`**: Para curvas de resorte, microinteracciones, estados pressed y pulido de interacción.
- **`gsap-scrolltrigger`**: Para transiciones orquestadas y coreografías al scroll con rendimiento contenido.
