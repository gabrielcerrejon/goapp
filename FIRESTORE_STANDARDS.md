# 🛡️ FIRESTORE ARCHITECTURE STANDARDS & PERFORMANCE DIRECTIVES

> **MANDATO DE ARQUITECTURA OBLIGATORIO**
> Todo código presente y futuro que interactúe directa o indirectamente con Google Cloud Firestore (tanto en Cliente como en Servidor) DEBE cumplir estrictamente con los estándares y las 5 leyes inviolables documentadas a continuación. Cualquier Pull Request o cambio que viole estos principios será rechazado automáticamente.

---

## ⚡ Las 5 Leyes Inviolables de Firestore

### 1. PROHIBIDO EL FETCH SIN LÍMITE (Bounded Reads Only)
> **Toda consulta de lectura a colecciones o `collectionGroup` DEBE llevar obligatoriamente la cláusula `limit(N)`. Queda terminantemente vetado ejecutar `getDocs` o `onSnapshot` a colecciones abiertas sin límite.**

- **Cliente (`firebase/firestore`):**
  ```javascript
  // ❌ TOTALMENTE PROHIBIDO
  const q = collection(db, 'products');
  const snap = await getDocs(q);

  // ✅ OBLIGATORIO
  import { query, limit } from 'firebase/firestore';
  const q = query(collection(db, 'products'), limit(50));
  const snap = await getDocs(q);
  ```
- **Servidor (`firebase-admin/firestore`):**
  ```javascript
  // ❌ TOTALMENTE PROHIBIDO
  const snapshot = await adminDB.collection('orders').get();

  // ✅ OBLIGATORIO
  const snapshot = await adminDB.collection('orders').limit(100).get();
  ```
- **Límites por defecto según tipo de entidad:**
  - Tienda / Productos: `limit(20)` (destacados), `limit(50)` (por categoría o paginado).
  - Categorías / Promociones: `limit(30)`.
  - Reseñas por producto: `limit(50)`.
  - Pedidos / Usuarios en Admin: `limit(50)` a `limit(100)`.
  - Subcolecciones de usuario (direcciones, métodos de pago, cesta): `limit(20)` a `limit(50)`.

---

### 2. DESUSCRIPCIÓN MANDATORIA (Zero Orphaned Listeners)
> **Todo listener `onSnapshot` o subscripción en tiempo real DEBE retornar obligatoriamente su función de limpieza en la fase de desmontaje del componente o hook (`return () => unsubscribe()`).**

- Los listeners no desuscritos permanecen activos en memoria consumiendo ancho de banda, conexiones WebSocket y facturación de lecturas por cada cambio en el documento remoto.
- **Patrón obligatorio:**
  ```javascript
  useEffect(() => {
    let unsubscribe = () => {};

    if (user?.uid) {
      const q = query(collection(db, 'users', user.uid, 'cartItems'), limit(50));
      unsubscribe = onSnapshot(q, (snapshot) => {
        // procesamiento
      }, (error) => {
        console.warn('Listener error:', error);
      });
    }

    return () => {
      if (typeof unsubscribe === 'function') unsubscribe();
    };
  }, [user?.uid]);
  ```
- En servicios asíncronos o promesas, nunca debe ejecutarse una suscripción cuyo cleanup se resuelva de forma desfasada o huérfana.

---

### 3. AISLAMIENTO DE ESTADO & DEPENDENCIAS ESTABLES (Infinite Loop Eradication)
> **Jamás se ejecutará una consulta directa a Firestore dentro de un `useEffect` cuyo `setState` posterior forme parte directa o indirecta de las dependencias del hook.**

- **Dependencias en hooks:**
  - ❌ **PROHIBIDO:** Usar objetos complejos como dependencias: `useEffect(..., [user])`. Cada actualización de token o sesión regenera la referencia del objeto `user`, disparando una cascada infinita de peticiones.
  - ✅ **OBLIGATORIO:** Usar únicamente identificadores primitivos estables: `useEffect(..., [user?.uid])`.
- **Efectos cíclicos:**
  - ❌ Si `useEffect` escucha `[items]` y dentro de su callback ejecuta `setItems(firestoreData)`, creará un bucle reactivo $O(\infty)$ de lecturas en tiempo de ejecución.
  - ✅ Toda sincronización bidireccional debe desacoplarse mediante un proveedor de contexto singleton (e.g. `CartContext`).

---

### 4. CACHÉ POR DEFECTO (Decoupled Reads & In-Memory Memoization)
> **Los datos no críticos o estáticos deben servirse a través de caché en memoria, React Context compartido, o llamadas cacheadas en servidor, nunca contra la base de datos viva en cada recarga o render de pantalla.**

- **Evitar multiplicación de listeners por componente:**
  - ❌ Si un componente como `ProductCard` o `Navbar` se renderiza 20 veces en la misma pantalla, NO debe invocar hooks que abran 20 listeners independientes a la misma subcolección de Firestore.
  - ✅ Debe utilizarse un Provider singleton (como `CartProvider`) que mantenga un **único** listener y distribuya el estado a todos los consumidores mediante contexto React.
- **TTL en servicios analíticos:**
  - Estadísticas de administrador, totales de catálogo o listados de traducción deben usar caché en memoria con TTL (ej. 30 a 60 segundos).
  - Polling intensivo (< 30s) queda estrictamente prohibido. Cualquier sondeo de fondo debe estar espaciado como mínimo a 60 segundos.

---

### 5. AUDITORÍA DE RED PRE-COMMIT (O(1) Network Verification)
> **Antes de dar por finalizado un feature o enviar cambios a producción, es imperativo validar en la pestaña Red (`Network`) del navegador que el número de peticiones a Firestore sea constante ($O(1)$) y no creciente respecto al tiempo en pantalla.**

- **Protocolo de verificación:**
  1. Abrir DevTools -> Pestaña **Network** / **Red** -> Filtrar por `firestore.googleapis.com` o endpoints `/api/*`.
  2. Navegar a la página desarrollada y permanecer en ella durante 60 segundos sin interactuar.
  3. **Criterio de aceptación:** El contador de peticiones DEBE permanecer inmutable. Si las peticiones aumentan cada segundo o con cada ciclo de render, existe una fuga reactiva crítica que debe subsanarse de inmediato.
  4. Revisar la consola en busca de advertencias de listeners duplicados o llamadas recurrentes a `getDocs`.

---

## 🏗️ Historial Forense del Incidente de 17.000 Lecturas
- **Fecha de Detección:** 13/10/2026.
- **Causas Raíz Erradicadas:**
  1. **`hooks/useI18n.js`:** Ejecución de `getDocs(collection('translations'))` (350+ documentos) y `onSnapshot` a nivel de módulo raíz en cada carga de navegador. Erradicado: reemplazado por diccionario tipado y caché en memoria/localStorage.
  2. **`hooks/useCart.js`:** Hook no compartido instanciado en decenas de `ProductCard` en simultáneo, disparando decenas de listeners duplicados y `getDoc` concurrentes. Erradicado: unificado en `contexts/CartContext.jsx` singleton con caché de 5 minutos.
  3. **Consultas sin límite en Servicios y Rutas API:** Múltiples endpoints hacían llamadas a colecciones abiertas sin `.limit()`. Erradicado: todas las consultas han sido selladas con `limit(20)`, `limit(50)` o `limit(100)`.
  4. **Dependencias inestables `[user]`:** Reemplazadas por `[user?.uid]` en todos los hooks y paneles administrativos.
