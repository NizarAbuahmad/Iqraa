/**
 * The pre-made sheets' content is loaded on demand, never bundled up front.
 *
 * `lib/curriculum/src/data/premade_worksheets.json` was 3.25 MiB of the web
 * entry bundle and pushed it past Cloudflare Pages' 25 MiB file limit, so every
 * web deploy from 2026-12-04 failed and the site stayed on an older commit. The
 * lists now read `@workspace/curriculum/premade-index`, and only
 * `services/premadeContent.ts` reaches the manifest, through `import()`, which
 * Metro puts in a chunk of its own. One static `import { … } from
 * '@workspace/curriculum/premade'` anywhere in the app pulls all of it back
 * into the entry bundle, and nothing else would notice until a deploy failed.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

import { allPremade } from '@workspace/curriculum/premade';
import { loadPremadeSheet } from '../premadeContent.ts';

const MOBILE = join(import.meta.dirname, '..', '..');
const SCANNED = ['app', 'components', 'services', 'constants', 'hooks', 'contexts'];

function sourceFiles(dir: string): string[] {
  let entries: string[];
  try {
    entries = readdirSync(dir);
  } catch {
    return [];
  }
  return entries.flatMap(name => {
    const path = join(dir, name);
    if (name === '__tests__' || name === 'node_modules') return [];
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.(ts|tsx)$/.test(name) ? [path] : [];
  });
}

describe('loadPremadeSheet', () => {
  it('returns the whole sheet for a known id', async () => {
    const first = allPremade()[0];
    assert.ok(first, 'the manifest is empty');
    const sheet = await loadPremadeSheet(first.id);
    assert.equal(sheet?.id, first.id);
    assert.ok(sheet?.content.sections.length);
  });

  it('returns undefined for an id the manifest does not hold', async () => {
    assert.equal(await loadPremadeSheet('pw-no-such-lesson-medium'), undefined);
  });
});

describe('the app never imports the sheet manifest statically', () => {
  it('reaches @workspace/curriculum/premade only through import() or `import type`', () => {
    const offenders: string[] = [];
    for (const dir of SCANNED) {
      for (const file of sourceFiles(join(MOBILE, dir))) {
        const text = readFileSync(file, 'utf8');
        const statics = text.match(/^\s*import\s+(?!type\s)[^;]*?from\s+['"]@workspace\/curriculum\/premade['"]/gm);
        const requires = text.match(/require\(\s*['"]@workspace\/curriculum\/premade['"]\s*\)/g);
        if (statics || requires) offenders.push(relative(MOBILE, file));
      }
    }
    assert.deepEqual(offenders, [], 'import the summaries from @workspace/curriculum/premade-index, and the content through loadPremadeSheet');
  });
});
