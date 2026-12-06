# How SkimCode Started (and Shipped for ₹0)

A short, step-by-step look at how a quick link curiosity turned into a local browser extension, an offline reading desk, a CLI, and a cross-harness AI skill—built with zero frameworks and shipped for `$0`.

---

## Step 1: The Spark (Two Links, One Idea)

It started by looking at two tools shared online:

1. **`codeshape.vercel.app`** — A browser tool built around a simple idea: *reading prose is hard when 120 words are packed into a flat gray block, while code is easy to scan because every statement has its own line, indentation, and syntax color.*
2. **`CodeShape-In-Place.user.js`** (by `sssemil`) — A userscript that took the idea onto live webpages, transforming paragraphs in place while preserving links, inline `<code>`, and bolding leading word prefixes for faster fixation.

That raised a practical question: **could this live locally on my own machine—without relying on a remote website or a userscript manager—and work in both Chrome and Firefox?**

---

## Step 2: First Prototype (Extension + Local Reader)

The first goal was keeping everything **zero-dependency, zero-network, and fast**:

- A **Manifest V3 browser extension** that reformats paragraphs directly on any webpage and restores the original page cleanly.
- A **standalone offline HTML reader** (`reader/index.html`) that opens straight from disk (`file://`) with no server and no external fonts or scripts.

Right away, building it exposed two usability issues in the initial prototype:
- **No AI-template feel:** The reader needed restrained flat surfaces, warm archival light/dark contrast (`color-scheme: light dark`), and real utility rather than decorative gradients or fake cards.
- **No clone feel:** Simply mirroring a split textarea/output screen felt like a 1:1 copy. The reader evolved into an editorial reading desk with a **Signals rail** that extracts **Negations**, **Conditionals & Exceptions**, **Obligations & Figures**, and a clickable **Outline**—letting you jump straight to caveats like `not`, `never`, `unless`, or `$1,250.50` in dense text.

---

## Step 3: Turning It Into a Cross-Harness AI Skill

Next came packaging the formatter as an **Agent Skill** (`SKILL.md` + a zero-dependency Node CLI) so any AI coding assistant (Antigravity, Claude Code, Codex, Cursor, Gemini CLI, OpenCode) can reformat dense specs, policies, or READMEs on command.

Two important lessons here:
- **Skills must be self-contained.** If a `SKILL.md` points outside its own folder with `../../`, installing it into another harness breaks. Bundling a standalone CLI inside `skills/skimcode/scripts/` ensures it runs anywhere.
- **`npx skills add` + `skills.sh` work straight from GitHub.** There's no separate upload portal—pushing a clean `skills/<name>/SKILL.md` to a public GitHub repo lets anyone install it in one command across harnesses.

---

## Step 4: Fixing Real-World Friction & Legal Cleanliness

Before publishing anything publicly, we audited the project critically and hit four real problems—each one forced a better engineering decision:

1. **The Name Collision:**
   Early working names (`codeshape-local`, `proseframe`) either echoed the original site or collided with existing packages. That led to **`SkimCode`**—short, descriptive, and distinct.
2. **Checking Licenses & Writing Clean-Room Code:**
   Checking the original userscript gist via the GitHub API showed **no open-source `LICENSE` file or `@license` header** (meaning All Rights Reserved by default). Rather than copy code from an unlicensed source, we rewrote the entire parser, tokenizer, and DOM transformer **clean-room from scratch** inside one shared file (`packages/core/engine.js`) and explicitly credited the original inspirations.
3. **Eliminating Shortcut Hijacks & Scary Permissions:**
   An early `Alt+C` `keydown` listener inside webpage scripts risked breaking website shortcuts and macOS `Option+C` typing, while `<all_urls>` host permissions trigger scary install warnings. Switching to **`activeTab` + `scripting`** and browser-native **`commands` (`Alt+Shift+S`)** meant zero code runs on any page until you click the extension—and no site bindings are ever overwritten.
4. **Surviving Edge Cases:**
   Adding real unit tests (`node --test`) immediately caught subtle bugs: `v2.4.1`, `$1,250.50`, `Dr.`, URLs, and fenced Markdown code blocks (` ```js ... ``` `) were either getting split mid-sentence or tokenized awkwardly. One shared core engine (`packages/core/engine.js`) synced to the extension, reader, CLI, and skill fixed all of them in one place.

---

## Step 5: Making It Ready for Firefox Desktop, Firefox Android, and ₹0 Launch

Browser stores have real rules, especially when keeping costs strictly at **`$0`**:

- **Chrome Web Store** charges a `$5` one-time fee (deferred for later; Chromium users can load `extension/` unpacked or from Releases).
- **Firefox Add-ons (AMO)** and **Microsoft Edge Add-ons** are **`$0`**.

Running Mozilla's `web-ext lint` before submitting revealed two last surprises:
1. Firefox for Android requires `"gecko_android": { "strict_min_version": "142.0" }` when declaring `data_collection_permissions: ["none"]`, plus responsive full-panel mobile styling (auto-closing the full-screen popup when tapping Format so you see the page right away).
2. Reviewers flag `innerHTML` assignments in content scripts (`UNSAFE_VAR_ASSIGNMENT`). Rewriting DOM updates with `createElement`, `textContent`, `cloneNode`, and `replaceChildren` dropped linter warnings to **0 errors, 0 notices, 0 warnings**.
3. Pinning fixed ZIP timestamps made `skimcode-gecko.xpi` **byte-for-byte reproducible** from `skimcode-source.zip` (identical SHA-256 hash).

---

## Step 6: Where We Are Now

- **Core engine, tests, CLI, and cross-harness skill:** built and verified.
- **Firefox Add-on (Desktop + Android):** submitted to Mozilla Add-ons Developer Hub.
- **Buy Me a Coffee page:** created.

### Up Next
- Polish the local reader UI and optimize it as a live **GitHub Pages** web app that also showcases the browser extension, agent skill install command, and Buy Me a Coffee link.
- Push the finished repository to GitHub cleanly.
