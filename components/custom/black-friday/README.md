# Sección Minimalista Black Friday (`components/custom/black-friday`)

Elemento complejo desacoplado de Arquitectura **Tipo B** que presenta la edición de Black Friday con diseño **Architectural Editorial Minimalism**: tipografía condensada, cuenta atrás tabular de precisión, bóveda interactiva *Double-Bezel* con foco especular al cursor y tira de drops reales conectada al catálogo.

## Reglas de Desacoplamiento

- Vive íntegramente aislado en `components/custom/black-friday/`.
- No importa nada de `components/admin/`, `components/builder/` ni `lib/builder/`.
- Se conecta al editor y storefront mediante el puente `components/builder/BlackFridaySection.jsx` y el registro controlado `lib/complex/initBuiltins.js` (`complexType: "black_friday"`).

## Props

| Prop | Tipo | Por defecto | Descripción |
| --- | --- | --- | --- |
| `id` | `string` | `"sec_black_friday_canonical"` | Identificador DOM de la sección |
| `mode` | `"live" \| "edit"` | `"live"` | En `"edit"` selecciona el bloque en lugar de navegar |
| `viewport` | `"desktop" \| "tablet" \| "mobile"` | `"desktop"` | Adapta el grid al simulador del editor |
| `isSelected` | `boolean` | `false` | Estado de selección en canvas |
| `onSelect` | `() => void` | `() => {}` | Callback de selección en editor |
| `sharedData` | `object \| null` | `null` | Datos compartidos (`allProducts`, `isDarkTheme`, `isSectionBgDark`) |
| `selectedProductIds` | `string[]` | `[]` | Lista ordenada de IDs/SKUs elegidos desde el editor (`metadata.productIds`). Muestra esos productos reales o los 3 destacados si está vacía |
| `isDarkTheme` | `boolean \| undefined` | `undefined` | Forzado opcional de tema claro/oscuro |
| `className` | `string` | `""` | Clases CSS adicionales en contenedor externo |

## Comportamiento & Accesibilidad

- **Tema Claro / Oscuro reactivo**: Detecta `.dark` en `<html>` mediante `MutationObserver` y evento `theme_changed`.
- **Rendimiento adaptativo**: Consulta `getDevicePerformanceTier()` y respeta `prefers-reduced-motion`, además de incluir un botón accesible de pausa/reanudación de animaciones (`aria-label`).
- **Hidratación segura**: La cuenta atrás se calcula únicamente tras el montaje en cliente (`useEffect`) evitando discordancias SSR/CSR.
