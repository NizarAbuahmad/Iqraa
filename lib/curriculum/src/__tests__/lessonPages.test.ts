/**
 * `data/lesson-pages.json` is a derived copy of `knowledge-base/book-page-links.json`
 * (this package cannot import across its rootDir). It must not drift: a stale
 * copy would pin retrieval to pages the verifier has since corrected.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildLessonPages, lessonPageRange } from '../lessonPages.ts';
import { LESSONS } from '../catalog.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const read = (...p: string[]) => JSON.parse(readFileSync(path.join(here, ...p), 'utf8'));
const links = read('..', '..', '..', '..', 'knowledge-base', 'book-page-links.json');

describe('lessonPages', () => {
  it('the committed copy equals what book-page-links.json builds (run build-lesson-pages)', () => {
    // Parsed, not byte-compared: a Windows checkout may convert line endings.
    assert.deepEqual(read('..', 'data', 'lesson-pages.json'), buildLessonPages(links));
  });

  it('reads a lesson range, and null for an unknown id', () => {
    assert.deepEqual(lessonPageRange('kbl-arabic-s1-nccd-u1_l1'), { sourceId: 'arabic-s1-student-book', startPage: 8, endPage: 10 });
    assert.equal(lessonPageRange('kbl-nope'), null);
  });

  it('every range is a real catalog lesson with a valid span', () => {
    const ids = new Set(LESSONS.map(l => l.id));
    for (const id of Object.keys(read('..', 'data', 'lesson-pages.json'))) {
      const r = lessonPageRange(id)!;
      assert.ok(ids.has(id), `${id} is not in the catalog`);
      assert.ok(r.startPage >= 1 && r.endPage >= r.startPage, `${id}: bad span`);
    }
  });

  it('skips a link with no usable range', () => {
    const out = buildLessonPages({
      lessons: {
        b: { sourceId: 's', startPage: 3, endPage: 2 },
        a: { sourceId: 's', startPage: 1, endPage: 2 },
        c: { sourceId: '', startPage: 1, endPage: 2 },
      },
    });
    assert.deepEqual(out, { a: ['s', 1, 2] });
  });
});
