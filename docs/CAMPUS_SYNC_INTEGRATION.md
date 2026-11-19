# Campus Sync — Integración en `goapp` (YOU GOT THIS)

Documento de coordinación técnica entre agentes sobre la migración completa del sistema **Campus Sync** (extensión multi-universidad + motor Groq de síntesis + registro anti-duplicados en Firestore + escritura en Google Calendar en rojo + secciones de dashboard).

---

## 1. Archivos creados / actualizados

### Extensión de navegador (`campus-sync-extension/` y paquete `.zip`)
- `campus-sync-extension/manifest.json` (`v1.2.0`): Manifest V3 compatible con **Chrome, Microsoft Edge y Opera**.
- `campus-sync-extension/shared/universities.js`: Presets para **URJC**, **UPM**, **UAM**, **UC3M**, **UCM**, **Comillas** y URL personalizada.
- `campus-sync-extension/offscreen/parser.js` & `content/moodle-extractor.js`:
  - Corregido el falso positivo de *"sesión cerrada"* mediante detección **positiva primero** (`a[href*="logout.php"]`, `<body class="... loggedin ...">`, `userid > 1`).
  - Añadido respaldo `TAB_FETCH_HTML` / `TAB_MOODLE_AJAX` para delegar peticiones a la pestaña abierta de Moodle cuando el Service Worker sufre particionamiento de cookies.
- `campus-sync-extension/background/service-worker.js` & `popup/*`:
  - Envía `POST /api/campus/sync` (con `overwrite: true`) y `GET/POST /api/campus/sync-status` usando `X-Campus-Sync-Token` y URL configurable de `goapp`.
  - Si falla la actualización por sesión cerrada (`AUTH_REQUIRED`), actualiza **solo** `syncStatus` (`isStale: true`) sin borrar datos previos y lanza notificación de escritorio clicable hacia el login del campus.
- `scripts/build-campus-extension.mjs` → genera `public/downloads/campus-sync-extension.zip` descargable directamente desde el dashboard.

### Motor de síntesis Groq, almacenamiento Firestore y Google Calendar rojo
- `lib/groq/campusSynthesizer.js`:
  - Limpia HTML de fechas (`stripHtml`), parsea fechas Moodle en español (`parseSpanishMoodleDate` con offset `Europe/Madrid`, fechas relativas `Hoy`/`Mañana` y detección de entrega tardía).
  - Genera claves deterministas estables entre ordenadores (`buildDeterministicTaskKey` y `computeTaskContentHash`).
  - `synthesizeTaskWithGroq`: usa `groq-sdk` (`llama-3.3-70b-versatile`) para sintetizar título corto, asignatura, resumen accionable, prioridad, categoría y faceta asociada (`facetParser`), con fallback determinista seguro si falta clave o hay error de red.
  - `diffAgainstEvaluatedRegistry`: clasifica tareas en `new`, `updated` o `unchanged` para evitar re-evaluar o duplicar eventos aunque la extensión sobrescriba el snapshot desde otro PC.
- `lib/campus/storage.js` (cumple `FIRESTORE_STANDARDS.md`, lecturas acotadas con `.limit(100)` y `.limit(50)`, dual-mode con `devAdapter` y `adminDB`):
  - `users/{uid}/campusSync/config` + índice O(1) `campusSyncTokens/{tokenHash}`
  - `users/{uid}/campusSync/snapshot` (sobrescritura autoritativa multi-dispositivo)
  - `users/{uid}/campusSync/syncStatus` (`status`, `isStale`, `reason`, `lastSuccessAt`, `lastAttemptAt`; marca `isStale: true` si lleva > 45 min sin sincronizar)
  - `users/{uid}/campusEvaluatedTasks/{taskKey}` (registro histórico persistente anti-duplicados con `calendarEventId`, `calendarSyncedHash`, `contentHash`)
  - Refleja las tareas en `users/{uid}/tasks/campus_{taskKey}` (`source: 'calendar'`, `colorId: '11'`) cumpliendo `isValidTaskDoc` de `firestore.rules`.
- `lib/campus/googleCalendarPush.js`:
  - Crea (`POST`) o actualiza (`PATCH`) eventos en Google Calendar en **color rojo (`colorId: '11'`, Tomate)** con `extendedProperties.private.campusTaskKey` y búsqueda previa anti-duplicados.
- `lib/campus/http.js`:
  - CORS para extensiones Chromium / `localhost` / Vercel y autenticación dual (`X-Campus-Sync-Token` o Firebase `Bearer <JWT>`).

### API Routes y fixes
- `app/api/campus/token/route.js` (`GET`, `POST`)
- `app/api/campus/sync/route.js` (`POST`)
- `app/api/campus/sync-status/route.js` (`GET`, `POST`)
- `app/api/campus/push-calendar/route.js` (`POST`)
- `app/api/groq/analyze-task/route.js` y `app/api/calendar/events/route.js`: corregido import `adminDB as db` + `isFirebaseAdminConfigured()`.
- `scripts/sync-campus-to-calendar.mjs`: script CLI para envío a Google Calendar en rojo.

### Hook y UI integrados en `goapp` (Double-Bezel `YOU GOT THIS`)
- `hooks/useTasks.js` (aditivo, sin romper contratos existentes):
  - Scope actualizado en `requestGoogleCalendarToken`: `https://www.googleapis.com/auth/calendar.events`.
  - Nuevos métodos exportados: `getCampusSyncStatus`, `generateCampusSyncToken`, `pushCampusTasksToGoogleCalendar`, `isPushingCampusCalendar`.
- `components/account/CampusSyncPanel.jsx`:
  - `variant="full"` integrado en `components/account/CalendarWorkspace.jsx` (`#campus-sync`).
  - `variant="compact"` integrado en `components/account/OverviewWorkspace.jsx`.
  - Incluye banner no bloqueante de *"Resultados desactualizados"* si caduca la sesión, lista de entregas sintetizadas, botón de envío a Google Calendar (Rojo) y configuración de token/extensión plegada en `<details>` con botón accesible de copia (`role="status"`).

> **Nota para el agente de `goapp`:** Si deseas que el inicio de sesión inicial con Google en `app/[locale]/(auth)/login/page.jsx` ya solicite el permiso de escritura de eventos desde el primer login, basta con ampliar su scope `calendar.events.readonly` → `calendar.events` (actualmente `useTasks.js` ya lo solicita bajo demanda al pulsar *"Añadir entregas a Google Calendar (Rojo)"*). Además, si la extensión se usa en producción desde otro dominio custom (fuera de `*.vercel.app`), la propia UI del popup solicita el permiso `optional_host_permissions` automáticamente al guardar la URL.
