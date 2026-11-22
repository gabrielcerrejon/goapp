let activeBaseUrl = 'https://www.aulavirtual.urjc.es/moodle/';
const parser = new DOMParser();

function cleanText(text) {
  return (text || '').replace(/\s+/g, ' ').trim();
}

function toAbsoluteUrl(href) {
  if (!href) return '';
  try {
    return new URL(href, activeBaseUrl).href;
  } catch {
    return href;
  }
}

function extractCourseIdFromUrl(url) {
  if (!url) return null;
  const match = url.match(/[?&]id=(\d+)/);
  return match ? Number(match[1]) : null;
}

function parseDoc(html) {
  return parser.parseFromString(html || '', 'text/html');
}

function detectHiddenFromStudents(el, extraText = '') {
  if (!el) return false;
  if (
    el.classList?.contains('dimmed') ||
    el.classList?.contains('dimmed_text') ||
    Boolean(el.querySelector?.('a.dimmed, .dimmed, .dimmed_text, [data-action="hide"]'))
  ) {
    return true;
  }
  const text = `${cleanText(el.textContent)} ${cleanText(extraText)}`;
  return /(?:no mostrado a los estudiantes|oculto para (?:los )?estudiantes|hidden from students|disponible pero no visible)/i.test(
    text
  );
}

function parseMyPage(html) {
  const doc = parseDoc(html);

  let sesskey = null;
  const sessMatch =
    html.match(/"sesskey"\s*:\s*"([^"]+)"/) ||
    html.match(/sesskey=([A-Za-z0-9]+)/);
  if (sessMatch) {
    sesskey = sessMatch[1];
  } else {
    const sessInput = doc.querySelector('input[name="sesskey"]');
    if (sessInput) sesskey = sessInput.value;
  }

  let wwwroot = null;
  const wwwMatch = html.match(/"wwwroot"\s*:\s*"([^"]+)"/);
  if (wwwMatch) {
    wwwroot = wwwMatch[1].replace(/\\\//g, '/').replace(/\/+$/, '');
  }

  let userid = null;
  const userIdEl = doc.querySelector(
    '[data-userid], [data-user-id], #nav-notification-popover-container'
  );
  if (userIdEl) {
    const rawId = userIdEl.getAttribute('data-userid') || userIdEl.getAttribute('data-user-id');
    if (rawId && /^\d+$/.test(rawId)) userid = Number(rawId);
  }
  if (!userid) {
    const uidMatch =
      html.match(/"userid"\s*:\s*(\d+)/) ||
      html.match(/user\/profile\.php\?id=(\d+)/);
    if (uidMatch) userid = Number(uidMatch[1]);
  }

  // Positive-first authentication check: Moodle often renders hidden login forms/comments on authenticated pages
  const hasLogoutLink = Boolean(doc.querySelector('a[href*="logout.php"]'));
  const bodyClass = doc.body?.className || '';
  const hasLoggedInClass = /\bloggedin\b/.test(bodyClass) && !/\bnotloggedin\b/.test(bodyClass);
  const hasValidUserId = Boolean(userid && userid > 1);
  const isAuthenticated = hasLogoutLink || hasLoggedInClass || hasValidUserId;

  const hasLoginForm = Boolean(
    doc.querySelector(
      'form#login, .loginform, .login-identityproviders, input[name="username"], input[name="loginfmt"], #i0116'
    )
  );
  const isLoginPage = !isAuthenticated && (hasLoginForm || /\bnotloggedin\b/.test(bodyClass));

  let studentName = '';
  const nameSelectors = [
    '.page-header-headings h1',
    '.usertext',
    '[data-region="usermenu"] .usertext',
    '.usermenu .userbutton .usertext',
    'h1'
  ];
  for (const sel of nameSelectors) {
    const el = doc.querySelector(sel);
    const val = cleanText(el?.textContent);
    if (val && !/área personal|página principal|campus virtual|aula virtual|entrar|iniciar sesión/i.test(val)) {
      studentName = val;
      break;
    }
  }

  const coursesMap = new Map();
  doc.querySelectorAll('a[href*="/course/view.php?id="]').forEach((a) => {
    const url = toAbsoluteUrl(a.getAttribute('href'));
    const id = extractCourseIdFromUrl(url);
    const name = cleanText(a.textContent);
    if (id && name && !/^(ir al curso|ver curso|acceder)$/i.test(name)) {
      if (!coursesMap.has(id) || name.length > coursesMap.get(id).fullname.length) {
        coursesMap.set(id, { id, fullname: name, viewurl: url });
      }
    }
  });

  return {
    isAuthenticated,
    isLoginPage,
    sesskey,
    wwwroot,
    userid,
    studentName,
    courses: Array.from(coursesMap.values())
  };
}

