<img src="extension/icons/icon-128.png" alt="SkimCode icon" width="48" height="48" align="right">

# SkimCode

**Read dense prose like structured code.** Zero-dependency, zero-network clause formatter, trap auditor, offline reading desk, and browser extension.

[![GitHub stars](https://img.shields.io/github/stars/kamal-v8/skimcode?style=flat&color=222732&labelColor=111317)](https://github.com/kamal-v8/skimcode/stargazers)
[![License: MIT](https://img.shields.io/badge/license-MIT-222732?labelColor=111317)](./LICENSE)
[![Network](https://img.shields.io/badge/network-0%20requests-1e734b?labelColor=111317)](./PRIVACY.md)
[![Buy Me a Coffee](https://img.shields.io/badge/Buy%20Me%20a%20Coffee-kamalv8-d6b36a?style=flat&labelColor=111317)](https://buymeacoffee.com/kamalv8)

```bash
# Install the Agent Skill (Claude Code, Codex, Cursor, Antigravity, Gemini CLI, OpenCode)
npx skills add kamal-v8/skimcode
```

- **Live Reading Desk (Share / Try):** https://kamal-v8.github.io/skimcode/
- **Downloads (Extension + Offline Reader):** https://github.com/kamal-v8/skimcode/releases

---

## Before / After (Live Webpage)

| Raw dense prose (`mlsys-notes` nano-vLLM) | Formatted in-place with SkimCode |
| --- | --- |
| ![Dense prose before SkimCode](docs/assets/nanovllm-before.jpg) | ![Structured clauses after SkimCode](docs/assets/nanovllm-after.jpg) |

```text
Standard workspace subscriptions renew automatically
  on your monthly billing date,
  unless you cancel at least 24 hours
    before the renewal window closes.
We never charge restocking fees on digital seats,
  and unused team credits do not expire within the first 12 months.
```

---

## Reading Desk & Browser Extension

| Offline Reading Desk (`reader/`) | Extension Popup (`extension/`, `Alt+Shift+S`) |
| --- | --- |
| ![SkimCode Local Reading Desk](docs/assets/reader.jpg) | ![SkimCode Extension Popup](docs/assets/extension-popup.png) |

---

## What's Inside

| Surface | Path | Install / Run |
| --- | --- | --- |
| **Agent Skill** | [`skills/skimcode/`](skills/skimcode/SKILL.md) | `npx skills add kamal-v8/skimcode` |
| **Reading Desk** | [`reader/`](reader/index.html) | [Open live](https://kamal-v8.github.io/skimcode/) or unzip `skimcode-reader.zip` from [Releases](https://github.com/kamal-v8/skimcode/releases) |
| **Extension** | [`extension/`](extension/manifest.json) | Firefox Desktop 140+ / Android 142+ & Chromium MV3 (`activeTab` on demand) |
| **Node CLI** | [`cli/skimcode.mjs`](cli/skimcode.mjs) | `node cli/skimcode.mjs --demo` · `--audit` · `--json` · `--html` |

<details>
<summary><strong>Local install &amp; CLI quick commands</strong></summary>

- **Chromium (Chrome / Brave / Edge / Arc):** Download `skimcode-chromium.zip` from [Releases](https://github.com/kamal-v8/skimcode/releases) -> extract -> `chrome://extensions` -> **Developer mode ON** -> **Load unpacked**.
- **Firefox / Zen (temporary local test):** Open `about:debugging#/runtime/this-firefox` -> **Load Temporary Add-on…** -> select `extension/manifest.json`. *(Normal Firefox requires Mozilla-signed builds via Firefox Add-ons for permanent install.)*
- **Skill from clone:** `./install.sh --harness all`
- **CLI audit & offline HTML:**
  ```bash
  node cli/skimcode.mjs --demo
  node cli/skimcode.mjs --audit policy.md
  node cli/skimcode.mjs --html --anchor -o out.html policy.md
  ```
- **Verify & package:** `npm run verify` · `npm run package`

</details>

---

## Docs & Repository

```text
skimcode/
  packages/core/   Shared zero-dependency parser & tokenizer
  extension/       Manifest V3 browser extension (Firefox + Chromium)
  reader/          Offline split-edit reading desk & Signal Inspector
  cli/             Zero-dependency Node CLI (--demo, --audit, --json, --html)
  skills/skimcode/ Self-contained Agent Skill for skills.sh
  docs/            JOURNEY.md, PUBLISHING.md, and screenshots
```

- [docs/JOURNEY.md](docs/JOURNEY.md) — How SkimCode was built and shipped for `$0`
- [docs/PUBLISHING.md](docs/PUBLISHING.md) — Store submission, npm CLI, and GitHub Pages guide
- [PRIVACY.md](PRIVACY.md) — Zero data collection / zero network requests guarantee

---

## Inspiration & Credits

- **[codeshape.vercel.app](https://codeshape.vercel.app/)** — Original *"read prose like code"* reading desk concept (clause indentation, semantic highlights, focus mode).
- **[`sssemil`](https://gist.github.com/sssemil)** — [`CodeShape-In-Place.user.js`](https://gist.github.com/sssemil/b2951c41c2c3244d5ac8bf4431667cfc) for in-place DOM formatting and fixation anchors.
- **Skill packaging** — Built around the open [Agent Skills](https://agentskills.io) format and Vercel's [`skills`](https://skills.sh) ecosystem.
- **Support:** If SkimCode saves you time reading dense specs, [Buy Me a Coffee](https://buymeacoffee.com/kamalv8).
