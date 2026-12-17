/**
 * «أكاديمية إقرأ»: the lessons are complete in both languages, every «جرّبها الآن»
 * goes somewhere real, and progress picks the right next lesson.
 * Design: docs/superpowers/specs/2026-12-03-iqrra-academy-design.md.
 *
 * Run:
 *   node --import ./scripts/registerTestAlias.mjs --experimental-strip-types --test \
 *     services/__tests__/academy.test.ts
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  ACADEMY_LESSONS,
  ACADEMY_TRACKS,
  academyCardOffKey,
  academyCrossing,
  academyDoneKey,
  academyLesson,
  academyLessonsIn,
  academyNavMode,
  academyProgress,
  academyShouldMark,
  academyTryHref,
  academyVideoUrl,
  nextAcademyLesson,
  RECORDED_LESSON_IDS,
} from '../academy.ts';
import { getT, type Lang } from '../i18n.ts';
import { AFTER_CLASS, BEFORE_CLASS, DURING_CLASS } from '../toolCatalog.ts';
import { HELP_VIDEOS } from '../helpVideos.ts';
import { CONCEPTS } from '../../constants/icons.ts';
import { isNonTeacherRoute } from '../routeGating.ts';
import { lessonPickerParams, toolParamsFor } from '../lessonPrep.ts';
import { getPickerGrades, getPickerSubjects, LESSONS } from '../curriculumData.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const LANGS: Lang[] = ['ar', 'en'];
const VISIBLE_TOOLS = [...BEFORE_CLASS, ...DURING_CLASS, ...AFTER_CLASS];

/** Every i18n key a lesson or track prints. */
function keysOf(lesson: (typeof ACADEMY_LESSONS)[number]): string[] {
  return [lesson.titleKey, lesson.summaryKey, ...lesson.stepKeys, ...lesson.tipKeys];
}

