import {
  UNIVERSITIES,
  getUniversityById,
  detectUniversityFromUrl
} from '../shared/universities.js';
import { DEFAULT_APP_BASE_URL } from '../shared/app-config.js';

const DEFAULT_API_BASE_URL = DEFAULT_APP_BASE_URL;
const ALARM_NAME = 'campus-sync-auto';
const NOTIF_AUTH_ID = 'campus-sync-auth-expired';
const TEACHER_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const AUTH_NOTIF_COOLDOWN_MS = 60 * 60 * 1000;
const HEARTBEAT_MIN_INTERVAL_MS = 25 * 60 * 1000; // Evita llamadas remotas cuando el diff local es 0 cambios
const MOODLE_SESSION_COOLDOWN_MS = 10 * 60 * 1000; // Mínimo 10 min entre disparos automáticos al navegar por Moodle

class AuthRequiredError extends Error {
  constructor(message = 'Se requiere iniciar sesión en el Aula Virtual') {
    super(message);
    this.name = 'AuthRequiredError';
  }
}

function normalizeAppOrigin(rawUrl) {
  const s = String(rawUrl || '').trim();
  if (!s) return '';
  try {
    const parsed = new URL(s);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return '';
    return parsed.origin;
  } catch {
    return '';
  }
}

function isLocalhostOrigin(origin) {
  return /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(String(origin || ''));
}

async function discoverOpenAppOrigin() {
  try {
    const tabs = await chrome.tabs.query({
      url: [
        'https://yougotthis.app/*',
        'https://*.yougotthis.app/*',
        'https://*.vercel.app/*',
        'http://localhost:3000/*',
        'http://127.0.0.1:3000/*'
      ]
    });
    const origins = (tabs || [])
      .map((t) => normalizeAppOrigin(t?.url))
      .filter(Boolean);
    const prodOrigin = origins.find((o) => !isLocalhostOrigin(o));
    return prodOrigin || origins[0] || '';
  } catch {
    return '';
  }
}

async function rememberAppOrigin(rawOrigin) {
  const origin = normalizeAppOrigin(rawOrigin);
  if (!origin) return '';
  const current = await getSettings();
  if (current.apiBaseUrl !== origin) {
    await chrome.storage.local.set({
      settings: { ...current, apiBaseUrl: origin }
    });
  }
  return origin;
}

async function resolveApiBaseUrl(settings = {}) {
  const stored = normalizeAppOrigin(settings?.apiBaseUrl);
  if (stored && !isLocalhostOrigin(stored)) {
    return stored;
  }
  const openOrigin = await discoverOpenAppOrigin();
  if (openOrigin) {
    if (openOrigin !== stored) {
      await rememberAppOrigin(openOrigin);
    }
    return openOrigin;
  }
  const fallback = normalizeAppOrigin(DEFAULT_API_BASE_URL);
  if (fallback && !isLocalhostOrigin(fallback)) {
    if (stored !== fallback) {
      await rememberAppOrigin(fallback);
    }
    return fallback;
  }
  return stored || fallback || 'https://yougotthis.app';
}

async function getSettings() {
  const { settings } = await chrome.storage.local.get('settings');
  return {
    universityId: 'urjc',
    customBaseUrl: '',
    detectedBaseUrl: '',
    detectedUniversityId: '',
    apiBaseUrl: DEFAULT_API_BASE_URL,
    syncToken: '',
    autoSyncEnabled: true,
    syncIntervalMinutes: 15,
    ...(settings || {})
  };
}

