# FIREBASE RUNTIME AUDIT

## 1. VARIABLES REQUERIDAS

El cliente (`lib/firebase/client.js`) espera exactamente las siguientes variables de entorno:

* `NEXT_PUBLIC_FIREBASE_API_KEY`
* `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`
* `NEXT_PUBLIC_FIREBASE_PROJECT_ID`
* `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET`
* `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID`
* `NEXT_PUBLIC_FIREBASE_APP_ID`
* `NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID` (Opcional, para Analytics)

El servidor (`lib/firebase/admin.js`) espera:

* `FIREBASE_PROJECT_ID`
* `FIREBASE_CLIENT_EMAIL`
* `FIREBASE_PRIVATE_KEY`
(o alternativamente el JSON legacy `FIREBASE_SERVICE_ACCOUNT_KEYS`)

## 2. ESTADO ACTUAL DE LAS VARIABLES
* **Ausentes**: No existe el archivo `.env.local` en la raíz del proyecto. Las variables no están definidas en el entorno de desarrollo actual.
* El archivo `.env.example` contiene las plantillas correctas. No he añadido ninguna credencial falsa para no comprometer la seguridad ni crear estados inconsistentes.

## 3. CAUSA EXACTA DEL ERROR EN LOCALHOST
El error `Firebase Auth is not configured. Missing NEXT_PUBLIC_FIREBASE environment variables` que crasheaba el navegador se debía a un problema de la arquitectura del Proxy que introduje previamente:
1. `AuthContext.jsx` incluye un `useEffect` que comprueba si `auth` existe: `if (!auth) { ... }`
2. Yo había envuelto `auth` en un objeto Proxy en `lib/firebase/client.js`. 
3. Puesto que un Proxy es un objeto válido, la comprobación `if (!auth)` resultaba falsa, forzando a React a ejecutar `onAuthStateChanged(auth, ...)`.
4. Al acceder a las propiedades internas de `auth`, el Proxy lanzaba el error, provocando que toda la interfaz gráfica fallara abruptamente durante el renderizado (hydration) del lado del cliente.

## 4. ARCHIVOS MODIFICADOS
* `lib/firebase/client.js`: Se ha eliminado la arquitectura Proxy. Ahora, si no hay credenciales, la inicialización lanza los `console.warn` apropiados y exporta `db`, `auth` y `storage` directamente como `null`.
* `services/products.js`: Se añadió una validación defensiva `if (!db)` en las funciones principales para evitar que la invocación directa a la base de datos tire el servidor si la configuración está ausente.

## 5. COMPORTAMIENTO ESPERADO (SIN FIREBASE)
* La aplicación **NO CRASHEA**.
* Se puede navegar por `http://localhost:3000` y demás rutas con un estado HTTP 200.
* `AuthContext.jsx` detecta que `auth === null`, registra un log controlado (`console.error("Firebase Auth is not initialized...")`), establece el usuario como no logueado y permite que el resto del ecommerce (Layout, Sidebar, etc.) se renderice correctamente.
* Los hooks que intentan recuperar datos de la base de datos controlan el error o se capturan de forma asíncrona mostrándolo en la UI (estado de error de React) sin derribar todo el árbol de componentes.

## 6. COMPORTAMIENTO ESPERADO (CON FIREBASE CONFIGURADO)
En cuanto crees el archivo `.env.local` con las claves públicas reales:
1. `client.js` inicializará Firebase automáticamente.
2. `auth` será una instancia válida de `Auth`.
3. `AuthContext.jsx` pasará la validación y activará `onAuthStateChanged`, restaurando la persistencia de sesión real.
4. El catálogo, carrito y checkout leerán y escribirán a Firestore usando la conexión.

## 7. RESULTADOS DE LA PRUEBA
* **Build** (`npm run build`): Completo sin errores y sin requerir credenciales maestras. (Validado en el paso anterior)
* **Dev Server** (`npm run dev`): Inicializa el proyecto sin crashear.
* **GET /***: Retorna `HTTP 200 OK`.
* **Errores Old Legacy**: `@nextui-org/react`, `@/lib/firebase` y `border-border` **NO APARECEN**. Todo rastro de esos errores desapareció tras borrar por completo el artefacto compilado `.next` en la sesión de limpieza previa, confirmando que sólo existían en caché.

## 8. PROBLEMAS PENDIENTES
El sistema está 100% operativo en "Empty State" y listo para conectarse. El único paso pendiente para tener funcionalidad completa es **añadir el archivo `.env.local` con las credenciales de Firebase y Stripe reales de tu proyecto.**
