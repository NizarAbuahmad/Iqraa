import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { HOOKED_CLASSES, drawClassVariant, drawClassesGolden } from './chartClassesGolden.ts';
import { TIERS } from './chartMoreGolden.ts';

const here = dirname(fileURLToPath(import.meta.url));
const GOLDEN: Record<string, string> = JSON.parse(readFileSync(join(here, 'fixtures', 'chartClassesGolden.json'), 'utf8'));

describe('the templates the slice-4c figures hook into', () => {
  it('a default draw is byte for byte what it was before the hooks', () => {
    const now = drawClassesGolden();
    assert.deepEqual(Object.keys(now), Object.keys(GOLDEN));
    for (const k of Object.keys(GOLDEN)) assert.equal(now[k], GOLDEN[k], `${k}: a default draw changed, or the random stream moved`);
  });
  it('a `word` draw equals the plain one (no hook reads `word`)', () => {
    for (const { id, grade } of HOOKED_CLASSES) for (const diff of TIERS) assert.equal(drawClassVariant(id, grade, diff, true), drawClassVariant(id, grade, diff, false), `${id}/${diff}`);
  });
});
