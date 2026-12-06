/**
 * A worksheet or quiz question carries the drawing a bank item was made with, and an edit drops it.
 *
 * Grade 7 «العلاقات بين الزوايا» draws figure questions (`lib/math-practice/src/anglesFigure.ts`), but
 * only for a caller that asks (`MathItemOptions.figures`): most consumers rebuild a question from its
 * text, options and answer and would print «في الشكل المجاور» with nothing to look at. The worksheet and
 * quiz question slots are the two that ask. These tests drive the REAL generators, not stubs.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { arcSpan, figureAnswerAgrees, parseLinear, resolveFigure, type AnglesFigure, type Figure } from '@workspace/figure';

import { MockAIService } from '../ai/generators.ts';
import type { AIRequest, QuizOutput, WorksheetOutput } from '../ai/AIService.ts';
import { applyWorksheetAnswerEdit, applyWorksheetOptionEdit, applyWorksheetQuestionEdit } from '../worksheetEdits.ts';
import { applyOptionEdit, applyQuestionEdit } from '../quizEdits.ts';
import { buildExerciseSet, exerciseUnits } from '../mathExercises.ts';
import { takeConcreteMath, takeConcreteMathBatch } from '../ai/mathPractice.ts';

// A fresh service with its simulated latency removed (the generators' own tests do the same).
const service = new MockAIService();
(service as unknown as { delay: () => Promise<void> }).delay = async () => {};

const ANGLES = { topic: 'العلاقات بين الزوايا', subject: 'الرياضيات', grade: 'الصف السابع' };

// `figures: true` is what the worksheet and quiz screens set (they draw and store `visual`); every other
// caller of the generators leaves it off.
const generateAnglesWorksheet = (n: number, questionTypes?: string[], figures: boolean = true): Promise<WorksheetOutput> =>
  service.generateWorksheet({ ...ANGLES, language: 'arabic', difficulty: 'medium', numQuestions: n, ...(figures ? { figures: true } : {}), ...(questionTypes ? { questionTypes } : {}) } as AIRequest);

const generateAnglesQuiz = (n: number, questionTypes: string[] = ['multiple_choice', 'true_false', 'short_answer'], figures: boolean = true): Promise<QuizOutput> =>
  service.generateQuiz({
    ...ANGLES, language: 'arabic', totalMarks: 20, duration: 20, difficulty: 'medium', numQuestions: n, questionTypes, ...(figures ? { figures: true } : {}),
  } as AIRequest);

/**
 * The key a figure holds, recomputed from the drawing alone: the unknown arc's span, or the x both
 * expressions solve to. (`figureAnswerAgrees` is deliberately loose, so a true/false claim needs this.)
 */
function figureKey(fig: AnglesFigure): string {
  const degs = fig.rays.map(r => r.deg);
  const unknown = fig.arcs.find(a => a.unknown !== undefined);
  if (unknown) return `${arcSpan(degs, unknown)}°`;
  const a = fig.arcs.find(x => x.expr !== undefined)!;
  const lin = parseLinear(a.expr!)!;
  return String((arcSpan(degs, a) - lin.b) / lin.a);
}

const FIG = resolveFigure({
  kind: 'angles', vertex: 'O',
  rays: [{ deg: 0, label: 'A' }, { deg: 50, label: 'B' }, { deg: 180, label: 'C' }],
  arcs: [{ from: 0, to: 1, given: 50 }, { from: 1, to: 2, unknown: 'x' }],
})!;

