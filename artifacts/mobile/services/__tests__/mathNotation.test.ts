/**
 * Maths is written as the NCCD books print it: x and y, sin/cos/tan and 0-9,
 * in Arabic as in English. These screens and strings once turned them into
 * «س», «ص», «جا» and Arabic-Indic digits.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const read = (p: string): string => readFileSync(join(root, p), 'utf8');

/** «س»/«ص» standing as a variable: not part of an Arabic word, next to maths. */
const ARABIC_VARIABLE = /(?<!\p{Script=Arabic})[0-9٠-٩]*[سص](?!\p{Script=Arabic})\s*[+−\-=²³]|[+−=]\s*[0-9٠-٩]*[سص](?!\p{Script=Arabic})|\([سص]\)|'[سص]'/u;

describe('maths notation follows the book', () => {
  for (const file of [
    'components/math/MathCalculator.tsx',
    'components/math/MathGrapher.tsx',
    'components/math/MathSketchpad.tsx',
    'components/math/PlaneGrid.tsx',
    'components/ui/FigureView.tsx',
  ]) {
    it(`${file} draws Latin variables, function names and digits`, () => {
      const src = read(file);
      assert.doesNotMatch(src, ARABIC_VARIABLE);
      assert.doesNotMatch(src, /'(جا|جتا|ظا)(⁻¹)?'/);
      if (!file.endsWith('FigureView.tsx')) assert.doesNotMatch(src, /toArabicDigits/);
    });
  }

  it('printed graph axes are named x and y', () => {
    assert.doesNotMatch(read('services/formatPrintHtml.ts'), /isAr \? '[سص]'/);
  });

  it('the built-in maths slides solve in x', () => {
    assert.doesNotMatch(read('services/ai/generators.ts'), ARABIC_VARIABLE);
  });

  it('the graph hints and placeholders ask for y = …', () => {
    const lines = read('services/locales/ar.ts')
      .split('\n')
      .filter(l => /^\s*(boardGraph|mathGraph|academyWhiteboard|whatsNewBoardGraph)/.test(l));
    assert.ok(lines.length > 4);
    for (const l of lines) assert.doesNotMatch(l, /ص =|س =|[سص](?:²|\^)/);
  });
});
