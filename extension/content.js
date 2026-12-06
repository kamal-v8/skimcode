(() => {
  'use strict';

  if (globalThis.__skimCodeLoaded) return;
  globalThis.__skimCodeLoaded = true;

  const ext = globalThis.browser ?? globalThis.chrome;
  const Engine = globalThis.SkimCodeEngine;

  const PRESERVE_TAGS = new Set([
    'CODE', 'KBD', 'SAMP', 'A', 'SUP', 'SUB', 'IMG', 'SVG', 'MATH', 'ABBR', 'TIME', 'MARK',
  ]);

  const DEFAULT_SETTINGS = {
    indentMode: true,
    anchor: true,
    longWords: true,
    monospace: true,
    showPill: true,
  };

  let isActive = false;
  let isBusy = false;
  let runToken = 0;
  let settings = { ...DEFAULT_SETTINGS };
  const trackedNodes = new Set();
  const originalChildren = new WeakMap();
  let styleEl = null;
  let pillHost = null;

  async function loadSettings() {
    try {
      const stored = await ext.storage.local.get('settings');
      if (stored && stored.settings) {
        settings = { ...DEFAULT_SETTINGS, ...stored.settings };
      }
    } catch {
      // Keep default settings if storage is unavailable
    }
  }

  function detectDarkBackground() {
    const parseLuminance = (el) => {
      if (!el) return null;
      const bg = getComputedStyle(el).backgroundColor;
      const match = bg.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
      if (!match) return null;
      if (match[4] !== undefined && parseFloat(match[4]) === 0) return null;
      const lum = (0.299 * +match[1] + 0.587 * +match[2] + 0.114 * +match[3]) / 255;
      return lum < 0.5;
    };
    const bodyDark = parseLuminance(document.body);
    if (bodyDark !== null) return bodyDark;
    const htmlDark = parseLuminance(document.documentElement);
    if (htmlDark !== null) return htmlDark;
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  }

  function injectStyles() {
    if (styleEl) styleEl.remove();
    const dark = detectDarkBackground();

    const palette = dark ? {
      guide: 'rgba(255, 255, 255, 0.14)',
      kw: '#e2a258',
      neg: '#f27488',
      ob: '#68b0e3',
      num: '#67bf96',
      str: '#8ec2a3',
      comment: '#7d8796',
      name: '#8eb0d8',
      ac: '#6eb8c4',
      long: '#89bac4',
      anchor: '#f4f6f8',
      longAnchor: '#b7dce3',
      hover: 'rgba(255, 255, 255, 0.045)',
    } : {
      guide: 'rgba(0, 0, 0, 0.14)',
      kw: '#9e5614',
      neg: '#b82946',
      ob: '#1e6091',
      num: '#1e734b',
      str: '#2b6e50',
      comment: '#656c75',
      name: '#355d8c',
      ac: '#1d6978',
      long: '#266573',
      anchor: '#111315',
      longAnchor: '#144c59',
      hover: 'rgba(0, 0, 0, 0.035)',
    };

    styleEl = document.createElement('style');
    styleEl.id = 'sc-inplace-styles';
    styleEl.textContent = `
      .sc-block { display: block !important; }
      .sc-block.sc-mono {
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, 'Liberation Mono', monospace !important;
        font-size: 0.92em !important;
        line-height: 1.65 !important;
      }
      .sc-line {
        display: flex;
        align-items: flex-start;
        border-radius: 3px;
        padding: 1px 4px;
        margin: 0 -4px;
        transition: background 0.1s ease;
      }
      .sc-line:hover { background: ${palette.hover}; }
      .sc-guide {
        display: inline-block;
        width: 18px;
        flex-shrink: 0;
        border-left: 1.5px solid ${palette.guide};
        margin-left: 4px;
        align-self: stretch;
      }
      @media (max-width: 600px) {
        .sc-guide {
          width: 11px;
          margin-left: 3px;
        }
      }
      .sc-text { flex: 1; min-width: 0; word-break: break-word; }
      .sc-k { color: ${palette.kw} !important; font-weight: 500; }
      .sc-ng { color: ${palette.neg} !important; font-weight: 600; text-decoration: underline ${palette.neg}6b 1.5px; text-underline-offset: 2px; }
      .sc-ob { color: ${palette.ob} !important; font-weight: 600; }
      .sc-nu { color: ${palette.num} !important; font-weight: 500; }
      .sc-s { color: ${palette.str} !important; }
      .sc-c { color: ${palette.comment} !important; font-style: italic; }
      .sc-ty { color: ${palette.name} !important; }
      .sc-ac { color: ${palette.ac} !important; font-weight: 500; }
      .sc-u { color: ${palette.ac} !important; text-decoration: underline; }
      .sc-long { color: ${palette.long} !important; }
      .sc-anc { color: ${palette.anchor} !important; font-weight: 700; }
      .sc-long .sc-anc { color: ${palette.longAnchor} !important; font-weight: 800; }
    `;
    (document.head || document.documentElement).appendChild(styleEl);
  }

  function extractInlinePlaceholders(nodes) {
    const slots = [];
    function traverse(nodeList) {
      let text = '';
      for (const child of nodeList) {
        if (child.nodeType === Node.TEXT_NODE) {
          text += child.nodeValue;
        } else if (child.nodeType === Node.ELEMENT_NODE) {
          if (child.tagName === 'BR') {
            text += ' ';
          } else if (PRESERVE_TAGS.has(child.tagName)) {
            const idx = slots.length;
            slots.push({
              node: child.cloneNode(true),
              len: (child.textContent || '').trim().length || 4,
            });
            text += `\uE000${idx}\uE001`;
          } else {
            text += traverse(child.childNodes);
          }
        }
      }
      return text;
    }
    return {
      text: traverse(nodes).replace(/\s+/g, ' ').trim(),
      slots,
    };
  }

  function appendAnchoredWord(parent, word, cssClass) {
    const target = cssClass ? document.createElement('span') : parent;
    if (cssClass) target.className = cssClass;

    if (settings.anchor && word.length > 1) {
      const cut = Math.max(1, Math.ceil(word.length * 0.38));
      const boldSpan = document.createElement('span');
      boldSpan.className = 'sc-anc';
      boldSpan.textContent = word.slice(0, cut);
      target.appendChild(boldSpan);
      target.appendChild(document.createTextNode(word.slice(cut)));
    } else {
      target.textContent = word;
    }

    if (cssClass) parent.appendChild(target);
  }

  function appendTokens(parent, tokens, slots) {
    const classMap = {
      kw: 'sc-k',
      neg: 'sc-ng',
      obligation: 'sc-ob',
      number: 'sc-nu',
      quote: 'sc-s',
      comment: 'sc-c',
      name: 'sc-ty',
      acronym: 'sc-ac',
      url: 'sc-u',
      long: 'sc-long',
    };

    for (const tok of tokens) {
      if (tok.kind === 'placeholder') {
        const match = tok.value.match(/^\uE000(\d+)\uE001$/);
        const slot = match && slots[Number(match[1])];
        if (slot) parent.appendChild(slot.node.cloneNode(true));
        continue;
      }
      if (tok.kind === 'space' || tok.kind === 'punct') {
        parent.appendChild(document.createTextNode(tok.value));
        continue;
      }
      const cls = classMap[tok.kind] || '';
      if (tok.kind === 'word' || tok.kind === 'name' || tok.kind === 'acronym' || tok.kind === 'long') {
        appendAnchoredWord(parent, tok.value, cls);
      } else if (cls) {
        const span = document.createElement('span');
        span.className = cls;
        span.textContent = tok.value;
        parent.appendChild(span);
      } else {
        parent.appendChild(document.createTextNode(tok.value));
      }
    }
  }

  function buildFormattedFragment(nodes) {
    const { text, slots } = extractInlinePlaceholders(nodes);
    const visualLen = (str) => str.replace(/\uE000(\d+)\uE001/g, (_, idx) => 'x'.repeat(slots[Number(idx)]?.len || 4)).length;

    const frag = document.createDocumentFragment();
    const lines = Engine.formatInlineDocument(text, {
      indentMode: settings.indentMode,
      visualLenFn: visualLen,
    });

    if (!settings.indentMode) {
      const tokens = Engine.tokenizeInline(text, {
        sentenceStart: true,
        highlightLongWords: settings.longWords,
        includeInlineBrackets: true,
      });
      appendTokens(frag, tokens, slots);
      return frag;
    }

    for (const ln of lines) {
      const lineEl = document.createElement('span');
      lineEl.className = 'sc-line';
      for (let g = 0; g < ln.indent; g++) {
        const guide = document.createElement('span');
        guide.className = 'sc-guide';
        lineEl.appendChild(guide);
      }

      const textEl = document.createElement('span');
      textEl.className = 'sc-text';
      if (ln.isComment) {
        const commentSpan = document.createElement('span');
        commentSpan.className = 'sc-c';
        commentSpan.textContent = ln.text;
        textEl.appendChild(commentSpan);
      } else {
        const tokens = Engine.tokenizeInline(ln.text, {
          sentenceStart: ln.sentenceStart,
          highlightLongWords: settings.longWords,
          includeInlineBrackets: true,
        });
        appendTokens(textEl, tokens, slots);
      }

      lineEl.appendChild(textEl);
      frag.appendChild(lineEl);
    }
    return frag;
  }

  function codeFraction(el, totalLen) {
    if (!totalLen) return 1;
    let len = 0;
    el.querySelectorAll('code, kbd, samp').forEach((node) => {
      if (!node.parentElement.closest('code, kbd, samp')) {
        len += (node.textContent || '').trim().length;
      }
    });
    return len / totalLen;
  }

  function shouldFormatElement(el) {
    if (el.closest('nav, header, footer, aside, pre, code, script, style, button, [contenteditable="true"], #sc-pill-host')) {
      return false;
    }
    if (el.querySelector('p, div, table, input, textarea, select, pre, iframe, canvas, video')) {
      return false;
    }
    const text = el.innerText.replace(/\s+/g, ' ').trim();
    if (text.length < 35) return false;
    if (codeFraction(el, text.length) > 0.45) return false;
    return true;
  }

  function updatePill() {
    if (!isActive || !settings.showPill) {
      pillHost?.remove();
      pillHost = null;
      return;
    }
    if (window.top !== window.self) return;

    if (!pillHost) {
      pillHost = document.createElement('div');
      pillHost.id = 'sc-pill-host';
      const shadow = pillHost.attachShadow({ mode: 'open' });
      const style = document.createElement('style');
      style.textContent = `
        :host {
          all: initial;
          position: fixed;
          bottom: max(14px, env(safe-area-inset-bottom));
          right: 14px;
          z-index: 2147483647;
          font-family: system-ui, -apple-system, sans-serif;
        }
        .pill {
          display: flex;
          align-items: center;
          gap: 8px;
          background: #141619;
          color: #e6e8eb;
          border: 1px solid #2d323a;
          border-radius: 7px;
          padding: 5px 8px 5px 10px;
          font-size: 12px;
          line-height: 1;
          font-variant-numeric: tabular-nums;
        }
        .count { color: #8d95a0; }
        button {
          background: #232830;
          color: #e6e8eb;
          border: 1px solid #353b45;
          border-radius: 5px;
          padding: 4px 8px;
          font: inherit;
          font-size: 11px;
          font-weight: 500;
          cursor: pointer;
        }
        button:hover { background: #2d333d; }
        @media (pointer: coarse) {
          .pill { padding: 7px 10px 7px 12px; font-size: 13px; }
          button { padding: 7px 11px; font-size: 12px; }
        }
      `;
      const wrap = document.createElement('div');
      wrap.className = 'pill';
      const label = document.createElement('span');
      label.textContent = 'SkimCode';
      const count = document.createElement('span');
      count.className = 'count';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = 'Restore';
      btn.addEventListener('click', () => { toggleActive(); });
      wrap.append(label, count, btn);
      shadow.append(style, wrap);
      document.body.appendChild(pillHost);
    }

    const countEl = pillHost.shadowRoot?.querySelector('.count');
    if (countEl) countEl.textContent = `${trackedNodes.size} blocks`;
  }

  async function applyFormatting() {
    const token = ++runToken;
    isBusy = true;
    try {
      injectStyles();

      const items = [];
      if (trackedNodes.size > 0) {
        for (const el of trackedNodes) {
          if (el.isConnected && originalChildren.has(el)) {
            items.push({ el, orig: originalChildren.get(el) });
          }
        }
      } else {
        document.querySelectorAll('p, li, blockquote, dd').forEach((el) => {
          if (!shouldFormatElement(el)) return;
          const saved = Array.from(el.childNodes).map((n) => n.cloneNode(true));
          originalChildren.set(el, saved);
          trackedNodes.add(el);
          items.push({ el, orig: saved });
        });
      }

      const BATCH = 25;
      for (let i = 0; i < items.length; i += BATCH) {
        if (token !== runToken || !isActive) return;
        const chunk = items.slice(i, i + BATCH);
        await new Promise((resolve) => requestAnimationFrame(() => {
          if (token !== runToken || !isActive) { resolve(); return; }
          for (const { el, orig } of chunk) {
            el.replaceChildren(buildFormattedFragment(orig));
            el.classList.add('sc-block');
            el.classList.toggle('sc-mono', settings.monospace);
          }
          resolve();
        }));
        if (globalThis.scheduler?.yield) await scheduler.yield();
      }
      if (token === runToken && isActive) updatePill();
    } finally {
      if (token === runToken) isBusy = false;
    }
  }

  function restoreOriginal() {
    runToken++;
    isBusy = false;
    for (const el of trackedNodes) {
      if (el.isConnected && originalChildren.has(el)) {
        const cloned = originalChildren.get(el).map((n) => n.cloneNode(true));
        el.replaceChildren(...cloned);
        el.classList.remove('sc-block', 'sc-mono');
      }
    }
    trackedNodes.clear();
    styleEl?.remove();
    styleEl = null;
    pillHost?.remove();
    pillHost = null;
  }

  async function toggleActive() {
    if (isBusy) return getStatus();
    await loadSettings();
    isActive = !isActive;
    if (isActive) await applyFormatting();
    else restoreOriginal();
    return getStatus();
  }

  function getStatus() {
    return { active: isActive, blockCount: trackedNodes.size, settings };
  }

  ext.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    (async () => {
      if (!message || !message.type) { sendResponse(getStatus()); return; }
      if (message.type === 'GET_STATUS') {
        await loadSettings();
        sendResponse(getStatus());
      } else if (message.type === 'TOGGLE') {
        sendResponse(await toggleActive());
      } else if (message.type === 'RESTORE') {
        if (isActive) { isActive = false; restoreOriginal(); }
        sendResponse(getStatus());
      } else if (message.type === 'UPDATE_SETTINGS') {
        settings = { ...DEFAULT_SETTINGS, ...(message.settings || {}) };
        if (isActive) await applyFormatting();
        sendResponse(getStatus());
      }
    })();
    return true;
  });

  ext.storage.onChanged?.addListener((changes, area) => {
    if (area !== 'local' || !changes.settings) return;
    settings = { ...DEFAULT_SETTINGS, ...(changes.settings.newValue || {}) };
    if (isActive && !isBusy) applyFormatting();
  });

  loadSettings();
})();
