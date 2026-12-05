/**
 * The staff list of lessons with nothing in the library (`libraryCoverage.ts`):
 * counted by lesson id, the way a teacher's «من المكتبة لهذا الدرس» finds them.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

import { gradeCoverage, libraryCoverage } from '../libraryCoverage.ts';

const L1 = { id: 'l1', titleAr: 'أ' };
const L2 = { id: 'l2', titleAr: 'ب' };
const L3 = { id: 'l3', titleAr: 'ج' };
const LESSONS = [L1, L2, L3];

describe('libraryCoverage', () => {
  it('counts rows per lesson id and lists the empty lessons in book order', () => {
    const cov = libraryCoverage(
      LESSONS,
      [
        { lessonId: 'l2', subjectId: 'math' },
        { lessonId: 'l2', subjectId: 'math' },
      ],
      'math',
    );
    assert.deepEqual(cov.rows.map(r => [r.lesson.id, r.count]), [['l1', 0], ['l2', 2], ['l3', 0]]);
    assert.deepEqual(cov.empty.map(l => l.id), ['l1', 'l3']);
    assert.equal(cov.subjectWide, 0);
  });

  it('counts a whole-subject row apart, and only for its own subject', () => {
    const cov = libraryCoverage(
      LESSONS,
      [
        { lessonId: null, subjectId: 'math' },
        { subjectId: 'math' },
        { lessonId: null, subjectId: 'chemistry' },
      ],
      'math',
    );
    assert.equal(cov.subjectWide, 2);
    // A whole-subject row is shown under no material, so it covers no lesson.
    assert.equal(cov.empty.length, 3);
  });

  it('ignores rows filed under another subject’s lesson or a lesson the KB no longer has', () => {
    const cov = libraryCoverage(LESSONS, [{ lessonId: 'chem-l1', subjectId: 'chemistry' }, { lessonId: 'gone' }], 'math');
    assert.equal(cov.empty.length, 3);
    assert.equal(cov.subjectWide, 0);
  });

  it('is empty for a subject with no lessons', () => {
    assert.deepEqual(libraryCoverage([], [{ lessonId: 'l1' }], 'math'), { rows: [], empty: [], subjectWide: 0 });
  });
});

describe('gradeCoverage', () => {
  const SUBJECTS = [
    { subjectId: 'math', lessons: [L1, L2, L3] },
    { subjectId: 'chem', lessons: [{ id: 'c1' }, { id: 'c2' }] },
    { subjectId: 'none', lessons: [] },
  ];

  it('counts empty lessons per subject, worst first, and drops a subject with no lessons', () => {
    const rows = gradeCoverage(SUBJECTS, [{ lessonId: 'l1', subjectId: 'math' }]);
    assert.deepEqual(rows, [
      { subjectId: 'math', total: 3, empty: 2 },
      { subjectId: 'chem', total: 2, empty: 2 },
    ]);
  });

  it('keeps the given order on a tie and puts a fully covered subject last', () => {
    const rows = gradeCoverage(SUBJECTS, [
      { lessonId: 'c1', subjectId: 'chem' },
      { lessonId: 'c2', subjectId: 'chem' },
    ]);
    assert.deepEqual(rows.map(r => [r.subjectId, r.empty]), [['math', 3], ['chem', 0]]);
  });
});

describe('the library upload screen shows the list', () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
  const src = readFileSync(path.join(root, 'app/admin/library.tsx'), 'utf8');

  it('counts from the same catalog a teacher sees, sheets included', () => {
    assert.match(src, /libraryCoverage\(/);
    assert.match(src, /buildResourceCatalog\(/);
    // The sheets are a lazy chunk: read through premadeOrEmpty, once ready.
    assert.match(src, /premadeOrEmpty\(premadeReady, allPremade\)/);
  });

  it('shows the grade summary from the same catalog', () => {
    assert.match(src, /gradeCoverage\(/);
  });

  it('does not call a failed load «nothing filed»', () => {
    // listLibrary turns a failure into [], which would list every lesson as empty.
    assert.match(src, /listLibraryChecked\(/);
    assert.doesNotMatch(src, /\blistLibrary\(/);
  });
});
