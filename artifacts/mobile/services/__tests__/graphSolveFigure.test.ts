import { test } from 'node:test';
import assert from 'node:assert/strict';
import { graphSolveFigure, withSolvePlane, toggleSolvePlane, canTogglePlane } from '../graphSolveFigure.ts';
import { applyQuestionEdit } from '../quizEdits.ts';
import type { Figure } from '@workspace/figure';
import type { QuizQuestion } from '../ai/AIService.ts';

const AR = 'حل النظام الآتي بيانيًا:\ny = 2x + 1\ny = -x + 4';
const EN = 'Solve the system graphically: y = x + 1 and y = -x + 3';

test('a graphical-solve stem with two latin equations gets a plane with both curves', () => {
  for (const text of [AR, EN, 'حل النظام بيانياً: y = x² و y = x + 2']) {
    const f = graphSolveFigure(text);
    assert.equal(f?.kind, 'function-graph', text);
    if (f?.kind === 'function-graph') {
      assert.equal(f.functions.length, 2);
      assert.equal(f.points, undefined, 'the plane must not mark the answer');
    }
  }
});

test('no plane without the ask, with one equation, or with an equation that cannot be plotted', () => {
  assert.equal(graphSolveFigure('حل النظام: y = 2x + 1 و y = -x + 4'), null);
  assert.equal(graphSolveFigure('مثّل y = 2x + 1 بيانيًا'), null);
  assert.equal(graphSolveFigure('حل النظام بيانيًا: x² + y² = 5 و x - y = 1'), null);
  assert.equal(graphSolveFigure('حل المعادلتين بيانيًا: ٢س + ١'), null);
});

test('withSolvePlane keeps an existing drawing and respects the teacher switch', () => {
  const q: { text: string; visual?: Figure; planeOff?: true } = { text: AR };
  const withPlane = withSolvePlane(q);
  assert.ok(withPlane.visual);
  assert.equal(withSolvePlane(withPlane), withPlane);
  const off = toggleSolvePlane(withPlane);
  assert.equal(off.visual, undefined);
  assert.equal(off.planeOff, true);
  assert.equal(withSolvePlane(off), off);
  const on = toggleSolvePlane(off);
  assert.ok(on.visual);
  assert.equal(on.planeOff, undefined);
  assert.ok(canTogglePlane(q));
  assert.ok(!canTogglePlane({ text: 'ما ناتج 2 + 2؟' }));
});

test('editing the stem rebuilds the plane from the new text instead of dropping or keeping a stale one', () => {
  const base: QuizQuestion = { id: 'q1', type: 'short_answer', text: AR, correctAnswer: '(1, 3)', points: 2, explanation: '' };
  const quiz = { questions: [withSolvePlane(base)], totalPoints: 2 } as never;
  const edited = applyQuestionEdit(quiz, 0, { text: 'حل النظام بيانيًا: y = x و y = 6 - x' }) as { questions: QuizQuestion[] };
  const f = edited.questions[0]!.visual;
  assert.equal(f?.kind, 'function-graph');
  const wiped = applyQuestionEdit(quiz, 0, { text: 'ما ناتج 2 + 2؟' }) as { questions: QuizQuestion[] };
  assert.equal(wiped.questions[0]!.visual, undefined);
});
