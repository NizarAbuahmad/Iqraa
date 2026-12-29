import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildPlanModel, recheckAction, RETEACH_PERCENT } from '../remedialPlan.ts';
import { getObjectivesForLesson } from '../curriculumData.ts';
import { parseRemedialParam } from '../remedialFacts.ts';
import { resolveLessonPrepContext } from '../lessonPrep.ts';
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
    assert.match(m.cards[0]!.gapLine, /^طالبان من 5 طلبة/);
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
    const objective = getObjectivesForLesson('kbl-math-s1-nccd-u1_l1')[0]!;
    const withLesson = buildPlanModel({ plan: plan([row(objective.id, 30, { lessonId: objective.lessonId })]), recommendations: [], distractors: undefined, ...base });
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
    assert.match(m.leftOutLine, /ورقتان/);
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

  it('plain fallback worksheet carries the objective\'s own lessonId (a repeated title must not open another lesson)', () => {
    const objective = getObjectivesForLesson('kbl-math-s1-nccd-u1_l1')[0]!;
    const m = buildPlanModel({ plan: plan([row(objective.id, 30, { lessonId: objective.lessonId })]), recommendations: [], distractors: undefined, ...base });
    assert.equal(m.cards[0]!.worksheet!.params.lessonId, objective.lessonId);
  });

  it('the pattern line never claims "most picked": a 3-of-10 tally says "most common wrong answer"', () => {
    const tally = q('1', { sat: 10, correct: 2, topDistractor: { id: 'b', text: 'الخيار ب', count: 3, isKey: false } });
    const ar = buildPlanModel({ plan: plan([row('oA', 30)]), recommendations: [], distractors: dist([tally]), ...base });
    const line = ar.cards[0]!.reteach[1]!;
    assert.ok(!line.includes('اختار معظمهم'));
    assert.match(line, /^أكثر إجابة خاطئة اختيارًا: «الخيار ب» في: /);
    const en = buildPlanModel({ plan: plan([row('oA', 30)]), recommendations: [], distractors: dist([tally]), lang: 'en', examTitle: 'x' });
    assert.match(en.cards[0]!.reteach[1]!, /^Most common wrong answer: “الخيار ب” in: /);
    const noChoice = buildPlanModel({ plan: plan([row('oA', 30)]), recommendations: [], distractors: dist([q('2', { candidate: false })]), ...base });
    assert.match(noChoice.cards[0]!.reteach[1]!, /^أخطأ معظمهم في: /);
  });

  it('the remedial worksheet gets every fact (up to 4); only the displayed lines are capped at two', () => {
    const objective = getObjectivesForLesson('kbl-math-s1-nccd-u1_l1')[0]!;
    const qs = ['1', '2', '3', '4'].map(n => q(n, { objectiveId: objective.id }));
    const m = buildPlanModel({
      plan: plan([row(objective.id, 30, { lessonId: objective.lessonId })]), recommendations: [],
      distractors: dist(qs, true, objective.id), ...base,
    });
    assert.equal(m.cards[0]!.reteach.length, 3); // advice + 2 lines
    assert.equal(parseRemedialParam(m.cards[0]!.worksheet!.params.remedial).length, 4);
  });

  it('gap line count grammar, Arabic: 1, 2, 3-10, 11+', () => {
    const gap = (below: number, total: number) => buildPlanModel({
      plan: plan([row('oA', 30, { studentsBelowGap: below, studentCount: total })]), recommendations: [], distractors: undefined, ...base,
    }).cards[0]!.gapLine;
    assert.equal(gap(1, 1), 'طالب واحد من طالب واحد دون الخط');
    assert.equal(gap(1, 2), 'طالب واحد من طالبين دون الخط');
    assert.equal(gap(2, 5), 'طالبان من 5 طلبة دون الخط');
    assert.equal(gap(3, 10), '3 طلبة من 10 طلبة دون الخط');
    assert.equal(gap(11, 12), '11 طالبًا من 12 طالبًا دون الخط');
  });

  it('gap line English: singular vs plural', () => {
    const gap = (below: number, total: number) => buildPlanModel({
      plan: plan([row('oA', 30, { studentsBelowGap: below, studentCount: total })]), recommendations: [], distractors: undefined, lang: 'en', examTitle: 'x',
    }).cards[0]!.gapLine;
    assert.equal(gap(1, 1), '1 of 1 student below the line');
    assert.equal(gap(2, 5), '2 of 5 students below the line');
  });

  it('left-out line count grammar, Arabic and English', () => {
    const left = (n: number, lang: 'ar' | 'en') => buildPlanModel({ plan: plan([row('oA', 42)], { leftOut: n }), recommendations: [], distractors: undefined, lang, examTitle: 'x' }).leftOutLine;
    assert.match(left(1, 'ar'), /^ورقة واحدة لم/);
    assert.match(left(2, 'ar'), /^ورقتان لم/);
    assert.match(left(3, 'ar'), /^3 أوراق لم/);
    assert.match(left(11, 'ar'), /^11 ورقة لم/);
    assert.match(left(1, 'en'), /^1 paper still being marked was not counted/);
    assert.match(left(2, 'en'), /^2 papers still being marked were not counted/);
  });

  it('English card shows the lesson title in English', () => {
    const objective = getObjectivesForLesson('kbl-math-s1-nccd-u1_l1')[0]!;
    const r = row(objective.id, 30, { lessonId: objective.lessonId, lessonTitleAr: 'عنوان عربي' });
    const en = buildPlanModel({ plan: plan([r]), recommendations: [], distractors: undefined, lang: 'en', examTitle: 'x' });
    assert.equal(en.cards[0]!.lessonTitle, resolveLessonPrepContext(objective.lessonId, 'en')!.topic);
    const ar = buildPlanModel({ plan: plan([r]), recommendations: [], distractors: undefined, ...base });
    assert.equal(ar.cards[0]!.lessonTitle, 'عنوان عربي');
    const noLesson = buildPlanModel({ plan: plan([row('oA', 30, { lessonTitleAr: 'درس' })]), recommendations: [], distractors: undefined, lang: 'en', examTitle: 'x' });
    assert.equal(noLesson.cards[0]!.lessonTitle, 'درس');
  });

  it('with no fully marked paper the empty line does not claim the class is above the line', () => {
    for (const lang of ['ar', 'en'] as const) {
      const none = buildPlanModel({ plan: plan([], { paperCount: 0 }), recommendations: [], distractors: undefined, lang, examTitle: 'x' });
      const some = buildPlanModel({ plan: plan([]), recommendations: [], distractors: undefined, lang, examTitle: 'x' });
      assert.equal(none.empty, true);
      assert.notEqual(none.emptyLine, some.emptyLine);
      assert.ok(!/فوق الخط|above the line/.test(none.emptyLine));
    }
  });

  it('the class percent is printed as the gaps panel does (59.6 stays 59.6) and a student is floored', () => {
    const m = buildPlanModel({
      plan: plan([row('oA', 59.6, { students: [{ studentId: 's1', displayName: 'أحمد', percent: 59.9 }] })]),
      recommendations: [], distractors: undefined, ...base,
    });
    assert.match(m.cards[0]!.percentLine, /59\.6/);
    assert.equal(m.cards[0]!.names[0]!.percent, '59%');
  });

  it('canWarmup follows buildGapWarmupRequest, not just a lesson id', () => {
    const objective = getObjectivesForLesson('kbl-math-s1-nccd-u1_l1')[0]!;
    const real = buildPlanModel({ plan: plan([row(objective.id, 30, { lessonId: objective.lessonId })]), recommendations: [], distractors: undefined, ...base });
    assert.equal(real.cards[0]!.canWarmup, true);
    const fake = buildPlanModel({ plan: plan([row('oA', 30, { lessonId: 'kbl-x' })]), recommendations: [], distractors: undefined, ...base });
    assert.equal(fake.cards[0]!.canWarmup, false);
  });

  it('pattern parts rebuild exactly the printed reteach lines', () => {
    const m = buildPlanModel({ plan: plan([row('oA', 30)]), recommendations: [], distractors: dist([q('1'), q('2', { candidate: false })]), ...base });
    const c = m.cards[0]!;
    assert.equal(c.patterns.length, 2);
    assert.deepEqual(c.patterns.map(p => `${p.lead}${p.choice ?? ''}${p.mid}${p.stem}`), c.reteach.slice(1));
    assert.equal(c.patterns[0]!.choice, 'الخيار ب');
    assert.equal(c.patterns[1]!.choice, null);
  });
});

