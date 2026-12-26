import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildQuizHTML, buildQuizSlidesHTML } from '../exportHtml.ts';

// A book question is several lines (instruction, then each equation); layout must not run them together.
const quiz = {
  title: 'اختبار', duration: 10, totalPoints: 2,
  questions: [{ id: 'q1', type: 'short_answer' as const, text: 'أحل النظام\ny = x + 1\ny = x^2', correctAnswer: 'x = 0', points: 2, explanation: '' }],
};
const meta = { subject: 'الرياضيات', grade: 'الصف العاشر' };

describe('a multi-line quiz question keeps its lines', () => {
  for (const [name, html] of [
    ['paper', () => buildQuizHTML(quiz, 'اختبار', meta, true, [], false)],
    ['slides', () => buildQuizSlidesHTML(quiz, 'اختبار', meta, true, [], false)],
  ] as const) {
    it(name, () => {
      assert.match(html(), /أحل النظام<\/?[^]{0,20}<br>/);
    });
  }
});
