/**
 * The vector lab's resultant, read from source because the runner cannot load
 * React Native.
 *
 * It was one line, «٥ @ ٥٣٫١°», and the browser drew the angle first with its
 * degree sign beside the 5: two Arabic-Indic numbers in one `Text` are ordered
 * right-to-left by the bidi algorithm whatever the styles say (see `forceLtr`).
 * Each number now has its own labelled `Text`, with the unit in the label.
 *
 * Run: node --import ./scripts/registerTestAlias.mjs --experimental-strip-types --test services/__tests__/labVectorResultant.test.ts
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ar } from '../locales/ar.ts';
import { en } from '../locales/en.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const src = readFileSync(join(root, 'components', 'lab', 'LabVectorAddition.tsx'), 'utf8');

describe('vector lab resultant', () => {
  it('never puts two numbers in one Text', () => {
    const texts = src.match(/<Text\b[\s\S]*?<\/Text>/g) ?? [];
    assert.ok(texts.length > 0, 'found no <Text> to check');
    for (const text of texts) {
      assert.ok((text.match(/formatLabNumber\(/g) ?? []).length < 2, `two numbers share a Text:\n${text}`);
    }
  });

  it('labels the magnitude and the angle separately', () => {
    assert.match(src, /label=\{t\('labVecMagnitude'\)\}\s+value=\{formatLabNumber\(resultant\.magnitude, lang\)\}/);
    assert.match(src, /label=\{t\('labVecAngle'\)\}\s+value=\{formatLabNumber\(resultant\.angleDeg, lang, 1\)\}/);
  });

  it('carries the degree unit in the angle label, since the value has none', () => {
    assert.match(ar.labVecAngle, /°/);
    assert.match(en.labVecAngle, /°/);
  });
});
