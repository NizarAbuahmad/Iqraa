/**
 * What this guards: a `fontFamily` naming a font nobody loads does not fail
 * anywhere. The platform silently draws the text in a system font, so the
 * Academy's lesson titles and «أنهيت 0 من 14» came out in a fallback face with
 * serif digits, and tests and typecheck stayed green. This reads the names
 * the app actually loads (`useFonts({...})` in the root layout and the Quran
 * hook) and fails on any `fontFamily: '<name>'` literal outside that set.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, '../..');

/** The keys of every `useFonts({ ... })` call in a file. */
function loadedIn(rel: string): string[] {
  const src = readFileSync(path.join(ROOT, rel), 'utf8');
  const names: string[] = [];
  for (const m of src.matchAll(/useFonts\(\{([\s\S]*?)\}\)/g)) {
    for (const k of m[1]!.matchAll(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*[,:]/gm)) names.push(k[1]!);
  }
  return names;
}

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === '__tests__') continue;
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (/\.tsx?$/.test(name)) out.push(full);
  }
  return out;
}

const LOADED = new Set([...loadedIn('app/_layout.tsx'), ...loadedIn('hooks/useQuranFont.ts')]);

describe('font families', () => {
  it('reads the loaded fonts from the source', () => {
    for (const name of ['Almarai_400Regular', 'ReadexPro_600SemiBold', 'ReadexPro_700Bold', 'UthmanicHafs']) {
      assert.ok(LOADED.has(name), `${name} should be found as loaded; found ${[...LOADED].join(', ')}`);
    }
  });

  it('every fontFamily literal names a font the app loads', () => {
    const bad: string[] = [];
    for (const dir of ['app', 'components', 'hooks', 'constants', 'services']) {
      for (const file of walk(path.join(ROOT, dir))) {
        const src = readFileSync(file, 'utf8');
        for (const m of src.matchAll(/fontFamily:\s*['"]([^'"]+)['"]/g)) {
          if (!LOADED.has(m[1]!)) bad.push(`${path.relative(ROOT, file)}: ${m[1]}`);
        }
      }
    }
    assert.deepEqual(bad, [], `fonts that are never loaded:\n${bad.join('\n')}`);
  });
});
