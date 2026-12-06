# How SkimCode Started (and Shipped for ₹0)

A step-by-step look at how inspecting two links turned into a cross-browser MV3 extension, an offline reading desk, a zero-dependency CLI, and a `skills.sh` Agent Skill—built with zero frameworks and shipped for `$0`.

---

## Step 1: The Spark

It started with two ideas shared online:

1. **[`codeshape.vercel.app`](https://codeshape.vercel.app/)** — *Read prose like code*: breaking dense paragraphs into indented clauses with semantic colors so caveats jump off the page.
2. **[`CodeShape-In-Place.user.js`](https://gist.github.com/sssemil/b2951c41c2c3244d5ac8bf4431667cfc)** (by `sssemil`) — Bringing that transformation onto live webpages while keeping links, `<code>`, and bold word-prefix fixation anchors intact.

The goal became: **build a local, private, clean-room toolkit that works offline in Firefox, Chromium, the browser as a reading desk, the terminal, and AI coding agents—for `$0`.**

---

## Step 2: Clean-Room Core & Naming (`SkimCode`)

Checking the original userscript showed no explicit open-source `LICENSE` header, so every line of the parser, tokenizer, and DOM formatter was written clean-room from scratch inside one shared file (`packages/core/engine.js`).

Early unit tests (`node --test tests/engine.test.mjs`) hardened edge cases right away:
- Decimals, currencies (`$1,250.50`), versions (`v2.4.1`), URLs, and abbreviations (`Dr.`, `U.S.`, `e.g.`) stay unsplit.
- Fenced Markdown code blocks (` ``` `) stay untouched verbatim.
- Long parentheticals drop onto comment lines (with trailing `,`/`;` kept tidy instead of starting orphaned comma lines).
- Extracted signals are split into distinct buckets: **Negations**, **Exceptions**, **Obligations**, **Figures**, and **Outline**.

---

## Step 3: Browser Extension (`v1.0.1`)

To avoid hijacking webpage shortcuts or requesting broad `<all_urls>` host permissions:
- Uses **`activeTab` + `scripting`** and browser-native **`Alt+Shift+S`**—zero scripts run until clicked.
- Uses `createElement`, `textContent`, `cloneNode`, and `replaceChildren` (zero `innerHTML`), passing `web-ext lint` cleanly.
- Targets both **Firefox Desktop (`140.0+`)** and **Firefox for Android (`142.0+`)** with `data_collection_permissions: ["none"]`, deterministic builds in `skimcod-submissions/`, and a custom `[ > ▪ ]` icon.

---

## Step 4: Offline Reading Desk (`reader/`)

Instead of a marketing splash page, the reading desk opens straight into a monochrome-first instrument:
- Starts with **Split Edit open** (`Raw source` empty and ready for paste/drop), **Output showing an interactive excerpt**, and **Inspector closed** until needed.
- **3-state fixation anchors** (`Off`, `Subtle` 38%, `Strong` 48%) with a live hint, highlighted `Anchors` / `Paste` / `Open` / `Clear` controls, `n`/`N` trap stepping, offline HTML/Markdown/JSON audit exports, and responsive mobile stacking (`<= 840px`).
- Subtle, unified semantic colors synced across `reader/`, `extension/`, `cli/`, and `skills/skimcode/`.

---

## Step 5: Node CLI & `skills.sh` Agent Skill

- `cli/skimcode.mjs` (packed cleanly at ~14 KB via `"files"` in `package.json`) adds `--demo`, `--audit`, `--json`, and standalone `--html` exports with a TTY usage guard.
- `skills/skimcode/` bundles a self-contained script synced from `packages/core/engine.js` so `npx skills add kamal-v8/skimcode` installs across Claude Code, Codex, Antigravity, Cursor, Gemini CLI, and OpenCode from a single command.

---

## Step 6: Live Launch (`$0`)

- **Public GitHub Repo & Releases:** `https://github.com/kamal-v8/skimcode` (with automated CI verification and Release bundles for Chromium, Firefox, and the offline Reading Desk).
- **GitHub Pages:** `https://kamal-v8.github.io/skimcode/`
- **Firefox Add-ons (AMO):** Submitted (`v1.0.1` with reproducible source package).
- **Support:** `https://buymeacoffee.com/kamalv8`
