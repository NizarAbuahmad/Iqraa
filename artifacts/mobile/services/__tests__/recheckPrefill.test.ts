import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveRecheckPrefill } from '../recheckPrefill.ts';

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

describe('new-evaluation screen reads the prefill', () => {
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
