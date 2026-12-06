#!/usr/bin/env node
/**
 * Deterministically package:
 * - dist/skimcode-chromium.zip (Chromium/Edge MV3 bundle)
 * - dist/skimcode-gecko.xpi (Firefox Desktop & Android MV3 bundle)
 * - dist/skimcode-reader.zip (Standalone offline reading desk + PRIVACY.md)
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const extDir = path.join(root, 'extension');
const readerDir = path.join(root, 'reader');
const privacyPath = path.join(root, 'PRIVACY.md');
const distDir = path.join(root, 'dist');

fs.mkdirSync(distDir, { recursive: true });

const py = `
import os, sys, zipfile

ext_dir, reader_dir, privacy_path, out_zip, out_xpi, out_reader = sys.argv[1:7]
FIXED_TIME = (2026, 12, 6, 0, 0, 0)

def write_zip(target, file_pairs):
    file_pairs.sort(key=lambda x: x[1])
    with zipfile.ZipFile(target, 'w', compression=zipfile.ZIP_DEFLATED) as zf:
        for full, rel in file_pairs:
            info = zipfile.ZipInfo(rel, date_time=FIXED_TIME)
            info.compress_type = zipfile.ZIP_DEFLATED
            info.external_attr = 0o644 << 16
            with open(full, 'rb') as f:
                zf.writestr(info, f.read())
    print(f'Built {target}')

def collect(folder):
    out = []
    for base, _, names in os.walk(folder):
        for name in sorted(names):
            full = os.path.join(base, name)
            rel = os.path.relpath(full, folder).replace(os.sep, '/')
            out.append((full, rel))
    return out

ext_files = collect(ext_dir)
write_zip(out_zip, list(ext_files))
write_zip(out_xpi, list(ext_files))

reader_files = collect(reader_dir)
reader_files.append((privacy_path, 'PRIVACY.md'))
write_zip(out_reader, reader_files)
`;

execFileSync('python3', [
  '-c', py,
  extDir,
  readerDir,
  privacyPath,
  path.join(distDir, 'skimcode-chromium.zip'),
  path.join(distDir, 'skimcode-gecko.xpi'),
  path.join(distDir, 'skimcode-reader.zip'),
], { stdio: 'inherit' });
