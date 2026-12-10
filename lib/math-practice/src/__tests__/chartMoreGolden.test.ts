import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { HOOKED_MORE, TIERS, drawMoreGolden, drawVariant } from './chartMoreGolden.ts';

const here = dirname(fileURLToPath(import.meta.url));
const GOLDEN: Record<string, string> = JSON.parse(readFileSync(join(here, 'fixtures', 'chartMoreGolden.json'), 'utf8'));

describe('the six templates the chart figures hook into', () => {
  it('a default draw is byte for byte what it was before the hooks (golden recorded from the unmodified stats.ts, g5.ts, geometry.ts, g8.ts and lessonFits.ts)', () => {
    const now = drawMoreGolden();
    assert.deepEqual(Object.keys(now), Object.keys(GOLDEN));
    for (const k of Object.keys(GOLDEN)) assert.equal(now[k], GOLDEN[k], `${k}: a default draw changed, or the random stream moved`);
  });

  it('the variants that are not stored still draw exactly what their stored neighbour does: no template reads `word`, and a tier that was equal stays equal', () => {
    let checked = 0;
    for (const { id, grades, sameAs } of HOOKED_MORE) {
      for (const grade of grades) {
        for (const diff of TIERS) {
          const base = drawVariant(id, grade, sameAs?.[diff] ?? diff, false);
          assert.equal(drawVariant(id, grade, diff, true), base, `${id}/${grade}/${diff}/word`);
          if (sameAs?.[diff]) assert.equal(drawVariant(id, grade, diff, false), base, `${id}/${grade}/${diff} differs from ${sameAs[diff]}`);
          checked++;
        }
      }
    }
    assert.equal(checked, 18);
  });
});
