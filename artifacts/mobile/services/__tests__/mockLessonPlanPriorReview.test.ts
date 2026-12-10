/**
 * `MockAIService.generateLessonPlan` — the optional prior-knowledge review
 * section.
 *
 * DEMO_MODE ships `true` by default (see CLAUDE.md), so this mock is what
 * most teachers actually see. `priorReview` must appear only when the
 * teacher asked for it — via a ticked "prior knowledge review" checkbox
 * (`includePriorReview` + `priorKnowledge`) or via free-text notes on prior
 * topics to re-explain (`priorTopicsNotes`) — and never otherwise.
 *
 * Runs with Node's built-in test runner:
 *   node --experimental-strip-types --test \
 *     artifacts/mobile/services/__tests__/mockLessonPlanPriorReview.test.ts
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { MockAIService, lpPriorReview, PRIOR_REVIEW_ROUTINE_MAX } from '../ai/generators.ts';
import type { AIRequest } from '../ai/AIService.ts';

const service = new MockAIService();

const BASE_REQ = {
  grade: 'الصف العاشر',
  subject: 'Mathematics',
  topic: 'المعادلات التربيعية',
  duration: 45,
  language: 'arabic',
} satisfies AIRequest;

describe('MockAIService.generateLessonPlan — priorReview', () => {
  it('omits priorReview when nothing was asked for', async () => {
    const plan = await service.generateLessonPlan(BASE_REQ);
    assert.equal(plan.priorReview, undefined);
  });

  it('omits priorReview when includePriorReview is set but priorKnowledge is empty', async () => {
    const plan = await service.generateLessonPlan({
      ...BASE_REQ,
      includePriorReview: true,
      priorKnowledge: [],
    });
    assert.equal(plan.priorReview, undefined);
  });

  it('includes the grounded concepts when includePriorReview + priorKnowledge are set', async () => {
    const plan = await service.generateLessonPlan({
      ...BASE_REQ,
      includePriorReview: true,
      priorKnowledge: ['حل معادلات تربيعية باستعمال التحليل', 'حل أنظمة معادلات خطية'],
    });
    assert.ok(plan.priorReview, 'expected a priorReview section');
    assert.match(plan.priorReview!, /حل معادلات تربيعية باستعمال التحليل/);
    assert.match(plan.priorReview!, /حل أنظمة معادلات خطية/);
    // Review content must not be presented as this lesson's own objectives.
    assert.ok(!plan.objectives.some(o => o.includes('حل معادلات تربيعية باستعمال التحليل')));
  });

  it('includes free-text teacher notes even without curriculum concepts', async () => {
    const plan = await service.generateLessonPlan({
      ...BASE_REQ,
      priorTopicsNotes: 'بعض الطلبة لم يستوعبوا حل المعادلات من الصف التاسع',
    });
    assert.ok(plan.priorReview, 'expected a priorReview section from notes alone');
    assert.match(plan.priorReview!, /بعض الطلبة لم يستوعبوا حل المعادلات من الصف التاسع/);
  });

  it('combines grounded concepts and teacher notes when both are present', async () => {
    const plan = await service.generateLessonPlan({
      ...BASE_REQ,
      includePriorReview: true,
      priorKnowledge: ['حل معادلات تربيعية باستعمال التحليل'],
      priorTopicsNotes: 'ركّز على المتعثرين في الصف التاسع',
    });
    assert.match(plan.priorReview!, /حل معادلات تربيعية باستعمال التحليل/);
    assert.match(plan.priorReview!, /ركّز على المتعثرين في الصف التاسع/);
  });

  it('works in English too', async () => {
    const plan = await service.generateLessonPlan({
      ...BASE_REQ,
      language: 'english',
      topic: 'Quadratic Equations',
      priorTopicsNotes: 'Some students never grasped solving equations from grade 9',
    });
    assert.ok(plan.priorReview);
    assert.match(plan.priorReview!, /Some students never grasped solving equations from grade 9/);
  });
});

// The review used to be one sentence naming the concepts. It is now taught:
// each concept gets check → re-teach → confirm, as the live prompt asks
// (`PRIOR_REVIEW_SHAPE_AR`, api-server `prompts.ts`).
describe('lpPriorReview — a routine per concept, not a list', () => {
  const steps = /تحقّق[\s\S]*إعادة شرح[\s\S]*تأكيد/;

  it('gives each concept its own numbered block with all three steps', () => {
    const text = lpPriorReview(['المفهوم الأول', 'المفهوم الثاني'], '', 'ar', 'المعادلات التربيعية')!;
    const blocks = text.split(/\n(?=\d\) )/).slice(1);
    assert.equal(blocks.length, 2);
    assert.match(blocks[0]!, /^1\) «المفهوم الأول»/);
    assert.match(blocks[1]!, /^2\) «المفهوم الثاني»/);
    for (const b of blocks) assert.match(b, steps);
  });

  it('links the review to today\'s lesson', () => {
    const text = lpPriorReview(['م'], '', 'ar', 'المعادلات التربيعية')!;
    assert.match(text, /درس اليوم: المعادلات التربيعية/);
  });

  it('teaches at most three, and names the rest for one oral question each', () => {
    const concepts = ['أ١', 'أ٢', 'أ٣', 'أ٤', 'أ٥'];
    const text = lpPriorReview(concepts, '', 'ar')!;
    assert.equal((text.match(/^\d\) /gm) ?? []).length, PRIOR_REVIEW_ROUTINE_MAX);
    assert.match(text, /سؤالًا شفهيًا سريعًا عن كل من: «أ٤»، «أ٥»/);
    for (const c of concepts) assert.ok(text.includes(c), c);
  });

  it('never invents a question or an answer offline — it says what to ask about', () => {
    const text = lpPriorReview(['حل معادلات تربيعية باستعمال التحليل'], '', 'ar')!;
    assert.ok(!/الإجابة|=/.test(text), text);
  });

  it('English follows the same three steps', () => {
    const text = lpPriorReview(['Linear equations'], '', 'en', 'Quadratics')!;
    assert.match(text, /1\) “Linear equations”/);
    assert.match(text, /Check[\s\S]*Re-teach[\s\S]*Confirm/);
    assert.match(text, /today's lesson: Quadratics/);
  });

  it('skips blank concepts rather than numbering an empty block', () => {
    assert.equal(lpPriorReview(['  ', ''], '', 'ar'), undefined);
  });
});
