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
  const seen = new Set();
  const previewKey = item => item.url || JSON.stringify([item.courseId, item.title]);
  for (const t of payload.courseTasks || []) {
    seen.add(previewKey(t));
    items.push({
      title: t.title,
      course: t.courseName || `Curso ${t.courseId}`,
      date: t.dueDateText || 'Sin fecha límite',
      status: t.submissionStatus || ''
    });
  }
  for (const ev of payload.timelineEvents || []) {
    if (!seen.has(previewKey(ev))) {
      seen.add(previewKey(ev));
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

function showBusy(busy) {
  els.btnSync.disabled = els.btnFullSync.disabled = busy;
  els.btnSync.textContent = busy ? 'Extrayendo datos…' : 'Sincronizar ahora';
}

let renderVersion = 0;
async function refreshUI() {
  const version = ++renderVersion;
  const status = await chrome.runtime.sendMessage({ type: 'GET_STATUS' });
  const { lastPayload } = await chrome.storage.local.get('lastPayload');
  const { syncInProgress: liveBusy } = await chrome.storage.session.get('syncInProgress').catch(() => ({}));

  if (version !== renderVersion) return;
  if (!status?.ok) throw new Error(status?.error || 'No se pudo consultar el estado.');
  showBusy(Boolean(liveBusy ?? status.syncInProgress));

  const settings = status.settings || {};
  const universityId = settings.universityId || 'urjc';
  if (document.activeElement !== els.selectUniversity) {
    els.selectUniversity.value = universityId;
  }
  applyUniversityTheme(universityId);
  if (document.activeElement !== els.inputCustomUrl) {
    els.inputCustomUrl.value = settings.customBaseUrl || '';
  }
  els.customUrlRow.classList.toggle('hidden', els.selectUniversity.value !== 'custom');
  if (document.activeElement !== els.inputApiUrl) {
    els.inputApiUrl.value = settings.apiBaseUrl || 'http://localhost:3000';
  }
  if (document.activeElement !== els.inputSyncToken) {
    els.inputSyncToken.value = settings.syncToken || '';
  }
  els.chkAutosync.checked = Boolean(settings.autoSyncEnabled);

  if (!settings.syncToken) {
    els.goappDetails.open = true;
    els.remotePill.textContent = 'Sin token';
    els.remotePill.className = 'pill pill-warn';
  } else if (status.lastSyncState?.remoteConnected) {
    els.remotePill.textContent = 'goapp ON';
    els.remotePill.className = 'pill pill-ok';
  } else {
    els.remotePill.textContent = status.lastSyncState?.remoteError ? 'Error de conexión' : 'Token guardado';
    els.remotePill.className = 'pill pill-muted';
  }

  const s = status.lastSyncState;
  els.authBanner.classList.add('hidden');
  els.errorBanner.classList.add('hidden');

  if (s) {
    if (s.studentName) els.studentName.textContent = s.studentName;
    if (s.coursesCount != null) els.statCourses.textContent = s.coursesCount;
    if (s.tasksCount != null) els.statTasks.textContent = s.tasksCount;
    if (s.notificationsCount != null) els.statNotifs.textContent = s.notificationsCount;
    if (s.pendingTasksCount != null) els.statPending.textContent = s.pendingTasksCount;
    if (s.syncedAt) els.lastSync.textContent = formatDate(s.syncedAt);
  }

  if (s?.status === 'AUTH_REQUIRED') {
    els.authBanner.classList.remove('hidden');
  } else if (s?.status === 'ERROR') {
    if (s.message || s.remoteError) {
      els.errorBanner.classList.remove('hidden');
      els.errorText.textContent = s.message || s.remoteError || 'Error desconocido al sincronizar.';
    }
  } else if (s?.status === 'OK') {
    if (s.warnings?.length) {
      els.errorBanner.classList.remove('hidden');
      els.errorText.textContent = s.warnings.join(' ');
    }
    if (!s.remoteConnected && settings.syncToken) {
      els.errorBanner.classList.remove('hidden');
      els.errorText.textContent =
        s.remoteError ||
        'Datos extraídos en la extensión, pero goapp no respondió. Los datos remotos pueden estar desactualizados.';
    }
  }

  renderTaskPreview(lastPayload);
}

async function triggerSync(forceFullRefresh = false) {
  showBusy(true);
  els.errorBanner.classList.add('hidden');
  els.authBanner.classList.add('hidden');

  try {
    const res = await chrome.runtime.sendMessage({
      type: 'SYNC_NOW',
      forceFullRefresh
    });
    await refreshUI();
    if (!res?.ok && res?.status === 'AUTH_REQUIRED') {
      els.authBanner.classList.remove('hidden');
    } else if (!res?.ok) {
      els.errorBanner.classList.remove('hidden');
      els.errorText.textContent = res?.message || res?.error || 'Error durante la sincronización.';
    }
  } catch (err) {
    els.errorBanner.classList.remove('hidden');
    els.errorText.textContent = err?.message || String(err);
  } finally {
    showBusy(false);
  }
}

document.addEventListener('DOMContentLoaded', () => {
  populateUniversities();
  const refresh = () => refreshUI().catch(err => {
    els.errorText.textContent = err.message;
    els.errorBanner.classList.remove('hidden');
  });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'session' && changes.syncInProgress) showBusy(!!changes.syncInProgress.newValue);
    if (area === 'local' && changes.lastSyncState) refresh();
  });
  refresh();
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
  if (syncToken) {
    await triggerSync(false);
  }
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
