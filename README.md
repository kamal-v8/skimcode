# SkimCode

Clean-room, zero-network toolkit for reading dense prose like structured code: indented clauses, flagged negations/conditionals/obligations, extracted numbers, and optional word-prefix fixation anchors.

## Architecture

One shared, zero-dependency core engine (`packages/core/engine.js`) powers every component:

| Path | Description |
| --- | --- |
| `packages/core/engine.js` | Shared clean-room sentence/clause parser, fenced code-block protector, signal extractor, and inline tokenizer. |
| `extension/` | Cross-browser Manifest V3 extension (Chromium & Firefox 140+) using `activeTab` + `scripting` on demand (`Alt+Shift+S` or toolbar click) with zero host permissions or background workers. |
| `reader/` | Standalone offline HTML reading desk (`index.html`) with **Negations**, **Conditionals & Exceptions**, **Obligations & Figures**, and **Outline** rail, plus **Code / Editorial** reading modes. |
| `cli/` | Node CLI (`skimcode`) outputting `plain`, `ansi`, `json`, `html`, or standalone `html-page`. |
| `skills/skimcode/` | Self-contained [Agent Skills](https://agentskills.io) package (`SKILL.md`, `scripts/skimcode.mjs`, `references/rules.md`) installable across 38+ harnesses via `npx skills add`. |
| `tests/` | Unit test suite (`node --test tests/engine.test.mjs`). |

---

## Install the Skill (Any Harness via `skills.sh` / GitHub)

Once pushed to GitHub, any user or AI agent can install the skill into Claude Code, Codex, Cursor, Antigravity, Gemini CLI, OpenCode, and other compatible harnesses with one command:

```bash
npx skills add kamal-v8/skimcode
```

*(Note: `npx skills add` by Vercel Labs reads directly from your public GitHub repository and automatically indexes the skill on `skills.sh`—no separate upload portal is needed.)*

For local installs from a clone:

```bash
./install.sh --harness all
```

---

## CLI Usage

```bash
node cli/skimcode.mjs --demo
node cli/skimcode.mjs --audit path/to/policy.md
node cli/skimcode.mjs --width 64 --stats path/to/policy.md
node cli/skimcode.mjs --json path/to/policy.md
node cli/skimcode.mjs --html --anchor -o out.html path/to/policy.md
```

---

## Browser Extension (Chromium & Firefox)

### Install Locally (No Store Required)

#### Chromium (Chrome, Brave, Edge, Arc, Vivaldi)

1. Download and extract this repository (or extract `skimcode-chromium.zip` from Releases into a permanent folder—keep the folder on disk while using the extension).
2. Open `chrome://extensions` (or `brave://extensions` / `edge://extensions`).
3. Turn **Developer mode** ON (top-right toggle).
4. Click **Load unpacked** and select the `extension/` folder.
5. Pin **SkimCode** to your toolbar, then click it (or press **`Alt+Shift+S`** → **`Enter`**) on any webpage to format or restore.

#### Firefox / Gecko (Firefox 140+, Zen, LibreWolf)

*Note: Standard release Firefox disables unsigned add-ons after browser restart; temporary local loading is for the current session (or permanent once signed for $0 via [Firefox Add-ons](https://addons.mozilla.org/developers/), or in Firefox Developer Edition / Nightly).*

1. Open `about:debugging#/runtime/this-firefox`.
2. Click **Load Temporary Add-on…**.
3. Select `extension/manifest.json` (or `dist/skimcode-gecko.xpi`).
4. Click the **SkimCode** icon in the toolbar (or Extensions puzzle menu) or press **`Alt+Shift+S`** → **`Enter`** on any webpage.

### Build Packaged Archives & Publish

```bash
npm run package
# Outputs:
#   dist/skimcode-chromium.zip
#   dist/skimcode-gecko.xpi
```

The extension requests only `activeTab`, `scripting`, and `storage`, declares Firefox AMO `data_collection_permissions: { required: ["none"] }`, and uses clean unminified JS so no source-reproducibility bundle is required. See [PUBLISHING.md](./PUBLISHING.md) for the step-by-step Firefox Add-ons (free), Edge Add-ons (free), and Chrome Web Store guides.

---

## Development & Verification

```bash
npm run sync     # Sync packages/core/engine.js -> extension/, reader/, and standalone skill CLI
npm run verify   # Check core sync, manifest/AMO rules, icons, JS syntax, unit tests, and skill CLI
```

---

## Inspiration & Prior Art

SkimCode is an independent clean-room implementation inspired by:

- **[codeshape.vercel.app](https://codeshape.vercel.app/)** — Original *"read prose like code"* web application concept (clause breaking, syntax coloring, focus mode, and sentence linking).
- **[`sssemil`](https://gist.github.com/sssemil)** — Author of [`CodeShape-In-Place.user.js`](https://gist.github.com/sssemil/b2951c41c2c3244d5ac8bf4431667cfc), which inspired on-page DOM formatting, inline HTML preservation, long-word highlights, and light/dark page adaptation.
- **Word-prefix fixation anchors** — Inspired by half-bold reading fixation techniques.