function parseCoursesPage(html) {
  const doc = parseDoc(html);
  const coursesMap = new Map();

  doc.querySelectorAll('[data-courseid], [data-course-id]').forEach((el) => {
    const id = Number(el.getAttribute('data-courseid') || el.getAttribute('data-course-id'));
    if (!id) return;
    const link = el.querySelector('a[href*="/course/view.php"]');
    const titleEl = el.querySelector('.coursename, .course-title, h3, h4') || link;
    const fullname = cleanText(titleEl?.textContent);
    if (fullname) {
      coursesMap.set(id, {
        id,
        fullname,
        viewurl: link ? toAbsoluteUrl(link.getAttribute('href')) : `${activeBaseUrl}course/view.php?id=${id}`
      });
    }
  });

  doc.querySelectorAll('a[href*="/course/view.php?id="]').forEach((a) => {
    const url = toAbsoluteUrl(a.getAttribute('href'));
    const id = extractCourseIdFromUrl(url);
    const name = cleanText(a.textContent);
    if (id && name && name.length > 3 && !/^(ir al curso|ver curso|acceder)$/i.test(name)) {
      if (!coursesMap.has(id) || name.length > coursesMap.get(id).fullname.length) {
        coursesMap.set(id, { id, fullname: name, viewurl: url });
      }
    }
  });

  return Array.from(coursesMap.values());
}

function parseCourseTeachers(html) {
  const doc = parseDoc(html);
  const teachersMap = new Map();

  const addTeacher = (name, role = 'Profesor', profileUrl = '', email = '') => {
    const cleaned = cleanText(name).replace(/^Profesor(?:ado|a)?:\s*/i, '');
    if (!cleaned || cleaned.length < 2) return;
    const key = cleaned.toLowerCase();
    if (!teachersMap.has(key)) {
      teachersMap.set(key, {
        name: cleaned,
        role: cleanText(role) || 'Profesor',
        profileUrl: toAbsoluteUrl(profileUrl),
        email: cleanText(email)
      });
    } else {
      const existing = teachersMap.get(key);
      if (!existing.profileUrl && profileUrl) existing.profileUrl = toAbsoluteUrl(profileUrl);
      if (!existing.email && email) existing.email = cleanText(email);
    }
  };

  doc.querySelectorAll('.teachers li, ul.teachers li').forEach((li) => {
    const link = li.querySelector('a');
    const text = cleanText(li.textContent);
    let role = 'Profesor';
    let name = text;
    if (text.includes(':')) {
      const parts = text.split(':');
      role = parts[0].trim();
      name = parts.slice(1).join(':').trim();
    }
    addTeacher(link ? cleanText(link.textContent) : name, role, link?.getAttribute('href') || '');
  });

  doc.querySelectorAll('table#participants tbody tr, table.generaltable tbody tr').forEach((row) => {
    if (row.classList.contains('emptyrow')) return;
    const rowText = cleanText(row.textContent);
    const roleCell =
      row.querySelector('td.c2, td.cell.c2, [data-col="roles"], td:nth-child(3)') || row;
    const roleText = cleanText(roleCell.textContent);

    const isTeacher = /\b(profesor|profesora|teacher|editingteacher|docente|coordinador|tutor)\b/i.test(
      roleText || rowText
    );
    if (!isTeacher) return;

    const nameLink =
      row.querySelector('th a[href*="/user/"], td a[href*="/user/"]') ||
      row.querySelector('th, td.c1, td:nth-child(2), td:first-child');
    if (!nameLink) return;

    let name = '';
    const userAnchor = row.querySelector('a[href*="/user/"]');
    if (userAnchor) {
      const clone = userAnchor.cloneNode(true);
      clone.querySelectorAll('.userinitials, img').forEach((el) => el.remove());
      name = cleanText(clone.textContent);
    } else {
      name = cleanText(nameLink.textContent);
    }

    const emailMatch = rowText.match(/[\w.+-]+@[\w.-]+\.[a-zA-Z]{2,}/);
    const matchedRole =
      roleText.match(/(Profesor[^,\n]*|Teacher[^,\n]*|Docente[^,\n]*|Coordinador[^,\n]*)/i)?.[1] ||
      'Profesor';

    addTeacher(name, matchedRole, userAnchor?.getAttribute('href') || '', emailMatch ? emailMatch[0] : '');
  });

  return Array.from(teachersMap.values());
}

