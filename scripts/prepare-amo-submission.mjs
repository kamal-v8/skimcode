#!/usr/bin/env node
/**
 * Populate skimcod-submissions/ with AMO extension package, Chromium package,
 * deterministic source-code archive, README, and reviewer notes.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'skimcod-submissions');
const stagingDir = path.join(outDir, 'source');

fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(path.join(stagingDir, 'packages/core'), { recursive: true });
fs.mkdirSync(path.join(stagingDir, 'scripts'), { recursive: true });
fs.mkdirSync(path.join(stagingDir, 'extension/icons'), { recursive: true });

// 1. Ensure dist/ archives are freshly built
execFileSync(process.execPath, [path.join(root, 'scripts/sync-core.mjs')], { stdio: 'inherit' });
execFileSync(process.execPath, [path.join(root, 'scripts/package-extension.mjs')], { stdio: 'inherit' });

// 2. Copy distributables into skimcod-submissions/
fs.copyFileSync(path.join(root, 'dist/skimcode-gecko.xpi'), path.join(outDir, 'skimcode-gecko.xpi'));
fs.copyFileSync(path.join(root, 'dist/skimcode-chromium.zip'), path.join(outDir, 'skimcode-chromium.zip'));

// 3. Populate clean source staging folder
fs.copyFileSync(path.join(root, 'packages/core/engine.js'), path.join(stagingDir, 'packages/core/engine.js'));

const extFiles = [
  'manifest.json',
  'content.js',
  'popup.html',
  'popup.css',
  'popup.js',
  'icons/icon-16.png',
  'icons/icon-32.png',
  'icons/icon-48.png',
  'icons/icon-128.png',
];
for (const rel of extFiles) {
  fs.copyFileSync(path.join(root, 'extension', rel), path.join(stagingDir, 'extension', rel));
}
fs.copyFileSync(path.join(root, 'LICENSE'), path.join(stagingDir, 'LICENSE'));
fs.copyFileSync(path.join(root, 'PRIVACY.md'), path.join(stagingDir, 'PRIVACY.md'));

// Self-contained build script inside the source archive (zero external npm packages)
const buildScript = `#!/usr/bin/env node
/**
 * Build SkimCode Firefox (.xpi) and Chromium (.zip) packages deterministically
 * from packages/core/engine.js and extension/.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const corePath = path.join(root, 'packages/core/engine.js');
const extDir = path.join(root, 'extension');
const distDir = path.join(root, 'dist');

// 1. Copy shared core parser into extension/engine.js (unmodified)
fs.copyFileSync(corePath, path.join(extDir, 'engine.js'));
fs.mkdirSync(distDir, { recursive: true });

// 2. Package deterministically with Python's built-in zipfile module
const py = \`
import os, sys, zipfile

ext_dir, out_zip, out_xpi = sys.argv[1], sys.argv[2], sys.argv[3]
FIXED_TIME = (2026, 12, 6, 0, 0, 0)

files = []
for base, _, names in os.walk(ext_dir):
    for name in sorted(names):
        full = os.path.join(base, name)
        rel = os.path.relpath(full, ext_dir).replace(os.sep, '/')
        files.append((full, rel))
files.sort(key=lambda x: x[1])

for target in (out_zip, out_xpi):
    with zipfile.ZipFile(target, 'w', compression=zipfile.ZIP_DEFLATED) as zf:
        for full, rel in files:
            info = zipfile.ZipInfo(rel, date_time=FIXED_TIME)
            info.compress_type = zipfile.ZIP_DEFLATED
            info.external_attr = 0o644 << 16
            with open(full, 'rb') as f:
                zf.writestr(info, f.read())
    print(f'Built {target}')
\`;

execFileSync('python3', [
  '-c', py,
  extDir,
  path.join(distDir, 'skimcode-chromium.zip'),
  path.join(distDir, 'skimcode-gecko.xpi'),
], { stdio: 'inherit' });
`;

fs.writeFileSync(path.join(stagingDir, 'scripts/build.mjs'), buildScript, 'utf8');
fs.chmodSync(path.join(stagingDir, 'scripts/build.mjs'), 0o755);

fs.writeFileSync(path.join(stagingDir, 'package.json'), JSON.stringify({
  name: 'skimcode-extension-source',
  version: '1.0.1',
  private: true,
  type: 'module',
  scripts: {
    build: 'node scripts/build.mjs',
  },
}, null, 2) + '\n', 'utf8');

const buildSh = `#!/usr/bin/env bash
set -euo pipefail
node scripts/build.mjs
`;
fs.writeFileSync(path.join(stagingDir, 'BUILD.sh'), buildSh, 'utf8');
fs.chmodSync(path.join(stagingDir, 'BUILD.sh'), 0o755);

const sourceReadme = `# SkimCode Extension — Source Code & Build Instructions

This archive contains the complete, unminified source code for the **SkimCode** browser extension.
No external npm dependencies, transpilers, bundlers, or minifiers are used.

## Build Environment Requirements

- **Operating System:** Linux (Ubuntu 22.04+ / Debian / Arch), macOS 13+, or Windows 10/11 (WSL or Git Bash).
- **Node.js:** v18.0.0 or newer (tested on Node.js v26.14.0). No \`npm install\` step is required because there are zero dependencies.
  - Install via official binaries: https://nodejs.org/
  - Or on Ubuntu/Debian: \`curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash - && sudo apt-get install -y nodejs\`
- **Python:** v3.9 or newer (tested on Python 3.14.10), using only the built-in \`zipfile\` standard library module.
  - Pre-installed on most Linux/macOS systems, or install from https://www.python.org/ or \`sudo apt-get install -y python3\`.

## Step-by-Step Build Instructions

1. Extract this source archive and open a terminal inside the extracted root folder:
   \`\`\`bash
   unzip skimcode-source.zip -d skimcode-src
   cd skimcode-src
   \`\`\`
2. Verify runtime versions:
   \`\`\`bash
   node -v
   python3 --version
   \`\`\`
3. Run the build script (copies \`packages/core/engine.js\` unmodified to \`extension/engine.js\` and packages the extension deterministically):
   \`\`\`bash
   node scripts/build.mjs
   \`\`\`
   (Or run \`./BUILD.sh\` or \`npm run build\`.)
4. The exact built add-on artifacts are written to:
   - \`dist/skimcode-gecko.xpi\` (Firefox Desktop & Firefox for Android)
   - \`dist/skimcode-chromium.zip\` (Chromium / Edge)

## Architecture Notes

- \`packages/core/engine.js\` is copied byte-for-byte into \`extension/engine.js\` with zero modification or minification.
- All JavaScript, HTML, and CSS files in \`extension/\` are handwritten and unminified.
- All DOM updates in \`extension/content.js\` use \`createElement\`, \`textContent\`, \`cloneNode\`, and \`replaceChildren\` (no \`innerHTML\` or remote scripts).
`;

fs.writeFileSync(path.join(stagingDir, 'README.md'), sourceReadme, 'utf8');
fs.writeFileSync(path.join(outDir, 'SOURCE_README.md'), sourceReadme, 'utf8');

const reviewerNotes = `SkimCode runs 100% locally with zero network requests and zero third-party npm packages.

Permissions:
- activeTab + scripting: injects engine.js and content.js on demand only when the user clicks the toolbar button (or triggers Alt+Shift+S on desktop).
- storage: persists the user's local UI preferences (clause indentation, word prefix anchors, long-word highlights, monospace toggle, corner restore pill).
- data_collection_permissions: declared as ["none"] (gecko >= 140.0, gecko_android >= 142.0).

Source reproduction (if source archive submitted):
1. Environment: Linux/macOS, Node.js >= 18 (tested v26.14.0), Python >= 3.9 (tested 3.14.10). No npm install needed.
2. Unpack skimcode-source.zip and run: node scripts/build.mjs
3. Output dist/skimcode-gecko.xpi matches the submitted XPI deterministically.
`;
fs.writeFileSync(path.join(outDir, 'REVIEWER_NOTES.txt'), reviewerNotes, 'utf8');

// 4. Zip stagingDir into skimcod-submissions/skimcode-source.zip
const zipPy = `
import os, sys, zipfile
src_dir, out_zip = sys.argv[1], sys.argv[2]
FIXED_TIME = (2026, 12, 6, 0, 0, 0)
files = []
for base, _, names in os.walk(src_dir):
    for name in sorted(names):
        full = os.path.join(base, name)
        rel = os.path.relpath(full, src_dir).replace(os.sep, '/')
        files.append((full, rel))
files.sort(key=lambda x: x[1])
with zipfile.ZipFile(out_zip, 'w', compression=zipfile.ZIP_DEFLATED) as zf:
    for full, rel in files:
        info = zipfile.ZipInfo(rel, date_time=FIXED_TIME)
        info.compress_type = zipfile.ZIP_DEFLATED
        info.external_attr = (0o755 if full.endswith(('.sh', '.mjs')) else 0o644) << 16
        with open(full, 'rb') as f:
            zf.writestr(info, f.read())
print(f'Built {out_zip}')
`;
execFileSync('python3', ['-c', zipPy, stagingDir, path.join(outDir, 'skimcode-source.zip')], { stdio: 'inherit' });
