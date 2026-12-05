// The pre-made sheets' full manifest is ~3.4 MB of the web bundle. Imported
// statically anywhere the app reaches, it lands in the single entry file, and
// Cloudflare Pages refuses a file over 25 MiB: on 2026-12-04 the entry reached
// 26.3 MB and every web deploy failed. App code lists sheets from
// '@workspace/curriculum/premade-index' and loads one with `loadPremadeSheet`
// (a dynamic import Metro splits into its own chunk). A type-only import is
// erased and allowed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = join(import.meta.dirname, '../..');
const DIRS = ['app', 'components', 'services', 'hooks', 'constants', 'context'];

function sourceFiles(dir: string): string[] {
  let out: string[] = [];
  let names: string[];
  try { names = readdirSync(dir); } catch { return out; }
  for (const name of names) {
    if (name === 'node_modules' || name === '__tests__') continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) out = out.concat(sourceFiles(path));
    else if (/\.(ts|tsx)$/.test(name)) out.push(path);
  }
  return out;
}

test('no app file imports the full pre-made manifest statically', () => {
  const offenders: string[] = [];
  for (const file of DIRS.flatMap(d => sourceFiles(join(ROOT, d)))) {
    const src = readFileSync(file, 'utf8');
    // Every static import/export statement naming the full-manifest subpath.
    const re = /^\s*(import|export)\b([^;]*?)from\s+['"]@workspace\/curriculum\/premade['"]/gm;
    for (const m of src.matchAll(re)) {
      if (/^\s*(import|export)\s+type\b/.test(m[0])) continue;
      offenders.push(relative(ROOT, file));
    }
  }
  assert.deepEqual(offenders, [], 'import from @workspace/curriculum/premade-index instead');
});
