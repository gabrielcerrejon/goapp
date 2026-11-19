# Elemento Desacoplado: Brand Guarantee Badge (`brand-guarantee`)

Elemento visual de alta fidelidad para la acreditación de autenticidad y confianza de la tienda.

## Características:
- **Iconografía oficial**: `ShieldCheck` (Escudo con verificación) y `CheckCircle2` (Círculo verificado) de `lucide-react`.
- **Adaptabilidad de Tema**: Alternancia cromática automática e instantánea entre Modo Claro (`#FAF7F2` fondo cálido + tipografía oscura) y Modo Oscuro (`#060A14` fondo OLED + tipografía blanca).
- **Acento cromático**: Contorno y separadores naranja vibrante (`#FF5E00`) característicos de Puro Reset.
- **Desacoplamiento total**: No importa componentes del editor ni librerías de construcción interna.

## Props:
- `id` (string): Identificador de nodo.
- `isDarkTheme` (boolean, opcional): Forzado de tema si se pasa desde el entorno padre.
- `mode` ("live" | "edit"): Contexto de ejecución.
- `viewport` ("desktop" | "tablet" | "mobile"): Vista activa.
