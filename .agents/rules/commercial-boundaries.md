# Regla Permanente: Límites de Seguridad de Sistemas Comerciales

> **MANDATO OBLIGATORIO:**  
> **Los sistemas comerciales quedan fuera de las modificaciones visuales salvo autorización explícita.**

---

## 1. Módulos y Archivos Protegidos (Fuera de Alcance)

Cualquier tarea de rediseño, arquitectura visual o mejora estética tiene terminantemente prohibido modificar la lógica, esquema o comportamiento de:

1. **Catálogo & Inventario:** `services/products.js`, `services/categories.js`, stock, variantes y disponibilidad.
2. **Carrito & Pedidos:** `contexts/CartContext.jsx`, `services/cart.js`, `services/orders.js`, pasarela de checkout.
3. **Pagos & Facturación:** Integración de Stripe (`lib/stripe/client.js`, `lib/stripe/server.js`, webhooks en `/api/stripe/webhooks`).
4. **Logística & Envíos:** `services/shipping.js`, integración con InPost, Sendcloud y generación de etiquetas PDF.
5. **Autenticación & Clientes:** `contexts/AuthContext.jsx`, `services/users.js`, roles de administrador, sesiones y tokens.
6. **Seguridad de Base de Datos:** `firestore.rules`, colecciones comerciales de Cloud Firestore y Firebase Admin SDK.

---

## 2. Componentes Híbridos (Presentación vs. Lógica)

Si un componente visual del marco de la aplicación interactúa con datos comerciales (ejemplos: el botón del carrito en el Header, el indicador de perfil o el indicador "Admin" en la navegación):
- **Permitido:** Mejorar exclusivamente su estilo cosmético (colores de borde, tipografía, microinteracción de hover o active).
- **PROHIBIDO:** Alterar sus enlaces (`href`), condiciones de visibilidad condicional (`isAdmin`, `totalItems > 0`), handlers de evento (`onClick`), llamadas a hooks o permisos de acceso.
- Si no es posible separar con absoluta seguridad la presentación de la lógica en un componente, **documentar el bloqueo y no modificar dicho archivo**.
