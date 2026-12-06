#!/usr/bin/env node
/**
 * SkimCode CLI — reshape dense prose into indented, clause-broken statements.
 * Supports plain text, ANSI colors, structured JSON (with negations/conditionals/figures),
 * HTML fragments, and standalone offline HTML reading pages.
 */
import fs from 'node:fs';
import path from 'node:path';
import Engine from '../packages/core/index.mjs';

const ANSI = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  dim: '\x1b[2m',
  kw: '\x1b[33m',
  neg: '\x1b[1;4;31m',
  ob: '\x1b[1;33m',
  num: '\x1b[36m',
  str: '\x1b[32m',
  ty: '\x1b[34m',
  ac: '\x1b[1;36m',
  com: '\x1b[2;3m',
  head: '\x1b[1m',
};

function renderAnsiLine(row, anchor) {
  if (row.kind === 'blank') return '';
  if (row.kind === 'heading') return `${ANSI.head}${row.plain}${ANSI.reset}`;
  if (row.kind === 'comment') return `${ANSI.com}${row.plain}${ANSI.reset}`;
  if (row.kind === 'codeblock') return `${ANSI.dim}${row.plain}${ANSI.reset}`;

  const tokens = Engine.tokenizeInline(row.plain, { sentenceStart: Boolean(row.sentenceStart) });
  let out = '';
  for (const tok of tokens) {
    if (tok.kind === 'url' || tok.kind === 'number') out += `${ANSI.num}${tok.value}${ANSI.reset}`;
    else if (tok.kind === 'quote') out += `${ANSI.str}${tok.value}${ANSI.reset}`;
    else if (tok.kind === 'neg') out += `${ANSI.neg}${tok.value}${ANSI.reset}`;
    else if (tok.kind === 'obligation') out += `${ANSI.ob}${tok.value}${ANSI.reset}`;
    else if (tok.kind === 'kw') out += `${ANSI.kw}${tok.value}${ANSI.reset}`;
    else if (tok.kind === 'acronym') out += `${ANSI.ac}${tok.value}${ANSI.reset}`;
    else if (tok.kind === 'name') out += `${ANSI.ty}${tok.value}${ANSI.reset}`;
    else if (tok.kind === 'punct') out += `${ANSI.dim}${tok.value}${ANSI.reset}`;
    else if (tok.kind === 'word' && anchor && tok.value.length > 1) {
      const k = Math.max(1, Math.ceil(tok.value.length * 0.38));
      out += `${ANSI.bold}${tok.value.slice(0, k)}${ANSI.reset}${tok.value.slice(k)}`;
    } else {
      out += tok.value;
    }
  }
  return out;
}