/** `/academy` → `app/academy/index.tsx` or `app/academy.tsx`; a dynamic segment is not a target. */
function screenExists(route: string): boolean {
  const path = route.split('?')[0].replace(/^\//, '');
  return ['.tsx', '/index.tsx'].some(ext => existsSync(join(root, 'app', path + ext)))
    || ['(tabs)/' + path + '.tsx'].some(p => existsSync(join(root, 'app', p)));
}

describe('academy content', () => {
  it('has unique lesson ids, and every track holds at least one lesson', () => {
    assert.equal(new Set(ACADEMY_LESSONS.map(l => l.id)).size, ACADEMY_LESSONS.length);
    assert.equal(new Set(ACADEMY_TRACKS.map(t => t.id)).size, ACADEMY_TRACKS.length);
    const trackIds = new Set(ACADEMY_TRACKS.map(t => t.id));
    for (const l of ACADEMY_LESSONS) assert.ok(trackIds.has(l.track), `${l.id}: unknown track ${l.track}`);
    for (const t of ACADEMY_TRACKS) assert.ok(academyLessonsIn(t.id).length > 0, `${t.id} is empty`);
  });

  it('keeps lessons grouped by track, in track order, so «next» reads as the course order', () => {
    const order = ACADEMY_TRACKS.map(t => t.id);
    const seen = ACADEMY_LESSONS.map(l => order.indexOf(l.track));
    assert.deepEqual(seen, [...seen].sort((a, b) => a - b));
  });

  it('gives every lesson 3–5 steps, 1–3 tips and a reading time', () => {
    for (const l of ACADEMY_LESSONS) {
      assert.ok(l.stepKeys.length >= 3 && l.stepKeys.length <= 5, `${l.id}: ${l.stepKeys.length} steps`);
      assert.ok(l.tipKeys.length >= 1 && l.tipKeys.length <= 3, `${l.id}: ${l.tipKeys.length} tips`);
      assert.ok(Number.isInteger(l.minutes) && l.minutes >= 1 && l.minutes <= 5, `${l.id}: minutes`);
    }
  });

  it('prints every string in both languages, never a bare key, and no key twice', () => {
    const all = [
      ...ACADEMY_TRACKS.map(t => t.titleKey),
      ...ACADEMY_LESSONS.flatMap(keysOf),
    ];
    assert.equal(new Set(all).size, all.length, 'a key is shared between two places');
    for (const lang of LANGS) {
      const t = getT(lang);
      for (const key of all) {
        const text = t(key as never);
        assert.ok(text && text !== key, `${key} (${lang}) is missing`);
      }
    }
  });

  // The Arabic brand spelling is checked for every i18n string by i18nTerminology.test.ts and by
  // ci.yml's "Brand is «إقرأ»" step (which greps source, so the old spelling may not appear here).
  it('draws no tick, warning or tip with an emoji, and spells the Latin name Iqrra', () => {
    const ar = getT('ar');
    const en = getT('en');
    for (const l of ACADEMY_LESSONS) {
      for (const key of keysOf(l)) {
        const a = ar(key as never);
        const e = en(key as never);
        assert.doesNotMatch(a + e, /[✓✕✗⚠💡✅❌]/u, `${key} draws an emoji`);
        assert.doesNotMatch(e, /\bIqraa?\b/, `${key}: the Latin name is Iqrra`);
      }
    }
  });

  it('wears a concept or its own icon — and a tool’s lesson wears that tool’s concept', () => {
    for (const l of ACADEMY_LESSONS) {
      assert.ok(!!l.concept !== !!l.icon, `${l.id}: exactly one of concept / icon`);
      if (l.concept) assert.ok(l.concept in CONCEPTS, `${l.id}: ${l.concept}`);
      if (l.toolId) {
        const tool = VISIBLE_TOOLS.find(t => t.id === l.toolId);
        // The check lesson opens a worksheet to practise on; it is about checking, not the worksheet.
        if (l.icon) continue;
        assert.equal(CONCEPTS[l.concept!].color, tool?.color, `${l.id}: wears ${l.concept}, opens ${l.toolId}`);
      }
    }
  });

  it('sends «جرّبها الآن» to a tool teachers can see, or to a real screen — never both, never neither', () => {
    for (const l of ACADEMY_LESSONS) {
      assert.ok(!!l.toolId !== !!l.route, `${l.id}: exactly one of toolId / route`);
      if (l.toolId) {
        const tool = VISIBLE_TOOLS.find(t => t.id === l.toolId);
        assert.ok(tool, `${l.id}: ${l.toolId} is not a visible catalog tool`);
        assert.ok(tool!.route, `${l.id}: ${l.toolId} has no in-app route`);
      }
      if (l.route) assert.ok(screenExists(l.route), `${l.id}: no screen at ${l.route}`);
    }
  });

  it('names only videos that exist on the shelf', () => {
    const ids = new Set(HELP_VIDEOS.map(v => v.id));
    for (const l of ACADEMY_LESSONS) if (l.videoId) assert.ok(ids.has(l.videoId), `${l.id}: ${l.videoId}`);
  });

  it('links a recorded lesson to its public page, and only real lessons are listed', () => {
    for (const id of RECORDED_LESSON_IDS) assert.ok(academyLesson(id), `${id} is not a lesson`);
    for (const l of ACADEMY_LESSONS) {
      assert.equal(academyVideoUrl(l), RECORDED_LESSON_IDS.has(l.id) ? `https://www.iqrra.com/academy/${l.id}` : null);
    }
    assert.equal(academyVideoUrl({ id: 'no-such-lesson' }), null);
  });

  it('finds a lesson by id, and nothing for an unknown one', () => {
    const first = ACADEMY_LESSONS[0];
    assert.equal(academyLesson(first.id), first);
    assert.equal(academyLesson('no-such-lesson'), null);
  });
});

describe('academy progress', () => {
  const ids = ACADEMY_LESSONS.map(l => l.id);

  it('starts at the first lesson', () => {
    const p = academyProgress(new Set());
    assert.deepEqual([p.done, p.total], [0, ACADEMY_LESSONS.length]);
    assert.equal(p.next?.id, ids[0]);
    assert.equal(p.complete, false);
  });

  it('picks the first unfinished lesson in course order, even when later ones are done', () => {
    const p = academyProgress(new Set([ids[0], ids[2]]));
    assert.equal(p.done, 2);
    assert.equal(p.next?.id, ids[1]);
  });

  it('is complete with no next lesson when all are done', () => {
    const p = academyProgress(new Set(ids));
    assert.equal(p.next, null);
    assert.equal(p.complete, true);
    assert.equal(p.done, p.total);
  });

  it('ignores ids that are not lessons (a lesson removed after a device remembered it)', () => {
    const p = academyProgress(new Set(['retired-lesson', ids[0]]));
    assert.equal(p.done, 1);
  });

  it('reads an unreadable store as finished, so nothing nags', () => {
    const p = academyProgress('all');
    assert.equal(p.complete, true);
    assert.equal(p.next, null);
  });

  it('offers the lesson after this one, wrapping to the first one still undone', () => {
    assert.equal(nextAcademyLesson(ids[0], new Set([ids[0]]))?.id, ids[1]);
    const allButFirst = new Set(ids.slice(1));
    assert.equal(nextAcademyLesson(ids[ids.length - 1], allButFirst)?.id, ids[0]);
    assert.equal(nextAcademyLesson(ids[ids.length - 1], new Set(ids)), null);
  });

  it('keeps progress per account', () => {
    assert.notEqual(academyDoneKey('a'), academyDoneKey('b'));
    assert.match(academyDoneKey('u1'), /^@iqra_academy_done_v1:u1$/);
    assert.match(academyCardOffKey('u1'), /^@iqra_academy_card_off_v1:u1$/);
  });
});

describe('the Academy celebration — the crossing into "all done"', () => {
  const ids = ACADEMY_LESSONS.map(l => l.id);
  const last = ids[ids.length - 1];
  const allBut = (id: string) => new Set(ids.filter(x => x !== id));

  it('fires when the one lesson left is ticked — whichever lesson that is', () => {
    assert.equal(academyCrossing(allBut(last), last), true);
    assert.equal(academyCrossing(allBut(ids[0]), ids[0]), true);
  });

  it('does not fire for a lesson that is not the last one left', () => {
    assert.equal(academyCrossing(new Set(), ids[0]), false);
    const twoLeft = new Set(ids.slice(2));
    assert.equal(academyCrossing(twoLeft, ids[0]), false);
  });

  it('does not fire again for a lesson already done, or on a finished course', () => {
    assert.equal(academyCrossing(new Set(ids), last), false);
    assert.equal(academyCrossing(allBut(last), ids[0]), false);
  });

  it('does not fire before the store was read, or on a store that could not be read', () => {
    assert.equal(academyCrossing(null, last), false);
    assert.equal(academyCrossing('all', last), false);
  });

  it('writes a tick unless the store is unreadable or the lesson is already done', () => {
    assert.equal(academyShouldMark(null, ids[0]), true);
    assert.equal(academyShouldMark(new Set(), ids[0]), true);
    assert.equal(academyShouldMark(new Set([ids[0]]), ids[0]), false);
    assert.equal(academyShouldMark('all', ids[0]), false);
  });
});

describe('«جرّبها الآن»', () => {
  it('opens a tool on the current lesson’s own grade, subject and lesson id', () => {
    const lesson = ACADEMY_LESSONS.find(l => l.toolId === 'quiz');
    assert.ok(lesson, 'a lesson opens the quiz');
    const lessonId = LESSONS[0].id;
    const href = academyTryHref(lesson!, { topic: 'x', lessonId, gradeId: null, subjectId: null }, 'ar');
    assert.equal(href.pathname, '/ai-tools/quiz');
    assert.deepEqual(
      { gradeIdx: href.params.gradeIdx, subjectIdx: href.params.subjectIdx },
      lessonPickerParams(lessonId, 'ar'),
    );
    assert.equal(href.params.lessonId, lessonId);
  });

  it('opens a plain screen with no lesson params', () => {
    const lesson = ACADEMY_LESSONS.find(l => l.route);
    assert.ok(lesson);
    const href = academyTryHref(lesson!, { topic: 'x', lessonId: LESSONS[0].id, gradeId: null, subjectId: null }, 'ar');
    assert.equal(href.pathname, lesson!.route);
    assert.deepEqual(href.params, {});
  });

  it('keeps a tool’s own route params (homework is the worksheet with a flag)', () => {
    for (const l of ACADEMY_LESSONS.filter(x => x.toolId)) {
      const tool = VISIBLE_TOOLS.find(t => t.id === l.toolId)!;
      const href = academyTryHref(l, null, 'ar');
      for (const [k, v] of Object.entries(tool.routeParams ?? {})) assert.equal(href.params[k], v, `${l.id}: ${k}`);
    }
  });

  it('goes home by popping back to the tabs under it, and pushes everything else', () => {
    // A push of /(tabs) mounts a second Today over the first.
    assert.equal(academyNavMode('/(tabs)'), 'dismissTo');
    for (const l of ACADEMY_LESSONS) {
      const { pathname } = academyTryHref(l, null, 'ar');
      if (pathname !== '/(tabs)') assert.equal(academyNavMode(pathname), 'push', l.id);
    }
  });
});

describe('toolParamsFor', () => {
  it('carries the picker indices and the lesson id when the lesson is known', () => {
    const l = LESSONS[0];
    const p = toolParamsFor({ topic: 'T', lessonId: l.id, gradeId: null, subjectId: null }, 'ar');
    assert.equal(p.topic, 'T');
    assert.equal(p.lessonId, l.id);
    assert.ok(p.gradeIdx !== undefined && p.subjectIdx !== undefined);
  });

  it('falls back to the grade and subject ids, without a lesson id', () => {
    const grade = getPickerGrades()[0];
    const subject = getPickerSubjects()[0];
    const p = toolParamsFor({ topic: 'T', lessonId: null, gradeId: grade.id, subjectId: subject.id }, 'ar');
    assert.deepEqual([p.gradeIdx, p.subjectIdx], ['0', '0']);
    assert.equal(p.lessonId, undefined);
  });

  it('sends nothing for no lesson, so the screen keeps its own pickers', () => {
    assert.deepEqual(toolParamsFor(null, 'ar'), {});
  });
});

describe('academy surfaces', () => {
  it('is teacher-only: the root layout bounces a student or parent off /academy', () => {
    assert.equal(isNonTeacherRoute('/academy'), false);
    assert.equal(isNonTeacherRoute('/academy/today-lesson'), false);
  });

  it('is linked from Profile for teachers, and from Today', () => {
    const profile = readFileSync(join(root, 'app', '(tabs)', 'profile.tsx'), 'utf8');
    assert.match(profile, /router\.push\('\/academy'/);
    const today = readFileSync(join(root, 'components', 'today', 'PhoneToday.tsx'), 'utf8');
    assert.match(today, /<AcademyNextCard\b/);
  });
});
