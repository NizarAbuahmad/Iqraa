/**
 * The live path's figure opt-in. `RemoteAIService` POSTs the request whole
 * (`JSON.stringify(req)`), so `figures: true` reaches the server as long as
 * nothing between the screen and the POST rebuilds the request. The one thing
 * that does copy it is `requestWithoutFormats` (a worksheet with bank-built
 * formats ticked); it must keep the flag, or a live worksheet with «صِل» ticked
 * would silently lose its figure questions. And a live reply's questions are
 * kept as the server sent them: `tagWorksheetLessons` / `tagQuizLessons` only
 * add lesson ids, so a question's `visual` survives to the screen.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { AIRequest, QuizOutput, WorksheetOutput } from '../ai/AIService.ts';
import { requestWithoutFormats } from '../ai/worksheetFormats.ts';
import { tagQuizLessons, tagWorksheetLessons } from '../wideScopeRequest.ts';

const base = { topic: 'العلاقات بين الزوايا', language: 'arabic', subject: 'الرياضيات', numQuestions: 8 } as AIRequest;
const VISUAL = { kind: 'angles', rays: [{ deg: 0, label: 'A' }, { deg: 50, label: 'B' }, { deg: 180, label: 'C' }], arcs: [{ from: 0, to: 1, given: 50 }, { from: 1, to: 2, unknown: 'x' }] };

describe('figures on the live path', () => {
  it('requestWithoutFormats keeps the flag, with formats ticked or not', () => {
    const plain = { ...base, figures: true } as AIRequest;
    assert.equal(requestWithoutFormats(plain).figures, true);
    const ticked = { ...base, figures: true, questionTypes: ['short_answer', 'match'] } as AIRequest;
    assert.equal(requestWithoutFormats(ticked).figures, true);
  });

  it('tagging a live reply leaves each question\'s drawing in place', () => {
    const req = { ...base, coverage: { lessons: [{ code: 'L1', id: 'lesson-1', title: 't' }] } } as unknown as AIRequest;
    const ws = { title: 't', instructions: '', sections: [{ questions: [{ text: 'q', points: 1, visual: VISUAL }] }], answerKey: [] } as unknown as WorksheetOutput;
    assert.deepEqual(tagWorksheetLessons(ws, req).sections[0]!.questions[0]!.visual, VISUAL);
    const quiz = { title: 't', duration: 1, totalMarks: 1, questions: [{ id: '1', type: 'short_answer', text: 'q', correctAnswer: '1', points: 1, visual: VISUAL }] } as unknown as QuizOutput;
    assert.deepEqual(tagQuizLessons(quiz, req).questions[0]!.visual, VISUAL);
  });
});
