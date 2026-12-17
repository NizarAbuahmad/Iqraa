/**
 * splitFigureCaption — the note a renderer draws at reading size, and the
 * citation it keeps small.
 *
 * Run (from artifacts/mobile):
 *   node --import ./scripts/registerTestAlias.mjs --experimental-strip-types --test \
 *     services/__tests__/figureCaption.test.ts
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { splitFigureCaption } from '../figureCaption.ts';

const CITATION = 'كتاب الطالب · الفصل الأول · صفحة ٢٢';

describe('splitFigureCaption', () => {
  it('splits an approved note from the citation on its last line', () => {
    assert.deepEqual(splitFigureCaption(`المحصلة من ذيل الأول إلى رأس الثاني.\n${CITATION}`), {
      note: 'المحصلة من ذيل الأول إلى رأس الثاني.',
      citation: CITATION,
    });
  });

  it('keeps a two-line note whole', () => {
    assert.deepEqual(splitFigureCaption(`سطر أول\nسطر ثانٍ\n${CITATION}`), { note: 'سطر أول\nسطر ثانٍ', citation: CITATION });
  });

  it('gives a caption with no line break no note — drawn as before', () => {
    assert.deepEqual(splitFigureCaption(CITATION), { note: null, citation: CITATION });
    assert.deepEqual(splitFigureCaption('📷 Photo by Jane on Unsplash'), { note: null, citation: '📷 Photo by Jane on Unsplash' });
  });

  it('treats a stray blank line as no note, keeping the caption intact', () => {
    assert.deepEqual(splitFigureCaption(`${CITATION}\n`), { note: null, citation: `${CITATION}\n` });
    assert.deepEqual(splitFigureCaption(`\n${CITATION}`), { note: null, citation: `\n${CITATION}` });
  });
});