function renderHtmlPage(doc, title, anchor) {
  const { rows, stats, signals } = doc;
  const mins = Math.max(1, Math.round(stats.words / 230));
  const linesHtml = rows.map((r, idx) => {
    const guides = '<span class="ind"></span>'.repeat(r.indent);
    const body = r.kind === 'codeblock'
      ? r.html
      : r.kind === 'prose' || r.kind === 'list'
        ? Engine.tokensToHtml(Engine.tokenizeInline(r.plain, { sentenceStart: Boolean(r.sentenceStart) }), { anchor: anchor ? 'subtle' : false })
        : r.html;
    return `<div class="row"><span class="n">${idx + 1}</span><span class="t">${guides}<span>${body}</span></span></div>`;
  }).join('\n');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<title>${Engine.escapeHtml(title)} — SkimCode</title>
<style>
  :root {
    color-scheme: light dark;
    --bg: light-dark(#f1eee8, #111110);
    --surface: light-dark(#fffdf9, #181817);
    --raised: light-dark(#f7f4ee, #1e1e1c);
    --border: light-dark(#e2ddd3, #2b2a27);
    --text: light-dark(#1a1917, #eae7e1);
    --muted: light-dark(#66625a, #948f85);
    --guide: light-dark(rgba(26,25,23,.14), rgba(234,231,225,.14));
    --kw: light-dark(#9e5614, #e2a258);
    --ng: light-dark(#b82946, #f27488);
    --ob: light-dark(#1e6091, #68b0e3);
    --nu: light-dark(#1e734b, #67bf96);
    --s: light-dark(#2b6e50, #8ec2a3);
    --c: light-dark(#656c75, #7d8796);
    --ty: light-dark(#355d8c, #8eb0d8);
    --ac: light-dark(#1d6978, #6eb8c4);
  }
  * { box-sizing: border-box; }
  body { margin: 0; padding: 16px; background: var(--bg); color: var(--text); font-family: system-ui, sans-serif; }
  .sheet { max-width: 840px; margin: 0 auto; background: var(--surface); border: 1px solid var(--border); border-radius: 10px; overflow: hidden; }
  .head { display: flex; justify-content: space-between; gap: 12px; padding: 10px 14px; border-bottom: 1px solid var(--border); font-size: 12px; color: var(--muted); }
  .body { padding: 14px 12px 26px; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 13.5px; line-height: 24px; }
  .row { display: grid; grid-template-columns: 38px 1fr; min-height: 24px; }
  .n { text-align: right; padding-right: 10px; color: var(--muted); opacity: .6; font-size: 11px; user-select: none; }
  .t { display: flex; min-width: 0; white-space: pre-wrap; word-break: break-word; }
  .ind { display: inline-block; width: 18px; flex-shrink: 0; border-left: 1.5px solid var(--guide); margin-left: 4px; }
  .k { color: var(--kw); font-weight: 500; }
  .ng { color: var(--ng); font-weight: 600; text-decoration: underline; }
  .ob { color: var(--ob); font-weight: 600; }
  .nu { color: var(--nu); font-weight: 500; }
  .s { color: var(--s); }
  .c { color: var(--c); font-style: italic; }
  .ty { color: var(--ty); }
  .ac, .u { color: var(--ac); font-weight: 500; }
  .anc-subtle { font-weight: 500; }
  .anc-suf { opacity: 0.74; }
  .cb { background: var(--raised); padding: 0 6px; border-left: 2px solid var(--border); }
  .h { font-weight: 700; }
</style>
</head>
<body>
  <div class="sheet">
    <div class="head">
      <strong>${Engine.escapeHtml(title)}</strong>
      <span>${stats.paragraphs}p · ${stats.sentences}s · ${stats.words}w · ~${mins} min · ${signals.negations.length} negations</span>
    </div>
    <div class="body">${linesHtml}</div>
  </div>
</body>
</html>`;
}

const DEMO_TEXT = `Standard workspace subscriptions renew automatically on your monthly billing date, unless you cancel at least 24 hours before the renewal window closes. We never charge restocking fees on digital seats, and unused team credits do not expire within the first 12 months.

However, enterprise SLA deployments (which include dedicated hardware allocation and manual onboarding) are not eligible for "self-serve" refunds after day 14. Administrators must submit written cancellation notice for custom v2.4.1 appliances, except when verified downtime exceeds $1,250.50 in monthly credits.`;

function renderAuditReport(doc, useAnsi) {
  const { stats, signals } = doc;
  const mins = Math.max(1, Math.round(stats.words / 230));
  const paint = (code, str) => (useAnsi ? `${code}${str}${ANSI.reset}` : str);
  const lines = [
    paint(ANSI.bold, `SkimCode Audit · ${stats.words} words · ~${mins} min · longest sentence: ${stats.longestSentenceWords}w`),
    '',
  ];
  const addSection = (label, items, color) => {
    lines.push(paint(ANSI.bold, `${label} (${items.length})`));
    if (!items.length) {
      lines.push(paint(ANSI.dim, '  none detected'));
    } else {
      for (const it of items) {
        lines.push(`  - [${paint(color, it.tag)}] ${it.label}`);
      }
    }
    lines.push('');
  };
  addSection('Negations', signals.negations, ANSI.neg);
  addSection('Exceptions & Conditionals', signals.exceptions, ANSI.kw);
  addSection('Obligations', signals.obligations, ANSI.ob);
  addSection('Figures', signals.figures, ANSI.num);
  return lines.join('\n').trimEnd();
}

function parseArgs(argv) {
  const opts = {
    width: 64,
    format: process.stdout.isTTY ? 'ansi' : 'plain',
    anchor: false,
    stripMd: false,
    stats: false,
    demo: false,
    output: null,
    file: null,
    help: false,
  };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === '-h' || a === '--help') opts.help = true;
    else if (a === '-w' || a === '--width') opts.width = Math.max(24, Number(argv[++i]) || 64);
    else if (a === '-f' || a === '--format') opts.format = argv[++i] || opts.format;
    else if (a === '-o' || a === '--output') opts.output = argv[++i] || null;
    else if (a === '--json') opts.format = 'json';
    else if (a === '--audit') opts.format = 'audit';
    else if (a === '--html') opts.format = 'html-page';
    else if (a === '--anchor') opts.anchor = true;
    else if (a === '--strip-md') opts.stripMd = true;
    else if (a === '--stats') opts.stats = true;
    else if (a === '--demo') opts.demo = true;
    else if (!a.startsWith('-')) opts.file = a;
  }
  return opts;
}

function printHelp() {
  console.log(`skimcode — reshape dense prose into indented, clause-broken lines

Usage:
  skimcode [options] [file]
  cat prose.txt | skimcode [options]
  skimcode --demo

Options:
  -w, --width <n>     Max column width before wrapping (default: 64)
  -f, --format <fmt>  Output: plain, ansi, audit, json, html, html-page
  --audit             Summarize extracted negations, exceptions, obligations, and figures
  --json              Shortcut for -f json (clauses + extracted signals)
  --html              Shortcut for -f html-page (standalone offline reading page)
  -o, --output <file> Write output to a file instead of stdout
  --anchor            Subtle bold leading letters of words (ansi and html-page)
  --strip-md          Strip inline Markdown syntax while keeping fenced code blocks intact
  --stats             Print summary stats to stderr
  --demo              Run SkimCode on a built-in sample excerpt
  -h, --help          Show this help`);
}

function main() {
  const opts = parseArgs(process.argv);
  if (opts.help) {
    printHelp();
    process.exit(0);
  }
  if (!opts.demo && !opts.file && process.stdin.isTTY) {
    printHelp();
    process.exit(0);
  }

  let raw = opts.demo
    ? DEMO_TEXT
    : opts.file
      ? fs.readFileSync(opts.file, 'utf8')
      : fs.readFileSync(0, 'utf8');
  if (opts.stripMd || (opts.file && /\.(md|markdown)$/i.test(opts.file))) {
    raw = Engine.cleanMarkdown(raw);
  }
  const doc = Engine.parseDocument(raw, { maxWidth: opts.width, anchor: opts.anchor ? 'subtle' : false });

  let result = '';
  if (opts.format === 'audit') {
    result = renderAuditReport(doc, !opts.output && Boolean(process.stdout.isTTY));
  } else if (opts.format === 'json') {
    result = JSON.stringify({
      stats: doc.stats,
      signals: doc.signals,
      rows: doc.rows.map((r) => ({
        sid: r.sid,
        para: r.para,
        indent: r.indent,
        kind: r.kind,
        text: r.plain,
      })),
    }, null, 2);
  } else if (opts.format === 'html-page') {
    const title = opts.file ? path.basename(opts.file) : 'SkimCode';
    result = renderHtmlPage(doc, title, opts.anchor);
  } else if (opts.format === 'html') {
    result = doc.rows.map((r) => {
      if (r.kind === 'blank') return '<div class="sc-blank"></div>';
      const pad = '  '.repeat(r.indent);
      return `<div class="sc-line sc-${r.kind}">${Engine.escapeHtml(pad + r.plain)}</div>`;
    }).join('\n');
  } else if (opts.format === 'ansi') {
    result = doc.rows.map((r) => {
      if (r.kind === 'blank') return '';
      const guide = r.indent ? `${ANSI.dim}${'│ '.repeat(r.indent)}${ANSI.reset}` : '';
      return guide + renderAnsiLine(r, opts.anchor);
    }).join('\n');
  } else {
    result = doc.rows.map((r) => (r.kind === 'blank' ? '' : '  '.repeat(r.indent) + r.plain)).join('\n');
  }

  if (opts.output) {
    fs.writeFileSync(opts.output, result + '\n', 'utf8');
  } else {
    process.stdout.write(result + '\n');
  }

  if (opts.stats) {
    const mins = Math.max(1, Math.round(doc.stats.words / 230));
    console.error(`[skimcode] ${doc.stats.paragraphs}p · ${doc.stats.sentences}s · ${doc.stats.words}w · ~${mins} min · ${doc.signals.negations.length} negations · ${doc.signals.exceptions.length} exceptions · ${doc.signals.obligations.length} obligations · ${doc.signals.figures.length} figures`);
  }
}

main();
