(() => {
  const clean = (s) => (s || '').replace(/\s+/g, ' ').trim();

  function extractPageAuthContext() {
    const html = document.documentElement?.innerHTML || '';
    let sesskey = null;

    const sessInput = document.querySelector('input[name="sesskey"]');
    if (sessInput?.value) {
      sesskey = sessInput.value;
    } else {
      const m =
        html.match(/"sesskey"\s*:\s*"([^"]+)"/) ||
        html.match(/sesskey=([A-Za-z0-9]+)/);
      if (m) sesskey = m[1];
    }

    let wwwroot = null;
    const wwwMatch = html.match(/"wwwroot"\s*:\s*"([^"]+)"/);
    if (wwwMatch) {
      wwwroot = wwwMatch[1].replace(/\\\//g, '/').replace(/\/+$/, '');
    }

    let userid = null;
    const uidEl = document.querySelector(
      '[data-userid], [data-user-id], #nav-notification-popover-container'
    );
    if (uidEl) {
      const raw = uidEl.getAttribute('data-userid') || uidEl.getAttribute('data-user-id');
      if (raw && /^\d+$/.test(raw)) userid = Number(raw);
    }
    if (!userid) {
      const m = html.match(/"userid"\s*:\s*(\d+)/) || html.match(/user\/profile\.php\?id=(\d+)/);
      if (m) userid = Number(m[1]);
    }

    // Positive-first login detection
    const hasLogoutLink = Boolean(document.querySelector('a[href*="logout.php"]'));
    const bodyClass = document.body?.className || '';
    const hasLoggedInClass = /\bloggedin\b/.test(bodyClass) && !/\bnotloggedin\b/.test(bodyClass);
    const hasValidUserId = Boolean(userid && userid > 1);
    const hasPositiveAuth = hasLogoutLink || hasLoggedInClass || hasValidUserId;

    const isLoginUrl = /\/login\/(?:index|auth_index)\.php|authCAS|SAML2|login\.microsoftonline\.com/i.test(
      window.location.href
    );
    const hasLoginForm = Boolean(
      document.querySelector(
        'form#login, .loginform, .login-identityproviders, input[name="username"], input[name="loginfmt"]'
      )
    );
    const isLoginPage = isLoginUrl || (!hasPositiveAuth && (hasLoginForm || /\bnotloggedin\b/.test(bodyClass)));
    const authenticated = Boolean(sesskey && !isLoginPage && (hasPositiveAuth || !isLoginUrl));

    let studentName = '';
    for (const sel of ['.page-header-headings h1', '.usertext', '.usermenu .userbutton .usertext']) {
      const txt = clean(document.querySelector(sel)?.textContent);
      if (txt && !/área personal|página principal|notificaciones|aula virtual|campus virtual/i.test(txt)) {
        studentName = txt;
        break;
      }
    }

    const visibleNotifications = [];
    document.querySelectorAll('[data-region="content-item-container"]').forEach((el) => {
      const id = el.getAttribute('data-id');
      const subject = clean(el.querySelector('.subject, .notification-message, strong')?.textContent || el.textContent);
      const timeago = clean(el.querySelector('.timestamp, .time')?.textContent);
      if (subject) {
        visibleNotifications.push({
          id: id ? (Number(id) || id) : `dom_${subject.slice(0, 40)}`,
          subject,
          timeago,
          read: !el.classList.contains('unread')
        });
      }
    });

    return {
      url: window.location.href,
      wwwroot,
      isLoginPage,
      authenticated,
      sesskey,
      userid,
      studentName,
      visibleNotifications
    };
  }

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type === 'GET_PAGE_CONTEXT') {
      sendResponse({ ok: true, context: extractPageAuthContext() });
      return false;
    }

    if (message?.type === 'TAB_FETCH_HTML') {
      (async () => {
        try {
          const res = await fetch(message.url, {
            credentials: 'include',
            redirect: 'follow'
          });
          const html = await res.text();
          sendResponse({ ok: true, url: res.url, status: res.status, html });
        } catch (err) {
          sendResponse({ ok: false, error: err?.message || String(err) });
        }
      })();
      return true;
    }

    if (message?.type === 'TAB_MOODLE_AJAX') {
      (async () => {
        try {
          const res = await fetch(message.endpoint, {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(message.body)
          });
          const text = await res.text();
          let json = null;
          try {
            json = JSON.parse(text);
          } catch {
            json = null;
          }
          sendResponse({ ok: true, url: res.url, status: res.status, json });
        } catch (err) {
          sendResponse({ ok: false, error: err?.message || String(err) });
        }
      })();
      return true;
    }

    return false;
  });

  const ctx = extractPageAuthContext();
  if (ctx.authenticated) {
    chrome.runtime.sendMessage({ type: 'MOODLE_SESSION_ACTIVE', context: ctx }).catch(() => {
      // Safe to ignore when service worker is waking up
    });
  }
})();
