// The pure side of «احفظ أسئلة الورقة في بنكي»: the paper's questions as converter inputs, the sequential save with
// its counts, and which message the counts earn.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { QuizQuestion, WorksheetOutput } from '../ai/AIService.ts';
import type { BankSaveQuestion } from '../questionBankFromPaper.ts';
import { bankQuestionsFromPaper } from '../questionBankFromPaper.ts';
import { MAX_CONSECUTIVE_FAILURES, paperSaveOutcome, paperTier, quizPaperInputs, savePaperQuestions, worksheetPaperInputs } from '../questionBankSavePaper.ts';

const q = (over: Partial<BankSaveQuestion> = {}): { question: BankSaveQuestion } => ({
  question: { type: 'short_answer', body: { prompt: 'p' }, expectedAnswer: { modelAnswer: 'a', keyConcepts: ['a'] }, difficulty: 'standard', marks: 1, ...over },
});

test('the picker value maps to a tier; mixed is standard', () => {
  assert.equal(paperTier('easy'), 'easy');
  assert.equal(paperTier('hard'), 'hard');
  assert.equal(paperTier('medium'), 'medium');
  assert.equal(paperTier('mixed'), 'medium');
});

test('saves one at a time in paper order, counting created, already there and failed', async () => {
  const seen: string[] = [];
  let running = 0;
  let overlap = false;
  const results = [{ created: true }, { created: false }, 'boom', { created: true }] as const;
  let i = 0;
  const counts = await savePaperQuestions(
    [q({ marks: 1 }), q({ marks: 2 }), q({ marks: 3 }), q({ marks: 4 })],
    async question => {
      running += 1;
      if (running > 1) overlap = true;
      seen.push(String(question.marks));
      await Promise.resolve();
      running -= 1;
      const r = results[i++]!;
      if (r === 'boom') throw new Error('x');
      return r;
    },
  );
  assert.deepEqual(seen, ['1', '2', '3', '4']);
  assert.equal(overlap, false);
  assert.deepEqual(counts, { saved: 2, already: 1, failed: 1 });
});

test('stops after three failures in a row; the questions not tried count as failed, and a success resets the streak', async () => {
  assert.equal(MAX_CONSECUTIVE_FAILURES, 3);
  let calls = 0;
  const down = await savePaperQuestions(Array.from({ length: 10 }, () => q()), async () => { calls += 1; throw new Error('x'); });
  assert.equal(calls, 3);
  assert.deepEqual(down, { saved: 0, already: 0, failed: 10 });
  const pattern = ['fail', 'fail', 'ok', 'fail', 'fail', 'ok'];
  let n = 0;
  const mixed = await savePaperQuestions(pattern.map(() => q()), async () => {
    if (pattern[n++] === 'fail') throw new Error('x');
    return { created: true };
  });
  assert.equal(n, 6);
  assert.deepEqual(mixed, { saved: 2, already: 0, failed: 4 });
});

test('the outcome: nothing to save, everything failed, or a done line that keeps failed apart from skipped', () => {
  assert.deepEqual(paperSaveOutcome({ saved: 0, already: 0, failed: 0 }, 3), { kind: 'none' });
  assert.deepEqual(paperSaveOutcome({ saved: 0, already: 0, failed: 2 }, 0), { kind: 'failed' });
  assert.deepEqual(paperSaveOutcome({ saved: 2, already: 1, failed: 1 }, 2), { kind: 'done', saved: 2, already: 1, skipped: 2, failed: 1 });
  assert.deepEqual(paperSaveOutcome({ saved: 0, already: 2, failed: 0 }, 0), { kind: 'done', saved: 0, already: 2, skipped: 0, failed: 0 });
});

test('quiz inputs carry the quiz kind and the tier', () => {
  const qs = [{ id: 'q1', type: 'short_answer', text: 'a', correctAnswer: 'b', points: 1, explanation: '' }] as QuizQuestion[];
  const [one] = quizPaperInputs(qs, 'hard');
  assert.equal(one!.kind, 'quiz');
  assert.equal(one!.tier, 'hard');
  assert.equal(one!.question, qs[0]);
});

test('worksheet inputs read the type from the section, or from the shape in a mixed one, and flag a bank paper', () => {
  const sheet = {
    title: '', instructions: '', answerKey: [],
    sections: [
      { type: 'multiple_choice', title: '', questions: [{ text: 'a', options: ['1', '2', '3'], answer: '1', points: 1 }] },
      { type: 'mixed', title: '', questions: [
        { text: 'b', answer: 'x', points: 1 },
        { text: 'c', answer: 'x', points: 1, format: { kind: 'match', stem: 'c', left: [], right: [], pairs: [] } },
      ] },
      { type: 'word_problem', title: '', questions: [{ text: 'd', answer: 'x', points: 1 }] },
    ],
  } as unknown as WorksheetOutput;
  const inputs = worksheetPaperInputs(sheet, 'easy', true);
  assert.deepEqual(inputs.map(i => i.sectionType), ['multiple_choice', undefined, 'match', undefined]);
  assert.ok(inputs.every(i => i.kind === 'worksheet' && i.tier === 'easy' && i.fromBankPaper === true));
  assert.ok(worksheetPaperInputs(sheet, 'easy', false).every(i => i.fromBankPaper === false));
  // A structured question is never read as its plain-text twin.
  const plan = bankQuestionsFromPaper(inputs);
  assert.ok(plan.skipped.some(s => s.index === 2 && s.reason === 'type'));
});

test('the pure module stays pure and never claims a check', () => {
  const src = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'questionBankSavePaper.ts'), 'utf8');
  assert.doesNotMatch(src, /from '(?:react-native|expo[^']*|@\/[^']*)'|apiClient|palette/);
  assert.doesNotMatch(src, /verified|computed|keyBasis|key_basis|verification/);
});
