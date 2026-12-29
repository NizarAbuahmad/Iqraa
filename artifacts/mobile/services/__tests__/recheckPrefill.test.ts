import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  lessonTickState, prefillNeedsAllBooks, resolveRecheckPrefill, selectedObjectiveTexts, takePrefillTicks, titleAfterBookChange,
} from '../recheckPrefill.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const newScreen = readFileSync(join(root, 'app/evaluations/new.tsx'), 'utf8');

const books = [
  { bookId: 'b1', titleAr: 'كتاب', objectiveCount: 2, evaluable: true },
  { bookId: 'b2', titleAr: 'كتاب ثان', objectiveCount: 1, evaluable: false },
];
const objectivesOf = (id: string) => (id === 'b1'
  ? [{ id: 'o1', description: 'Add fractions', descriptionAr: 'جمع الكسور' }, { id: 'o2', description: 'x', descriptionAr: '' }]
  : id === 'b2' ? [{ id: 'o9', description: 'y', descriptionAr: 'ص' }] : []);

describe('resolveRecheckPrefill', () => {
  it('a book on the list and an objective in it: that book, that one objective, the smallest count, standard', () => {
    const p = resolveRecheckPrefill(books, 'b1', 'o1', objectivesOf);
    assert.deepEqual(p, { bookId: 'b1', objectiveId: 'o1', countIdx: 0, difficulty: 'standard', titleAr: 'جمع الكسور' });
  });
  it('an objective with no Arabic text falls back to its English text for the title', () => {
    assert.equal(resolveRecheckPrefill(books, 'b1', 'o2', objectivesOf)!.titleAr, 'x');
  });
  it('a long objective gives a title that is cut, not the whole sentence', () => {
    const long = 'ا'.repeat(300);
    const p = resolveRecheckPrefill(books, 'b1', 'o1', () => [{ id: 'o1', description: 'd', descriptionAr: long }]);
    assert.ok(p && p.titleAr.length <= 100);
  });
  it('anything that does not resolve is ignored: null, so the screen behaves as it does today', () => {
    assert.equal(resolveRecheckPrefill(books, undefined, 'o1', objectivesOf), null);
    assert.equal(resolveRecheckPrefill(books, 'b1', undefined, objectivesOf), null);
    assert.equal(resolveRecheckPrefill(books, 'nope', 'o1', objectivesOf), null);
    assert.equal(resolveRecheckPrefill(books, 'b1', 'o9', objectivesOf), null); // another book's objective
    assert.equal(resolveRecheckPrefill(books, 'b2', 'o9', objectivesOf), null); // a book that cannot be examined
    assert.equal(resolveRecheckPrefill([], 'b1', 'o1', objectivesOf), null);
  });
  it('an array param (a repeated query key) is not taken as an id', () => {
    assert.equal(resolveRecheckPrefill(books, ['b1', 'b2'], 'o1', objectivesOf), null);
    assert.equal(resolveRecheckPrefill(books, 'b1', ['o1'], objectivesOf), null);
  });
});

describe('title cut', () => {
  const run = (text: string) => resolveRecheckPrefill(books, 'b1', 'o1', () => [{ id: 'o1', description: 'd', descriptionAr: text }])!.titleAr;
  it('is cut at the last space before the limit, never mid-word', () => {
    const words = Array.from({ length: 40 }, (_, i) => `كلمة${i}`).join(' ');
    const cut = run(words);
    assert.ok(cut.length <= 100 && cut.length > 50);
    assert.ok(words.startsWith(cut));
    assert.equal(words[cut.length], ' ');
  });
  it('a text with no space is cut hard at the limit', () => {
    assert.equal(run('ا'.repeat(300)).length, 100);
  });
  it('a text within the limit is kept whole', () => {
    assert.equal(run('جمع الكسور'), 'جمع الكسور');
  });
});

describe('lessonTickState', () => {
  it('none, some, all', () => {
    assert.equal(lessonTickState(['a', 'b'], new Set()), 'none');
    assert.equal(lessonTickState(['a', 'b'], new Set(['a'])), 'some');
    assert.equal(lessonTickState(['a', 'b'], new Set(['a', 'b', 'z'])), 'all');
    assert.equal(lessonTickState(['a'], new Set(['a'])), 'all');
    assert.equal(lessonTickState([], new Set(['a'])), 'none');
  });
});

