import {
  UNIVERSITIES,
  getUniversityById,
  detectUniversityFromUrl
} from '../shared/universities.js';

const DEFAULT_API_BASE_URL = 'http://localhost:3000';
const ALARM_NAME = 'campus-sync-auto';
const NOTIF_AUTH_ID = 'campus-sync-auth-expired';
const TEACHER_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const AUTH_NOTIF_COOLDOWN_MS = 60 * 60 * 1000;

class AuthRequiredError extends Error {
  constructor(message = 'Se requiere iniciar sesión en el Aula Virtual') {
    super(message);
    this.name = 'AuthRequiredError';
  }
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

async function mapWithConcurrency(items, concurrency, fn) {
  const results = new Array(items.length);
  let idx = 0;
  async function worker() {
    while (idx < items.length) {
      const current = idx++;
      try {
        results[current] = await fn(items[current], current);
      } catch (err) {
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
  const apiBaseUrl = (settings.apiBaseUrl || DEFAULT_API_BASE_URL).replace(/\/+$/, '');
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
  const apiBaseUrl = (settings.apiBaseUrl || DEFAULT_API_BASE_URL).replace(/\/+$/, '');
  const res = await fetch(`${apiBaseUrl}/api/campus/sync`, {
    method: 'POST',
    headers: getApiHeaders(settings),
    body: JSON.stringify(payload)
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`goapp HTTP ${res.status}: ${errText}`);
  }
  return await res.json();
}

async function reportSyncStatusToGoApp(settings, statusPayload) {
  if (!settings.syncToken) return;
  const apiBaseUrl = (settings.apiBaseUrl || DEFAULT_API_BASE_URL).replace(/\/+$/, '');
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

async function runSync({ forceFullRefresh = false, silent = false } = {}) {
  const { syncInProgress } = await chrome.storage.session.get('syncInProgress');
  if (syncInProgress) {
    return { ok: false, status: 'BUSY', message: 'Sincronización ya en curso...' };
  }

  await chrome.storage.session.set({ syncInProgress: true });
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

    for (const classification of ['inprogress', 'all']) {
      try {
        const data = await callMoodleAjax(
          baseUrl,
          sesskey,
          'core_course_get_enrolled_courses_by_timeline_classification',
          { offset: 0, limit: 50, classification, sort: 'fullname' },
          settings,
          tabContext
        );
        for (const c of data?.courses || []) registerCourse(c);
        if ((data?.courses || []).length > 0 && classification === 'inprogress') break;
      } catch {
        // Fallback to HTML below
      }
    }

    if (coursesMap.size === 0) {
      try {
        const coursesPage = await fetchMoodleHtml(baseUrl, '/my/courses.php', settings, tabContext);
        const parsedCourses = await parseHtml('parseCoursesPage', coursesPage.html, baseUrl);
        for (const c of parsedCourses) registerCourse(c);
      } catch {
        // Continue with discovered courses
      }
    }

    const courses = Array.from(coursesMap.values());

    // 3. Fetch professors & per-course assignments/quizzes
    const { cachedCourseTeachers = {} } = await chrome.storage.local.get('cachedCourseTeachers');
    const courseTasks = [];

    await mapWithConcurrency(courses, 2, async (course) => {
      course.teachers = await fetchCourseTeachers(
        baseUrl,
        university.id,
        course.id,
        cachedCourseTeachers,
        forceFullRefresh,
        settings,
        tabContext
      );

      try {
        const assignPage = await fetchMoodleHtml(baseUrl, `/mod/assign/index.php?id=${course.id}`, settings, tabContext);
        const assigns = await parseHtml('parseCourseAssignments', assignPage.html, baseUrl, {
          courseId: course.id
        });
        for (const a of assigns) {
          courseTasks.push({
            ...a,
            courseName: course.fullname,
            teachers: course.teachers
          });
        }
      } catch {
        // No assignments module
      }

      try {
        const quizPage = await fetchMoodleHtml(baseUrl, `/mod/quiz/index.php?id=${course.id}`, settings, tabContext);
        const quizzes = await parseHtml('parseCourseQuizzes', quizPage.html, baseUrl, {
          courseId: course.id
        });
        for (const q of quizzes) {
          courseTasks.push({
            ...q,
            courseName: course.fullname,
            teachers: course.teachers
          });
        }
      } catch {
        // No quizzes module
      }
    });

    await chrome.storage.local.set({ cachedCourseTeachers });

    // 4. Fetch Notifications
    let rawNotifications = [];
    let unreadCount = null;
    if (userid) {
      try {
        for (const offset of [0, 50]) {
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
          rawNotifications.push(...batch);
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
      const eventsData = await callMoodleAjax(
        baseUrl,
        sesskey,
        'core_calendar_get_action_events_by_timesort',
        {
          limitnum: 50,
          timesortfrom: nowSec - 45 * 24 * 3600,
          timesortto: nowSec + 180 * 24 * 3600,
          limittononsuspendedevents: true
        },
        settings,
        tabContext
      );
      for (const ev of eventsData?.events || []) {
        timelineEvents.push({
          id: `tl_${ev.id}`,
          type: ev.modulename || ev.eventtype || 'timeline',
          title: ev.name || ev.activityname || '',
          description: ev.description || '',
          courseId: ev.course?.id || null,
          courseName: ev.course?.fullname || '',
          url: ev.url || ev.action?.url || '',
          timesort: ev.timesort || ev.timestart || null,
          dueDateFormatted: ev.formattedtime || '',
          actionable: Boolean(ev.action?.actionable),
          actionName: ev.action?.name || ''
        });
      }
    } catch {
      // Optional
    }

    let upcomingCalendarEvents = [];
    try {
      const calPage = await fetchMoodleHtml(baseUrl, '/calendar/view.php?view=upcoming', settings, tabContext);
      upcomingCalendarEvents = await parseHtml('parseUpcomingCalendar', calPage.html, baseUrl);
    } catch {
      // Optional
    }

    // 6. Enrich assignment details (up to 15)
    const assignUrlsSet = new Set();
    for (const n of notifications) {
      if (n.contexturl && /\/mod\/assign\/view\.php\?id=\d+/.test(n.contexturl)) {
        assignUrlsSet.add(n.contexturl);
      }
    }
    for (const t of [...courseTasks, ...timelineEvents]) {
      if (t.url && /\/mod\/assign\/view\.php\?id=\d+/.test(t.url)) {
        assignUrlsSet.add(t.url);
      }
    }

    const assignUrls = Array.from(assignUrlsSet).slice(0, 15);
    const assignmentDetails = (
      await mapWithConcurrency(assignUrls, 2, async (url) => {
        const page = await fetchMoodleHtml(baseUrl, url, settings, tabContext);
        return await parseHtml('parseAssignmentDetail', page.html, baseUrl, { url });
      })
    ).filter((d) => d && !d.__error);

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

    // 7. Send to goapp Cloud API
    let remoteResult = null;
    let remoteConnected = false;
    let remoteError = null;
    try {
      remoteResult = await postToGoApp(settings, payload);
      remoteConnected = true;
    } catch (err) {
      remoteError = err?.message || String(err);
    }

    const summary = {
      status: 'OK',
      syncedAt: payload.syncedAt,
      universityId: university.id,
      universityName: university.shortName,
      studentName: payload.student.name,
      coursesCount: courses.length,
      notificationsCount: notifications.length,
      tasksCount: remoteResult?.summary?.total_tasks ?? (courseTasks.length + timelineEvents.length),
      pendingTasksCount: remoteResult?.summary?.pending_tasks ?? null,
      newlyEvaluated: remoteResult?.summary?.newly_evaluated ?? 0,
      unreadNotificationCount: unreadCount,
      remoteConnected,
      remoteError
    };

    await chrome.storage.local.set({
      lastSyncState: summary,
      lastPayload: payload
    });

    const badgeCount = summary.pendingTasksCount ?? notifications.length;
    await updateBadge(badgeCount > 0 ? String(badgeCount) : 'OK', remoteConnected ? '#16A34A' : '#2563EB');
    await clearStaleNotification();

    return { ok: true, summary, payload };
  } catch (err) {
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
        case 'SYNC_NOW': {
          const result = await runSync({
            forceFullRefresh: Boolean(message.forceFullRefresh),
            silent: false
          });
          sendResponse(result);
          break;
        }
        case 'GET_STATUS': {
          const settings = await getSettings();
          const { lastSyncState = null, lastPayload = null } = await chrome.storage.local.get([
            'lastSyncState',
            'lastPayload'
          ]);
          const { syncInProgress = false } = await chrome.storage.session.get('syncInProgress');
          const remoteHealth = await checkRemoteHealth(settings);
          sendResponse({
            ok: true,
            settings,
            lastSyncState,
            syncInProgress,
            remoteHealth,
            hasCachedPayload: Boolean(lastPayload)
          });
          break;
        }
        case 'UPDATE_SETTINGS': {
          const current = await getSettings();
          const next = { ...current, ...(message.settings || {}) };
          if (message.settings?.universityId && message.settings.universityId !== current.universityId) {
            next.detectedBaseUrl = '';
            next.detectedUniversityId = '';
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
          const stale = Date.now() - lastAt > 10 * 60 * 1000;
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
