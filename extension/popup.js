(() => {
  'use strict';

  const ext = globalThis.browser ?? globalThis.chrome;

  const DEFAULT_SETTINGS = {
    indentMode: true,
    anchor: true,
    longWords: true,
    monospace: true,
    showPill: true,
  };

  const statusEl = document.getElementById('status');
  const toggleBtn = document.getElementById('toggleBtn');
  const toggleLabel = document.getElementById('toggleLabel');
  const noticeEl = document.getElementById('notice');
  const checkboxes = Array.from(document.querySelectorAll('input[type="checkbox"][data-key]'));

  let currentTabId = null;
  let currentSettings = { ...DEFAULT_SETTINGS };

  function renderStatus(active, blockCount) {
    statusEl.classList.toggle('is-active', active);
    toggleBtn.classList.toggle('is-active', active);
    statusEl.textContent = active ? `${blockCount} blocks` : 'Off';
    toggleLabel.textContent = active ? 'Restore original' : 'Format this page';
  }

  function renderCheckboxes() {
    for (const cb of checkboxes) {
      cb.checked = Boolean(currentSettings[cb.dataset.key]);
    }
  }

  function setUnavailable(msg) {
    toggleBtn.disabled = true;
    statusEl.textContent = 'Unavailable';
    noticeEl.textContent = msg;
    noticeEl.hidden = false;
  }

  async function ensureAndSend(tabId, message) {
    try {
      return await ext.tabs.sendMessage(tabId, message);
    } catch {
      await ext.scripting.executeScript({
        target: { tabId },
        files: ['engine.js', 'content.js'],
      });
      return await ext.tabs.sendMessage(tabId, message);
    }
  }

  async function init() {
    try {
      const stored = await ext.storage.local.get('settings');
      if (stored && stored.settings) {
        currentSettings = { ...DEFAULT_SETTINGS, ...stored.settings };
      }
    } catch {
      // Keep defaults
    }
    renderCheckboxes();

    try {
      const [tab] = await ext.tabs.query({ active: true, currentWindow: true });
      if (!tab || typeof tab.id !== 'number') {
        setUnavailable('No active tab found.');
        return;
      }
      currentTabId = tab.id;
      // Check if content.js is already active on this tab without injecting prematurely
      try {
        const res = await ext.tabs.sendMessage(currentTabId, { type: 'GET_STATUS' });
        if (res) {
          if (res.settings) {
            currentSettings = { ...DEFAULT_SETTINGS, ...res.settings };
            renderCheckboxes();
          }
          renderStatus(Boolean(res.active), res.blockCount || 0);
        }
      } catch {
        // Not injected on this tab yet — stay idle until user clicks Format
        renderStatus(false, 0);
      }
    } catch {
      setUnavailable('Cannot access active tab.');
    }
  }

  toggleBtn.addEventListener('click', async () => {
    if (currentTabId === null) return;
    toggleBtn.disabled = true;
    try {
      const res = await ensureAndSend(currentTabId, { type: 'TOGGLE' });
      if (res) {
        renderStatus(Boolean(res.active), res.blockCount || 0);
        // On touch devices (e.g., Firefox Android full-screen popup), return to the page right away
        if (window.matchMedia('(pointer: coarse)').matches) {
          window.close();
          return;
        }
      }
    } catch {
      setUnavailable('Cannot run on browser internal or store pages.');
    } finally {
      if (noticeEl.hidden) toggleBtn.disabled = false;
    }
  });

  for (const cb of checkboxes) {
    cb.addEventListener('change', async () => {
      currentSettings[cb.dataset.key] = cb.checked;
      try {
        await ext.storage.local.set({ settings: currentSettings });
      } catch {
        // Ignore storage write errors
      }
      if (currentTabId !== null && !toggleBtn.disabled) {
        try {
          const res = await ext.tabs.sendMessage(currentTabId, {
            type: 'UPDATE_SETTINGS',
            settings: currentSettings,
          });
          if (res) renderStatus(Boolean(res.active), res.blockCount || 0);
        } catch {
          // Tab hasn't been formatted yet; settings are saved for when user clicks Format
        }
      }
    });
  }

  init();
})();
