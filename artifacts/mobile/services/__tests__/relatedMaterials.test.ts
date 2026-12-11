/**
 * The «what next» panel under a finished material (`relatedMaterials.ts`):
 * the library's resources for the same lesson, and the related-tool chips.
 * Both must follow the lesson's id — a title is not a lesson.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

import {
  LESSON_LIBRARY_LIMIT,
  RELATED_EVENTS,
  lessonLibraryPicks,
  libraryLessonParams,
  libraryOpenedProps,
  libraryShownProps,
  relatedToolNav,
  relatedToolOpenedProps,
} from '../relatedMaterials.ts';
import { buildGeneratorNav } from '../homeAiTools.ts';
import { lessonPickerParams, resolveLessonPrepContext } from '../lessonPrep.ts';
import type { ResourceItem, ResourceKind } from '../resourceCatalog.ts';

const CHEM_LESSON_ID = 'kbl-chem-s1-nccd-u1_l1';
const OTHER = 'kbl-math-s1-nccd-u1_l1';

let n = 0;
const row = (kind: ResourceKind, lessonId: string | null = CHEM_LESSON_ID): ResourceItem => {
  n += 1;
  return {
    key: `uploaded:${n}`,
    source: 'uploaded',
    nativeId: String(n),
    kind,
    titleAr: `مورد ${n}`,
    titleEn: `Resource ${n}`,
    lessonId: lessonId ?? undefined,
    actions: ['open'],
  };
};

describe('lessonLibraryPicks', () => {
  it('keeps only rows filed under the lesson, by id', () => {
    const mine = row('video');
    const picks = lessonLibraryPicks([row('video', OTHER), mine, row('worksheet', null)], CHEM_LESSON_ID);
    assert.deepEqual(picks.shown.map(i => i.key), [mine.key]);
    assert.equal(picks.total, 1);
  });

  it('shows nothing without a lesson (a unit or semester paper)', () => {
    const items = [row('video'), row('worksheet')];
    assert.deepEqual(lessonLibraryPicks(items, null), { shown: [], total: 0 });
    assert.deepEqual(lessonLibraryPicks(items, undefined), { shown: [], total: 0 });
    assert.deepEqual(lessonLibraryPicks(items, ''), { shown: [], total: 0 });
  });

  it('takes one of each kind before a second of any, then fills in catalog order', () => {
    const w1 = row('worksheet');
    const w2 = row('worksheet');
    const w3 = row('worksheet');
    const w4 = row('worksheet');
    const v1 = row('video');
    const i1 = row('infographic');
    const picks = lessonLibraryPicks([w1, w2, w3, w4, v1, i1], CHEM_LESSON_ID);
    assert.deepEqual(picks.shown.map(i => i.key), [w1.key, v1.key, i1.key, w2.key]);
    assert.equal(picks.shown.length, LESSON_LIBRARY_LIMIT);
    assert.equal(picks.total, 6);
  });

  it('returns every row when there are fewer than the limit', () => {
    const items = [row('video'), row('worksheet')];
    assert.equal(lessonLibraryPicks(items, CHEM_LESSON_ID).shown.length, 2);
  });
});

describe('libraryLessonParams', () => {
  it('carries the grade and the lesson id', () => {
    assert.deepEqual(libraryLessonParams(CHEM_LESSON_ID, 'grade-10'), { gradeId: 'grade-10', lessonId: CHEM_LESSON_ID });
  });
});

describe('relatedToolNav', () => {
  it('opens the related tool on the lesson by id and picker positions', () => {
    const nav = relatedToolNav('quiz', 'anything typed', 'ar', CHEM_LESSON_ID);
    const ctx = resolveLessonPrepContext(CHEM_LESSON_ID, 'ar')!;
    const idx = lessonPickerParams(CHEM_LESSON_ID, 'ar')!;
    assert.equal(nav.pathname, '/ai-tools/quiz');
    assert.equal(nav.params.lessonId, CHEM_LESSON_ID);
    assert.equal(nav.params.gradeIdx, idx.gradeIdx);
    assert.equal(nav.params.subjectIdx, idx.subjectIdx);
    // The lesson's own title, not whatever label the paper carried.
    assert.equal(nav.params.topic, ctx.topic);
  });

  it('keeps the homework flag of the homework tool', () => {
    const nav = relatedToolNav('homework', 'x', 'ar', CHEM_LESSON_ID);
    assert.equal(nav.params.isHomework, buildGeneratorNav('homework', 'x', 'ar').params.isHomework);
  });

  it('falls back to the title-only navigation with no or an unknown lesson', () => {
    assert.deepEqual(relatedToolNav('worksheet', 'الاقترانات', 'ar'), buildGeneratorNav('worksheet', 'الاقترانات', 'ar'));
    assert.deepEqual(
      relatedToolNav('worksheet', 'الاقترانات', 'ar', 'no-such-lesson'),
      buildGeneratorNav('worksheet', 'الاقترانات', 'ar'),
    );
  });
});

describe('analytics props', () => {
  it('a shown event counts rows and names the kinds once each', () => {
    const picks = lessonLibraryPicks([row('video'), row('worksheet'), row('video')], CHEM_LESSON_ID);
    assert.deepEqual(libraryShownProps('worksheet', CHEM_LESSON_ID, picks), {
      fromToolId: 'worksheet',
      lessonId: CHEM_LESSON_ID,
      shown: 3,
      total: 3,
      kinds: 'video,worksheet',
    });
  });

  it('an opened event carries kind, source and position, never a title', () => {
    const item = row('infographic');
    const props = libraryOpenedProps('quiz', CHEM_LESSON_ID, item, 2);
    assert.deepEqual(props, { fromToolId: 'quiz', lessonId: CHEM_LESSON_ID, kind: 'infographic', source: 'uploaded', position: 2 });
    assert.ok(!Object.values(props).includes(item.titleAr));
  });

  it('a related-tool event says whether the chip carried a lesson', () => {
    assert.deepEqual(relatedToolOpenedProps('quiz', 'worksheet', CHEM_LESSON_ID, 'chip'), {
      fromToolId: 'quiz',
      toolId: 'worksheet',
      hasLesson: true,
      via: 'chip',
    });
    assert.equal(relatedToolOpenedProps('quiz', 'worksheet', null, 'create-all').hasLesson, false);
  });
});

describe('every place the panel is drawn passes the lesson', () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
  const read = (rel: string) => readFileSync(path.join(root, rel), 'utf8');

  it('the panel navigates through relatedToolNav and shows the library first', () => {
    const src = read('components/ui/RelatedResourcesPanel.tsx');
    assert.match(src, /relatedToolNav\(/);
    assert.doesNotMatch(src, /buildGeneratorNav\(/);
    assert.ok(src.indexOf('<LessonLibraryPicks') >= 0, 'library picks are rendered');
    assert.ok(src.indexOf('<LessonLibraryPicks') < src.indexOf('related.map('), 'library picks sit above the tool chips');
  });

  for (const screen of ['quiz', 'worksheet', 'activity', 'lesson-plan']) {
    it(`${screen} hands its lesson id to the result actions`, () => {
      const src = read(`app/ai-tools/${screen}.tsx`);
      const block = src.slice(src.indexOf('<GeneratorResultActions'), src.indexOf('/>', src.indexOf('<GeneratorResultActions')));
      assert.match(block, /lessonId=\{scope\.lesson\?\.id\}/);
    });
  }

  it('the panel and the picks send their events', () => {
    const panel = read('components/ui/RelatedResourcesPanel.tsx');
    assert.match(panel, /trackEvent\(RELATED_EVENTS\.toolOpened/);
    assert.match(panel, /<LessonLibraryPicks[^>]*fromToolId=/);
    const picks = read('components/ui/LessonLibraryPicks.tsx');
    for (const name of ['libraryShown', 'libraryOpened', 'libraryViewAll']) {
      assert.match(picks, new RegExp(`trackEvent\\(RELATED_EVENTS\\.${name}`), name);
    }
    assert.equal(RELATED_EVENTS.libraryOpened, 'lesson_library_opened');
  });

  it('the lesson-prep panel passes its lesson id', () => {
    assert.match(read('components/ui/LessonPrepPanel.tsx'), /<RelatedResourcesPanel[^>]*lessonId=\{context\.lessonId\}/);
  });

  it('the library opens on a lesson passed in its link', () => {
    const src = read('app/curriculum/resources.tsx');
    assert.match(src, /lessonId: lessonParam/);
    assert.match(src, /useState<string \| null>\(lessonParam \|\| null\)/);
  });
});
