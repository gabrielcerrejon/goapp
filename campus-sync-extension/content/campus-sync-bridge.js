(() => {
  const TARGET_ORIGIN = window.location.origin;

  // Auto-registrar automáticamente la URL de la app en la extensión sin pedirle al usuario que la copie
  try {
    chrome.runtime
      .sendMessage({ type: 'REGISTER_APP_ORIGIN', apiBaseUrl: TARGET_ORIGIN })
      .catch(() => {});
  } catch {
    // Extensión reiniciándose o no disponible
  }

  window.addEventListener('message', (event) => {
    if (event.source !== window) return;
    const msg = event.data;
    if (!msg || msg.source !== 'goapp-campus-client' || !msg.requestId) return;

    const reply = (payload) => {
      window.postMessage(
        {
          source: 'goapp-campus-extension',
          requestId: msg.requestId,
          ...payload,
        },
        TARGET_ORIGIN
      );
    };

    if (msg.type === 'PING_EXTENSION') {
      chrome.runtime
        .sendMessage({ type: 'GET_STATUS', apiBaseUrl: TARGET_ORIGIN })
        .then((res) => {
          reply({
            ok: Boolean(res?.ok),
            installed: true,
            hasToken: Boolean(res?.settings?.syncToken),
            autoSyncEnabled: Boolean(res?.settings?.autoSyncEnabled),
            syncInProgress: Boolean(res?.syncInProgress),
            lastSyncState: res?.lastSyncState || null,
          });
        })
        .catch((err) => {
          reply({ ok: false, installed: false, error: err?.message || 'Extensión inactiva' });
        });
      return;
    }

    if (msg.type === 'REQUEST_CAMPUS_SYNC') {
      chrome.runtime
        .sendMessage({
          type: 'SYNC_NOW',
          apiBaseUrl: TARGET_ORIGIN,
          forceFullRefresh: Boolean(msg.forceFullRefresh),
          silent: Boolean(msg.silent),
        })
        .then((res) => {
          reply({
            ok: Boolean(res?.ok),
            installed: true,
            result: res || null,
          });
        })
        .catch((err) => {
          reply({ ok: false, installed: false, error: err?.message || 'Error al sincronizar' });
        });
    }
  });

  chrome.runtime.onMessage.addListener((message) => {
    if (message?.type === 'CAMPUS_SYNC_COMPLETED') {
      window.postMessage(
        {
          source: 'goapp-campus-extension',
          type: 'SYNC_COMPLETED',
          summary: message.summary || null,
          lastSyncState: message.summary || null,
        },
        TARGET_ORIGIN
      );
    }
  });

  // Announce presence cleanly on mount
  window.postMessage(
    {
      source: 'goapp-campus-extension',
      type: 'BRIDGE_READY',
      installed: true,
    },
    TARGET_ORIGIN
  );
})();
