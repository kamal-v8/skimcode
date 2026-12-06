import assert from 'node:assert/strict';
import test from 'node:test';
import Engine from '../packages/core/index.mjs';

test('preserves decimals, currencies, versions, and URLs during sentence splitting', () => {
  const input = 'Upgrade to v2.4.1 before paying $1,250.50 at https://example.com/billing/v1.2/status.json for 99.9% uptime. Next sentence starts here.';
  const sents = Engine.splitSentences(input);
  assert.equal(sents.length, 2);
  assert(sents[0].includes('v2.4.1'));
  assert(sents[0].includes('$1,250.50'));
  assert(sents[0].includes('https://example.com/billing/v1.2/status.json'));
  assert(sents[0].includes('99.9%'));
});

test('keeps abbreviations and initials intact', () => {
  const input = 'Dr. J. K. Patel reviewed e.g. the U.S. policy vs. prior rules. Everything passed.';
  const sents = Engine.splitSentences(input);
  assert.equal(sents.length, 2);
  assert(sents[0].startsWith('Dr. J. K. Patel'));
});

test('extracts long parentheticals as comments while keeping short ones inline', () => {
  const s = 'Servers stay online (usually) unless storage fills up (which happens when logs rotate unreliably).';
  const parts = Engine.extractParentheticals(s);
  assert.equal(parts.length, 2);
  assert.equal(parts[0].isComment, false);
  assert(parts[0].text.includes('(usually)'));
  assert.equal(parts[1].isComment, true);
  assert.equal(parts[1].text, '(which happens when logs rotate unreliably).');

  const mid = Engine.extractParentheticals('Its architecture (long deprecated in V1 engines), core principles remain foundational.');
  assert.equal(mid.length, 3);
  assert.equal(mid[1].text, '(long deprecated in V1 engines),');
  assert.equal(mid[2].text, 'core principles remain foundational.');
});

test('preserves fenced code blocks verbatim in parseDocument', () => {
  const doc = Engine.parseDocument([
    'Intro paragraph. Second sentence.',
    '',
    '```js',
    'const x = 1.5; // Dr. Smith. Not prose!',
    'if (a && b) { return true; }',
    '```',
    '',
    'Closing note.',
  ].join('\n'));

  const codeRows = doc.rows.filter((r) => r.kind === 'codeblock');
  assert.equal(codeRows.length, 2);
  assert.equal(codeRows[0].plain, 'const x = 1.5; // Dr. Smith. Not prose!');
  assert.equal(codeRows[1].plain, 'if (a && b) { return true; }');
});

test('extracts negations, exceptions, obligations, and figures into distinct signal buckets', () => {
  const doc = Engine.parseDocument(
    'Users must submit notice before day 14, unless downtime exceeds 5.5% and accounts do not renew.'
  );
  assert.equal(doc.signals.negations.length, 1);
  assert.equal(doc.signals.negations[0].tag, 'not');
  assert.equal(doc.signals.exceptions.length, 1);
  assert.equal(doc.signals.exceptions[0].tag, 'unless');
  assert.equal(doc.signals.obligations.length, 1);
  assert.equal(doc.signals.obligations[0].tag, 'must');
  const figTags = doc.signals.figures.map((f) => f.tag);
  assert(figTags.includes('14'));
  assert(figTags.includes('5.5%'));
  assert.equal(doc.stats.longestSentenceWords, 16);
});

test('supports 3-state fixation anchors (off, subtle, strong) without using trademarked terms', () => {
  const tokens = Engine.tokenizeInline('subscriptions', { sentenceStart: false });
  const off = Engine.tokensToHtml(tokens, { anchor: 'off' });
  const subtle = Engine.tokensToHtml(tokens, { anchor: 'subtle' });
  const strong = Engine.tokensToHtml(tokens, { anchor: 'strong' });
  assert.equal(off, 'subscriptions');
  assert(subtle.includes('anc-subtle'));
  assert(strong.includes('anc-strong'));
});

test('preserves inline DOM placeholder tokens during tokenization and HTML rendering', () => {
  const input = 'Read \uE0000\uE001 carefully, because 42 errors must not happen.';
  const tokens = Engine.tokenizeInline(input, { sentenceStart: true });
  assert(tokens.some((t) => t.kind === 'placeholder' && t.value === '\uE0000\uE001'));
  assert(tokens.some((t) => t.kind === 'neg' && t.value === 'not'));
  assert(tokens.some((t) => t.kind === 'obligation' && t.value === 'must'));
  const html = Engine.tokensToHtml(tokens, { anchor: true, prefix: 'sc-', anchorClass: 'sc-anc' });
  assert(html.includes('\uE0000\uE001'));
  assert(html.includes('<span class="sc-ng">not</span>'));
});
