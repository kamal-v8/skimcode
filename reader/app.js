(() => {
  'use strict';

  const Engine = globalThis.SkimCodeEngine;
  const esc = Engine.escapeHtml;
  const REPO_SLUG = 'kamal-v8/skimcode';

  const SAMPLE_DOC = `Service Level & Refund Terms (Excerpt)

Standard workspace subscriptions renew automatically on your monthly billing date, unless you cancel at least 24 hours before the renewal window closes. We never charge restocking fees on digital seats, and unused team credits do not expire within the first 12 months.

However, enterprise SLA deployments (which include dedicated hardware allocation and manual onboarding) are not eligible for "self-serve" refunds after day 14. Administrators must submit written cancellation notice for custom v2.4.1 appliances, except when verified downtime exceeds $1,250.50 in monthly credits.

For example, Dr. Patel's research lab upgraded 18 seats mid-cycle, but they could not downgrade until the next billing cycle because custom quotas had already been provisioned.

\`\`\`bash
# Fenced code blocks stay intact and are never sentence-split
curl -s https://api.service.internal/v2/status.json | jq '.uptime'
\`\`\``;

  const STORE_KEY = 'skimcode:desk:v2';
  const MAX_FILE = 15 * 1024 * 1024;
  const MAX_CHARS = 300000;
  const BUCKET_PREVIEW_LIMIT = 25;

  const $ = (sel) => document.querySelector(sel);
  const input = $('#input');
  const out = $('#out');
  const emptyMinimal = $('#emptyMinimal');
  const canvasScroll = $('#canvasScroll');
  const backdrop = $('#backdrop');
  const desk = $('#desk');
  const editorPane = $('#editorPane');
  const inspector = $('#inspector');
  const sampleStrip = $('#sampleStrip');
  const toastEl = $('#toast');
  const infoDialog = $('#infoDialog');

  const defaultState = {
    text: '',
    docName: 'Example',
    isSample: true,
    indent: true,
    anchor: 'subtle',
    signalsColor: true,
    audit: false,
    focus: false,
    font: 'mono',
    editing: true,
    inspectorOpen: false,
  };

  let state = { ...defaultState };
  try {
    const saved = JSON.parse(localStorage.getItem(STORE_KEY) || '{}');
    if (saved && typeof saved === 'object') {
      state = { ...defaultState, ...saved, editing: true, inspectorOpen: false };
    }
  } catch {}

  const folded = new Set();
  const expandedBuckets = new Set();
  let model = {
    rows: [],
    stats: { paragraphs: 0, sentences: 0, words: 0, longestSentenceWords: 0 },
    sidText: [],
    spans: [],
    signals: { negations: [], exceptions: [], obligations: [], figures: [], outline: [] },
  };
  let signalSidSet = new Set();
  let active = -1;
  let linkedSid = -1;
  let charW = 0;
  let lastFit = 0;
  let toastTimer = 0;

  function saveState() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify({
        text: input.value,
        docName: state.docName,
        isSample: state.isSample,
        indent: state.indent,
        anchor: state.anchor,
        signalsColor: state.signalsColor,
        audit: state.audit,
        focus: state.focus,
        font: state.font,
        editing: state.editing,
        inspectorOpen: state.inspectorOpen,
      }));
    } catch {}
  }

  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toastEl.hidden = true; }, 2200);
  }

  function configureRepoLinks() {
    const ghUser = location.hostname.endsWith('.github.io') ? location.hostname.split('.')[0] : null;
    const slug = ghUser ? `${ghUser}/skimcode` : REPO_SLUG;
    const owner = slug.split('/')[0];
    $('#skillInstallCmd').textContent = `npx skills add ${slug}`;
    $('#repoExtLink').href = `https://github.com/${slug}`;
    $('#repoReleasesLink').href = `https://github.com/${slug}/releases`;
    $('#pagesLink').href = `https://${owner}.github.io/skimcode/`;
  }

  function locateSpans(src, texts) {
    let norm = '';
    const map = [];
    let space = false;
    for (let i = 0; i < src.length; i++) {
      if (/\s/.test(src[i])) {
        if (!space && norm) { norm += ' '; map.push(i); }
        space = true;
      } else {
        norm += src[i];
        map.push(i);
        space = false;
      }
    }
    const spans = [];
    let cur = 0;
    texts.forEach((t, sid) => {
      const n = (t || '').replace(/\s+/g, ' ').trim();
      if (!n) return;
      let k = norm.indexOf(n, cur);
      let len = n.length;
      if (k < 0) {
        len = Math.min(24, n.length);
        k = norm.indexOf(n.slice(0, len), cur);
      }
      if (k < 0) return;
      spans[sid] = { start: map[k], end: map[Math.min(norm.length, k + len) - 1] + 1 };
      cur = k + len;
    });
    return spans;
  }

  function measureCols() {
    if (!charW) {
      const m = document.createElement('span');
      m.style.cssText = 'position:absolute;visibility:hidden;white-space:pre;font-family:var(--mono);font-size:var(--out-fs)';
      m.textContent = '000 '.repeat(25);
      canvasScroll.append(m);
      charW = m.getBoundingClientRect().width / 100;
      m.remove();
    }
    const avail = Math.min(out.clientWidth || canvasScroll.clientWidth, 760) - 70;
    return charW ? Math.max(32, Math.min(76, Math.floor(avail / charW) - 1)) : 68;
  }

  function renderSignalBucket(listEl, items, bucket, query) {
    const q = (query || '').trim().toLowerCase();
    const filtered = q
      ? items.filter((it) => it.label.toLowerCase().includes(q) || String(it.tag || it.words || '').toLowerCase().includes(q))
      : items;

    if (!filtered.length) {
      listEl.innerHTML = `<li class="sig-empty">${q ? 'No match' : 'None detected'}</li>`;
      return;
    }

    const isExpanded = Boolean(q) || expandedBuckets.has(bucket);
    const visible = isExpanded ? filtered : filtered.slice(0, BUCKET_PREVIEW_LIMIT);
    const remaining = filtered.length - visible.length;

    let html = visible.map((it) => {
      const prefix = bucket === 'outline' ? (it.isHeading ? '# ' : `¶${it.para + 1} `) : '';
      const tag = bucket === 'outline' ? `${it.words}w` : String(it.tag);
      return `<li><button type="button" class="sig-btn" data-bucket="${bucket}" data-jump-sid="${it.sid}" data-jump-para="${it.para ?? -1}">` +
        `<span class="sig-text">${esc(prefix + it.label)}</span>` +
        `<span class="sig-tag">${esc(tag)}</span></button></li>`;
    }).join('');

    if (remaining > 0) {
      html += `<li><button type="button" class="sig-more-btn" data-expand-bucket="${bucket}">+${remaining} more…</button></li>`;
    }
    listEl.innerHTML = html;
  }

  function renderInspector() {
    const q = $('#signalFilter').value;
    const { negations, exceptions, obligations, figures, outline } = model.signals;
    const total = negations.length + exceptions.length + obligations.length + figures.length;
    $('#inspectorTotal').textContent = String(total);
    $('#negCount').textContent = String(negations.length);
    $('#excCount').textContent = String(exceptions.length);
    $('#oblCount').textContent = String(obligations.length);
    $('#figCount').textContent = String(figures.length);
    $('#outlineCount').textContent = String(outline.length);

    renderSignalBucket($('#negList'), negations, 'neg', q);
    renderSignalBucket($('#excList'), exceptions, 'exc', q);
    renderSignalBucket($('#oblList'), obligations, 'obl', q);
    renderSignalBucket($('#figList'), figures, 'fig', q);
    renderSignalBucket($('#outlineList'), outline, 'outline', q);
  }

  function getActiveSource() {
    if (input.value.trim()) return { text: input.value, isExample: false };
    if (state.isSample) return { text: SAMPLE_DOC, isExample: true };
    return { text: '', isExample: false };
  }

  function render() {
    const hasRaw = input.value.trim().length > 0;
    const { text: activeText, isExample } = getActiveSource();
    const hasOutput = activeText.trim().length > 0;

    sampleStrip.hidden = !isExample;
    emptyMinimal.hidden = hasOutput;
    out.hidden = !hasOutput;
    $('#exportBtn').disabled = !hasOutput;
    $('#exportMdBtn').disabled = !hasOutput;
    $('#exportAuditBtn').disabled = !hasOutput;
    $('#exportHtmlBtn').disabled = !hasOutput;
    $('#exportJsonBtn').disabled = !hasOutput;
    $('#clearBtn').disabled = !hasRaw;
    $('#topClearBtn').disabled = !hasOutput;

    if (!hasOutput) {
      model = {
        rows: [],
        stats: { paragraphs: 0, sentences: 0, words: 0, longestSentenceWords: 0 },
        sidText: [],
        spans: [],
        signals: { negations: [], exceptions: [], obligations: [], figures: [], outline: [] },
      };
      signalSidSet = new Set();
      active = -1;
      paintBackdrop(-1);
      renderInspector();
      out.textContent = '';
      updateTelemetry();
      updateTrapCounter();
      applyToggles();
      return;
    }

    lastFit = measureCols();
    model = Engine.parseDocument(activeText, {
      maxWidth: lastFit,
      anchor: state.anchor,
      indentMode: state.indent,
    });
    model.spans = hasRaw ? locateSpans(input.value, model.sidText) : [];
    signalSidSet = new Set([
      ...model.signals.negations.map((s) => s.sid),
      ...model.signals.exceptions.map((s) => s.sid),
      ...model.signals.obligations.map((s) => s.sid),
      ...model.signals.figures.map((s) => s.sid),
    ]);
    linkedSid = -1;
    paintBackdrop(-1);
    renderInspector();

    const chev = `<svg viewBox="0 0 12 12" width="11" height="11" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 4.5 6 7.5l3-3"/></svg>`;
    const { rows } = model;
    let html = '';
    let n = 0;

    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      const firstOfPara = r.para >= 0 && (i === 0 || rows[i - 1].para !== r.para);
      n++;
      if (r.para >= 0 && folded.has(r.para) && !firstOfPara) {
        if (rows[i - 1].para === r.para && (i < 2 || rows[i - 2].para !== r.para)) {
          let hidden = 0;
          for (let j = i; j < rows.length && rows[j].para === r.para; j++) hidden++;
          html += `<div class="row placeholder-row" data-p="${r.para}"><span class="n"></span><span class="f"></span><span class="t"><span class="ind"></span><button type="button" data-unfold="${r.para}">... ${hidden} more line${hidden > 1 ? 's' : ''}</button></span></div>`;
        }
        continue;
      }
      const multi = firstOfPara && rows[i + 1] && rows[i + 1].para === r.para;
      const hasSignal = r.kind !== 'blank' && signalSidSet.has(r.sid) ? ' data-has-signal="1"' : '';
      html += `<div class="row${folded.has(r.para) && firstOfPara ? ' folded' : ''}" data-i="${i}" data-p="${r.para}"${r.kind === 'blank' ? '' : ` data-s="${r.sid}"`}${hasSignal}>` +
        `<span class="n">${n}</span>` +
        `<span class="f">${multi ? `<button type="button" data-fold="${r.para}" aria-label="Toggle fold paragraph">${chev}</button>` : ''}</span>` +
        `<span class="t">${'<span class="ind"></span>'.repeat(r.indent)}<span class="t-body">${r.html}</span></span></div>`;
    }

    out.innerHTML = html;
    applyToggles();
    setActive(Math.min(active, rows.length - 1), false);
    updateTelemetry();
    updateTrapCounter();
  }

  function updateTelemetry() {
    const hasRaw = input.value.trim().length > 0;
    const isExample = !hasRaw && state.isSample;
    const s = model.stats || {};
    const sig = model.signals || {};
    const words = s.words || 0;
    $('#docSource').textContent = hasRaw ? (state.docName || 'Pasted text') : (isExample ? 'Example' : 'Empty');
    $('#inMeta').textContent = hasRaw ? `${words.toLocaleString()} words` : 'Empty';
    if (!words) {
      $('#telemetry').textContent = '0 words';
      return;
    }
    const mins = Math.max(1, Math.round(words / 230));
    const traps = sig.negations.length + sig.exceptions.length + sig.obligations.length;
    const prefix = isExample ? 'Example' : 'Local';
    $('#telemetry').textContent = window.innerWidth <= 520
      ? `${prefix} · ${words.toLocaleString()}w · ${traps} traps`
      : `${prefix} · ${words.toLocaleString()} words · ~${mins} min · ${traps} traps`;
  }

  function getTrapSids() {
    return Array.from(new Set([
      ...model.signals.negations.map((x) => x.sid),
      ...model.signals.exceptions.map((x) => x.sid),
      ...model.signals.obligations.map((x) => x.sid),
    ])).sort((a, b) => a - b);
  }

  function updateTrapCounter() {
    const el = $('#trapCounter');
    const trapSids = getTrapSids();
    if (!trapSids.length || active < 0) {
      el.hidden = true;
      return;
    }
    const currentSid = Number(out.querySelector(`.row[data-i="${active}"]`)?.dataset.s || 0);
    const idx = trapSids.indexOf(currentSid);
    if (idx < 0) {
      el.hidden = true;
      return;
    }
    el.textContent = `Trap ${idx + 1}/${trapSids.length}`;
    el.hidden = false;
  }

  function visibleRows() {
    return Array.from(out.querySelectorAll('.row:not(.placeholder-row)'));
  }

  function setActive(i, scroll = true, flash = false) {
    out.querySelectorAll('.row.active, .row.near, .row.stmt, .row.flash').forEach((r) => r.classList.remove('active', 'near', 'stmt', 'flash'));
    active = i;
    if (i < 0) { updateTrapCounter(); return; }
    const el = out.querySelector(`.row[data-i="${i}"]`);
    if (!el) return;
    el.classList.add('active');
    if (el.dataset.s) {
      out.querySelectorAll(`.row[data-s="${el.dataset.s}"]`).forEach((r) => {
        r.classList.add('stmt');
        if (flash) r.classList.add('flash');
      });
    }
    el.previousElementSibling?.classList.add('near');
    el.nextElementSibling?.classList.add('near');
    linkFromOutput(el.dataset.s, scroll);
    updateTrapCounter();
    if (scroll) {
      el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
    if (flash) {
      setTimeout(() => out.querySelectorAll('.row.flash').forEach((r) => r.classList.remove('flash')), 900);
    }
  }

  function jumpToSentence(sid, para, flash = true) {
    if (para >= 0 && folded.has(para)) {
      folded.delete(para);
      render();
    }
    const target = out.querySelector(`.row[data-s="${sid}"]`);
    if (!target) return;
    setActive(+target.dataset.i, true, flash);
    if (window.innerWidth <= 840) {
      state.inspectorOpen = false;
      applyToggles();
    }
  }

  function stepLine(dir) {
    const rows = visibleRows().filter((r) => r.querySelector('.t-body')?.textContent.trim());
    if (!rows.length) return;
    let idx = rows.findIndex((r) => +r.dataset.i === active);
    idx = idx < 0 ? 0 : Math.max(0, Math.min(rows.length - 1, idx + dir));
    setActive(+rows[idx].dataset.i);
  }

  function stepTrap(dir) {
    const trapSids = getTrapSids();
    if (!trapSids.length) { toast('No negation, exception, or obligation traps found.'); return; }
    const currentSid = active >= 0 ? Number(out.querySelector(`.row[data-i="${active}"]`)?.dataset.s || 0) : 0;
    let targetSid;
    if (dir > 0) {
      targetSid = trapSids.find((s) => s > currentSid) ?? trapSids[0];
    } else {
      const prev = trapSids.filter((s) => s < currentSid);
      targetSid = prev.length ? prev[prev.length - 1] : trapSids[trapSids.length - 1];
    }
    const row = out.querySelector(`.row[data-s="${targetSid}"]`);
    const para = row ? Number(row.dataset.p) : -1;
    jumpToSentence(targetSid, para, true);
  }

  function paintBackdrop(sid) {
    const t = input.value;
    if (!t) {
      backdrop.textContent = '';
      return null;
    }
    const sp = model.spans && model.spans[sid];
    backdrop.innerHTML = sp
      ? esc(t.slice(0, sp.start)) + '<mark>' + esc(t.slice(sp.start, sp.end)) + '</mark>' + esc(t.slice(sp.end)) + '\n'
      : esc(t) + '\n';
    backdrop.scrollTop = input.scrollTop;
    return backdrop.querySelector('mark');
  }

  function markRows(sid) {
    out.querySelectorAll('.row.linked').forEach((r) => r.classList.remove('linked'));
    if (sid >= 0) out.querySelectorAll(`.row[data-s="${sid}"]`).forEach((r) => r.classList.add('linked'));
  }

  function linkFromOutput(sid, scrollInput, force) {
    sid = sid === undefined || sid === null || sid === '' ? -1 : +sid;
    if (sid === linkedSid && !force) return;
    linkedSid = sid;
    markRows(sid);
    const m = paintBackdrop(sid);
    if (m && scrollInput && state.editing) {
      const top = m.offsetTop;
      const h = input.clientHeight;
      if (top < input.scrollTop + 24 || top > input.scrollTop + h - 60) {
        input.scrollTop = Math.max(0, top - h * 0.35);
        backdrop.scrollTop = input.scrollTop;
      }
    }
  }

  function linkFromInput() {
    const pos = input.selectionStart;
    const spans = model.spans || [];
    let sid = -1;
    for (let k = 0; k < spans.length; k++) {
      const sp = spans[k];
      if (sp && pos >= sp.start && pos <= sp.end) { sid = k; break; }
    }
    linkedSid = sid;
    markRows(sid);
    paintBackdrop(sid);
    const first = sid >= 0 && out.querySelector(`.row[data-s="${sid}"]`);
    if (first) first.scrollIntoView({ block: 'nearest' });
  }

  function applyToggles() {
    $('#indentBtn').setAttribute('aria-pressed', String(state.indent));
    $('#signalsColorBtn').setAttribute('aria-pressed', String(state.signalsColor));
    $('#auditBtn').setAttribute('aria-pressed', String(state.audit));
    $('#focusBtn').setAttribute('aria-pressed', String(state.focus));
    $('#editBtn').setAttribute('aria-pressed', String(state.editing));
    $('#inspectorBtn').setAttribute('aria-pressed', String(state.inspectorOpen));

    document.querySelectorAll('#anchorSeg button').forEach((b) => {
      b.setAttribute('aria-pressed', String(b.dataset.anchor === state.anchor));
    });
    const anchorHints = {
      off: 'normal',
      subtle: '38% lead',
      strong: '48% bold',
    };
    $('#anchorHint').textContent = anchorHints[state.anchor] || '38% lead';
    document.querySelectorAll('#fontSeg button').forEach((b) => {
      b.setAttribute('aria-pressed', String(b.dataset.font === state.font));
    });

    out.classList.toggle('plain', !state.signalsColor);
    out.classList.toggle('audit', state.audit);
    out.classList.toggle('focus', state.focus);
    out.classList.toggle('font-sans', state.font === 'sans');
    out.classList.toggle('anchor-strong', state.anchor === 'strong');

    editorPane.hidden = !state.editing;
    inspector.hidden = !state.inspectorOpen;
    desk.classList.toggle('with-editor', state.editing);
    desk.classList.toggle('no-inspector', !state.inspectorOpen);
  }

  function loadText(text, docName, isSample = false) {
    input.value = text;
    state.docName = docName;
    state.isSample = isSample;
    folded.clear();
    expandedBuckets.clear();
    active = -1;
    render();
    saveState();
  }

  async function pasteFromClipboard() {
    try {
      const t = await navigator.clipboard.readText();
      if (t && t.trim()) {
        loadText(t, 'Pasted text', false);
        toast('Loaded clipboard text.');
      } else {
        if (!state.editing) toggleEdit(true);
        input.focus();
        toast('Clipboard empty — paste directly in Raw source.');
      }
    } catch {
      if (!state.editing) toggleEdit(true);
      input.focus();
      toast('Press Ctrl+V / Cmd+V to paste.');
    }
  }

  async function openFile(file) {
    if (!file) return;
    if (file.size > MAX_FILE) { toast('File is over 15 MB.'); return; }
    let text = await file.text();
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    if (ext === 'md' || ext === 'markdown') text = Engine.cleanMarkdown(text);
    if (text.length > MAX_CHARS) {
      text = text.slice(0, MAX_CHARS);
      toast('Truncated to 300,000 characters.');
    }
    loadText(text, file.name, false);
  }

  function buildAuditMarkdown() {
    const s = model.stats;
    const sig = model.signals;
    const section = (title, items) => {
      if (!items.length) return `## ${title} (0)\n\n_None detected._\n`;
      return `## ${title} (${items.length})\n\n` + items.map((it) => `- **\`${it.tag}\`**: ${it.label}`).join('\n') + '\n';
    };
    return [
      `# SkimCode Audit — ${state.docName || 'Pasted text'}`,
      ``,
      `Stats: ${s.words} words · ${s.sentences} sentences · longest: ${s.longestSentenceWords}w`,
      ``,
      section('Negations', sig.negations),
      section('Exceptions & Conditionals', sig.exceptions),
      section('Obligations', sig.obligations),
      section('Figures', sig.figures),
    ].join('\n');
  }

  function buildOfflineSnapshotHtml() {
    const title = esc(state.docName || 'SkimCode Export');
    const s = model.stats;
    const rowsHtml = model.rows.map((r, i) => {
      const guides = '<span class="ind"></span>'.repeat(r.indent);
      return `<div class="row"><span class="n">${i + 1}</span><span class="t">${guides}<span>${r.html}</span></span></div>`;
    }).join('\n');

    return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} — SkimCode Snapshot</title>
<style>
  body { margin: 0; padding: 28px 18px; background: #0b0c0e; color: #e6e8eb; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 14px; line-height: 1.75; }
  .wrap { max-width: 76ch; margin: 0 auto; }
  .meta { padding-bottom: 12px; margin-bottom: 16px; border-bottom: 1px solid #1f2329; color: #9aa2ad; font-family: system-ui, sans-serif; font-size: 12px; }
  .row { display: grid; grid-template-columns: 36px 1fr; }
  .n { color: #6e7681; text-align: right; padding-right: 12px; user-select: none; font-size: 11.5px; }
  .t { display: flex; white-space: pre-wrap; word-break: break-word; }
  .ind { display: inline-block; width: 18px; flex-shrink: 0; border-left: 1px solid rgba(255,255,255,0.08); margin-left: 4px; }
  .ng { color: #f27488; font-weight: 600; text-decoration: underline rgba(242,116,136,.42) 1.5px; }
  .k { color: #e2a258; font-weight: 500; } .ob { color: #68b0e3; font-weight: 600; } .nu { color: #67bf96; font-weight: 500; }
  .s { color: #8ec2a3; } .c { color: #7d8796; font-style: italic; } .ty { color: #8eb0d8; } .ac, .u { color: #6eb8c4; font-weight: 500; }
  .anc-subtle { font-weight: 500; } .anc-strong { font-weight: 700; color: #ffffff; } .anc-suf { opacity: 0.74; }
  .cb { padding: 0 8px; background: #111317; border-left: 2px solid #2d333d; color: #9aa2ad; }
</style>
</head>
<body>
  <div class="wrap">
    <div class="meta">${title} · ${s.words} words · ${s.sentences} sentences · ${model.signals.negations.length} negations · ${model.signals.exceptions.length} exceptions · ${model.signals.obligations.length} obligations</div>
    ${rowsHtml}
  </div>
</body>
</html>`;
  }

  function closePopover(id) {
    const el = document.getElementById(id);
    if (!el) return;
    if (typeof el.hidePopover === 'function' && el.matches(':popover-open')) el.hidePopover();
    else el.classList.remove(':popover-open');
  }

  function toggleEdit(force) {
    state.editing = typeof force === 'boolean' ? force : !state.editing;
    applyToggles();
    charW = 0;
    render();
    saveState();
    if (state.editing) input.focus();
  }

  function readHash() {
    if (!location.hash.startsWith('#t=')) return;
    let t = '';
    try { t = decodeURIComponent(location.hash.slice(3)); } catch { return; }
    history.replaceState(null, '', location.pathname + location.search);
    if (!t.trim()) return;
    loadText(t, 'Shared selection', false);
  }

  input.value = state.text;

  let raf = 0;
  input.addEventListener('input', () => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      if (input.value.trim()) {
        state.isSample = false;
        state.docName = 'Pasted text';
      }
      folded.clear();
      expandedBuckets.clear();
      render();
      saveState();
    });
  });

  input.addEventListener('scroll', () => { backdrop.scrollTop = input.scrollTop; });
  input.addEventListener('click', linkFromInput);
  input.addEventListener('keyup', (e) => { if (!e.metaKey && !e.ctrlKey) requestAnimationFrame(linkFromInput); });

  $('#newPasteBtn').addEventListener('click', pasteFromClipboard);
  $('#emptyPasteBtn').addEventListener('click', pasteFromClipboard);
  $('#emptySampleBtn').addEventListener('click', () => loadText('', 'Example', true));
  $('#openBtn').addEventListener('click', () => $('#fileInput').click());
  $('#fileInput').addEventListener('change', (e) => {
    openFile(e.target.files?.[0]);
    e.target.value = '';
  });

  $('#clearBtn').addEventListener('click', () => loadText('', '', false));
  $('#topClearBtn').addEventListener('click', () => loadText('', '', false));
  $('#dismissSampleBtn').addEventListener('click', () => loadText('', '', false));
  $('#closeEditBtn').addEventListener('click', () => toggleEdit(false));

  $('#indentBtn').addEventListener('click', () => {
    state.indent = !state.indent;
    render();
    saveState();
  });

  $('#signalsColorBtn').addEventListener('click', () => {
    state.signalsColor = !state.signalsColor;
    applyToggles();
    saveState();
  });

  $('#auditBtn').addEventListener('click', () => {
    state.audit = !state.audit;
    applyToggles();
    saveState();
  });

  $('#focusBtn').addEventListener('click', () => {
    state.focus = !state.focus;
    if (state.focus && active < 0) stepLine(0);
    applyToggles();
    saveState();
  });

  document.querySelectorAll('#anchorSeg button').forEach((b) => b.addEventListener('click', () => {
    state.anchor = b.dataset.anchor;
    render();
    saveState();
  }));

  document.querySelectorAll('#fontSeg button').forEach((b) => b.addEventListener('click', () => {
    state.font = b.dataset.font;
    applyToggles();
    saveState();
  }));

  $('#editBtn').addEventListener('click', () => toggleEdit());

  $('#inspectorBtn').addEventListener('click', () => {
    state.inspectorOpen = !state.inspectorOpen;
    applyToggles();
    charW = 0;
    render();
    saveState();
  });

  $('#closeInspectorBtn').addEventListener('click', () => {
    state.inspectorOpen = false;
    applyToggles();
    saveState();
  });

  $('#signalFilter').addEventListener('input', renderInspector);

  $('#inspectorBody').addEventListener('click', (e) => {
    const expandBtn = e.target.closest('[data-expand-bucket]');
    if (expandBtn) {
      expandedBuckets.add(expandBtn.dataset.expandBucket);
      renderInspector();
      return;
    }
    const btn = e.target.closest('[data-jump-sid]');
    if (!btn) return;
    jumpToSentence(+btn.dataset.jumpSid, +btn.dataset.jumpPara, true);
  });

  out.addEventListener('click', (e) => {
    const f = e.target.closest('[data-fold]');
    const u = e.target.closest('[data-unfold]');
    if (f) { const p = +f.dataset.fold; folded.has(p) ? folded.delete(p) : folded.add(p); render(); return; }
    if (u) { folded.delete(+u.dataset.unfold); render(); return; }
    const row = e.target.closest('.row:not(.placeholder-row)');
    if (row) {
      setActive(+row.dataset.i, false);
      linkFromOutput(row.dataset.s, true, true);
    }
  });

  out.addEventListener('mouseover', (e) => {
    const row = e.target.closest('.row:not(.placeholder-row)');
    if (row && row.dataset.s) linkFromOutput(row.dataset.s, false);
  });

  out.addEventListener('mouseleave', () => {
    const a = out.querySelector('.row.active');
    linkFromOutput(a ? a.dataset.s : -1, false);
  });

  $('#exportMdBtn').addEventListener('click', async () => {
    const md = model.rows.map((r) => '  '.repeat(r.indent) + r.plain).join('\n');
    try {
      await navigator.clipboard.writeText(md);
      toast('Copied indented Markdown.');
    } catch { toast('Clipboard unavailable.'); }
    closePopover('exportPop');
  });

  $('#exportAuditBtn').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(buildAuditMarkdown());
      toast('Copied Signals Audit report.');
    } catch { toast('Clipboard unavailable.'); }
    closePopover('exportPop');
  });

  $('#exportJsonBtn').addEventListener('click', async () => {
    const payload = JSON.stringify({
      stats: model.stats,
      signals: model.signals,
      rows: model.rows.map((r) => ({ sid: r.sid, para: r.para, indent: r.indent, kind: r.kind, text: r.plain })),
    }, null, 2);
    try {
      await navigator.clipboard.writeText(payload);
      toast('Copied structured JSON.');
    } catch { toast('Clipboard unavailable.'); }
    closePopover('exportPop');
  });

  $('#exportHtmlBtn').addEventListener('click', () => {
    const html = buildOfflineSnapshotHtml();
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(state.docName || 'skimcode').replace(/\.[^.]+$/, '')}-skimcode.html`;
    a.click();
    URL.revokeObjectURL(url);
    closePopover('exportPop');
    toast('Downloaded offline HTML snapshot.');
  });

  $('#infoBtn').addEventListener('click', () => infoDialog.showModal());
  $('#statusShortcutsBtn').addEventListener('click', () => infoDialog.showModal());
  $('#closeInfoBtn').addEventListener('click', () => infoDialog.close());
  if (!('closedBy' in HTMLDialogElement.prototype)) {
    const outside = (e) => {
      const r = infoDialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    let downOut = false;
    infoDialog.addEventListener('pointerdown', (e) => { downOut = outside(e); });
    infoDialog.addEventListener('pointerup', (e) => { if (downOut && outside(e)) infoDialog.close(); });
  }

  $('#copySkillCmdBtn').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText($('#skillInstallCmd').textContent);
      toast('Copied CLI install command.');
    } catch { toast('Clipboard unavailable.'); }
  });

  window.addEventListener('paste', (e) => {
    if (document.activeElement === input || document.activeElement === $('#signalFilter')) return;
    const text = e.clipboardData?.getData('text/plain');
    if (!text || !text.trim()) return;
    e.preventDefault();
    loadText(text, 'Pasted text', false);
    toast('Loaded pasted text.');
  });

  window.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || infoDialog.open) return;
    if (document.activeElement === input || document.activeElement === $('#signalFilter')) {
      if (e.key === 'Escape' && document.activeElement === input && state.editing) toggleEdit(false);
      return;
    }
    const k = e.key;
    if (k === 'j' || k === 'ArrowDown') { e.preventDefault(); stepLine(1); }
    else if (k === 'k' || k === 'ArrowUp') { e.preventDefault(); stepLine(-1); }
    else if (k === 'n') { e.preventDefault(); stepTrap(1); }
    else if (k === 'N') { e.preventDefault(); stepTrap(-1); }
    else if (k === 'a' && getActiveSource().text.trim()) { e.preventDefault(); $('#auditBtn').click(); }
    else if (k === 'f' && getActiveSource().text.trim()) { e.preventDefault(); $('#focusBtn').click(); }
    else if (k === 'e') { e.preventDefault(); toggleEdit(); }
    else if (k === 'i') { e.preventDefault(); $('#inspectorBtn').click(); }
    else if (k === 'Escape' && state.focus) { $('#focusBtn').click(); }
    else if ((k === 'z' || k === 'Enter') && active >= 0) {
      e.preventDefault();
      const p = model.rows[active]?.para;
      if (p >= 0) {
        const keep = active;
        folded.has(p) ? folded.delete(p) : folded.add(p);
        render();
        setActive(keep, false);
      }
    }
    else if (k === 'g') { e.preventDefault(); active = -1; stepLine(0); }
    else if (k === 'G') { e.preventDefault(); const r = visibleRows(); if (r.length) setActive(+r[r.length - 1].dataset.i); }
  });

  let dragDepth = 0;
  window.addEventListener('dragenter', (e) => { e.preventDefault(); dragDepth++; $('#dropOverlay').hidden = false; });
  window.addEventListener('dragover', (e) => e.preventDefault());
  window.addEventListener('dragleave', () => { dragDepth--; if (dragDepth <= 0) { dragDepth = 0; $('#dropOverlay').hidden = true; } });
  window.addEventListener('drop', (e) => {
    e.preventDefault();
    dragDepth = 0;
    $('#dropOverlay').hidden = true;
    openFile(e.dataTransfer?.files?.[0]);
  });

  if (!Object.hasOwn(HTMLElement.prototype, 'popover')) {
    document.querySelectorAll('[popovertarget]').forEach((btn) => {
      const target = document.getElementById(btn.getAttribute('popovertarget'));
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        target?.classList.toggle(':popover-open');
      });
    });
    document.addEventListener('click', (e) => {
      if (!e.target.closest('.menu-popover')) {
        document.querySelectorAll('.menu-popover.:popover-open').forEach((p) => p.classList.remove(':popover-open'));
      }
    });
  }

  let resizeTimer = 0;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      updateTelemetry();
      if (measureCols() !== lastFit) render();
    }, 100);
  });

  configureRepoLinks();
  applyToggles();
  readHash();
  render();
})();