describe('a generated worksheet on «العلاقات بين الزوايا»', () => {
  it('carries figures, each gated and agreeing with the key', async () => {
    const figured: { q: any; key: string }[] = [];
    let questions = 0;
    for (let i = 0; i < 5; i++) {
      const ws = await generateAnglesWorksheet(12);
      let n = 1;
      for (const sec of ws.sections) for (const q of sec.questions) {
        const key = ws.answerKey.find(k => k.num === n)?.answer ?? '';
        if (q.visual) figured.push({ q, key });
        n++; questions++;
      }
      assert.equal(ws.shortfall, undefined, 'a figure question must not cost the paper its length');
    }
    assert.equal(questions, 60);
    assert.ok(figured.length >= 10, `figured questions: ${figured.length}`);
    for (const { q, key } of figured) {
      assert.deepEqual(resolveFigure(q.visual), q.visual);
      assert.equal(figureAnswerAgrees(q.visual as Figure, key), true, `${q.text} → ${key}`);
      // A true/false item's key is «صح»/«خطأ» against the proposed answer in its stem; the rest carry the figure's own key.
      const proposed = q.text.match(/الإجابة المقترحة: (\S+)/)?.[1];
      if (proposed) assert.equal(key === 'صح', proposed === figureKey(q.visual as AnglesFigure), q.text);
      else assert.equal(key, figureKey(q.visual as AnglesFigure), q.text);
      assert.equal(q.fromBank, true);
      assert.ok(!('check' in q) && !('verified' in q), 'a code-computed question is never verified');
    }
  });

  it('keeps figure questions that share a stem: the figure is what tells them apart', async () => {
    // Five stems cover every figure kind, so a paper longer than that has to repeat a stem to hold more
    // than a handful of figures. Dedupe by the stem's words alone would refuse every one after the first.
    let figuredMost = 0;
    for (let i = 0; i < 8; i++) {
      const ws = await generateAnglesWorksheet(30, ['multiple_choice']);
      const figs = ws.sections.flatMap(s => s.questions).filter(q => q.visual);
      const stems = new Set(figs.map(q => q.text));
      figuredMost = Math.max(figuredMost, figs.length);
      // Two questions with the same words and the same drawing are the same question.
      const whole = figs.map(q => `${q.text}|${JSON.stringify(q.visual)}`);
      assert.equal(new Set(whole).size, whole.length, 'a figure question was printed twice');
      assert.ok(stems.size <= figs.length);
    }
    assert.ok(figuredMost > 6, `at most ${figuredMost} figures on a 30-question paper: same-stem figures are being refused`);
  });
});

describe('a generated quiz on «العلاقات بين الزوايا»', () => {
  it('carries figures through the quiz factories', async () => {
    let figured = 0;
    for (let i = 0; i < 5; i++) {
      const quiz = await generateAnglesQuiz(10);
      assert.equal(quiz.questions.length, 10);
      assert.equal(quiz.shortfall, undefined);
      for (const q of quiz.questions) {
        if (!q.visual) continue;
        figured++;
        assert.deepEqual(resolveFigure(q.visual), q.visual);
        assert.equal(q.fromBank, true);
        if (q.type === 'true_false') {
          // The proposed answer is in the stem; the key says whether the figure agrees with it.
          const proposed = q.text.match(/الإجابة المقترحة: (\S+)/)?.[1];
          assert.ok(proposed, q.text);
          assert.equal(q.correctAnswer === 'صح', proposed === figureKey(q.visual as AnglesFigure), `${q.text} → ${q.correctAnswer}`);
        } else {
          assert.equal(q.correctAnswer, figureKey(q.visual as AnglesFigure), q.text);
          assert.equal(figureAnswerAgrees(q.visual as Figure, q.correctAnswer), true, `${q.text} → ${q.correctAnswer}`);
        }
      }
    }
    assert.ok(figured >= 8, `figured quiz questions: ${figured}`);
  });

  it('keeps same-stem figure questions on one paper', async () => {
    let most = 0;
    for (let i = 0; i < 8; i++) {
      const quiz = await generateAnglesQuiz(40, ['multiple_choice']);
      const figs = quiz.questions.filter(q => q.visual);
      most = Math.max(most, figs.length);
      const whole = figs.map(q => `${q.text}|${JSON.stringify(q.visual)}`);
      assert.equal(new Set(whole).size, whole.length, 'a figure question was printed twice');
    }
    assert.ok(most > 6, `at most ${most} figures on a 40-question quiz: same-stem figures are being refused`);
  });
});

