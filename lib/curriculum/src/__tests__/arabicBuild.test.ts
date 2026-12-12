// lib/curriculum/src/__tests__/arabicBuild.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bare, orderFor, buildActivities, FATHA, DAMMA, type LetterRow, type TanweenRow, type Row } from '../arabic/index.ts';

const mk = (key: string, glyph: string, words: LetterRow['words'], syllables = true): LetterRow => ({
  kind: 'letter', key, lessonId: `kbl-g1-arabic-s1-nccd-${key}`, glyph, name: glyph,
  forms: { isolated: glyph, initial: `${glyph}ـ`, medial: `ـ${glyph}ـ`, final: `ـ${glyph}` }, words, syllables,
});
const ROWS: Row[] = [
  mk('u1_l6', 'ب', [{ text: 'بَيْتٌ', pos: 'initial' }, { text: 'كَبِيرٌ', pos: 'medial' }, { text: 'عِنَبٌ', pos: 'final' }]),
  mk('u1_l7', 'م', [{ text: 'مَاءٌ', pos: 'initial' }, { text: 'سَمَكٌ', pos: 'medial' }, { text: 'قَلَمٌ', pos: 'final' }]),
  mk('u2_l3', 'ل', [{ text: 'لَيْمُونٌ', pos: 'initial' }, { text: 'قَلَمٌ', pos: 'medial' }, { text: 'جَمَلٌ', pos: 'final' }]),
];

test('bare strips harakat and tatweel and folds alif forms', () => {
  assert.equal(bare('أَسَدٌ'), 'اسد');
  assert.equal(bare('ـبـ'), 'ب');
});

test('orderFor is a deterministic permutation', () => {
  for (const n of [2, 3, 4]) {
    const a = orderFor('x-1', n);
    assert.deepEqual(a, orderFor('x-1', n));
    assert.deepEqual([...a].sort(), Array.from({ length: n }, (_, i) => i));
  }
});

test('a letter row builds six activities with the key among the choices exactly once', () => {
  const acts = buildActivities(ROWS[2]!, ROWS);
  assert.equal(acts.length, 6);
  assert.equal(new Set(acts.map(a => a.id)).size, 6);
  for (const a of acts) {
    assert.equal(new Set(a.choices).size, a.choices.length, `${a.id} repeats a choice`);
    assert.ok(a.choices.length >= 2 && a.choices.length <= 3, a.id);
    assert.ok(a.answer >= 0 && a.answer < a.choices.length, a.id);
  }
  const find = acts.find(a => a.kind === 'letter-find')!;
  assert.equal(find.choices[find.answer], 'ل');
  const syl = acts.filter(a => a.kind === 'syllable');
  assert.equal(syl.length, 2);
  assert.equal(syl[0]!.choices[syl[0]!.answer], `ل${FATHA}`);
  assert.equal(syl[1]!.choices[syl[1]!.answer], `ل${DAMMA}`);
});

test('letter-find never offers a letter that is not yet taught', () => {
  const acts = buildActivities(ROWS[0]!, ROWS).filter(a => a.kind === 'letter-find');
  for (const a of acts) for (const c of a.choices) assert.ok(c.includes('ب'), `${a.id}: ${c}`);
});

test('a tanween row builds six forms-of-one-stem questions', () => {
  const row: TanweenRow = { kind: 'tanween', key: 'u2_l6', lessonId: 'kbl-g1-arabic-s1-nccd-u2_l6', name: 'تنوين الضم', mark: 'damma',
    stems: ['كِتَاب', 'قَلَم', 'وَلَد', 'بَاب', 'بَيْت', 'نَهْر'] };
  const acts = buildActivities(row, [row]);
  assert.equal(acts.length, 6);
  for (const a of acts) {
    assert.equal(a.kind, 'syllable');
    assert.equal(a.choices.length, 3);
    assert.ok(a.choices[a.answer]!.endsWith('ٌ'));
  }
});
