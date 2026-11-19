# Directrices y Reglas para Agentes de Antigravity (AGENTS.md)

Este repositorio sigue directrices estrictas de arquitectura, seguridad y diseño. Todos los agentes deben consultar y respetar las reglas permanentes alojadas en `.agents/rules/`:

1. [Contexto y Stack del Proyecto](file:///.agents/rules/project-context.md)
2. [Desacoplamiento de Elementos Complejos Manuales](file:///.agents/rules/decoupled-custom-elements.md)
3. [Tipografía del Proyecto y Estilo del Editor](file:///.agents/rules/editor-fonts.md)
4. [Sistema de Tema Claro / Oscuro](file:///.agents/rules/theme-system.md)
5. [Arquitectura de Elementos Complejos de Código](file:///.agents/rules/complex-elements-architecture.md)
6. [Estándar Visual y Sistema de Diseño Canónico](file:///.agents/rules/visual-design-system.md)
7. [Límites de Seguridad de Sistemas Comerciales](file:///.agents/rules/commercial-boundaries.md)

---

## Mandatos Obligatorios del Proyecto

> **1. TODO ELEMENTO COMPLEJO NUEVO DEBE REGISTRARSE E INTEGRARSE EN EL EDITOR COMO UNIDAD NO EDITABLE INTERNAMENTE, CON VISIBILIDAD INDEPENDIENTE PARA DESKTOP, TABLET Y MOBILE.**  
> Todo elemento complejo que se añada manualmente por código debe vivir desacoplado del sistema de elementos nativos del editor: en su propio directorio o registro controlado, sin registrarse en el catálogo de elementos nativos, sin exponer sus propiedades internas al Inspector y sin que el editor pueda reproducirlo ni copiar su interior. Su integración se realiza mediante el adaptador opaco `ComplexElementAdapter`. Consultar `components/custom/README.md` y `.agents/rules/complex-elements-architecture.md`.

> **2. TODO COMPONENTE VISUAL NUEVO DEBE UTILIZAR EL SISTEMA DE DISEÑO COMPARTIDO Y CONSULTAR LAS SKILLS RELEVANTES.**  
> Dirección: Architectural Editorial Minimalism. Se prohíben taxativamente los clichés de interfaces de IA (botones SaaS estridentes, sombras pesadas, glow artificial, esquinas rounded-3xl inadecuadas). Consultar `.agents/rules/visual-design-system.md` y las skills `frontend-design`, `high-end-visual-design`, `apple-design` y `emil-design-eng`.

> **3. LOS SISTEMAS COMERCIALES QUEDAN FUERA DE LAS MODIFICACIONES VISUALES SALVO AUTORIZACIÓN EXPLÍCITA.**  
> Catálogo, inventario, precios, carrito, checkout, Stripe, logística, envíos, autenticación y firestore.rules están protegidos. Consultar `.agents/rules/commercial-boundaries.md`.

