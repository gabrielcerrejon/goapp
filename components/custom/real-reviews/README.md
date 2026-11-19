# RealReviewsShowcase (`real_reviews`)

Componente visual desacoplado encargado de mostrar las reseñas y valoraciones reales publicadas en la tienda en formato carrusel editorial, con enlace directo a la ficha de cada producto (`/products/<sku|slug>`).

## Arquitectura y Desacoplamiento

- Vive en `components/custom/real-reviews/` completamente desacoplado de `components/admin/`, `components/builder/` y `lib/builder/`.
- Consume los datos reales mediante `getAllReviewsRealtime` y `enrichReviewsWithProducts` de `@/services/reviews`.
- Respeta el sistema de temas claro/oscuro (`dark:` y `isDarkTheme`) y los patrones de diseño editorial (Double-Bezel cards, scroll-snap horizontal nativo, navegación por teclado y lector de pantalla).
- En modo editor (`mode === "edit"`), intercepta la navegación de los enlaces para permitir seleccionar el elemento complejo dentro del lienzo sin abandonar el editor.

## Integración en el Editor

Se expone como elemento complejo Tipo B bajo el identificador `real_reviews` en `lib/complex/initBuiltins.js` a través del adaptador puente `components/builder/RealReviewsSection.jsx`.
