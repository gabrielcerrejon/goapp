import { UNIVERSITIES, getUniversityById } from '../shared/universities.js';

const els = {
  studentName: document.getElementById('student-name'),
  uniBadgeText: document.getElementById('uni-badge-text'),
  remotePill: document.getElementById('remote-pill'),
  selectUniversity: document.getElementById('select-university'),
  customUrlRow: document.getElementById('custom-url-row'),
  inputCustomUrl: document.getElementById('input-custom-url'),
  btnSaveCustom: document.getElementById('btn-save-custom'),
  goappDetails: document.getElementById('goapp-details'),
  inputApiUrl: document.getElementById('input-api-url'),
  inputSyncToken: document.getElementById('input-sync-token'),
  btnSaveGoapp: document.getElementById('btn-save-goapp'),
  authBanner: document.getElementById('auth-banner'),
  errorBanner: document.getElementById('error-banner'),
  errorText: document.getElementById('error-text'),
  btnLogin: document.getElementById('btn-login'),
  btnSync: document.getElementById('btn-sync'),
  btnFullSync: document.getElementById('btn-full-sync'),
  statCourses: document.getElementById('stat-courses'),
  statTasks: document.getElementById('stat-tasks'),
  statNotifs: document.getElementById('stat-notifs'),
  statPending: document.getElementById('stat-pending'),
  lastSync: document.getElementById('last-sync'),
  taskList: document.getElementById('task-list'),
  chkAutosync: document.getElementById('chk-autosync'),
  btnOpenAv: document.getElementById('btn-open-av'),
  btnDownloadJson: document.getElementById('btn-download-json')
};

function applyUniversityTheme(universityId) {
  const uni = getUniversityById(universityId);
  document.documentElement.dataset.university = uni.id;
  if (uni.accent) {
    document.documentElement.style.setProperty('--uni-accent-custom', uni.accent);
  }
  if (els.uniBadgeText) {
    els.uniBadgeText.textContent = uni.shortName || uni.id.toUpperCase();
  }
}

function populateUniversities() {
  els.selectUniversity.innerHTML = '';
  for (const u of UNIVERSITIES) {
    const opt = document.createElement('option');
    opt.value = u.id;
    opt.textContent = u.name;
    els.selectUniversity.appendChild(opt);
  }
}