function isSectionAlreadyRenderedInline(root, link, sectionId, sectionNum) {
  if (
    link.closest(
      '.nav-tabs, .onetopic, .course-tabs, .single-section, .section-summary, [data-region="section-summary"], .section-navigation'
    )
  ) {
    return false;
  }
  const inlineSec = link.closest('li.section, [data-for="section"], .course-section');
  if (inlineSec && !inlineSec.classList.contains('section-summary')) {
    if (
      inlineSec.querySelector(
        'ul.section, [data-for="cmlist"], .activity, [data-cmid], li[id^="module-"]'
      )
    ) {
      return true;
    }
  }
  if (link.closest('[data-region="courseindex"], #courseindex')) {
    if (sectionId) {
      const mainSec = root.querySelector(
        `[data-sectionid="${sectionId}"]:not(.section-summary), [data-id="${sectionId}"][data-for="section"]:not(.section-summary)`
      );
      if (
        mainSec &&
        mainSec.querySelector(
          'ul.section, [data-for="cmlist"], .activity, [data-cmid], li[id^="module-"]'
        )
      ) {
        return true;
      }
    }
    if (sectionNum) {
      const mainSec = root.querySelector(
        `#section-${sectionNum}:not(.section-summary), [data-sectionid="${sectionNum}"]:not(.section-summary)`
      );
      if (
        mainSec &&
        mainSec.querySelector(
          'ul.section, [data-for="cmlist"], .activity, [data-cmid], li[id^="module-"]'
        )
      ) {
        return true;
      }
    }
  }
  return false;
}

// Modern course formats may render the activities on individual section pages.
function parseCourseSections(html, courseId, pageUrl) {
  const doc = parseDoc(html);
  const root = doc.querySelector('[role="main"], #region-main, .course-content') || doc;
  const sections = new Set();
  const tasks = new Map();
  const links = new Set([
    ...root.querySelectorAll('a[href]'),
    ...doc.querySelectorAll('[data-region="courseindex"] a[href], #courseindex a[href]')
  ]);
  const fallbackBase = pageUrl || activeBaseUrl;
  let activeHost = '';
  try {
    activeHost = new URL(activeBaseUrl).hostname.replace(/^www\./i, '');
  } catch {
    activeHost = '';
  }

  for (const link of links) {
    let url;
    try {
      url = new URL(link.getAttribute('href'), fallbackBase);
    } catch {
      continue;
    }
    if (activeHost && url.hostname.replace(/^www\./i, '') !== activeHost) continue;
    const id = url.searchParams.get('id');
    if (!/^\d+$/.test(id || '')) continue;
    if (url.pathname.endsWith('/course/section.php')) {
      if (!isSectionAlreadyRenderedInline(root, link, id, null)) {
        sections.add(url.origin + url.pathname + '?id=' + id);
      }
      continue;
    }
    const section = url.searchParams.get('section');
    if (
      url.pathname.endsWith('/course/view.php') &&
      id === String(courseId) &&
      /^\d+$/.test(section || '')
    ) {
      if (!isSectionAlreadyRenderedInline(root, link, null, section)) {
        sections.add(url.origin + url.pathname + '?id=' + id + '&section=' + section);
      }
      continue;
    }
    const mod = url.pathname.match(/\/mod\/(\w+)\/view\.php$/);
    if (!mod) continue;
    const row = link.closest('.activity, [data-cmid], li[id^="module-"]') || link;
    let title = '';
    const instEl = link.querySelector('.instancename');
    if (instEl) {
      const clone = instEl.cloneNode(true);
      clone.querySelectorAll('.accesshide, .sr-only').forEach((el) => el.remove());
      title = cleanText(clone.textContent);
    }
    if (!title) {
      title = cleanText(link.textContent || link.title);
    }
    const dates = row.querySelector('[data-region="activity-dates"], .activity-dates');
    const deadline = Array.from(dates?.querySelectorAll('div, li') || []).find(
      (el) =>
        /(?:cierra|cierre|vence|vencimiento|fecha l[ií]mite|due|closes|hasta)/i.test(
          el.textContent
        ) && !el.querySelector('div, li')
    );
    if (
      !title ||
      !(
        /^(assign|quiz|workshop|lesson|scorm|h5pactivity|lti|choice|feedback|data|peerwork|hotpot|studentquiz)$/.test(
          mod[1]
        ) ||
        deadline ||
        /examen|entrega|pr[aá]ctica|cuestionario|\btest\b|evaluable|parcial|control/i.test(title)
      )
    ) {
      continue;
    }
    const key = mod[1] + '_' + id;
    tasks.set(key, {
      id: key,
      courseId,
      type: mod[1],
      title,
      url: url.origin + url.pathname + '?id=' + id,
      dueDateText: deadline?.querySelector('time')?.dateTime || cleanText(deadline?.textContent),
      hiddenFromStudents:
        detectHiddenFromStudents(row) || !!row.closest('.section.hidden, .section.dimmed')
    });
  }
  return { sections: [...sections], tasks: [...tasks.values()] };
}

