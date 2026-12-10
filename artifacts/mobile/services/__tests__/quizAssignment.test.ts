/**
 * Sending a quiz to a class: what leaves the phone. The server rebuilds every
 * field and decides what is marked, so this pins only that the body carries what
 * the server reads and nothing it must not trust or need: no verified badge, no
 * pooling ids, no provenance, no lesson codes.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { quizSendPayload } from '../quizAssignment.ts';
import type { QuizOutput } from '../ai/AIService.ts';

const quiz = (): QuizOutput => ({
  title: 'اختبار الجذور',
  duration: 10,
  totalPoints: 4,
  variantId: 'v-1',
  sources: [],
  questions: [
    { id: 'q1', type: 'multiple_choice', text: 'ما ناتج 2 + 3؟', options: ['4', '5', '6', '7'], correctAnswer: '5', points: 1, explanation: '2 + 3 = 5', fromBank: true, lessonId: 'kbl-x', lesson: 'L1' },
    { id: 'q2', type: 'short_answer', text: 'اشرح', correctAnswer: 'شرح', points: 3, explanation: '' },
  ],
});

describe('quizSendPayload', () => {
  it('carries the title and each question as the server reads it', () => {
    const body = quizSendPayload(quiz());
    assert.equal(body.title, 'اختبار الجذور');
    assert.deepEqual(body.questions[0], {
      type: 'multiple_choice', text: 'ما ناتج 2 + 3؟', options: ['4', '5', '6', '7'], correctAnswer: '5', points: 1, explanation: '2 + 3 = 5',
    });
  });

  it('leaves out ids, bank flags, lesson codes and the pooling and provenance fields', () => {
    const json = JSON.stringify(quizSendPayload(quiz()));
    assert.doesNotMatch(json, /q1|fromBank|kbl-x|"lesson"|variantId|sources|duration|totalPoints|verified/);
  });

  it('omits an empty explanation and an absent options list', () => {
    const q = quizSendPayload(quiz()).questions[1]!;
    assert.equal('explanation' in q, false);
    assert.equal('options' in q, false);
  });
});
