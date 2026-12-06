---
name: skimcode
description: >-
  Reformats dense prose, policies, RFCs, or papers into indented, clause-broken lines and extracts
  meaning-flipping negations, conditionals, obligations, and figures via a local zero-network CLI.
  Use when a user asks to break down dense paragraphs, flag negations or caveats, generate a clean
  offline HTML reading view, or read prose like structured code.
license: MIT
metadata:
  version: "1.0.1"
  inspired-by: "codeshape.vercel.app and sssemil/CodeShape-In-Place.user.js"
---

# SkimCode

Turn dense prose into scannable, code-structured lines: one statement or clause per line, subordinate clauses indented, parenthetical asides placed on comment lines, and negations/conditionals/obligations/figures preserved clearly.

## When to Use

- The user asks to format, break down, or "codeshape"/"skimcode" dense prose, documentation, legal terms, RFCs, or study notes.
- The user wants negations (`not`, `never`, `without`), conditionals (`unless`, `except`), obligations (`must`, `shall`), or numbers surfaced from long text.
- The user wants a standalone, offline HTML reading file generated from a text or Markdown document.

## When NOT to Use

- Short 1-sentence chat replies or simple lists that are already easy to scan.
- Source-code refactoring or code formatting (use language formatters instead; SkimCode preserves fenced code blocks untouched).
- Summarizing or rewriting text in new words—SkimCode reformats the **exact original wording** without paraphrasing.

## Workflow

### 1. Run the bundled zero-dependency CLI

Run [skimcode.mjs](./scripts/skimcode.mjs) (Node 18+, zero external dependencies) on a file or `stdin`:

```bash
node ./scripts/skimcode.mjs --width 64 --stats path/to/document.md
```

Common flags:
- `-f plain` — Indented plain text (ideal inside a fenced ` ```text ` response block).
- `-f ansi --anchor` — Terminal-highlighted output with subtle 38% word-prefix anchors.
- `--audit` — Grouped summary of **Negations**, **Exceptions & Conditionals**, **Obligations**, and **Figures**.
- `--json` — Machine-readable `{ stats, signals: { negations, exceptions, obligations, figures, outline }, rows }`.
- `--html -o out.html` — Writes a standalone, zero-network HTML reading page (`--anchor` optional).
- `--strip-md` — Strips inline Markdown syntax while keeping fenced code blocks (` ```...``` `) intact.
- `--demo` — Runs immediately on a built-in excerpt for quick verification.

### 2. Format short prose inline (when Node isn't needed)

For a single pasted paragraph, apply the exact grammar in [rules.md](./references/rules.md) directly inside a fenced `text` block. Never paraphrase or omit negations.

**Example input:**
> Standard subscriptions renew monthly on your billing date, unless you cancel at least 24 hours before the renewal window closes (even on annual trial add-ons).

**Example output:**
```text
Standard subscriptions renew monthly on your billing date,
  unless you cancel at least 24 hours before the renewal window closes
    (even on annual trial add-ons).
```

### 3. Verify the CLI

```bash
node --check ./scripts/skimcode.mjs
printf 'Dr. Patel upgraded 18 seats, but could not downgrade because custom quotas applied.\n' | node ./scripts/skimcode.mjs --width 52 --format plain --stats
```

## Credits & Prior Art

Inspired by the concepts of [codeshape.vercel.app](https://codeshape.vercel.app/) (*"read prose like code"*), [`sssemil/CodeShape-In-Place.user.js`](https://gist.github.com/sssemil/b2951c41c2c3244d5ac8bf4431667cfc), and word-prefix fixation anchors.