function parseActivityIndex(html, courseId, type) {
  const doc = parseDoc(html);
  const items = new Map();
  for (const link of doc.querySelectorAll('a[href*="/mod/' + type + '/view.php"]')) {
    const url = toAbsoluteUrl(link.getAttribute('href'));
    const cmid = extractCourseIdFromUrl(url);
    const title = cleanText(link.textContent || link.title);
    if (!cmid || !title) continue;
    const row = link.closest('tr');
    const cells = Array.from(row?.cells || []);
    const headers = Array.from(row?.closest('table')?.querySelectorAll('thead tr:last-child th') || []);
    const field = (pattern, offset) => {
      const col = headers.findIndex(h => pattern.test(cleanText(h.textContent)));
      const nameCol = cells.indexOf(link.closest('td, th'));
      // Moodle omits the section cell on subsequent rows when it uses rowspan.
      const cell = col >= 0 ? cells[col - Math.max(0, headers.length - cells.length)]
        : !headers.length && nameCol >= 0 ? cells[nameCol + offset] : null;
      return cleanText(cell?.textContent);
    };
    items.set(cmid, { id: type + '_' + cmid, type, courseId, title, url,
      dueDateText: field(/fecha de entrega|l[ií]mite|cierre|cierra|due|close/i, 1),
      submissionStatus: field(/estado|submission status|attempt/i, type === 'assign' ? 2 : 4),
      grade: field(/calificaci[oó]n|nota|grade/i, type === 'assign' ? 3 : 2),
      hiddenFromStudents: detectHiddenFromStudents(row || link) });
  }
  return [...items.values()];
}

function parseAssignmentDetail(html, url) {
  const doc = parseDoc(html);
  const title = cleanText(
    doc.querySelector('.page-header-headings h1, h2')?.textContent
  );
  const courseLink = doc.querySelector(
    'nav[aria-label*="Ruta"] a[href*="/course/view.php"], .breadcrumb a[href*="/course/view.php"], a[href*="/course/view.php"]'
  );
  const courseName = cleanText(courseLink?.textContent);
  const courseId = extractCourseIdFromUrl(courseLink?.getAttribute('href') || '');
  const description = cleanText(
    doc.querySelector('#intro, .activity-description, .box.generalbox')?.textContent
  );

  const statusFields = {};
  doc.querySelectorAll('.submissionstatustable table tr, table.generaltable tr').forEach((tr) => {
    const th = cleanText(tr.querySelector('th')?.textContent);
    const td = cleanText(tr.querySelector('td')?.textContent);
    if (th && td) statusFields[th] = td;
  });

  const statusContainer = doc.querySelector('.submissionstatustable, #region-main');
  const hiddenFromStudents = detectHiddenFromStudents(statusContainer, description);

  return {
    url,
    title,
    courseId,
    courseName,
    description,
    statusFields,
    hiddenFromStudents,
    dueDateText:
      statusFields['Fecha de entrega'] ||
      statusFields['Due date'] ||
      statusFields['Fecha límite'] ||
      '',
    timeRemaining:
      statusFields['Tiempo restante'] ||
      statusFields['Time remaining'] ||
      '',
    submissionStatus:
      statusFields['Estado de la entrega'] ||
      statusFields['Submission status'] ||
      '',
    gradingStatus:
      statusFields['Estado de la calificación'] ||
      statusFields['Grading status'] ||
      ''
  };
}

