import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildPlanModel, RETEACH_PERCENT } from '../remedialPlan.ts';
import { getObjectivesForLesson } from '../curriculumData.ts';
import type { ClassDistractors, QuestionTally, Recommendation, RemedialPlanResponse } from '../evaluations.ts';

const row = (id: string, pct: number, over: Record<string, unknown> = {}) => ({
  objectiveId: id, title: `T ${id}`, titleAr: `هدف ${id}`, lessonId: null as string | null, lessonTitleAr: '',
  classPercent: pct, studentsBelowGap: 2, studentCount: 5,
  students: [{ studentId: 's1', displayName: 'أحمد', percent: 10 }, { studentId: 's2', displayName: 'ليلى', percent: 40 }],
  ...over,
});
const plan = (objectives: ReturnType<typeof row>[], over: Partial<RemedialPlanResponse> = {}): RemedialPlanResponse =>
  ({ evaluationId: 'e1', paperCount: 5, leftOut: 0, objectives, ...over });
const rec = (id: string, kind: Recommendation['kind']): Recommendation => ({
  id: `r-${id}`, kind, objectiveId: id, generatedBy: 'rule',
  payload: { objectiveTitle: `T ${id}`, objectiveTitleAr: `هدف ${id}`, percent: 20, marksLost: 4, questionCount: 2 },
} as Recommendation);
const q = (id: string, over: Partial<QuestionTally> = {}): QuestionTally => ({
  questionId: id, objectiveId: 'oA', type: 'multiple_choice', stem: `سؤال ${id}`, sat: 10, unanswered: 0, correct: 2, other: 0,
  options: [], topDistractor: { id: 'b', text: 'الخيار ب', count: 6, isKey: false }, candidate: true, pattern: true, ...over,
} as QuestionTally);
const dist = (qs: QuestionTally[], big = true, objectiveId = 'oA'): ClassDistractors =>
  ({ classPapers: big ? 12 : 5, classBigEnough: big, aiAvailable: false, byObjective: { [objectiveId]: qs } });
const base = { lang: 'ar' as const, examTitle: 'اختبار الوحدة' };

