/**
 * A class's readiness check shapes the lesson plan's prior-knowledge review:
 * what most students missed comes first and is named with the count, what
 * nearly everyone knew drops to one quick oral question, and results that do
 * not match this lesson's own concepts say nothing.
 *
 * Both paths: the request builder (what the live prompt receives) and the
 * offline review `lpPriorReview` (what the app shows with live AI off).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  isWellKnown,
  orderByReadiness,
  priorReadinessFor,
  READINESS_WELL_KNOWN_SHARE,
} from '../readinessOrder.ts';
import { lpPriorReview } from '../ai/generators.ts';
import { buildLessonPlanRequest } from '../generatorRequests.ts';
import { getUnitPriorKnowledge, resolveGeneratorGrounding } from '../kbContext.ts';
import { getLessonById } from '../knowledgeBase.ts';
import {
  blankReadinessQuestion,
  editedReadinessQuestion,
  isReadinessObjectives,
  READINESS_MAX_TEXT,
  readinessQuestionReady,
} from '../readinessQuestions.ts';

const CONCEPTS = ['الذرة ومكوناتها', 'الأعداد الكمية', 'الجدول الدوري', 'الروابط'];
const RESULTS = {
  studentCount: 22,
  concepts: [
    { text: 'الذرة ومكوناتها', missed: 1, answered: 22 },
    { text: 'الأعداد الكمية', missed: 14, answered: 22 },
    { text: 'الجدول الدوري', missed: 6, answered: 22 },
  ],
};

describe('orderByReadiness', () => {
  it('puts the most-missed first, unchecked concepts next, well-known last', () => {
    assert.deepEqual(orderByReadiness(CONCEPTS, RESULTS).map(c => c.text), [
      'الأعداد الكمية', 'الجدول الدوري', 'الروابط', 'الذرة ومكوناتها',
    ]);
  });

  it('keeps the book order with no results', () => {
    assert.deepEqual(orderByReadiness(CONCEPTS, undefined).map(c => c.text), CONCEPTS);
  });

  it('calls a concept well known at the threshold, not above it', () => {
    assert.equal(isWellKnown({ missed: Math.floor(20 * READINESS_WELL_KNOWN_SHARE), answered: 20 }), true);
    assert.equal(isWellKnown({ missed: 4, answered: 20 }), false);
  });
});

describe('priorReadinessFor', () => {
  it('keeps only results for this lesson\'s concepts, and nothing before a paper is marked', () => {
    const latest = { ...RESULTS, concepts: [...RESULTS.concepts, { text: 'مفهوم من وحدة أخرى', missed: 9, answered: 22 }] };
    assert.deepEqual(priorReadinessFor(latest, CONCEPTS)?.concepts.map(c => c.text), RESULTS.concepts.map(c => c.text));
    assert.equal(priorReadinessFor({ ...RESULTS, studentCount: 0 }, CONCEPTS), undefined);
    assert.equal(priorReadinessFor(RESULTS, ['غيره']), undefined);
    assert.equal(priorReadinessFor(null, CONCEPTS), undefined);
  });
});

describe('lpPriorReview with readiness results', () => {
  const review = lpPriorReview(CONCEPTS, '', 'ar', 'نظرية بور', RESULTS)!;

  it('teaches the most-missed concept first and names the count', () => {
    const first = review.indexOf('1) «الأعداد الكمية»');
    assert.ok(first >= 0, review);
    assert.ok(review.includes('أخطأ 14 من 22 طالبًا في هذا المفهوم في اختبار الجاهزية'));
    assert.ok(review.includes('22 طالبًا'));
  });

  it('gives a well-known concept only the oral question', () => {
    assert.ok(!review.includes(') «الذرة ومكوناتها»'), 'no routine for it');
    assert.ok(review.includes('«الذرة ومكوناتها» (أتقنه معظم الصف: أخطأ 1 من 22)'));
  });

  it('is unchanged without results', () => {
    assert.equal(lpPriorReview(CONCEPTS, '', 'ar', 'نظرية بور', undefined), lpPriorReview(CONCEPTS, '', 'ar', 'نظرية بور'));
    assert.ok(!lpPriorReview(CONCEPTS, '', 'ar', 'نظرية بور')!.includes('اختبار الجاهزية'));
  });

  it('agrees the noun with the count', () => {
    // Everyone missed it, so the concept is in the routine with its count.
    const say = (n: number) =>
      lpPriorReview(['أ'], '', 'ar', '', { studentCount: n, concepts: [{ text: 'أ', missed: n, answered: n }] })!;
    assert.ok(say(5).includes('أخطأ 5 من 5 طلاب'));
    assert.ok(say(2).includes('أخطأ 2 من طالبَين'));
    assert.ok(say(2).includes('(طالبان)'));
    assert.ok(say(1).includes('أخطأ 1 من طالب واحد'));
    assert.ok(say(22).includes('من 22 طالبًا'));
    assert.ok(say(100).includes('من 100 طالب '));
    assert.ok(say(103).includes('من 103 طلاب'));
  });

  it('says the same in English', () => {
    const en = lpPriorReview(CONCEPTS, '', 'en', 'Bohr', RESULTS)!;
    assert.ok(en.includes('14 of 22 students missed this on the readiness check'));
    assert.ok(en.includes('most of the class knew it: 1 of 22 missed'));
  });
});

describe('buildLessonPlanRequest carries the results', () => {
  const LESSON = getLessonById('kbl-chem-s1-nccd-u1_l1')!;
  const prior = getUnitPriorKnowledge(LESSON.id);
  const form = {
    gradeName: 'الصف العاشر', subjectName: 'Chemistry', topic: LESSON.titleAr, lang: 'ar' as const,
    durationMinutes: 45, teachingStyle: 'direct' as const, objectives: '', adaptations: '', priorTopicsNotes: '',
    includePriorReview: true,
  };
  const grounding = resolveGeneratorGrounding(LESSON.titleAr, 'ar', { lessonId: LESSON.id });
  const last = prior[prior.length - 1]!;
  const readiness = { studentCount: 20, concepts: [{ text: last, missed: 15, answered: 20 }] };

  it('orders the concepts missed-first and sends the counts', () => {
    assert.ok(prior.length > 1);
    const req = buildLessonPlanRequest({ ...form, priorReadiness: readiness }, grounding);
    assert.equal(req.priorKnowledge?.[0], last);
    assert.deepEqual(req.priorReadiness, readiness);
  });

  it('sends nothing about results when the review is not ticked', () => {
    const req = buildLessonPlanRequest({ ...form, includePriorReview: false, priorReadiness: readiness }, grounding);
    assert.equal(req.priorReadiness, undefined);
    assert.equal(req.priorKnowledge, undefined);
  });

  it('keeps the book order without results', () => {
    assert.deepEqual(buildLessonPlanRequest(form, grounding).priorKnowledge, prior);
  });
});

describe('the readiness sheet\'s questions', () => {
  it('needs a stem and four different options before it can be sent', () => {
    const q = blankReadinessQuestion('prior:u:0');
    assert.equal(readinessQuestionReady(q), false);
    const filled = { ...q, stem: 'س', options: ['1', '2', '3', '4'] };
    assert.equal(readinessQuestionReady(filled), true);
    assert.equal(readinessQuestionReady({ ...filled, options: ['1', '1', '3', '4'] }), false);
  });

  it('records a model question the teacher changed as edited', () => {
    const ai = { objectiveId: 'x', stem: 'س', options: ['1', '2', '3', '4'], correctIndex: 0, source: 'ai' as const };
    assert.equal(editedReadinessQuestion(ai, { stem: 'ص' }).source, 'ai_edited');
    assert.equal(editedReadinessQuestion(blankReadinessQuestion('x'), { stem: 'ص' }).source, 'teacher');
  });
});

describe('a readiness paper in the exam editor', () => {
  it('is recognised by its prior: objectives, and the sheet keeps to the server limit', () => {
    assert.equal(isReadinessObjectives(['prior:kbu-chem-s1-nccd-u1:0']), true);
    assert.equal(isReadinessObjectives(['prior:x:0', 'o-nccd-s1-u2_l1-0']), false);
    assert.equal(isReadinessObjectives([]), false);
    const q = { objectiveId: 'x', stem: 'س', options: ['1', '2', '3', '4'], correctIndex: 0 };
    assert.equal(readinessQuestionReady({ ...q, options: ['1', '2', '3', 'x'.repeat(READINESS_MAX_TEXT + 1)] }), false);
  });
});
