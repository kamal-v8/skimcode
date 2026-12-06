#!/usr/bin/env node
/**
 * Sync packages/core/engine.js into extension/, reader/, and standalone skills/skimcode/scripts/skimcode.mjs.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const corePath = path.join(root, 'packages/core/engine.js');
const cliPath = path.join(root, 'cli/skimcode.mjs');

const coreSource = fs.readFileSync(corePath, 'utf8');
fs.writeFileSync(path.join(root, 'extension/engine.js'), coreSource, 'utf8');
fs.writeFileSync(path.join(root, 'reader/engine.js'), coreSource, 'utf8');

// Build self-contained skill CLI by inlining Engine cleanly without external file imports
const cliSource = fs.readFileSync(cliPath, 'utf8');
const bundledSkillCli = cliSource.replace(
  "import Engine from '../packages/core/index.mjs';",
  `const Engine = (() => {\n${coreSource}\n  return globalThis.SkimCodeEngine;\n})();`
);

const skillCliPath = path.join(root, 'skills/skimcode/scripts/skimcode.mjs');
fs.writeFileSync(skillCliPath, bundledSkillCli, 'utf8');
fs.chmodSync(skillCliPath, 0o755);

console.log('Synced core engine into extension/engine.js, reader/engine.js, and skills/skimcode/scripts/skimcode.mjs');
