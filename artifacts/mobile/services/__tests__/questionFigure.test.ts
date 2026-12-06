import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { questionFigureOf, figureMode } from '../questionFigure.ts';
import { applyWorksheetQuestionEdit, applyWorksheetAnswerEdit, applyWorksheetOptionEdit } from '../worksheetEdits.ts';
import { applyQuestionEdit, applyOptionEdit } from '../quizEdits.ts';
import type { QuizOutput, WorksheetOutput } from '../ai/AIService.ts';

const LINE = { kind: 'number-line', from: 0, to: 20, step: 1, start: 5, jumps: [{ from: 5, by: 3 }] };

describe('questionFigureOf', () => {
  it('re-gates what is stored', () => {
    assert.equal(questionFigureOf(LINE)?.kind, 'number-line');
    assert.equal(questionFigureOf({ ...LINE, to: 400 }), null);
    assert.equal(questionFigureOf(undefined), null);
    // a question's triangle must hide a corner
    assert.equal(questionFigureOf({ kind: 'fact-triangle', top: 9, left: 4, right: 5, op: 'add' }), null);
  });
});

describe('figureMode', () => {
  it('is the question view unless this is the key or an answer was revealed', () => {
    assert.equal(figureMode({}), 'question');
    assert.equal(figureMode({ isKey: true }), 'answer');
    assert.equal(figureMode({ revealed: true }), 'answer');
  });
});

const ws = (): WorksheetOutput => ({
  title: 't', instructions: '',
  sections: [{ title: 's', type: 'short_answer', questions: [{ text: 'q', points: 1, options: ['7', '8'], visual: LINE }] }],
  answerKey: [{ num: 1, answer: '8' }],
} as unknown as WorksheetOutput);

describe('editing drops the figure', () => {
  it('worksheet: reworded text, a changed answer or a changed option drops it; a points edit keeps it', () => {
    const v = (w: WorksheetOutput) => w.sections[0]!.questions[0]!.visual;
    assert.equal(v(applyWorksheetQuestionEdit(ws(), 0, 0, { text: 'new' })), undefined);
    assert.equal(v(applyWorksheetAnswerEdit(ws(), 0, 0, '9')), undefined);
    assert.equal(v(applyWorksheetOptionEdit(ws(), 0, 0, 1, '9')), undefined);
    assert.ok(v(applyWorksheetQuestionEdit(ws(), 0, 0, { points: 3 })));
  });
  it('quiz: reworded text or an edited option drops it; points keep it', () => {
    const quiz = { questions: [{ id: 'a', type: 'multiple_choice', text: 'q', options: ['7', '8'], correctAnswer: '8', points: 1, explanation: '', visual: LINE }], totalPoints: 1, duration: 5 } as unknown as QuizOutput;
    assert.equal(applyQuestionEdit(quiz, 0, { text: 'new' }).questions[0]!.visual, undefined);
    assert.ok(applyQuestionEdit(quiz, 0, { points: 2 }).questions[0]!.visual);
    assert.equal(applyOptionEdit(quiz.questions[0]!, 1, '9').visual, undefined);
  });
});