describe('takePrefillTicks', () => {
  const prefill = resolveRecheckPrefill(books, 'b1', 'o1', objectivesOf)!;
  it('ticks only the prefilled objective, and only for the prefilled book', () => {
    assert.deepEqual(takePrefillTicks(prefill, 'b1').ticks, ['o1']);
    assert.deepEqual(takePrefillTicks(prefill, 'b2').ticks, []);
    assert.deepEqual(takePrefillTicks(prefill, null).ticks, []);
    assert.deepEqual(takePrefillTicks(null, 'b1').ticks, []);
  });
  it('is consumed: what is left to keep is always null, so a later book change ticks nothing', () => {
    assert.equal(takePrefillTicks(prefill, 'b1').next, null);
    assert.equal(takePrefillTicks(prefill, 'b2').next, null);
    assert.deepEqual(takePrefillTicks(takePrefillTicks(prefill, 'b1').next, 'b1').ticks, []);
  });
});

describe('titleAfterBookChange', () => {
  const prefill = resolveRecheckPrefill(books, 'b1', 'o1', objectivesOf)!;
  it('clears the title only when it is still the prefilled one and the book changed', () => {
    assert.equal(titleAfterBookChange('جمع الكسور', prefill, 'b2'), '');
    assert.equal(titleAfterBookChange('جمع الكسور', prefill, 'b1'), 'جمع الكسور');
    assert.equal(titleAfterBookChange('عنواني', prefill, 'b2'), 'عنواني');
    assert.equal(titleAfterBookChange('جمع الكسور', null, 'b2'), 'جمع الكسور');
  });
});

describe('prefillNeedsAllBooks', () => {
  const list = [{ bookId: 'a' }, { bookId: 'b' }, { bookId: 'c' }];
  it('true only when the teacher\'s scope narrows the list and the book is outside it', () => {
    assert.equal(prefillNeedsAllBooks(list, 'c', id => id !== 'c'), true);
    assert.equal(prefillNeedsAllBooks(list, 'a', id => id !== 'c'), false);
    assert.equal(prefillNeedsAllBooks(list, 'a', () => true), false);  // not narrowed
    assert.equal(prefillNeedsAllBooks(list, 'a', () => false), false); // nothing in scope: the list is not narrowed
  });
});

describe('selectedObjectiveTexts', () => {
  const objs = [
    { id: 'a', description: 'A', descriptionAr: 'ا' },
    { id: 'b', description: 'B', descriptionAr: '' },
    { id: 'c', description: 'C', descriptionAr: 'ج' },
  ];
  it('names up to two selected objectives and counts the rest', () => {
    assert.deepEqual(selectedObjectiveTexts(objs, new Set(['b']), 'ar'), { texts: ['B'], more: 0 });
    assert.deepEqual(selectedObjectiveTexts(objs, new Set(['a', 'b', 'c']), 'ar'), { texts: ['ا', 'B'], more: 1 });
    assert.deepEqual(selectedObjectiveTexts(objs, new Set(['a']), 'en'), { texts: ['A'], more: 0 });
    assert.deepEqual(selectedObjectiveTexts(objs, new Set(), 'ar'), { texts: [], more: 0 });
  });
});

describe('new-evaluation screen reads the prefill', () => {
  it('the lesson row shows a mixed state and the book list is widened once, in the prefill branch only', () => {
    assert.match(newScreen, /lessonTickState\(/);
    assert.match(newScreen, /aria-checked=\{mixed \? 'mixed' : checked\}/);
    assert.ok(!/useEffect\(\(\) => \{\s*if \(bookId && narrowed/.test(newScreen));
    assert.match(newScreen, /prefillNeedsAllBooks\(/);
    assert.match(newScreen, /takePrefillTicks\(/);
  });
  it('takes bookId and objectiveId next to classId and applies the result once the books load', () => {
    assert.match(newScreen, /useLocalSearchParams<\{ classId\?: string; bookId\?: string; objectiveId\?: string \}>\(\)/);
    assert.match(newScreen, /resolveRecheckPrefill\(/);
  });
  it('the objective tick is set after the book effect clears it, and only once', () => {
    // The bookId effect resets selectedObjectives; the prefill must pass through a ref the effect honours.
    assert.match(newScreen, /pendingPrefill/);
    assert.match(newScreen, /pendingPrefill\.current = null/);
  });
  it('still sends classId as before', () => {
    assert.match(newScreen, /if \(classId\) await setEvaluationClass\(evaluation\.id, classId\)/);
  });
});
