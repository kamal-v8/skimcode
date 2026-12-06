#!/usr/bin/env node
/**
 * Package extension/ deterministically into dist/skimcode-chromium.zip and dist/skimcode-gecko.xpi.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const extDir = path.join(root, 'extension');
const distDir = path.join(root, 'dist');

fs.mkdirSync(distDir, { recursive: true });

const py = `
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
`;

execFileSync('python3', [
  '-c', py,
  extDir,
  path.join(distDir, 'skimcode-chromium.zip'),
  path.join(distDir, 'skimcode-gecko.xpi'),
], { stdio: 'inherit' });
