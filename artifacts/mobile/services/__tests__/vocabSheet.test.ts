import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  buildMissingLetters, buildWordSearch, gridLetters, parseCustomWords, usableWords, MAX_SHEET_WORDS,
  type SheetWord,
} from '../vocabSheet.ts';
import { buildVocabSheetHTML } from '../exportHtml.ts';

const words: SheetWord[] = ['classroom', 'pencil case', 'ruler', 'book', 'desk', 'teacher'].map(en => ({ en, ar: 'x' }));

const read = (grid: string[][], p: { row: number; col: number; dr: number; dc: number }, len: number) =>
  Array.from({ length: len }, (_, i) => grid[p.row + p.dr * i]![p.col + p.dc * i]).join('');

describe('vocabSheet words', () => {
  it('puts a phrase in the grid without spaces or punctuation', () => {
    assert.equal(gridLetters('pencil case'), 'PENCILCASE');
    assert.equal(gridLetters("o'clock"), 'OCLOCK');
  });

  it('reads typed words, one per line or comma, dropping what a grid cannot hold', () => {
    assert.deepEqual(parseCustomWords('apple, banana\n  كتاب \nice cream،\n7\na'), ['apple', 'banana', 'ice cream']);
  });

  it('drops repeats and unplaceable words, and caps the sheet', () => {
    const many = Array.from({ length: 20 }, (_, i) => ({ en: `word${'abcdefghijklmnopqrst'[i]}`, ar: '' }));
    assert.equal(usableWords(many).length, MAX_SHEET_WORDS);
    assert.deepEqual(usableWords([{ en: 'Book', ar: '' }, { en: 'book', ar: '' }, { en: 'a'.repeat(30), ar: '' }]), [{ en: 'Book', ar: '' }]);
  });
});

describe('vocabSheet word search', () => {
  for (const diagonal of [false, true]) {
    it(`hides every word, spelled where the key says (diagonal ${diagonal})`, () => {
      for (let seed = 1; seed <= 50; seed++) {
        const s = buildWordSearch(words, { diagonal, seed });
        assert.equal(s.placements.length, words.length);
        for (const p of s.placements) assert.equal(read(s.grid, p, gridLetters(p.en).length), gridLetters(p.en));
        assert.ok(s.grid.every(r => r.length === s.grid.length && r.every(c => /^[A-Z]$/.test(c))));
      }
    });
  }

  it('never writes backwards, and goes diagonal only when asked', () => {
    for (let seed = 1; seed <= 50; seed++) {
      for (const p of buildWordSearch(words, { diagonal: false, seed }).placements) {
        assert.ok((p.dr === 0 && p.dc === 1) || (p.dr === 1 && p.dc === 0));
      }
      for (const p of buildWordSearch(words, { diagonal: true, seed }).placements) assert.equal(p.dc >= 0, true);
    }
  });

  it('is the same sheet for the same seed and another for the next', () => {
    const a = buildWordSearch(words, { diagonal: true, seed: 3 });
    assert.deepEqual(a, buildWordSearch(words, { diagonal: true, seed: 3 }));
    assert.notDeepEqual(a.grid, buildWordSearch(words, { diagonal: true, seed: 4 }).grid);
  });

  it('holds ten long phrases', () => {
    const long = 'abcdefghij'.split('').map(c => ({ en: `${c}xtraordinary one`, ar: '' }));
    assert.equal(buildWordSearch(long, { diagonal: false, seed: 1 }).placements.length, 10);
  });
});

describe('vocabSheet missing letters', () => {
  it('keeps the first letter and spaces, and blanks at least one letter', () => {
    for (let seed = 1; seed <= 50; seed++) {
      for (const item of buildMissingLetters(words, seed)) {
        assert.equal(item.masked.length, item.en.length);
        assert.equal(item.masked[0], item.en[0]);
        assert.ok(item.masked.includes('_'));
        [...item.en].forEach((ch, i) => assert.ok(item.masked[i] === ch || (item.masked[i] === '_' && /[a-z]/i.test(ch))));
      }
    }
  });
});

describe('vocabSheet printed page', () => {
  const sheet = [{ en: 'pencil case', ar: 'مقلمة' }, { en: 'book', ar: '' }, { en: 'desk', ar: '' }, { en: 'ruler', ar: '' }];

  it('puts the answer key on its own page, after the student page', () => {
    for (const kind of ['search', 'letters'] as const) {
      const html = buildVocabSheetHTML(sheet, { kind, diagonal: false, seed: 2 }, 'Words <1>', true);
      const key = html.indexOf('class="vs-key"');
      assert.ok(key > 0, kind);
      assert.match(html, /\.vs-key \{[^}]*break-before: page/);
      assert.ok(html.includes('Words &lt;1&gt;'));
      assert.ok(html.indexOf('pencil case') >= 0);
    }
  });

  it('does not print a missing word whole on the student page when it has a meaning', () => {
    const all = sheet.map(w => ({ ...w, ar: 'معنى' }));
    const html = buildVocabSheetHTML(all, { kind: 'letters', diagonal: false, seed: 2 }, 'T', true);
    const student = html.slice(0, html.indexOf('class="vs-key"'));
    for (const w of all) assert.ok(!student.includes(`>${w.en}<`), w.en);
  });
});