function buildLocalItemKey(prefix, raw = {}) {
  const url = String(raw.url || raw.contexturl || '');
  const m = url.match(/\/mod\/([a-z0-9_]+)\/view\.php\?[^#]*\bid=(\d+)/i);
  if (m) return `${m[1].toLowerCase()}_${m[2]}`;
  if (raw.id) return `${prefix}_${raw.id}`;
  return `${prefix}_${raw.courseId || '0'}_${String(raw.title || raw.subject || '').slice(0, 40)}`;
}

function sanitizeDetailForFingerprint(detail) {
  if (!detail || typeof detail !== 'object') return null;
  const { timeRemaining, statusFields, ...rest } = detail;
  let cleanFields = null;
  if (statusFields && typeof statusFields === 'object') {
    cleanFields = {};
    for (const [k, v] of Object.entries(statusFields)) {
      if (!/tiempo restante|time remaining/i.test(k)) {
        cleanFields[k] = v;
      }
    }
  }
  return { ...rest, statusFields: cleanFields };
}

function buildLocalSnapshotFingerprints({
  courseTasks = [],
  timelineEvents = [],
  notifications = [],
  upcomingCalendarEvents = [],
  assignmentDetails = [],
}) {
  const detailsByUrl = new Map();
  for (const d of assignmentDetails || []) {
    if (d?.url) detailsByUrl.set(d.url, sanitizeDetailForFingerprint(d));
  }

  const fpMap = {};
  for (const task of courseTasks) {
    const detail = detailsByUrl.get(task.url);
    fpMap['course:' + buildLocalItemKey('ct', task)] = JSON.stringify([task, detail]);
  }
  for (const event of timelineEvents) fpMap['timeline:' + event.id] = JSON.stringify(event);
  for (const event of upcomingCalendarEvents) fpMap['calendar:' + event.id] = JSON.stringify(event);
  for (const { timeago, ...notice } of notifications) fpMap['notice:' + notice.id] = JSON.stringify(notice);
  return fpMap;
}

function computeLocalDelta(prevMap = {}, nextMap = {}) {
  let added = 0;
  let modified = 0;
  let unchanged = 0;
  let removed = 0;

  for (const [k, sig] of Object.entries(nextMap)) {
    if (!(k in prevMap)) added++;
    else if (prevMap[k] !== sig) modified++;
    else unchanged++;
  }
  for (const k of Object.keys(prevMap)) {
    if (!(k in nextMap)) removed++;
  }
  return { added, modified, unchanged, removed, hasChanges: added + modified + removed > 0 };
}

async function notifyGoAppTabsSyncCompleted(summary, apiBaseUrl) {
  try {
    const goappTabs = await chrome.tabs.query({
      url: [new URL(apiBaseUrl || DEFAULT_API_BASE_URL).origin + '/*'],
    });
    for (const tab of goappTabs) {
      chrome.tabs.sendMessage(tab.id, { type: 'CAMPUS_SYNC_COMPLETED', summary }).catch(() => {});
    }
  } catch {
    // Ignore tab broadcast issues
  }
}

function resolveBaseUrl(settings) {
  if (settings.universityId === 'custom') {
    return (settings.customBaseUrl || '').replace(/\/+$/, '');
  }
  const preset = getUniversityById(settings.universityId);
  if (settings.detectedBaseUrl && settings.detectedUniversityId === preset.id) {
    return settings.detectedBaseUrl.replace(/\/+$/, '');
  }
  return preset.baseUrl.replace(/\/+$/, '');
}

function buildTabPatterns(settings) {
  const patterns = new Set();
  for (const u of UNIVERSITIES) {
    for (const h of u.hosts) {
      patterns.add(`https://${h}/*`);
    }
  }
  const activeUrl = resolveBaseUrl(settings);
  if (activeUrl) {
    try {
      patterns.add(`${new URL(activeUrl).origin}/*`);
    } catch {
      // Ignore invalid custom URL
    }
  }
  return Array.from(patterns);
}

async function ensureOffscreenDocument() {
  if (!chrome.offscreen?.createDocument) {
    throw new Error('La API offscreen no está disponible en este navegador.');
  }

  if (typeof chrome.runtime.getContexts === 'function') {
    const contexts = await chrome.runtime.getContexts({
      contextTypes: ['OFFSCREEN_DOCUMENT']
    });
    if (contexts.length > 0) return;
  } else if (typeof chrome.offscreen.hasDocument === 'function') {
    const exists = await chrome.offscreen.hasDocument();
    if (exists) return;
  }

  try {
    await chrome.offscreen.createDocument({
      url: 'offscreen/parser.html',
      reasons: ['DOM_PARSER'],
      justification: 'Parsear páginas HTML del Aula Virtual (cursos, profesores, tareas y notificaciones).'
    });
  } catch (err) {
    if (!String(err?.message || err).includes('single offscreen')) {
      throw err;
    }
  }
}

async function parseHtml(action, html, baseUrl, extra = {}) {
  await ensureOffscreenDocument();
  const res = await chrome.runtime.sendMessage({
    target: 'offscreen-parser',
    action,
    html,
    baseUrl,
    ...extra
  });
  if (!res?.ok) {
    throw new Error(res?.error || `Error al parsear (${action})`);
  }
  return res.result;
}

function isAuthRedirectUrl(url) {
  if (!url) return false;
  return /login\.microsoftonline\.com|\/login\/(?:index|auth_index)\.php|sso\.|idp\.|adfs|authCAS|SAML2/i.test(
    url
  );
}

function isHtmlUnauthenticated(html, finalUrl) {
  if (isAuthRedirectUrl(finalUrl)) return true;
  if (!html) return false;

  // Positive-first auth signals in Moodle HTML
  const hasLogoutLink = /logout\.php/i.test(html);
  const hasLoggedInBody =
    /<body[^>]+class=["'][^"']*\bloggedin\b/i.test(html) &&
    !/<body[^>]+class=["'][^"']*\bnotloggedin\b/i.test(html);
  const hasValidUserId = /data-userid=["'](?:[2-9]|\d{2,})["']/i.test(html);

  if (hasLogoutLink || hasLoggedInBody || hasValidUserId) {
    return false;
  }

  return (
    /<body[^>]+class=["'][^"']*\bnotloggedin\b/i.test(html) ||
    /<form[^>]+id=["']login["']/i.test(html) ||
    /name=["']loginfmt["']/i.test(html) ||
    /<div[^>]+class=["'][^"']*login-identityproviders/i.test(html)
  );
}

function resolveTargetUrl(baseUrl, pathOrUrl) {
  if (!pathOrUrl) return baseUrl;
  if (pathOrUrl.startsWith('http://') || pathOrUrl.startsWith('https://')) {
    return pathOrUrl;
  }
  const baseObj = new URL(baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`);
  const basePath = baseObj.pathname.replace(/\/+$/, '');
  if (basePath && pathOrUrl.startsWith(`${basePath}/`)) {
    return `${baseObj.origin}${pathOrUrl}`;
  }
  const rel = pathOrUrl.replace(/^\/+/, '');
  return `${baseObj.origin}${basePath}/${rel}`;
}

async function findAuthenticatedMoodleTab(settings) {
  const tabs = await chrome.tabs.query({ url: buildTabPatterns(settings) });
  for (const tab of tabs) {
    try {
      const res = await chrome.tabs.sendMessage(tab.id, { type: 'GET_PAGE_CONTEXT' });
      if (res?.ok && res.context?.authenticated) {
        return { tabId: tab.id, ...res.context };
      }
    } catch {
      // Tab might not have content script injected yet
    }
  }
  return null;
}

async function fetchMoodleHtml(baseUrl, pathOrUrl, settings, tabContext = null) {
  const targetUrl = resolveTargetUrl(baseUrl, pathOrUrl);

  const tryDirectFetch = async () => {
    const res = await fetch(targetUrl, {
      credentials: 'include',
      redirect: 'follow'
    });
    if (isAuthRedirectUrl(res.url)) {
      throw new AuthRequiredError();
    }
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} al consultar ${targetUrl}`);
    }
    const html = await res.text();
    if (isHtmlUnauthenticated(html, res.url)) {
      throw new AuthRequiredError();
    }
    return { url: res.url, html, tabId: tabContext?.tabId || null };
  };

  try {
    if (!tabContext?.preferTabFetch) {
      return await tryDirectFetch();
    }
  } catch (err) {
    if (!(err instanceof AuthRequiredError)) throw err;
  }

  // Fallback or preferred tab-delegated fetch (handles Edge/Opera partitioned cookies)
  const activeTab = tabContext?.tabId ? tabContext : await findAuthenticatedMoodleTab(settings);
  if (!activeTab?.tabId) {
    throw new AuthRequiredError();
  }

  const tabRes = await chrome.tabs.sendMessage(activeTab.tabId, {
    type: 'TAB_FETCH_HTML',
    url: targetUrl
  });
  if (!tabRes?.ok) {
    throw new Error(tabRes?.error || `Error consultando ${targetUrl} desde la pestaña`);
  }
  if (isAuthRedirectUrl(tabRes.url) || isHtmlUnauthenticated(tabRes.html, tabRes.url)) {
    throw new AuthRequiredError();
  }
  if (tabRes.status >= 400) {
    throw new Error(`HTTP ${tabRes.status} al consultar ${targetUrl}`);
  }
  return { url: tabRes.url, html: tabRes.html, tabId: activeTab.tabId, preferTabFetch: true };
}

async function callMoodleAjax(baseUrl, sesskey, methodname, args, settings, tabContext = null) {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  const endpoint = `${cleanBase}/lib/ajax/service.php?sesskey=${encodeURIComponent(sesskey)}&info=${encodeURIComponent(methodname)}`;
  const body = [{ index: 0, methodname, args }];

  let json = null;
  let finalUrl = endpoint;

  if (tabContext?.preferTabFetch && tabContext?.tabId) {
    const tabRes = await chrome.tabs.sendMessage(tabContext.tabId, {
      type: 'TAB_MOODLE_AJAX',
      endpoint,
      body
    });
    if (!tabRes?.ok) throw new Error(tabRes?.error || `Error AJAX ${methodname}`);
    finalUrl = tabRes.url || endpoint;
    json = tabRes.json;
  } else {
    const res = await fetch(endpoint, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    finalUrl = res.url;
    if (isAuthRedirectUrl(finalUrl)) {
      throw new AuthRequiredError();
    }
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} en AJAX ${methodname}`);
    }
    json = await res.json();
  }

  if (isAuthRedirectUrl(finalUrl)) {
    throw new AuthRequiredError();
  }

  const item = Array.isArray(json) ? json[0] : json;
  if (!item) {
    throw new Error(`Respuesta vacía de ${methodname}`);
  }
  if (item.error) {
    const code = item.exception?.errorcode || '';
    if (/requirelogin|invalidsesskey|servicerequireslogin/i.test(code)) {
      throw new AuthRequiredError(item.exception?.message || 'Sesión expirada');
    }
    throw new Error(item.exception?.message || `Error Moodle AJAX (${methodname})`);
  }
  return item.data;
}

async function mapWithConcurrency(items, concurrency, fn, { optional = false } = {}) {
  const results = new Array(items.length);
  let idx = 0;
  async function worker() {
    while (idx < items.length) {
      const current = idx++;
      try {
        results[current] = await fn(items[current], current);
      } catch (err) {
        if (!optional) throw err;
        results[current] = { __error: err?.message || String(err) };
      }
    }
  }
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, () => worker());
  await Promise.all(workers);
  return results;
}

async function fetchCourseTeachers(baseUrl, universityId, courseId, cachedTeachersMap, forceFullRefresh, settings, tabContext) {
  const cacheKey = `${universityId}_${courseId}`;
  const cached = cachedTeachersMap[cacheKey];
  if (!forceFullRefresh && cached && Date.now() - cached.fetchedAt < TEACHER_CACHE_TTL_MS) {
    return cached.teachers;
  }

  const combined = new Map();
  const addAll = (list) => {
    for (const t of list || []) {
      const key = (t.name || '').toLowerCase();
      if (key && !combined.has(key)) combined.set(key, t);
    }
  };

  try {
    const { html } = await fetchMoodleHtml(baseUrl, `/course/info.php?id=${courseId}`, settings, tabContext);
    const infoTeachers = await parseHtml('parseCourseTeachers', html, baseUrl);
    addAll(infoTeachers);
  } catch {
    // Continue to participants page
  }

  try {
    const { html } = await fetchMoodleHtml(baseUrl, `/user/index.php?id=${courseId}`, settings, tabContext);
    const partTeachers = await parseHtml('parseCourseTeachers', html, baseUrl);
    addAll(partTeachers);
  } catch {
    // Participants list can be hidden for students
  }

  const teachers = Array.from(combined.values());
  cachedTeachersMap[cacheKey] = {
    teachers,
    fetchedAt: Date.now()
  };
  return teachers;
}

async function updateBadge(text, color) {
  try {
    await chrome.action.setBadgeText({ text: String(text || '') });
    if (color) {
      await chrome.action.setBadgeBackgroundColor({ color });
    }
  } catch {
    // Ignore badge errors
  }
}

function getApiHeaders(settings) {
  const headers = { 'Content-Type': 'application/json' };
  if (settings.syncToken) {
    headers['X-Campus-Sync-Token'] = settings.syncToken;
  }
  return headers;
}

async function checkRemoteHealth(settings) {
  const apiBaseUrl = (await resolveApiBaseUrl(settings)).replace(/\/+$/, '');
  if (!settings.syncToken) {
    return { connected: false, missingToken: true, error: 'Falta token de goapp' };
  }
  try {
    const res = await fetch(`${apiBaseUrl}/api/campus/sync-status`, {
      method: 'GET',
      headers: getApiHeaders(settings)
    });
    if (res.status === 401) {
      return { connected: false, invalidToken: true, error: 'Token inválido' };
    }
    if (!res.ok) {
      return { connected: false, error: `HTTP ${res.status}` };
    }
    const data = await res.json();
    return { connected: true, data };
  } catch (err) {
    return { connected: false, error: err?.message || 'Sin conexión' };
  }
}

async function postToGoApp(settings, payload) {
  if (!settings.syncToken) {
    throw new Error('Configura el token de vinculación de goapp para sincronizar en la nube.');
  }
  const apiBaseUrl = (await resolveApiBaseUrl(settings)).replace(/\/+$/, '');
  const res = await fetch(`${apiBaseUrl}/api/campus/sync`, {
    method: 'POST',
    headers: getApiHeaders(settings),
    body: JSON.stringify(payload)
  });
  const data = await res.json().catch(() => null);
  if (res.status === 409 && data?.requiresFullSnapshot) {
    const err = new Error(data.error || 'Se requiere sincronización completa');
    err.requiresFullSnapshot = true;
    throw err;
  }
  if (!res.ok || data?.ok !== true) {
    throw new Error(`goapp HTTP ${res.status}: ${data?.error || ''}`);
  }
  return data;
}

async function reportSyncStatusToGoApp(settings, statusPayload) {
  if (!settings.syncToken) return;
  const apiBaseUrl = (await resolveApiBaseUrl(settings)).replace(/\/+$/, '');
  try {
    await fetch(`${apiBaseUrl}/api/campus/sync-status`, {
      method: 'POST',
      headers: getApiHeaders(settings),
      body: JSON.stringify(statusPayload)
    });
  } catch {
    // Server may be temporarily unreachable
  }
}

async function notifyStaleSession(title, message) {
  try {
    const { lastAuthNotifiedAt = 0 } = await chrome.storage.local.get('lastAuthNotifiedAt');
    if (Date.now() - lastAuthNotifiedAt < AUTH_NOTIF_COOLDOWN_MS) return;

    await chrome.notifications.create(NOTIF_AUTH_ID, {
      type: 'basic',
      iconUrl: chrome.runtime.getURL('icons/icon-128.png'),
      title,
      message,
      priority: 2
    });
    await chrome.storage.local.set({ lastAuthNotifiedAt: Date.now() });
  } catch {
    // Ignore notification errors
  }
}

async function clearStaleNotification() {
  try {
    await chrome.notifications.clear(NOTIF_AUTH_ID);
    await chrome.storage.local.set({ lastAuthNotifiedAt: 0 });
  } catch {
    // Ignore
  }
}

let activeSync = null;
function runSync(options = {}) {
  if (activeSync) {
    if (options.forceFullRefresh && !activeSync.full) return activeSync.promise.then(() => runSync(options));
    return activeSync.promise;
  }
  const promise = extractAndSync(options).finally(() => { activeSync = null; });
  activeSync = { promise, full: Boolean(options.forceFullRefresh) };
  return promise;
}

async function extractAndSync({ forceFullRefresh = false, silent = false } = {}) {
  const settings = await getSettings();
  let baseUrl = resolveBaseUrl(settings);
  const university = getUniversityById(settings.universityId);

  if (!baseUrl) {
    await chrome.storage.session.set({ syncInProgress: false });
    return {
      ok: false,
      status: 'ERROR',
      message: 'Introduce la URL del Moodle de tu universidad.'
    };
  }

  try {
    await chrome.storage.session.set({ syncInProgress: true });
    // 1. Verify Moodle session (with automatic tab-delegated fallback if cookies are partitioned)
    let tabContext = await findAuthenticatedMoodleTab(settings);
    const myPage = await fetchMoodleHtml(baseUrl, '/my/', settings, tabContext);
    if (myPage.preferTabFetch) {
      tabContext = { ...(tabContext || {}), tabId: myPage.tabId, preferTabFetch: true };
    }

    let myInfo = await parseHtml('parseMyPage', myPage.html, baseUrl);
    if (myInfo.wwwroot && myInfo.wwwroot !== baseUrl) {
      baseUrl = myInfo.wwwroot;
      await chrome.storage.local.set({
        settings: {
          ...settings,
          detectedBaseUrl: baseUrl,
          detectedUniversityId: university.id
        }
      });
    }

    if (myInfo.isLoginPage || !myInfo.sesskey) {
      if (!tabContext?.sesskey) {
        throw new AuthRequiredError();
      }
      if (tabContext.wwwroot) baseUrl = tabContext.wwwroot;
      myInfo = {
        ...myInfo,
        isAuthenticated: true,
        isLoginPage: false,
        sesskey: tabContext.sesskey,
        userid: myInfo.userid || tabContext.userid,
        studentName: myInfo.studentName || tabContext.studentName
      };
    }

    const { sesskey, userid, studentName } = myInfo;

    // 2. Discover enrolled courses
    const coursesMap = new Map();
    const registerCourse = (c) => {
      if (!c?.id) return;
      const key = String(c.id);
      const existing = coursesMap.get(key) || {};
      coursesMap.set(key, {
        id: Number(c.id),
        fullname: c.fullname || existing.fullname || `Curso ${c.id}`,
        shortname: c.shortname || existing.shortname || '',
        viewurl: c.viewurl || existing.viewurl || `${baseUrl}/course/view.php?id=${c.id}`,
        teachers: existing.teachers || []
      });
    };

    for (const c of myInfo.courses || []) registerCourse(c);

    const warnings = [];
    let offset = 0;
    try {
      const seenPages = new Set();
      for (let pageCount = 0; pageCount < 6; pageCount++) {
        const data = await callMoodleAjax(
          baseUrl,
          sesskey,
          'core_course_get_enrolled_courses_by_timeline_classification',
          { offset, limit: 50, classification: 'all', sort: 'fullname' },
          settings,
          tabContext
        );
        if (!Array.isArray(data?.courses)) {
          if (offset === 0) throw new Error('Lista de cursos incompleta');
          break;
        }
        const page = data.courses;
        if (!page.length) break;
        const signature = page.map((c) => c.id).join(',');
        if (seenPages.has(signature)) break;
        seenPages.add(signature);
        page.forEach(registerCourse);
        if (page.length < 50) break;
        const next = Number(data.nextoffset);
        offset = next > offset ? next : offset + page.length;
      }
    } catch (err) {
      if (err instanceof AuthRequiredError) throw err;
      if (coursesMap.size === 0) {
        try {
          const page = await fetchMoodleHtml(baseUrl, '/my/courses.php', settings, tabContext);
          const listed = await parseHtml('parseCoursesPage', page.html, baseUrl);
          listed.forEach(registerCourse);
        } catch (fallbackErr) {
          if (fallbackErr instanceof AuthRequiredError) throw fallbackErr;
        }
        if (coursesMap.size === 0) {
          throw new Error('No se pudo obtener el listado de asignaturas.');
        }
        warnings.push(
          'Moodle no facilitó el listado paginado. Se han leído los cursos visibles en Mis cursos.'
        );
      }
    }

    const courses = Array.from(coursesMap.values());

    // 3. Fetch professors & per-course assignments/quizzes
    const { cachedCourseTeachers = {} } = await chrome.storage.local.get('cachedCourseTeachers');
    const courseTasks = [];

    await mapWithConcurrency(courses, 3, async (course) => {
      course.teachers = await fetchCourseTeachers(
        baseUrl,
        university.id,
        course.id,
        cachedCourseTeachers,
        forceFullRefresh,
        settings,
        tabContext
      );

      const activities = new Map();
      const mainCourseUrl = resolveTargetUrl(baseUrl, '/course/view.php?id=' + course.id);
      const extraSections = new Set();

      try {
        const mainPage = await fetchMoodleHtml(baseUrl, mainCourseUrl, settings, tabContext);
        const found = await parseHtml('parseCourseSections', mainPage.html, baseUrl, {
          courseId: course.id,
          pageUrl: mainPage.url
        });
        for (const t of found.tasks || []) activities.set(t.id, t);
        for (const secUrl of found.sections || []) {
          if (secUrl !== mainCourseUrl && secUrl !== mainPage.url) {
            extraSections.add(secUrl);
          }
        }
      } catch (err) {
        if (err instanceof AuthRequiredError) throw err;
      }

      if (extraSections.size > 0) {
        const sectionList = Array.from(extraSections).slice(0, 24);
        await mapWithConcurrency(
          sectionList,
          4,
          async (secUrl) => {
            try {
              const secPage = await fetchMoodleHtml(baseUrl, secUrl, settings, tabContext);
              const secFound = await parseHtml('parseCourseSections', secPage.html, baseUrl, {
                courseId: course.id,
                pageUrl: secPage.url
              });
              for (const t of secFound.tasks || []) activities.set(t.id, t);
            } catch (err) {
              if (err instanceof AuthRequiredError) throw err;
            }
          },
          { optional: true }
        );
      }

      const enrich = (item) => {
        const original = activities.get(item.id);
        activities.set(item.id, {
          ...original,
          ...item,
          dueDateText: original?.dueDateText || item.dueDateText,
          hiddenFromStudents: !!(original?.hiddenFromStudents || item.hiddenFromStudents)
        });
      };

      try {
        const assignPage = await fetchMoodleHtml(
          baseUrl,
          `/mod/assign/index.php?id=${course.id}`,
          settings,
          tabContext
        );
        const assigns = await parseHtml('parseCourseAssignments', assignPage.html, baseUrl, {
          courseId: course.id
        });
        assigns.forEach(enrich);
      } catch (err) {
        if (err instanceof AuthRequiredError) throw err;
      }

      try {
        const quizPage = await fetchMoodleHtml(
          baseUrl,
          `/mod/quiz/index.php?id=${course.id}`,
          settings,
          tabContext
        );
        const quizzes = await parseHtml('parseCourseQuizzes', quizPage.html, baseUrl, {
          courseId: course.id
        });
        quizzes.forEach(enrich);
      } catch (err) {
        if (err instanceof AuthRequiredError) throw err;
      }

      for (const item of activities.values()) {
        courseTasks.push({ ...item, courseName: course.fullname, teachers: course.teachers });
      }
    });


    await chrome.storage.local.set({ cachedCourseTeachers });

    // 4. Fetch Notifications (capped at 100 newest to prevent multi-year history hang)
    let rawNotifications = [];
    let unreadCount = null;
    if (userid) {
      try {
        const seenNotices = new Set();
        for (let offset = 0; offset < 100; offset += 50) {
          const notifData = await callMoodleAjax(
            baseUrl,
            sesskey,
            'message_popup_get_popup_notifications',
            { useridto: userid, newestfirst: true, limit: 50, offset },
            settings,
            tabContext
          );
          if (offset === 0 && typeof notifData?.unreadcount === 'number') {
            unreadCount = notifData.unreadcount;
          }
          const batch = notifData?.notifications || [];
          const fresh = batch.filter((n) => !seenNotices.has(n.id));
          if (!fresh.length) break;
          fresh.forEach((n) => seenNotices.add(n.id));
          rawNotifications.push(...fresh);
          if (batch.length < 50) break;
        }
      } catch {
        // Fallback below
      }
    }

    if (rawNotifications.length === 0) {
      try {
        const notifPage = await fetchMoodleHtml(baseUrl, '/message/output/popup/notifications.php', settings, tabContext);
        rawNotifications = await parseHtml('parseNotificationsPage', notifPage.html, baseUrl);
      } catch {
        // Ignore
      }
    }

    const notifications = [];
    for (const n of rawNotifications) {
      let fulltext = n.smallmessage || '';
      let links = [];
      if (n.fullmessagehtml) {
        try {
          const stripped = await parseHtml('stripHtmlFragment', n.fullmessagehtml, baseUrl);
          if (stripped?.text) fulltext = stripped.text;
          links = stripped?.links || [];
        } catch {
          // Keep smallmessage
        }
      } else if (n.fullmessage) {
        fulltext = n.fullmessage;
      }

      notifications.push({
        id: n.id,
        subject: n.subject || '',
        smallmessage: n.smallmessage || '',
        fulltext,
        fullmessagehtml: n.fullmessagehtml || '',
        links,
        timecreated: n.timecreated || null,
        timeago: n.timepretty || n.timeago || '',
        read: Boolean(n.read),
        userfromfullname: n.userfromfullname || '',
        contexturl: n.contexturl || links[0]?.href || '',
        contexturlname: n.contexturlname || '',
        component: n.component || '',
        eventtype: n.eventtype || ''
      });
    }

    // 5. Fetch Calendar Action Events + Upcoming Calendar HTML
    const timelineEvents = [];
    try {
      const nowSec = Math.floor(Date.now() / 1000);
      const allEvents = new Map();
      let aftereventid = 0;
      for (let pageCount = 0; pageCount < 5; pageCount++) {
        const eventsData = await callMoodleAjax(
          baseUrl,
          sesskey,
          'core_calendar_get_action_events_by_timesort',
          {
            limitnum: 50,
            aftereventid,
            timesortfrom: nowSec - 45 * 24 * 3600,
            timesortto: nowSec + 180 * 24 * 3600,
            limittononsuspendedevents: true
          },
          settings,
          tabContext
        );
        const batch = eventsData?.events || [];
        const previousCount = allEvents.size;
        batch.forEach((event) => allEvents.set(event.id, event));
        if (batch.length < 50 || previousCount === allEvents.size) break;
        aftereventid = batch[batch.length - 1].id;
      }
      for (const ev of allEvents.values()) {
        timelineEvents.push({
          id: `tl_${ev.id}`,
          type: ev.modulename || ev.eventtype || 'timeline',
          title: ev.name || ev.activityname || '',
          description: ev.description || '',
          courseId: ev.course?.id || null,
          courseName: ev.course?.fullname || '',
          url: ev.action?.url || ev.url || '',
          timesort: ev.timesort || ev.timestart || null,
          dueDateFormatted: ev.formattedtime || '',
          actionable: Boolean(ev.action?.actionable),
          actionName: ev.action?.name || '',
          eventtype: ev.eventtype || '',
          hiddenFromStudents:
            ev.visible === 0 || ev.visible === false || ev.eventtype === 'gradingdue'
        });
      }
    } catch (err) {
      if (err instanceof AuthRequiredError) throw err;
      warnings.push('Moodle no devolvió la agenda completa. Se conservan las actividades leídas en sus secciones.');
    }

    let upcomingCalendarEvents = [];
    try {
      const calPage = await fetchMoodleHtml(baseUrl, '/calendar/view.php?view=upcoming', settings, tabContext);
      upcomingCalendarEvents = await parseHtml('parseUpcomingCalendar', calPage.html, baseUrl);
    } catch {
      // Optional
    }

    // 6. Enrich assignment details incrementally (only fetch uncached or changed URLs unless forceFullRefresh)
    const { cachedAssignmentDetails = {}, lastDeltaMeta = null } = await chrome.storage.local.get([
      'cachedAssignmentDetails',
      'lastDeltaMeta',
    ]);
    const rawPreFingerprints = buildLocalSnapshotFingerprints({
      courseTasks,
      timelineEvents,
      notifications,
      upcomingCalendarEvents,
      assignmentDetails: [],
    });

    const assignUrlsSet = new Set();
    const urlItemFingerprints = new Map();
    const urlNeedsDetail = new Set();

    for (const t of [...courseTasks, ...timelineEvents]) {
      if (t.url && /\/mod\/assign\/view\.php\?id=\d+/.test(t.url)) {
        assignUrlsSet.add(t.url);
        urlItemFingerprints.set(
          t.url,
          [
            t.title || '',
            t.dueDateText || t.dueDateFormatted || '',
            t.submissionStatus || t.actionName || ''
          ].join('|')
        );
        if (!t.submissionStatus || !(t.dueDateText || t.dueDateFormatted)) {
          urlNeedsDetail.add(t.url);
        }
      }
    }
    for (const n of notifications.slice(0, 25)) {
      if (n.contexturl && /\/mod\/assign\/view\.php\?id=\d+/.test(n.contexturl)) {
        assignUrlsSet.add(n.contexturl);
        if (!urlItemFingerprints.has(n.contexturl)) {
          urlNeedsDetail.add(n.contexturl);
        }
      }
    }

    const assignUrls = Array.from(assignUrlsSet).sort(
      (a, b) => Number(urlNeedsDetail.has(b)) - Number(urlNeedsDetail.has(a))
    );
    const urlsToFetch = [];
    const reusedDetails = [];
    const DETAIL_REUSE_TTL_MS = 30 * 60 * 1000;
    const MAX_DETAIL_FETCHES_PER_SYNC = 20;

    for (const url of assignUrls) {
      const cached = cachedAssignmentDetails[url];
      const itemSig = urlItemFingerprints.get(url) || '';
      const isFresh =
        cached &&
        cached.data &&
        (!forceFullRefresh || Date.now() - (cached.fetchedAt || 0) < DETAIL_REUSE_TTL_MS) &&
        cached.itemSig === itemSig;
      if (isFresh) {
        reusedDetails.push(cached.data);
      } else if (urlsToFetch.length < MAX_DETAIL_FETCHES_PER_SYNC && (urlNeedsDetail.has(url) || urlsToFetch.length < 10)) {
        urlsToFetch.push(url);
      } else if (cached?.data) {
        reusedDetails.push(cached.data);
      }
    }

    const detailResults =
      urlsToFetch.length > 0
        ? await mapWithConcurrency(
            urlsToFetch,
            3,
            async (url) => {
              const page = await fetchMoodleHtml(baseUrl, url, settings, tabContext);
              return await parseHtml('parseAssignmentDetail', page.html, baseUrl, { url });
            },
            { optional: true }
          )
        : [];

    const fetchedDetails = detailResults.filter(d => d && !d.__error);
    if (fetchedDetails.length < detailResults.length) warnings.push('Faltan detalles de ' + (detailResults.length - fetchedDetails.length) + ' actividades. Se conserva su ficha de sección.');
    const nowDetailTs = Date.now();
    for (const d of fetchedDetails) {
      if (d?.url) {
        cachedAssignmentDetails[d.url] = {
          data: d,
          itemSig: urlItemFingerprints.get(d.url) || '',
          fetchedAt: nowDetailTs,
        };
      }
    }
    await chrome.storage.local.set({ cachedAssignmentDetails });

    const assignmentDetails = [...reusedDetails, ...fetchedDetails];

    const payload = {
      source: 'campus_sync_extension',
      university: {
        id: university.id,
        name: university.name,
        shortName: university.shortName
      },
      portalUrl: baseUrl,
      overwrite: true,
      syncedAt: new Date().toISOString(),
      student: {
        userid,
        name: studentName
      },
      unreadNotificationCount: unreadCount,
      courses,
      notifications,
      courseTasks,
      timelineEvents,
      upcomingCalendarEvents,
      assignmentDetails
    };

    // Re-read latest settings right before remote push in case the user saved their token while Moodle extraction was running
    const latestSettings = await getSettings();
    const resolvedApiBaseUrl = await resolveApiBaseUrl(latestSettings);
    const effectiveSettings = { ...latestSettings, apiBaseUrl: resolvedApiBaseUrl };
    const nextFingerprints = buildLocalSnapshotFingerprints(payload);
    const sameContext =
      lastDeltaMeta &&
      lastDeltaMeta.universityId === university.id &&
      lastDeltaMeta.apiBaseUrl === resolvedApiBaseUrl &&
      lastDeltaMeta.remoteConnected === true;
    const localDelta = sameContext
      ? computeLocalDelta(lastDeltaMeta.fingerprints || {}, nextFingerprints)
      : { added: Object.keys(nextFingerprints).length, modified: 0, unchanged: 0, removed: 0, hasChanges: true };

    // 7. Subtract unchanged items and skip remote calls completely when 0 changes & heartbeat is still fresh
    let remoteResult = null;
    let remoteConnected = false;
    let remoteError = null;
    let skippedRemoteDueToZeroDelta = false;
    const lastRemoteSyncMs = lastDeltaMeta?.lastRemoteAt
      ? new Date(lastDeltaMeta.lastRemoteAt).getTime()
      : lastDeltaMeta?.updatedAt
      ? new Date(lastDeltaMeta.updatedAt).getTime()
      : 0;
    const heartbeatStillFresh =
      Number.isFinite(lastRemoteSyncMs) &&
      Date.now() - lastRemoteSyncMs < HEARTBEAT_MIN_INTERVAL_MS;

    try {
      if (!forceFullRefresh && sameContext && !localDelta.hasChanges) {
        if (silent && heartbeatStillFresh) {
          // 0 cambios locales y último latido reciente (<25 min): 0 peticiones HTTP, 0 lecturas en Firestore
          skippedRemoteDueToZeroDelta = true;
          remoteConnected = true;
        } else {
          try {
            remoteResult = await postToGoApp(effectiveSettings, {
              deltaHeartbeat: true,
              university: payload.university,
              syncedAt: payload.syncedAt,
              unreadNotificationCount: unreadCount,
              unchangedCount: localDelta.unchanged,
            });
            remoteConnected = true;
          } catch (hbErr) {
            if (hbErr?.requiresFullSnapshot) {
              remoteResult = await postToGoApp(effectiveSettings, payload);
              remoteConnected = true;
            } else {
              throw hbErr;
            }
          }
        }
      } else {
        remoteResult = await postToGoApp(effectiveSettings, payload);
        remoteConnected = true;
      }
    } catch (err) {
      remoteError = err?.message || String(err);
    }

    const summary = {
      status: remoteConnected ? 'OK' : 'ERROR',
      message: remoteError,
      warnings,
      syncedAt: payload.syncedAt,
      universityId: university.id,
      universityName: university.shortName,
      studentName: payload.student.name,
      coursesCount: courses.length,
      notificationsCount: notifications.length,
      tasksCount: remoteResult?.summary?.total_tasks ?? (courseTasks.length + timelineEvents.length),
      pendingTasksCount: remoteResult?.summary?.pending_tasks ?? null,
      newlyEvaluated: remoteResult?.summary?.newly_evaluated ?? 0,
      changedCount: localDelta.added + localDelta.modified + localDelta.removed,
      hasChanges: Boolean(localDelta.hasChanges || forceFullRefresh),
      aiCallsMade: remoteResult?.summary?.ai_calls_made ?? 0,
      aiCallsSaved: remoteResult?.summary?.ai_calls_saved ?? localDelta.unchanged,
      unreadNotificationCount: unreadCount,
      remoteConnected,
      skippedRemoteDueToZeroDelta,
      remoteError
    };

    // Clear activeSync & session busy flag BEFORE writing lastSyncState so storage.onChanged listeners see syncInProgress: false
    activeSync = null;
    await chrome.storage.session.set({ syncInProgress: false });

    await chrome.storage.local.set({
      lastSyncState: summary,
      lastPayload: payload,
      lastDeltaMeta: {
        universityId: university.id,
        apiBaseUrl: resolvedApiBaseUrl,
        remoteConnected,
        fingerprints: remoteConnected ? nextFingerprints : lastDeltaMeta?.fingerprints || {},
        updatedAt: payload.syncedAt,
        lastRemoteAt:
          remoteConnected && !skippedRemoteDueToZeroDelta
            ? payload.syncedAt
            : lastDeltaMeta?.lastRemoteAt || lastDeltaMeta?.updatedAt || payload.syncedAt,
      }
    });

    const badgeCount = summary.pendingTasksCount ?? notifications.length;
    await updateBadge(remoteConnected ? (badgeCount > 0 ? String(badgeCount) : 'OK') : 'ERR', remoteConnected ? '#16A34A' : '#DC2626');
    await clearStaleNotification();
    // Solo notificar a las pestañas web cuando realmente hubo cambios (evita refetches vacíos en Firestore)
    if (remoteConnected && !skippedRemoteDueToZeroDelta) {
      await notifyGoAppTabsSyncCompleted(summary, resolvedApiBaseUrl);
    }

    return { ok: remoteConnected, status: summary.status, message: remoteError, summary };
  } catch (err) {
    activeSync = null;
    await chrome.storage.session.set({ syncInProgress: false });
    await chrome.storage.local.remove('lastDeltaMeta');
    const attemptedAt = new Date().toISOString();
    if (err instanceof AuthRequiredError) {
      const authState = {
        status: 'AUTH_REQUIRED',
        syncedAt: attemptedAt,
        isStale: true,
        universityId: university.id,
        message: `Sesión cerrada en ${university.shortName}: los resultados están desactualizados. Inicia sesión para reanudar.`
      };
      await chrome.storage.local.set({ lastSyncState: authState });
      await updateBadge('!', '#D97706');
      await reportSyncStatusToGoApp(settings, {
        status: 'AUTH_REQUIRED',
        is_stale: true,
        reason: authState.message,
        attempted_at: attemptedAt,
        universityId: university.id
      });
      await notifyStaleSession(
        `${university.shortName}: sesión cerrada (datos desactualizados)`,
        'No se ha podido actualizar porque se cerró la sesión. Haz clic aquí para volver a iniciar sesión.'
      );
      return { ok: false, status: 'AUTH_REQUIRED', message: authState.message };
    }

    const errState = {
      status: 'ERROR',
      syncedAt: attemptedAt,
      isStale: true,
      universityId: university.id,
      message: err?.message || String(err)
    };
    await chrome.storage.local.set({ lastSyncState: errState });
    await updateBadge('ERR', '#DC2626');
    await reportSyncStatusToGoApp(settings, {
      status: 'ERROR',
      is_stale: true,
      reason: `Error al sincronizar (datos desactualizados): ${errState.message}`,
      attempted_at: attemptedAt,
      universityId: university.id
    });
    await notifyStaleSession(
      `${university.shortName}: error al actualizar (datos desactualizados)`,
      `No se completó la actualización: ${errState.message}`
    );
    return { ok: false, status: 'ERROR', message: errState.message };
  } finally {
    await chrome.storage.session.set({ syncInProgress: false });
  }
}

async function configureAlarm() {
  const settings = await getSettings();
  await chrome.alarms.clear(ALARM_NAME);
  if (settings.autoSyncEnabled) {
    const periodInMinutes = Math.max(5, Number(settings.syncIntervalMinutes) || 15);
    await chrome.alarms.create(ALARM_NAME, { periodInMinutes });
  }
}

async function openUniversityLogin() {
  const settings = await getSettings();
  const baseUrl = resolveBaseUrl(settings) || 'https://www.aulavirtual.urjc.es/moodle';
  const originPattern = `${new URL(baseUrl).origin}/*`;
  const tabs = await chrome.tabs.query({ url: originPattern });
  if (tabs.length > 0) {
    await chrome.tabs.update(tabs[0].id, { active: true });
    await chrome.windows.update(tabs[0].windowId, { focused: true });
  } else {
    await chrome.tabs.create({ url: `${baseUrl}/my/` });
  }
}

chrome.notifications.onClicked.addListener(async (notificationId) => {
  if (notificationId === NOTIF_AUTH_ID) {
    await openUniversityLogin();
    await chrome.notifications.clear(notificationId);
  }
});

chrome.runtime.onInstalled.addListener(async () => {
  await configureAlarm();
});

chrome.runtime.onStartup.addListener(async () => {
  await configureAlarm();
});

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === ALARM_NAME) {
    await runSync({ silent: true });
  }
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  (async () => {
    try {
      switch (message?.type) {
        case 'REGISTER_APP_ORIGIN': {
          const origin = await rememberAppOrigin(message.apiBaseUrl);
          sendResponse({ ok: true, apiBaseUrl: origin || DEFAULT_API_BASE_URL });
          break;
        }
        case 'SYNC_NOW': {
          if (message.apiBaseUrl) {
            await rememberAppOrigin(message.apiBaseUrl);
          }
          const result = await runSync({
            forceFullRefresh: Boolean(message.forceFullRefresh),
            silent: Boolean(message.silent)
          });
          sendResponse(result);
          break;
        }
        case 'GET_STATUS': {
          if (message.apiBaseUrl) {
            await rememberAppOrigin(message.apiBaseUrl);
          }
          const settings = await getSettings();
          const resolvedOrigin = await resolveApiBaseUrl(settings);
          const effectiveSettings = { ...settings, apiBaseUrl: resolvedOrigin };
          const { lastSyncState = null } = await chrome.storage.local.get('lastSyncState');
          const syncInProgress = Boolean(activeSync);
          const remoteHealth = message.checkHealth ? await checkRemoteHealth(effectiveSettings) : null;
          sendResponse({
            ok: true,
            settings: effectiveSettings,
            lastSyncState,
            syncInProgress,
            remoteHealth,
            hasCachedPayload: Boolean(lastSyncState?.coursesCount != null)
          });
          break;
        }
        case 'UPDATE_SETTINGS': {
          const current = await getSettings();
          const resolvedOrigin = await resolveApiBaseUrl({
            ...current,
            ...(message.settings || {})
          });
          const next = {
            ...current,
            ...(message.settings || {}),
            apiBaseUrl: resolvedOrigin
          };
          if (message.settings?.universityId && message.settings.universityId !== current.universityId) {
            next.detectedBaseUrl = '';
            next.detectedUniversityId = '';
          }
          const credentialsChanged =
            next.syncToken !== current.syncToken || next.apiBaseUrl !== current.apiBaseUrl;
          if (credentialsChanged) {
            await chrome.storage.local.remove('lastDeltaMeta');
            const { lastSyncState } = await chrome.storage.local.get('lastSyncState');
            if (lastSyncState && !lastSyncState.remoteConnected && lastSyncState.status === 'ERROR') {
              await chrome.storage.local.set({
                lastSyncState: {
                  ...lastSyncState,
                  status: lastSyncState.coursesCount != null ? 'OK' : 'IDLE',
                  message: null,
                  remoteError: null
                }
              });
            }
          }
          await chrome.storage.local.set({ settings: next });
          await configureAlarm();
          sendResponse({ ok: true, settings: next });
          break;
        }
        case 'OPEN_LOGIN': {
          await openUniversityLogin();
          sendResponse({ ok: true });
          break;
        }
        case 'MOODLE_SESSION_ACTIVE': {
          const settings = await getSettings();
          const detected = detectUniversityFromUrl(message.context?.url);
          if (detected && message.context?.wwwroot) {
            const updated = {
              ...settings,
              universityId: detected.id,
              detectedBaseUrl: message.context.wwwroot,
              detectedUniversityId: detected.id
            };
            await chrome.storage.local.set({ settings: updated });
          }

          await clearStaleNotification();
          const { lastSyncState } = await chrome.storage.local.get('lastSyncState');
          const lastAt = lastSyncState?.syncedAt ? new Date(lastSyncState.syncedAt).getTime() : 0;
          const stale = Date.now() - lastAt > MOODLE_SESSION_COOLDOWN_MS;
          if (!lastSyncState || lastSyncState.status === 'AUTH_REQUIRED' || stale) {
            const result = await runSync({ silent: true });
            sendResponse(result);
          } else {
            await updateBadge(
              lastSyncState.pendingTasksCount > 0 ? String(lastSyncState.pendingTasksCount) : 'OK',
              lastSyncState.remoteConnected ? '#16A34A' : '#2563EB'
            );
            sendResponse({ ok: true, skipped: true });
          }
          break;
        }
        case 'DOWNLOAD_JSON': {
          const { lastPayload } = await chrome.storage.local.get('lastPayload');
          if (!lastPayload) {
            sendResponse({ ok: false, error: 'Aún no hay datos sincronizados.' });
            break;
          }
          const jsonStr = JSON.stringify(lastPayload, null, 2);
          const dataUrl = `data:application/json;charset=utf-8,${encodeURIComponent(jsonStr)}`;
          await chrome.downloads.download({
            url: dataUrl,
            filename: 'campus_sync_registro.json',
            saveAs: true
          });
          sendResponse({ ok: true });
          break;
        }
        default:
          sendResponse({ ok: false, error: `Tipo de mensaje desconocido: ${message?.type}` });
      }
    } catch (err) {
      sendResponse({ ok: false, error: err?.message || String(err) });
    }
  })();
  return true;
});
