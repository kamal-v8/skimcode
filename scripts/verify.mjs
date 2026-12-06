#!/usr/bin/env node
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// 1. Validate core sync integrity
const coreSrc = fs.readFileSync(path.join(root, 'packages/core/engine.js'), 'utf8');
assert.equal(
  fs.readFileSync(path.join(root, 'extension/engine.js'), 'utf8'),
  coreSrc,
  'extension/engine.js is out of sync — run: node scripts/sync-core.mjs'
);
assert.equal(
  fs.readFileSync(path.join(root, 'reader/engine.js'), 'utf8'),
  coreSrc,
  'reader/engine.js is out of sync — run: node scripts/sync-core.mjs'
);

// 2. Validate extension manifest, icons, permissions, and popup bindings
const extDir = path.join(root, 'extension');
const manifest = JSON.parse(fs.readFileSync(path.join(extDir, 'manifest.json'), 'utf8'));
assert.equal(manifest.manifest_version, 3);
assert.equal(manifest.name, 'SkimCode');
assert(manifest.browser_specific_settings?.gecko?.id, 'Missing gecko id in manifest.json');
assert.deepEqual(
  manifest.browser_specific_settings?.gecko?.data_collection_permissions?.required,
  ['none'],
  'Missing Firefox AMO data_collection_permissions: ["none"]'
);
assert(
  manifest.browser_specific_settings?.gecko_android?.strict_min_version,
  'Missing gecko_android.strict_min_version for Firefox Android'
);
assert(!manifest.content_scripts, 'Should inject on demand via activeTab instead of static content_scripts');
assert(!manifest.host_permissions, 'Should not request broad host_permissions');
assert(manifest.commands?._execute_action, 'Missing _execute_action command');

for (const [sizeStr, relPath] of Object.entries(manifest.icons)) {
  const full = path.join(extDir, relPath);
  assert(fs.existsSync(full), `Missing icon: ${relPath}`);
  const buf = fs.readFileSync(full);
  assert.equal(buf.readUInt32BE(16), Number(sizeStr), `Icon width mismatch for ${relPath}`);
  assert.equal(buf.readUInt32BE(20), Number(sizeStr), `Icon height mismatch for ${relPath}`);
}
for (const relPath of Object.values(manifest.action.default_icon)) {
  assert(fs.existsSync(path.join(extDir, relPath)), `Missing action icon: ${relPath}`);
}
assert(fs.existsSync(path.join(extDir, 'engine.js')), 'Missing extension/engine.js');
assert(fs.existsSync(path.join(extDir, 'content.js')), 'Missing extension/content.js');
assert(fs.existsSync(path.join(extDir, manifest.action.default_popup)), 'Missing default_popup');

const popupHtml = fs.readFileSync(path.join(extDir, 'popup.html'), 'utf8');
const popupJs = fs.readFileSync(path.join(extDir, 'popup.js'), 'utf8');
for (const m of popupJs.matchAll(/getElementById\(['"]([^'"]+)['"]\)/g)) {
  assert(popupHtml.includes(`id="${m[1]}"`), `popup.html missing id="${m[1]}"`);
}

// 3. Validate reader HTML/JS bindings
const readerDir = path.join(root, 'reader');
const readerHtml = fs.readFileSync(path.join(readerDir, 'index.html'), 'utf8');
const readerJs = fs.readFileSync(path.join(readerDir, 'app.js'), 'utf8');
assert(readerHtml.includes('<script src="engine.js"></script>'), 'reader/index.html missing engine.js');
for (const m of readerJs.matchAll(/\$\(['"]#([^'"]+)['"]\)/g)) {
  assert(readerHtml.includes(`id="${m[1]}"`), `reader/index.html missing id="${m[1]}"`);
}
for (const m of readerHtml.matchAll(/popovertarget="([^"]+)"/g)) {
  assert(readerHtml.includes(`id="${m[1]}"`), `reader/index.html missing popover id="${m[1]}"`);
}

// 4. Syntax check all JS files
const jsFiles = [
  path.join(root, 'packages/core/engine.js'),
  path.join(root, 'packages/core/index.mjs'),
  path.join(extDir, 'engine.js'),
  path.join(extDir, 'content.js'),
  path.join(extDir, 'popup.js'),
  path.join(readerDir, 'engine.js'),
  path.join(readerDir, 'app.js'),
  path.join(root, 'cli/skimcode.mjs'),
  path.join(root, 'skills/skimcode/scripts/skimcode.mjs'),
  path.join(root, 'scripts/sync-core.mjs'),
  path.join(root, 'scripts/package-extension.mjs'),
  path.join(root, 'scripts/verify.mjs'),
  path.join(root, 'tests/engine.test.mjs'),
];
for (const f of jsFiles) {
  execFileSync(process.execPath, ['--check', f], { stdio: 'pipe' });
}

// 5. Run unit test suite
execFileSync(process.execPath, ['--test', path.join(root, 'tests/engine.test.mjs')], { stdio: 'inherit' });

// 6. Smoke-test self-contained skill CLI
const skillCli = path.join(root, 'skills/skimcode/scripts/skimcode.mjs');
const sample = 'Dr. Smith noted that prose packs 120 words into a block, because writers rarely break clauses (even when readers lose their place in the middle).';
const outJson = execFileSync(process.execPath, [skillCli, '--width', '50', '--json'], {
  input: sample,
  encoding: 'utf8',
});
const parsed = JSON.parse(outJson);
assert.equal(parsed.stats.sentences, 1);
assert(parsed.rows.some((r) => r.kind === 'comment'));
assert(parsed.rows.some((r) => r.indent >= 1));

const outHtml = execFileSync(process.execPath, [skillCli, '--html', '--anchor'], {
  input: sample,
  encoding: 'utf8',
});
assert(outHtml.includes('<!doctype html>') && outHtml.replace(/<[^>]+>/g, '').includes('Dr. Smith'));

const outAudit = execFileSync(process.execPath, [skillCli, '--demo', '--audit'], {
  encoding: 'utf8',
});
assert(outAudit.includes('Negations (') && outAudit.includes('Exceptions & Conditionals ('));

// 7. Verify skill frontmatter & self-containment
const skillMd = fs.readFileSync(path.join(root, 'skills/skimcode/SKILL.md'), 'utf8');
assert(/^---\nname: skimcode\n/m.test(skillMd), 'SKILL.md missing name frontmatter');
assert(!skillMd.includes('../../'), 'SKILL.md must stay self-contained without ../../ paths');

console.log('verify.mjs: all core sync, unit test, extension, reader, and skill checks passed.');
