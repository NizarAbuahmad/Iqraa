import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { drawGolden } from './earlyGolden.ts';

const here = dirname(fileURLToPath(import.meta.url));
const GOLDEN: Record<string, string> = JSON.parse(readFileSync(join(here, 'fixtures', 'earlyGolden.json'), 'utf8'));

describe('the twelve templates the Grade 1–2 figures hook into', () => {
  it('a default draw is byte for byte what it was before the hooks (golden recorded from the unmodified early.ts)', () => {
    const now = drawGolden();
    assert.deepEqual(Object.keys(now), Object.keys(GOLDEN));
    for (const k of Object.keys(GOLDEN)) assert.equal(now[k], GOLDEN[k], `${k}: a default draw changed, or the random stream moved`);
  });
});
