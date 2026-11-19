# Regla Permanente: Fuentes del proyecto y estilo de texto del editor

> Cada vez que se defina o modifique la estética del proyecto, las fuentes deben declararse en `design.md`. El editor web las añadirá automáticamente a su selector de fuentes, junto a las 3 fuentes básicas del editor, que no deben modificarse nunca. En todo texto editable debe poder elegirse fuente y activarse negrita y cursiva. No hardcodees fuentes del proyecto en el editor ni apliques estas fuentes a la interfaz del editor.

## Cómo funciona

1. **Fuente única de verdad**: la sección «Tipografía» de `design.md`. Cada viñeta de primer nivel lista las familias entre `backticks` dentro del texto en negrita, p. ej. ``* **Display (`Space Grotesk` & `Exo 2`):**``.
2. `scripts/generate-fonts.mjs` lee `design.md` y genera `config/fonts.generated.json` (se ejecuta solo en `predev` y `prebuild`; también con `node scripts/generate-fonts.mjs`).
3. El editor (`components/admin/TextStyleControls.jsx`) lee ese JSON y muestra dos grupos: **Básicas** y **Del proyecto**. `app/[locale]/layout.js` carga las fuentes con el `googleFontsHref` generado (`display=swap`, solo regular, negrita, cursiva y negrita cursiva).
4. `lib/editor/textStyle.js` y `components/builder/ElementRenderer.jsx` aplican `fontFamily`, `fontWeight` y `fontStyle` guardados en `element.style`, igual en el editor y en la web pública.

## Reglas inviolables

- Las 3 fuentes básicas del editor (Moderna `font-sans`, Elegante `font-serif`, Técnica `font-mono`) siguen definidas en `components/admin/Inspector.jsx`; no se migran a `design.md`, no se generan, no se renombran ni se reordenan. La fuente minimalista (`font-sans`) es la predeterminada.
- Las fuentes de `design.md` solo se AÑADEN; nunca sustituyen a las básicas (las que coinciden, como Inter, no se duplican).
- Todo texto editable (títulos, párrafos, citas, botones, badges, textos de banners) debe ofrecer fuente, negrita (B, `aria-pressed`, Ctrl/Cmd+B) y cursiva (I, `aria-pressed`, Ctrl/Cmd+I).
- Las fuentes del proyecto y estas propiedades se aplican SOLO al texto editado, nunca a la interfaz del editor (barra, paneles, menús, modales).
- Los textos sin `fontFamily`/`fontWeight`/`fontStyle` guardados se renderizan como siempre.
- Si una fuente no tiene negrita/cursiva reales se avisa en la UI; si no carga se usa un fallback seguro.

## Añadir una fuente nueva

1. Añade la familia entre `backticks` en la viñeta que corresponda de la sección «Tipografía» de `design.md`.
2. Ejecuta `node scripts/generate-fonts.mjs` (o `npm run dev` / `npm run build`).
3. Si la familia no es una de las conocidas en `CAPABILITIES` del script, se carga solo regular + negrita sin cursiva real (carga segura). Para declarar soporte real de cursiva/negrita, añade una entrada a `CAPABILITIES` en `scripts/generate-fonts.mjs`.