describe('recheckAction', () => {
  const objectivesOf = (id: string) => (id === 'b1' ? [{ id: 'oA' }, { id: 'oB' }] : []);
  const exam = { bookId: 'b1', classGroupId: 'c1' as string | null };

  it('a card with an objective of the exam\'s own book opens the new-exam screen with class, book and objective', () => {
    assert.deepEqual(recheckAction({ objectiveId: 'oA' }, exam, objectivesOf), {
      pathname: '/evaluations/new', params: { classId: 'c1', bookId: 'b1', objectiveId: 'oA' },
    });
  });
  it('an exam with no class leaves classId out, never empty', () => {
    const a = recheckAction({ objectiveId: 'oA' }, { bookId: 'b1', classGroupId: null }, objectivesOf);
    assert.deepEqual(a!.params, { bookId: 'b1', objectiveId: 'oA' });
    assert.ok(!('classId' in a!.params));
    assert.ok(!('classId' in recheckAction({ objectiveId: 'oA' }, { bookId: 'b1' }, objectivesOf)!.params));
  });
  it('a prior: readiness objective gets no button', () => {
    assert.equal(recheckAction({ objectiveId: 'prior:fractions' }, exam, () => [{ id: 'prior:fractions' }]), null);
  });
  it('an objective that is not in the exam\'s book, or a book that is unknown or missing, gets no button', () => {
    assert.equal(recheckAction({ objectiveId: 'oZ' }, exam, objectivesOf), null);
    assert.equal(recheckAction({ objectiveId: 'oA' }, { bookId: 'nope', classGroupId: 'c1' }, objectivesOf), null);
    assert.equal(recheckAction({ objectiveId: 'oA' }, { bookId: '', classGroupId: 'c1' }, objectivesOf), null);
  });
  it('the printed re-check line is unchanged', () => {
    const m = buildPlanModel({ plan: plan([row('oA', 42)]), recommendations: [], distractors: undefined, ...base });
    assert.equal(m.cards[0]!.recheck, 'تحقق بعد التدريس: ثلاثة أسئلة قصيرة للمجموعة نفسها.');
  });
});
