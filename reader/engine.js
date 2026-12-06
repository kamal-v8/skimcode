/**
 * SkimCode Core Engine — clean-room, zero-dependency prose-to-clause parser and tokenizer.
 * Shared across the browser extension, offline reading desk, Node CLI, and agent skill.
 *
 * Inspired by the concepts of codeshape.vercel.app, sssemil's CodeShape-In-Place userscript,
 * and word-prefix fixation anchors.
 */
(function (root) {
  'use strict';

  const NEGATION_SET = new Set([
    'not', 'no', 'never', 'nor', 'none', 'nothing', 'nobody', 'nowhere', 'neither',
    'cannot', "can't", "won't", "don't", "doesn't", "didn't", "isn't", "aren't",
    "wasn't", "weren't", "shouldn't", "wouldn't", "couldn't", "haven't", "hasn't",
    "hadn't", 'without', 'hardly', 'barely', 'rarely', 'seldom',
  ]);

  const SUBORD_SET = new Set([
    'because', 'since', 'although', 'though', 'while', 'whereas', 'unless',
    'until', 'if', 'when', 'whenever', 'which', 'who', 'whom', 'whose',
    'where', 'before', 'after', 'once', 'whether', 'provided',
  ]);

  const COORD_SET = new Set(['and', 'but', 'or', 'so', 'yet', 'nor']);

  const TRANSITION_SET = new Set([
    'however', 'therefore', 'thus', 'hence', 'also', 'instead', 'otherwise',
    'meanwhile', 'then', 'still', 'besides', 'moreover', 'furthermore',
    'anyway', 'despite', 'except',
  ]);

  const EXCEPTION_SIGNALS = new Set([
    'unless', 'except', 'provided', 'however', 'although', 'though',
    'whereas', 'despite', 'until', 'whether', 'if',
  ]);

  const OBLIGATION_SIGNALS = new Set([
    'must', 'shall', 'required', 'prohibited', 'forbidden', 'mandatory', 'may',
  ]);

  const SOFT_WRAP_WORDS = new Set([
    'that', 'to', 'of', 'in', 'on', 'for', 'with', 'about', 'from', 'into', 'by', 'as', 'than', 'like',
  ]);

  const ABBREVIATIONS = new Set([
    'e.g.', 'i.e.', 'etc.', 'vs.', 'mr.', 'mrs.', 'ms.', 'dr.', 'prof.',
    'st.', 'jr.', 'sr.', 'inc.', 'ltd.', 'co.', 'approx.', 'fig.', 'no.',
    'vol.', 'u.s.', 'u.k.', 'a.m.', 'p.m.', 'jan.', 'feb.', 'mar.', 'apr.',
    'jun.', 'jul.', 'aug.', 'sep.', 'sept.', 'oct.', 'nov.', 'dec.',
  ]);

  function normalizeWord(word) {
    return word.toLowerCase().replace(/’/g, "'").replace(/^[^a-z]+|[^a-z']+$/g, '');
  }

  function escapeHtml(str) {
    return str.replace(/[&<>"']/g, (ch) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    }[ch]));
  }

  function defaultVisualLength(str) {
    return str.replace(/\uE000(\d+)\uE001/g, 'xxxx').length;
  }

  function isInsideProtectedSpan(text, dotIndex) {
    if (/https?:\/\/\S*$/.test(text.slice(Math.max(0, dotIndex - 80), dotIndex + 1))) {
      return true;
    }
    if (dotIndex > 0 && dotIndex + 1 < text.length && /\d/.test(text[dotIndex - 1]) && /\d/.test(text[dotIndex + 1])) {
      return true;
    }
    const before = text.slice(0, dotIndex + 1);
    const tokenMatch = before.match(/([A-Za-z.]+)$/);
    if (tokenMatch) {
      const tok = tokenMatch[1].toLowerCase();
      if (ABBREVIATIONS.has(tok)) return true;
      if (/^(?:[a-z]\.){1,4}$/.test(tok)) return true;
    }
    return false;
  }

  function splitSentences(text) {
    if (!text || !text.trim()) return [];
    const out = [];
    let start = 0;

    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (ch !== '.' && ch !== '!' && ch !== '?' && ch !== '…') continue;
      if (ch === '.' && isInsideProtectedSpan(text, i)) continue;

      let end = i + 1;
      while (end < text.length && /[.!?…"'”’)\]]/.test(text[end])) {
        end++;
      }

      let ws = end;
      while (ws < text.length && /\s/.test(text[ws])) ws++;
      if (ws > end && ws < text.length && /[A-Z0-9"“‘(\[\uE000]/.test(text[ws])) {
        const piece = text.slice(start, end).trim();
        if (piece) out.push(piece);
        start = ws;
        i = ws - 1;
      }
    }

    const tail = text.slice(start).trim();
    if (tail) out.push(tail);
    return out.length ? out : [text.trim()];
  }

  function extractParentheticals(sentence, minInnerLen = 14) {
    const stack = [];
    const pairs = [];
    for (let i = 0; i < sentence.length; i++) {
      if (sentence[i] === '(') stack.push(i);
      else if (sentence[i] === ')' && stack.length) pairs.push([stack.pop(), i + 1]);
    }
    pairs.sort((a, b) => a[0] - b[0]);

    const outer = [];
    for (const pair of pairs) {
      if (!outer.length || pair[0] >= outer[outer.length - 1][1]) {
        outer.push(pair);
      }
    }

    const segments = [];
    let cursor = 0;
    for (const [openIdx, closeIdx] of outer) {
      if (closeIdx - openIdx - 2 < minInnerLen) continue;
      const before = sentence.slice(cursor, openIdx).trim();
      if (before) segments.push({ text: before, isComment: false });
      segments.push({ text: sentence.slice(openIdx, closeIdx), isComment: true });
      cursor = closeIdx;
    }
    const rest = sentence.slice(cursor).trim();
    if (rest) segments.push({ text: rest, isComment: false });

    const cleaned = [];
    for (const seg of segments) {
      if (!seg.isComment && /^[.,;:!?]+$/.test(seg.text) && cleaned.length > 0) {
        cleaned[cleaned.length - 1].text += seg.text;
      } else if (!seg.isComment && cleaned.length > 0 && cleaned[cleaned.length - 1].isComment) {
        const m = seg.text.match(/^([,;:])\s+([\s\S]+)$/);
        if (m) {
          cleaned[cleaned.length - 1].text += m[1];
          cleaned.push({ text: m[2], isComment: false });
          continue;
        }
        cleaned.push(seg);
      } else {
        cleaned.push(seg);
      }
    }
    return cleaned;
  }

  function splitClauses(text, visualLenFn = defaultVisualLength) {
    const words = text.split(/\s+/).filter(Boolean);
    if (!words.length) return [];

    const segments = [];
    let buffer = [];
    let bufLen = 0;
    let depth = 0;
    let nextDepth = 0;
    const totalVisual = visualLenFn(text);
    let consumed = 0;

    function flush() {
      if (buffer.length) {
        segments.push({ text: buffer.join(' '), depth });
        depth = nextDepth;
        buffer = [];
        bufLen = 0;
      }
    }

    for (const word of words) {
      const clean = normalizeWord(word);
      const wordVis = visualLenFn(word);
      const remaining = totalVisual - consumed;

      const isSubord = SUBORD_SET.has(clean);
      const isCoord = COORD_SET.has(clean);
      const isTrans = TRANSITION_SET.has(clean);

      if (buffer.length && (isSubord || isCoord || isTrans) && bufLen >= (isCoord ? 24 : 14) && remaining >= 14) {
        nextDepth = isSubord ? Math.min(Math.max(depth, 0) + 1, 2) : 1;
        flush();
      }

      buffer.push(word);
      bufLen += wordVis + 1;
      consumed += wordVis + 1;

      if (/[,;:]$|[—–]$/.test(word) && bufLen >= 18 && totalVisual - consumed >= 12) {
        nextDepth = Math.max(depth, 1);
        flush();
      } else if (word === '—' || word === '–') {
        buffer.pop();
        if (buffer.length) buffer[buffer.length - 1] += ' —';
        nextDepth = Math.max(depth, 1);
        flush();
      }
    }
    flush();

    for (let i = segments.length - 1; i > 0; i--) {
      if (visualLenFn(segments[i].text) < 10) {
        segments[i - 1].text += ' ' + segments[i].text;
        segments.splice(i, 1);
      }
    }
    return segments;
  }

  function wrapLine(text, maxWidth, visualLenFn = defaultVisualLength) {
    if (visualLenFn(text) <= maxWidth) return [text];
    const words = text.split(' ');
    const lines = [];
    let cur = [];

    for (const word of words) {
      const candidate = cur.length ? cur.join(' ') + ' ' + word : word;
      if (cur.length && visualLenFn(candidate) > maxWidth) {
        let cut = cur.length;
        for (let k = cur.length - 1; k >= Math.max(1, cur.length - 3); k--) {
          if (SOFT_WRAP_WORDS.has(normalizeWord(cur[k]))) {
            cut = k;
            break;
          }
        }
        lines.push(cur.slice(0, cut).join(' '));
        cur = cur.slice(cut);
      }
      cur.push(word);
    }
    if (cur.length) lines.push(cur.join(' '));
    return lines;
  }

  function tokenizeInline(text, options = {}) {
    const {
      sentenceStart = false,
      longWordMinLen = 9,
      highlightLongWords = false,
      includeInlineBrackets = false,
    } = options;

    const pattern = includeInlineBrackets
      ? /(\uE000\d+\uE001)|(https?:\/\/[^\s)]+)|(\([^)]*\)|\[[^\]]*\])|(“[^”]{1,240}”|"[^"\n]{1,240}"|‘[^’]{1,240}’)|((?:v?\d+(?:\.\d+){1,3}|[$€£]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:[.:]\d+)*(?:%|k|K|m|M|bn|B|x|st|nd|rd|th|s)?))|([A-Za-zÀ-ÖØ-öø-ÿ][A-Za-zÀ-ÖØ-öø-ÿ0-9'’\-]*\*?)|(\s+)|([^\s\uE000\uE001A-Za-zÀ-ÖØ-öø-ÿ0-9]+)/g
      : /(\uE000\d+\uE001)|(https?:\/\/[^\s)]+)|(“[^”]{1,240}”|"[^"\n]{1,240}"|‘[^’]{1,240}’)|((?:v?\d+(?:\.\d+){1,3}|[$€£]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:[.:]\d+)*(?:%|k|K|m|M|bn|B|x|st|nd|rd|th|s)?))|([A-Za-zÀ-ÖØ-öø-ÿ][A-Za-zÀ-ÖØ-öø-ÿ0-9'’\-]*\*?)|(\s+)|([^\s\uE000\uE001A-Za-zÀ-ÖØ-öø-ÿ0-9]+)/g;

    const tokens = [];
    let isFirst = Boolean(sentenceStart);
    let m;

    while ((m = pattern.exec(text)) !== null) {
      if (!m[0]) {
        pattern.lastIndex++;
        continue;
      }
      const placeholder = m[1];
      const url = m[2];
      const comment = includeInlineBrackets ? m[3] : '';
      const quote = includeInlineBrackets ? m[4] : m[3];
      const num = includeInlineBrackets ? m[5] : m[4];
      const word = includeInlineBrackets ? m[6] : m[5];
      const space = includeInlineBrackets ? m[7] : m[6];
      const punct = includeInlineBrackets ? m[8] : m[7];

      if (placeholder) {
        tokens.push({ kind: 'placeholder', value: placeholder });
        isFirst = false;
      } else if (url) {
        tokens.push({ kind: 'url', value: url });
        isFirst = false;
      } else if (comment) {
        tokens.push({ kind: 'comment', value: comment });
      } else if (quote) {
        tokens.push({ kind: 'quote', value: quote });
        isFirst = false;
      } else if (num) {
        tokens.push({ kind: 'number', value: num });
        isFirst = false;
      } else if (word) {
        const clean = normalizeWord(word);
        const alphaLen = word.replace(/[^A-Za-zÀ-ÖØ-öø-ÿ]/g, '').length;
        let kind = 'word';

        if (NEGATION_SET.has(clean)) kind = 'neg';
        else if (OBLIGATION_SIGNALS.has(clean)) kind = 'obligation';
        else if (SUBORD_SET.has(clean) || COORD_SET.has(clean) || TRANSITION_SET.has(clean)) kind = 'kw';
        else if (/^[A-Z]{2,}[0-9]*\*?$/.test(word.replace(/['’]s$/, ''))) kind = 'acronym';
        else if (/^[A-Z][a-z]/.test(word) && !isFirst && word !== 'I') kind = 'name';
        else if (highlightLongWords && alphaLen >= longWordMinLen) kind = 'long';

        tokens.push({ kind, value: word });
        isFirst = false;
      } else if (space) {
        tokens.push({ kind: 'space', value: space });
      } else if (punct) {
        tokens.push({ kind: 'punct', value: punct });
      }
    }
    return tokens;
  }

  function resolveAnchorConfig(anchorOption) {
    if (anchorOption === 'subtle') return { enabled: true, ratio: 0.38, cls: 'anc anc-subtle' };
    if (anchorOption === 'strong' || anchorOption === true) return { enabled: true, ratio: 0.48, cls: 'anc anc-strong' };
    return { enabled: false, ratio: 0, cls: '' };
  }

  function renderAnchorWord(word, anchorCfg, customClass) {
    if (!anchorCfg.enabled || word.length <= 1) return escapeHtml(word);
    const cut = Math.max(1, Math.ceil(word.length * anchorCfg.ratio));
    const cls = customClass || anchorCfg.cls;
    const prefixHtml = `<span class="${cls}">${escapeHtml(word.slice(0, cut))}</span>`;
    const tail = word.slice(cut);
    if (!tail) return prefixHtml;
    const sufCls = customClass ? `${customClass}-suf` : 'anc-suf';
    return `${prefixHtml}<span class="${sufCls}">${escapeHtml(tail)}</span>`;
  }

  function tokensToHtml(tokens, options = {}) {
    const {
      anchor = false,
      prefix = '',
      anchorClass = '',
    } = options;
    const anchorCfg = resolveAnchorConfig(anchor);

    let html = '';
    for (const tok of tokens) {
      if (tok.kind === 'placeholder' || tok.kind === 'space') {
        html += tok.value;
        continue;
      }
      const mapClass = {
        kw: `${prefix}k`,
        neg: `${prefix}ng`,
        obligation: `${prefix}ob`,
        number: `${prefix}nu`,
        quote: `${prefix}s`,
        comment: `${prefix}c`,
        name: `${prefix}ty`,
        acronym: `${prefix}ac`,
        url: `${prefix}u`,
        punct: `${prefix}p`,
        long: `${prefix}long`,
      };
      const cssClass = mapClass[tok.kind] || '';
      if (tok.kind === 'neg' || tok.kind === 'kw' || tok.kind === 'obligation') {
        html += `<span class="${cssClass}">${escapeHtml(tok.value)}</span>`;
      } else if (tok.kind === 'word' || tok.kind === 'name' || tok.kind === 'acronym' || tok.kind === 'long') {
        const inner = renderAnchorWord(tok.value, anchorCfg, anchorClass);
        html += cssClass ? `<span class="${cssClass}">${inner}</span>` : inner;
      } else {
        html += cssClass ? `<span class="${cssClass}">${escapeHtml(tok.value)}</span>` : escapeHtml(tok.value);
      }
    }
    return html;
  }

  function cleanMarkdown(src) {
    const lines = src.replace(/\r\n?/g, '\n').split('\n');
    const out = [];
    let fence = null;

    for (const line of lines) {
      const fenceMatch = line.match(/^\s*(```+|~~~+)/);
      if (fenceMatch) {
        if (!fence) fence = fenceMatch[1][0];
        else if (line.trim().startsWith(fence.repeat(3))) fence = null;
        out.push(line);
        continue;
      }
      if (fence) {
        out.push(line);
        continue;
      }
      out.push(
        line
          .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
          .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
          .replace(/(\*\*|__)(.+?)\1/g, '$2')
          .replace(/`([^`\n]+)`/g, '$1')
          .replace(/^>\s?/g, '')
          .replace(/^\s*([-*_])(\s*\1){2,}\s*$/g, '')
      );
    }
    return out.join('\n').replace(/^---\n[\s\S]*?\n---\n/, '');
  }

  function splitTopLevelSections(src) {
    const lines = src.replace(/\r\n?/g, '\n').split('\n');
    const sections = [];
    let proseBuf = [];
    let codeBuf = [];
    let fence = null;
    let lang = '';

    const flushProse = () => {
      const text = proseBuf.join('\n');
      proseBuf = [];
      const blocks = text.split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);
      for (const b of blocks) sections.push({ type: 'prose', text: b });
    };

    for (const line of lines) {
      const m = line.match(/^\s*(```+|~~~+)(.*)$/);
      if (m) {
        if (!fence) {
          flushProse();
          fence = m[1][0];
          lang = m[2].trim();
          codeBuf = [];
        } else if (line.trim().startsWith(fence.repeat(3))) {
          sections.push({ type: 'codeblock', lang, lines: codeBuf });
          fence = null;
          lang = '';
          codeBuf = [];
        } else {
          codeBuf.push(line);
        }
        continue;
      }
      if (fence) codeBuf.push(line);
      else proseBuf.push(line);
    }
    if (fence && codeBuf.length) sections.push({ type: 'codeblock', lang, lines: codeBuf });
    flushProse();
    return sections;
  }

  function extractSentenceSignals(sid, para, text, signals) {
    const words = text.split(/\s+/);
    const negHits = [];
    const excHits = [];
    const oblHits = [];

    if (/\bno\s+longer\b/i.test(text)) negHits.push('no longer');
    if (/\bprovided\s+that\b/i.test(text)) excHits.push('provided that');

    for (const w of words) {
      const clean = normalizeWord(w);
      if (NEGATION_SET.has(clean)) negHits.push(clean);
      if (EXCEPTION_SIGNALS.has(clean)) excHits.push(clean);
      if (OBLIGATION_SIGNALS.has(clean)) oblHits.push(clean);
    }
    if (negHits.length) signals.negations.push({ sid, para, label: text, tag: negHits[0] });
    if (excHits.length) signals.exceptions.push({ sid, para, label: text, tag: excHits[0] });
    if (oblHits.length) signals.obligations.push({ sid, para, label: text, tag: oblHits[0] });

    const numRe = /(?:v\d+(?:\.\d+){1,3}|[$€£]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:[.:]\d+)*(?:%|k|K|m|M|bn|B|x)?)/g;
    let nm;
    while ((nm = numRe.exec(text))) {
      const idx = nm.index;
      const snippet = text.slice(Math.max(0, idx - 18), Math.min(text.length, idx + nm[0].length + 20)).trim();
      signals.figures.push({ sid, para, label: snippet, tag: nm[0] });
    }
  }

  const isListLine = (l) => /^\s*(?:[-*•‣▪◦]|\d{1,3}[.)])\s+\S/.test(l);

  function parseDocument(src, options = {}) {
    const { maxWidth = 60, anchor = false, indentMode = true } = options;
    const rows = [];
    const sidText = [];
    const signals = { negations: [], exceptions: [], obligations: [], figures: [], outline: [] };
    const stats = { paragraphs: 0, sentences: 0, words: (src.match(/\S+/g) || []).length, longestSentenceWords: 0 };

    let para = -1;
    let sid = 0;
    const sections = splitTopLevelSections(src);
    const addRow = (row) => rows.push({ sid, ...row });

    sections.forEach((sec) => {
      if (sec.type === 'codeblock') {
        if (rows.length) addRow({ para: -1, indent: 0, kind: 'blank', plain: '', html: '' });
        para++;
        stats.paragraphs++;
        sid++;
        sidText[sid] = sec.lines.join('\n');
        signals.outline.push({ sid, para, label: sec.lang ? `Code (${sec.lang})` : 'Code block', words: sec.lines.length, isHeading: false });
        for (const codeLine of sec.lines) {
          addRow({
            para,
            indent: 0,
            kind: 'codeblock',
            plain: codeLine,
            html: `<span class="cb">${escapeHtml(codeLine)}</span>`,
          });
        }
        return;
      }

      const lines = sec.text.split('\n').map((l) => l.trim()).filter(Boolean);
      const groups = [];
      const joinable = (prev) => prev.length >= 40 && !/[.!?:;…"”)\]]$/.test(prev);

      for (const l of lines) {
        const kind = isListLine(l) ? 'list' : /^#{1,6}\s/.test(l) ? 'md-h' : 'prose';
        const g = groups[groups.length - 1];
        if (kind === 'prose' && g && g.kind === 'prose' && joinable(g.last)) {
          g.text += ' ' + l;
          g.last = l;
        } else if (kind === 'list' && g && g.kind === 'list') {
          g.items.push(l);
        } else {
          groups.push({ kind, text: l, items: [l], last: l, cont: kind === 'prose' && !!g && g.kind === 'prose' });
        }
      }

      for (const g of groups) {
        if (!g.cont) {
          if (rows.length) addRow({ para: -1, indent: 0, kind: 'blank', plain: '', html: '' });
          para++;
          stats.paragraphs++;
        }

        const isHeading = g.kind === 'md-h' || (
          !g.cont &&
          groups.length === 1 &&
          g.kind === 'prose' &&
          sections.length > 1 &&
          g.text.length <= 70 &&
          !/[.!?,;:…"”)]$/.test(g.text) &&
          g.text.split(/\s+/).length <= 10
        );

        if (isHeading) {
          const title = g.text.replace(/^#{1,6}\s+/, '');
          sid++;
          sidText[sid] = title;
          signals.outline.push({ sid, para, label: title, words: title.split(/\s+/).length, isHeading: true });
          addRow({
            para,
            indent: 0,
            kind: 'heading',
            plain: '# ' + title,
            html: `<span class="h"><span class="hash">#</span> ${escapeHtml(title)}</span>`,
          });
          continue;
        }

        if (g.kind === 'list') {
          const firstSid = sid + 1;
          let itemWords = 0;
          for (const raw of g.items) {
            const item = raw.replace(/^\s*(?:[-*•‣▪◦]|\d{1,3}[.)])\s+/, '');
            const marker = (raw.match(/^\s*(\d{1,3}[.)])/) || [, '-'])[1];
            const wc = item.split(/\s+/).filter(Boolean).length;
            if (wc > stats.longestSentenceWords) stats.longestSentenceWords = wc;
            sid++;
            sidText[sid] = item;
            itemWords += wc;
            extractSentenceSignals(sid, para, item, signals);
            wrapLine(item, Math.max(20, maxWidth - 4)).forEach((ln, idx) => {
              const tokens = tokenizeInline(ln, { sentenceStart: idx === 0 });
              const ind = indentMode ? (idx ? 2 : 1) : 0;
              addRow({
                para,
                indent: ind,
                kind: 'list',
                sentenceStart: idx === 0,
                plain: (idx ? '' : marker + ' ') + ln,
                html: (idx ? '' : `<span class="li">${escapeHtml(marker)}</span> `) + tokensToHtml(tokens, { anchor }),
              });
            });
            stats.sentences++;
          }
          signals.outline.push({ sid: firstSid, para, label: `List (${g.items.length} items)`, words: itemWords, isHeading: false });
          continue;
        }

        const firstSid = sid + 1;
        const paraWords = g.text.split(/\s+/).filter(Boolean).length;
        signals.outline.push({ sid: firstSid, para, label: g.text, words: paraWords, isHeading: false });

        for (const s of splitSentences(g.text)) {
          const wc = s.split(/\s+/).filter(Boolean).length;
          if (wc > stats.longestSentenceWords) stats.longestSentenceWords = wc;
          stats.sentences++;
          sid++;
          sidText[sid] = s;
          extractSentenceSignals(sid, para, s, signals);

          if (!indentMode) {
            for (const ln of wrapLine(s, maxWidth)) {
              const tokens = tokenizeInline(ln, { sentenceStart: ln === s.slice(0, ln.length) });
              addRow({
                para,
                indent: 0,
                kind: 'prose',
                sentenceStart: ln === s.slice(0, ln.length),
                plain: ln,
                html: tokensToHtml(tokens, { anchor }),
              });
            }
            continue;
          }

          if (s.length <= maxWidth) {
            const tokens = tokenizeInline(s, { sentenceStart: true });
            addRow({
              para,
              indent: 0,
              kind: 'prose',
              sentenceStart: true,
              plain: s,
              html: tokensToHtml(tokens, { anchor }),
            });
            continue;
          }

          let firstSeg = true;
          let lastDepth = 0;
          for (const ch of extractParentheticals(s)) {
            if (ch.isComment) {
              const d = Math.min(lastDepth + 1, 3);
              for (const ln of wrapLine(ch.text, Math.max(20, maxWidth - d * 2))) {
                addRow({
                  para,
                  indent: d,
                  kind: 'comment',
                  sentenceStart: false,
                  plain: ln,
                  html: `<span class="c">${escapeHtml(ln)}</span>`,
                });
              }
              continue;
            }
            for (const seg of splitClauses(ch.text)) {
              const d = firstSeg ? 0 : Math.max(1, seg.depth);
              wrapLine(seg.text, Math.max(20, maxWidth - d * 2)).forEach((ln, i) => {
                const start = firstSeg && i === 0;
                const tokens = tokenizeInline(ln, { sentenceStart: start });
                addRow({
                  para,
                  indent: d + (i ? 1 : 0),
                  kind: 'prose',
                  sentenceStart: start,
                  plain: ln,
                  html: tokensToHtml(tokens, { anchor }),
                });
              });
              lastDepth = d;
              firstSeg = false;
            }
          }
        }
      }
    });

    return { rows, stats, sidText, signals };
  }

  function formatInlineDocument(text, options = {}) {
    const {
      indentMode = true,
      visualLenFn = defaultVisualLength,
    } = options;

    if (!indentMode) {
      return [{ indent: 0, text, sentenceStart: true }];
    }
    const out = [];
    for (const s of splitSentences(text)) {
      let firstSeg = true;
      for (const ch of extractParentheticals(s)) {
        if (ch.isComment) {
          out.push({ indent: 2, text: ch.text, sentenceStart: false, isComment: true });
          continue;
        }
        for (const seg of splitClauses(ch.text, visualLenFn)) {
          const d = firstSeg ? 0 : Math.max(1, seg.depth);
          out.push({ indent: d, text: seg.text, sentenceStart: firstSeg, isComment: false });
          firstSeg = false;
        }
      }
    }
    return out;
  }

  const api = {
    NEGATION_SET,
    SUBORD_SET,
    COORD_SET,
    TRANSITION_SET,
    EXCEPTION_SIGNALS,
    OBLIGATION_SIGNALS,
    ABBREVIATIONS,
    normalizeWord,
    escapeHtml,
    splitSentences,
    extractParentheticals,
    splitClauses,
    wrapLine,
    tokenizeInline,
    tokensToHtml,
    cleanMarkdown,
    parseDocument,
    formatInlineDocument,
  };

  root.SkimCodeEngine = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