describe('figures are opt-in: every other consumer stays figure-less', () => {
  const noFigure = (text: string) => assert.doesNotMatch(text, /الشكل المجاور|in the figure/i, text);

  it('the Math Corner exercise set (buildExerciseSet) for the lesson never carries one', () => {
    const lesson = exerciseUnits(7).flatMap(u => u.lessons).find(l => l.titleAr === ANGLES.topic);
    assert.ok(lesson, 'Grade 7 «العلاقات بين الزوايا» must be in the Math Corner');
    for (let i = 0; i < 40; i++) {
      for (const lang of ['ar', 'en'] as const) {
        for (const ex of buildExerciseSet(lesson, lang)) {
          assert.ok(!('visual' in ex), ex.text);
          noFigure(ex.text);
        }
      }
    }
  });

  it('the wrapper’s takeConcreteMath and takeConcreteMathBatch give none without being asked', () => {
    const lesson = exerciseUnits(7).flatMap(u => u.lessons).find(l => l.titleAr === ANGLES.topic)!;
    for (let i = 0; i < 200; i++) {
      for (const type of ['multiple_choice', 'short_answer', 'true_false', 'fill_blank'] as const) {
        const q = takeConcreteMath(type, lesson.titleAr, lesson, (['easy', 'medium', 'hard'] as const)[i % 3]!, 'ar', 1, new Set());
        assert.ok(q && !('visual' in q), q?.text);
        noFigure(q!.text);
      }
    }
    for (let i = 0; i < 40; i++) {
      for (const q of takeConcreteMathBatch(4, lesson.titleAr, lesson, 'ar')) {
        assert.ok(!('visual' in q), q.text);
        noFigure(q.text);
      }
    }
  });

  it('asking the wrapper for figures reaches the lesson’s generator', () => {
    const lesson = exerciseUnits(7).flatMap(u => u.lessons).find(l => l.titleAr === ANGLES.topic)!;
    let figured = 0;
    for (let i = 0; i < 200; i++) {
      const q = takeConcreteMath('multiple_choice', lesson.titleAr, lesson, 'medium', 'ar', 1, new Set(), true, { figures: true });
      if (q?.visual) figured++;
    }
    assert.ok(figured > 40, `only ${figured}/200 carried a figure when asked`);
  });

  it('generateWorksheet without `figures` in the request carries no figure', async () => {
    for (let i = 0; i < 12; i++) {
      const ws = await generateAnglesWorksheet(20, ['multiple_choice', 'true_false', 'short_answer'], false);
      for (const q of ws.sections.flatMap(s => s.questions)) {
        assert.ok(!('visual' in q), q.text);
        noFigure(q.text);
      }
    }
  });

  it('generateQuiz without `figures` in the request carries no figure', async () => {
    for (let i = 0; i < 12; i++) {
      const quiz = await generateAnglesQuiz(20, ['multiple_choice', 'true_false', 'short_answer'], false);
      assert.equal(quiz.questions.length, 20);
      for (const q of quiz.questions) {
        assert.ok(!('visual' in q), q.text);
        noFigure(q.text);
      }
    }
  });

  it('a generated homework (same question factory as the worksheet) carries no figure either', async () => {
    for (let i = 0; i < 10; i++) {
      const hw = await service.generateHomework({ ...ANGLES, language: 'arabic', difficulty: 'medium', numQuestions: 12 } as AIRequest);
      for (const q of hw.sections.flatMap(s => s.questions)) {
        assert.ok(!('visual' in q), q.text);
        noFigure(q.text);
      }
    }
  });
});

describe('an edit drops the drawing', () => {
  const ws = () => ({
    title: 't', instructions: '',
    sections: [{ title: 's', questions: [{ text: 'في الشكل المجاور، ما قياس BOC؟', options: ['130°', '50°', '40°'], points: 1, visual: FIG }] }],
    answerKey: [{ num: 1, answer: '130°' }],
  }) as any;
  const visualOf = (w: any) => w.sections[0].questions[0].visual;

  it('worksheet: new text, a changed option and a changed answer each remove it', () => {
    assert.equal(visualOf(applyWorksheetQuestionEdit(ws(), 0, 0, { text: 'سؤال آخر' })), undefined);
    assert.equal(visualOf(applyWorksheetOptionEdit(ws(), 0, 0, 1, '60°')), undefined);
    assert.equal(visualOf(applyWorksheetAnswerEdit(ws(), 0, 0, '40°')), undefined);
  });
  it('worksheet: a points-only edit keeps it', () => {
    assert.deepEqual(visualOf(applyWorksheetQuestionEdit(ws(), 0, 0, { points: 3 })), FIG);
  });

  const quiz = () => ({
    title: 't', duration: 10, totalPoints: 1,
    questions: [{ id: 'q1', type: 'multiple_choice', text: 'في الشكل المجاور، ما قياس BOC؟', options: ['130°', '50°', '40°'], correctAnswer: '130°', points: 1, explanation: 'e', visual: FIG }],
  }) as any;
  const quizVisual = (q: any) => q.questions[0].visual;

  it('quiz: text, option and answer edits remove it', () => {
    assert.equal(quizVisual(applyQuestionEdit(quiz(), 0, { text: 'سؤال آخر' })), undefined);
    assert.equal(quizVisual(applyQuestionEdit(quiz(), 0, { correctAnswer: '50°' })), undefined);
    assert.equal(quizVisual(applyQuestionEdit(quiz(), 0, { options: ['1°', '2°', '3°'] })), undefined);
    assert.equal(applyOptionEdit(quiz().questions[0], 1, '60°').visual, undefined);
    assert.equal(applyOptionEdit(quiz().questions[0], 0, '131°').visual, undefined);
  });
  it('quiz: a points-only edit keeps it', () => {
    assert.deepEqual(quizVisual(applyQuestionEdit(quiz(), 0, { points: 3 })), FIG);
  });
});