function formatDate(iso) {
  if (!iso) return 'Sin sincronizar';
  try {
    return new Date(iso).toLocaleString('es-ES', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch {
    return iso;
  }
}

function renderTaskPreview(payload) {
  els.taskList.innerHTML = '';
  if (!payload) {
    const li = document.createElement('li');
    li.className = 'empty';
    li.textContent = 'Pulsa "Sincronizar ahora" para extraer tus datos.';
    els.taskList.appendChild(li);
    return;
  }

  const items = [];
  for (const t of payload.courseTasks || []) {
    items.push({
      title: t.title,
      course: t.courseName || `Curso ${t.courseId}`,
      date: t.dueDateText || 'Sin fecha límite',
      status: t.submissionStatus || ''
    });
  }
  for (const ev of payload.timelineEvents || []) {
    if (!items.some((i) => i.title === ev.title)) {
      items.push({
        title: ev.title,
        course: ev.courseName || '',
        date: ev.dueDateFormatted || '',
        status: ev.actionName || ''
      });
    }
  }
  for (const n of (payload.notifications || []).slice(0, 6)) {
    items.push({
      title: n.subject,
      course: n.userfromfullname || 'Notificación',
      date: n.timeago || (n.timecreated ? formatDate(n.timecreated * 1000) : ''),
      status: n.read ? 'Leída' : 'Nueva'
    });
  }

  if (items.length === 0) {
    const li = document.createElement('li');
    li.className = 'empty';
    li.textContent = 'No se encontraron tareas ni notificaciones.';
    els.taskList.appendChild(li);
    return;
  }

  for (const item of items.slice(0, 12)) {
    const li = document.createElement('li');
    li.className = 'task-item';

    const titleDiv = document.createElement('div');
    titleDiv.className = 'task-title';
    titleDiv.textContent = item.title;

    const metaDiv = document.createElement('div');
    metaDiv.className = 'task-meta';
    const parts = [item.course, item.date, item.status].filter(Boolean);
    metaDiv.textContent = parts.join(' • ');

    li.appendChild(titleDiv);
    li.appendChild(metaDiv);
    els.taskList.appendChild(li);
  }
}

async function refreshUI() {
  const status = await chrome.runtime.sendMessage({ type: 'GET_STATUS' });
  const { lastPayload } = await chrome.storage.local.get('lastPayload');

  if (!status?.ok) return;

  const settings = status.settings || {};
  const universityId = settings.universityId || 'urjc';
  els.selectUniversity.value = universityId;
  applyUniversityTheme(universityId);
  els.inputCustomUrl.value = settings.customBaseUrl || '';
  els.customUrlRow.classList.toggle('hidden', els.selectUniversity.value !== 'custom');
  els.inputApiUrl.value = settings.apiBaseUrl || 'http://localhost:3000';
  els.inputSyncToken.value = settings.syncToken || '';
  els.chkAutosync.checked = Boolean(settings.autoSyncEnabled);

  if (!settings.syncToken) {
    els.goappDetails.open = true;
    els.remotePill.textContent = 'Sin token';
    els.remotePill.className = 'pill pill-warn';
  } else if (status.remoteHealth?.connected) {
    els.remotePill.textContent = 'goapp ON';
    els.remotePill.className = 'pill pill-ok';
  } else {
    els.remotePill.textContent = status.remoteHealth?.invalidToken ? 'Token inválido' : 'goapp OFF';
    els.remotePill.className = 'pill pill-off';
    els.remotePill.title = status.remoteHealth?.error || 'Sin conexión con goapp';
  }

  const s = status.lastSyncState;
  els.authBanner.classList.add('hidden');
  els.errorBanner.classList.add('hidden');

  if (s?.status === 'AUTH_REQUIRED') {
    els.authBanner.classList.remove('hidden');
  } else if (s?.status === 'ERROR') {
    els.errorBanner.classList.remove('hidden');
    els.errorText.textContent = s.message || 'Error desconocido al sincronizar.';
  } else if (s?.status === 'OK') {
    if (s.studentName) els.studentName.textContent = s.studentName;
    els.statCourses.textContent = s.coursesCount ?? '—';
    els.statTasks.textContent = s.tasksCount ?? '—';
    els.statNotifs.textContent = s.notificationsCount ?? '—';
    els.statPending.textContent = s.pendingTasksCount ?? '—';
    els.lastSync.textContent = formatDate(s.syncedAt);

    if (!s.remoteConnected) {
      els.errorBanner.classList.remove('hidden');
      els.errorText.textContent =
        s.remoteError ||
        'Datos extraídos en la extensión, pero goapp no respondió. Los datos remotos pueden estar desactualizados.';
    }
  }

  renderTaskPreview(lastPayload);
}

async function triggerSync(forceFullRefresh = false) {
  els.btnSync.disabled = true;
  els.btnFullSync.disabled = true;
  els.btnSync.textContent = 'Extrayendo datos...';
  els.errorBanner.classList.add('hidden');
  els.authBanner.classList.add('hidden');

  try {
    const res = await chrome.runtime.sendMessage({
      type: 'SYNC_NOW',
      forceFullRefresh
    });
    if (!res?.ok && res?.status === 'AUTH_REQUIRED') {
      els.authBanner.classList.remove('hidden');
    } else if (!res?.ok) {
      els.errorBanner.classList.remove('hidden');
      els.errorText.textContent = res?.message || 'Error durante la sincronización.';
    }
  } catch (err) {
    els.errorBanner.classList.remove('hidden');
    els.errorText.textContent = err?.message || String(err);
  } finally {
    els.btnSync.disabled = false;
    els.btnFullSync.disabled = false;
    els.btnSync.textContent = 'Sincronizar ahora';
    await refreshUI();
  }
}

document.addEventListener('DOMContentLoaded', () => {
  populateUniversities();
  refreshUI();
});

els.selectUniversity.addEventListener('change', async (e) => {
  const universityId = e.target.value;
  applyUniversityTheme(universityId);
  els.customUrlRow.classList.toggle('hidden', universityId !== 'custom');
  await chrome.runtime.sendMessage({
    type: 'UPDATE_SETTINGS',
    settings: { universityId }
  });
});

els.btnSaveCustom.addEventListener('click', async () => {
  const raw = els.inputCustomUrl.value.trim().replace(/\/+$/, '');
  if (!raw) return;
  let originPattern = '';
  try {
    originPattern = `${new URL(raw).origin}/*`;
  } catch {
    els.errorBanner.classList.remove('hidden');
    els.errorText.textContent = 'Introduce una URL válida (ej. https://campus.uni.es/moodle).';
    return;
  }

  // Request optional permission synchronously before any await
  const granted = await chrome.permissions.request({ origins: [originPattern] });
  if (!granted) {
    els.errorBanner.classList.remove('hidden');
    els.errorText.textContent = 'Permiso denegado para acceder a esa URL.';
    return;
  }
  await chrome.runtime.sendMessage({
    type: 'UPDATE_SETTINGS',
    settings: { universityId: 'custom', customBaseUrl: raw }
  });
  els.errorBanner.classList.add('hidden');
});

els.btnSaveGoapp.addEventListener('click', async () => {
  const apiBaseUrl = (els.inputApiUrl.value.trim() || 'http://localhost:3000').replace(/\/+$/, '');
  const syncToken = els.inputSyncToken.value.trim();
  let originPattern = '';
  try {
    const parsed = new URL(apiBaseUrl);
    originPattern = `${parsed.origin}/*`;
  } catch {
    els.errorBanner.classList.remove('hidden');
    els.errorText.textContent = 'URL de goapp inválida (ej. http://localhost:3000 o https://tu-app.vercel.app).';
    return;
  }

  if (originPattern.startsWith('https://')) {
    const granted = await chrome.permissions.request({ origins: [originPattern] });
    if (!granted) {
      els.errorBanner.classList.remove('hidden');
      els.errorText.textContent = 'Permiso denegado para conectar con ese dominio de goapp.';
      return;
    }
  }

  await chrome.runtime.sendMessage({
    type: 'UPDATE_SETTINGS',
    settings: { apiBaseUrl, syncToken }
  });
  els.errorBanner.classList.add('hidden');
  els.goappDetails.open = false;
  await refreshUI();
});

els.btnSync.addEventListener('click', () => triggerSync(false));
els.btnFullSync.addEventListener('click', () => triggerSync(true));

els.btnLogin.addEventListener('click', async () => {
  await chrome.runtime.sendMessage({ type: 'OPEN_LOGIN' });
  window.close();
});

els.btnOpenAv.addEventListener('click', async () => {
  await chrome.runtime.sendMessage({ type: 'OPEN_LOGIN' });
  window.close();
});

els.chkAutosync.addEventListener('change', async (e) => {
  await chrome.runtime.sendMessage({
    type: 'UPDATE_SETTINGS',
    settings: { autoSyncEnabled: e.target.checked }
  });
});

els.btnDownloadJson.addEventListener('click', async () => {
  const res = await chrome.runtime.sendMessage({ type: 'DOWNLOAD_JSON' });
  if (!res?.ok) {
    els.errorBanner.classList.remove('hidden');
    els.errorText.textContent = res?.error || 'No se pudo descargar el JSON.';
  }
});