describe('buildPlanModel', () => {
  it('one card per weak objective, with the gap line and the names weakest first', () => {
    const m = buildPlanModel({ plan: plan([row('oA', 42)]), recommendations: [], distractors: undefined, ...base });
    assert.equal(m.empty, false);
    assert.equal(m.cards.length, 1);
    assert.equal(m.cards[0]!.title, 'هدف oA');
    assert.match(m.cards[0]!.percentLine, /42/);
    assert.match(m.cards[0]!.gapLine, /2/);
    assert.match(m.cards[0]!.gapLine, /5/);
    assert.deepEqual(m.cards[0]!.names.map(n => n.name), ['أحمد', 'ليلى']);
  });

  it('an exam with no weak objective is empty and says the class is above the line', () => {
    const m = buildPlanModel({ plan: plan([]), recommendations: [], distractors: undefined, ...base });
    assert.equal(m.empty, true);
    assert.equal(m.cards.length, 0);
    assert.ok(m.emptyLine.length > 0);
  });

  it('reteach line follows the recommendation kind, and falls back to the percent when there is none', () => {
    const withRec = buildPlanModel({ plan: plan([row('oA', 20)]), recommendations: [rec('oA', 'practice')], distractors: undefined, ...base });
    const noRecLow = buildPlanModel({ plan: plan([row('oA', RETEACH_PERCENT - 1)]), recommendations: [], distractors: undefined, ...base });
    const noRecMid = buildPlanModel({ plan: plan([row('oA', RETEACH_PERCENT + 1)]), recommendations: [], distractors: undefined, ...base });
    assert.notEqual(withRec.cards[0]!.reteach[0], noRecLow.cards[0]!.reteach[0]); // practice != reteach-from-scratch
    assert.equal(noRecLow.cards[0]!.reteach[0], buildPlanModel({ plan: plan([row('oA', 5)]), recommendations: [rec('oA', 'review')], distractors: undefined, ...base }).cards[0]!.reteach[0]);
    assert.equal(noRecMid.cards[0]!.reteach[0], withRec.cards[0]!.reteach[0]);
  });

  it('adds up to two wrong-answer lines only when the class is big enough (8 papers)', () => {
    const qs = [q('1'), q('2'), q('3')];
    const big = buildPlanModel({ plan: plan([row('oA', 30)]), recommendations: [], distractors: dist(qs, true), ...base });
    const small = buildPlanModel({ plan: plan([row('oA', 30)]), recommendations: [], distractors: dist(qs, false), ...base });
    const patternLines = (m: typeof big) => m.cards[0]!.reteach.slice(1);
    assert.equal(patternLines(big).length, 2);
    assert.match(patternLines(big)[0]!, /الخيار ب/);
    assert.equal(patternLines(small).length, 0);
  });

  it('worksheet: none without a lesson; warm-up only with one', () => {
    const noLesson = buildPlanModel({ plan: plan([row('oA', 30)]), recommendations: [], distractors: undefined, ...base });
    assert.equal(noLesson.cards[0]!.worksheet, null);
    assert.equal(noLesson.cards[0]!.canWarmup, false);
    const withLesson = buildPlanModel({ plan: plan([row('oA', 30, { lessonId: 'kbl-x' })]), recommendations: [], distractors: undefined, ...base });
    assert.equal(withLesson.cards[0]!.canWarmup, true);
  });

  it('worksheet: a real lesson with wrong-answer facts opens the remedial worksheet; without facts, the plain one', () => {
    const objective = getObjectivesForLesson('kbl-math-s1-nccd-u1_l1')[0]!;
    assert.ok(objective, 'the demo math lesson should have objectives');
    const r = row(objective.id, 30, { lessonId: objective.lessonId });
    const withFacts = buildPlanModel({
      plan: plan([r]), recommendations: [], distractors: dist([q('1', { objectiveId: objective.id })], true, objective.id), ...base,
    });
    const ws = withFacts.cards[0]!.worksheet;
    assert.ok(ws);
    assert.equal(ws.pathname, '/ai-tools/worksheet');
    assert.ok('remedial' in ws.params);
    assert.equal(ws.params.lessonId, objective.lessonId);
    const plain = buildPlanModel({ plan: plan([r]), recommendations: [], distractors: undefined, ...base });
    assert.ok(plain.cards[0]!.worksheet);
    assert.ok(!('remedial' in plain.cards[0]!.worksheet!.params));
  });

  it('English names and lines', () => {
    const m = buildPlanModel({ plan: plan([row('oA', 42)]), recommendations: [], distractors: undefined, lang: 'en', examTitle: 'Unit test' });
    assert.equal(m.cards[0]!.title, 'T oA');
    assert.match(m.cards[0]!.recheck, /three/i);
  });

  it('says how many unfinished papers were left out', () => {
    const m = buildPlanModel({ plan: plan([row('oA', 42)], { leftOut: 2 }), recommendations: [], distractors: undefined, ...base });
    assert.match(m.leftOutLine, /2/);
    assert.equal(buildPlanModel({ plan: plan([row('oA', 42)]), recommendations: [], distractors: undefined, ...base }).leftOutLine, '');
  });

  it('RETEACH_PERCENT mirrors the API rule', () => {
    const api = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'api-server', 'src', 'modules', 'assessment', 'recommend.ts'), 'utf8');
    assert.match(api, new RegExp(`const RETEACH_PERCENT = ${RETEACH_PERCENT};`));
  });

  it('no banned wording', () => {
    const m = buildPlanModel({ plan: plan([row('oA', 42, { lessonId: 'kbl-x' })]), recommendations: [], distractors: dist([q('1')]), ...base });
    const all = JSON.stringify(m);
    for (const bad of ['طلاب', 'تم التحقق', 'منزلي']) assert.ok(!all.includes(bad), bad);
    assert.ok(!/اقرأ(?!ً)/.test(all.replace(/اقرَأ/g, '')));
  });
});