function parseUpcomingCalendar(html) {
  const doc = parseDoc(html);
  const events = [];

  doc.querySelectorAll('[data-type="event"], .event').forEach((card) => {
    const titleEl = card.querySelector('h3, .name, [data-action="view-event"]');
    const title = cleanText(titleEl?.textContent);
    if (!title) return;

    const actionLink = card.querySelector('a[href*="/mod/"]') || card.querySelector('.card-footer a');
    const courseLink = card.querySelector('a[href*="/course/view.php"]');
    const dateEl = card.querySelector('.row .col-11, .date, time, a[href*="/calendar/view.php"]');
    const descEl = card.querySelector('.description-content, .card-body p');

    events.push({
      id: `cal_${card.getAttribute('data-event-id') || title}`,
      type: 'calendar_event',
      title,
      url: toAbsoluteUrl(actionLink?.getAttribute('href') || ''),
      courseId: extractCourseIdFromUrl(courseLink?.getAttribute('href') || ''),
      courseName: cleanText(courseLink?.textContent),
      dueDateText: cleanText(dateEl?.textContent),
      description: cleanText(descEl?.textContent),
      hiddenFromStudents: detectHiddenFromStudents(card)
    });
  });

  return events;
}

function parseNotificationsPage(html) {
  const doc = parseDoc(html);
  const notifications = [];

  doc.querySelectorAll('[data-region="content-item-container"], .content-item-container').forEach((item) => {
    const id = item.getAttribute('data-id') || '';
    const subjectEl = item.querySelector('.subject, .notification-message, strong');
    const timeEl = item.querySelector('.timestamp, .time');
    const linkEl = item.querySelector('a[href]');
    const subject = cleanText(subjectEl?.textContent || item.textContent);
    if (!subject) return;

    notifications.push({
      id: id ? Number(id) || id : `dom_${subject.slice(0, 40)}`,
      subject,
      timeago: cleanText(timeEl?.textContent),
      contexturl: toAbsoluteUrl(linkEl?.getAttribute('href') || ''),
      read: !item.classList.contains('unread')
    });
  });

  return notifications;
}

function stripHtmlFragment(html) {
  const doc = parseDoc(html);
  const links = Array.from(doc.querySelectorAll('a[href]')).map((a) => ({
    text: cleanText(a.textContent),
    href: toAbsoluteUrl(a.getAttribute('href'))
  }));
  return {
    text: cleanText(doc.body?.textContent || ''),
    links
  };
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || message.target !== 'offscreen-parser') return false;

  if (message.baseUrl) {
    activeBaseUrl = message.baseUrl.endsWith('/') ? message.baseUrl : `${message.baseUrl}/`;
  }

  try {
    let result = null;
    switch (message.action) {
      case 'parseMyPage':
        result = parseMyPage(message.html);
        break;
      case 'parseCoursesPage':
        result = parseCoursesPage(message.html);
        break;
      case 'parseCourseTeachers':
        result = parseCourseTeachers(message.html);
        break;
      case 'parseCourseSections':
        result = parseCourseSections(message.html, message.courseId, message.pageUrl);
        break;
      case 'parseCourseAssignments':
        result = parseActivityIndex(message.html, message.courseId, 'assign');
        break;
      case 'parseCourseQuizzes':
        result = parseActivityIndex(message.html, message.courseId, 'quiz');
        break;
      case 'parseAssignmentDetail':
        result = parseAssignmentDetail(message.html, message.url);
        break;
      case 'parseUpcomingCalendar':
        result = parseUpcomingCalendar(message.html);
        break;
      case 'parseNotificationsPage':
        result = parseNotificationsPage(message.html);
        break;
      case 'stripHtmlFragment':
        result = stripHtmlFragment(message.html);
        break;
      default:
        sendResponse({ ok: false, error: `Unknown parser action: ${message.action}` });
        return false;
    }
    sendResponse({ ok: true, result });
  } catch (err) {
    sendResponse({ ok: false, error: err?.message || String(err) });
  }
  return false;
});
