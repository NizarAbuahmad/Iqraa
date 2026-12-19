// The pure side of «احفظ أسئلة الورقة في بنكي»: the paper's questions as converter inputs, the sequential save with
// its counts, and which message the counts earn.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { QuizQuestion, WorksheetOutput } from '../ai/AIService.ts';
import type { BankSaveQuestion } from '../questionBankFromPaper.ts';
import { bankQuestionFromPaper, bankQuestionsFromPaper } from '../questionBankFromPaper.ts';
import { QuestionBankError } from '../questionBankApi.ts';
import { MockAIService } from '../ai/generators.ts';
import { KB_LESSONS, getBookForLesson } from '../knowledgeBase.ts';
import type { AIRequest } from '../ai/AIService.ts';
import { applyWorksheetAnswerEdit } from '../worksheetEdits.ts';
import { MAX_CONSECUTIVE_FAILURES, ONE_HIDDEN_REASONS, isPermanentRejection, paperQuestionKey, paperSaveOutcome, paperTier, quizPaperInputs, savePaperQuestions, worksheetPaperInputs, worksheetQuestionInput } from '../questionBankSavePaper.ts';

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
  assert.deepEqual(counts, { saved: 2, already: 1, failed: 1, rejected: 0 });
});

test('stops after three failures in a row; the questions not tried count as failed, and a success resets the streak', async () => {
  assert.equal(MAX_CONSECUTIVE_FAILURES, 3);
  let calls = 0;
  const down = await savePaperQuestions(Array.from({ length: 10 }, () => q()), async () => { calls += 1; throw new Error('x'); });
  assert.equal(calls, 3);
  assert.deepEqual(down, { saved: 0, already: 0, failed: 10, rejected: 0 });
  const pattern = ['fail', 'fail', 'ok', 'fail', 'fail', 'ok'];
  let n = 0;
  const mixed = await savePaperQuestions(pattern.map(() => q()), async () => {
    if (pattern[n++] === 'fail') throw new Error('x');
    return { created: true };
  });
  assert.equal(n, 6);
  assert.deepEqual(mixed, { saved: 2, already: 0, failed: 4, rejected: 0 });
});

test('the outcome: nothing to save, everything failed, or a done line that keeps failed apart from skipped', () => {
  assert.deepEqual(paperSaveOutcome({ saved: 0, already: 0, failed: 0, rejected: 0 }, 3), { kind: 'none' });
  assert.deepEqual(paperSaveOutcome({ saved: 0, already: 0, failed: 0, rejected: 2 }, 0), { kind: 'none' });
  assert.deepEqual(paperSaveOutcome({ saved: 0, already: 0, failed: 2, rejected: 0 }, 0), { kind: 'failed' });
  assert.deepEqual(paperSaveOutcome({ saved: 2, already: 1, failed: 1, rejected: 1 }, 2), { kind: 'done', saved: 2, already: 1, skipped: 3, failed: 1 });
  assert.deepEqual(paperSaveOutcome({ saved: 0, already: 2, failed: 0, rejected: 0 }, 0), { kind: 'done', saved: 0, already: 2, skipped: 0, failed: 0 });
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
    title: '', instructions: '', answerKey: [{ num: 1, answer: '1' }, { num: 2, answer: 'x' }, { num: 3, answer: 'x' }, { num: 4, answer: 'x' }],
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
  assert.deepEqual(inputs.map(i => i.answer), ['1', 'x', 'x', 'x']);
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

test('a permanent 4xx is rejected, not failed, and does not count toward the stop; 408, 429, 5xx and network errors are failures', async () => {
  assert.equal(isPermanentRejection(new QuestionBankError('x', 400, 'bad')), true);
  assert.equal(isPermanentRejection(new QuestionBankError('x', 422)), true);
  for (const status of [408, 429, 500, 503]) assert.equal(isPermanentRejection(new QuestionBankError('x', status)), false, String(status));
  assert.equal(isPermanentRejection(new TypeError('network')), false);
  // Four refusals do not stop the run (they are not failures); the fifth question still goes.
  let n = 0;
  const counts = await savePaperQuestions(Array.from({ length: 5 }, () => q()), async () => {
    n += 1;
    if (n <= 4) throw new QuestionBankError('no', 400, 'bad');
    return { created: true };
  });
  assert.equal(n, 5);
  assert.deepEqual(counts, { saved: 1, already: 0, failed: 0, rejected: 4 });
});

test('onOk is told the position of every question that is now in the bank, and only those', async () => {
  const ok: number[] = [];
  const results = [{ created: true }, 'boom', { created: false }] as const;
  let i = 0;
  await savePaperQuestions([q(), q(), q()], async () => { const r = results[i++]!; if (r === 'boom') throw new Error('x'); return r; }, p => ok.push(p));
  assert.deepEqual(ok, [0, 2]);
});

test('the saved-state key holds position, text, answer and options', () => {
  const base = paperQuestionKey(2, 'نص', 'ب', ['أ', 'ب']);
  assert.notEqual(base, paperQuestionKey(3, 'نص', 'ب', ['أ', 'ب']));
  assert.notEqual(base, paperQuestionKey(2, 'نص آخر', 'ب', ['أ', 'ب']));
  assert.notEqual(base, paperQuestionKey(2, 'نص', 'أ', ['أ', 'ب']));
  assert.notEqual(base, paperQuestionKey(2, 'نص', 'ب', ['أ', 'ج']));
  assert.equal(base, paperQuestionKey(2, 'نص', 'ب', ['أ', 'ب']));
});

test('the per-question buttons are hidden for exactly the reasons the bank can never hold', () => {
  assert.deepEqual([...ONE_HIDDEN_REASONS].sort(), ['figure', 'other_lesson', 'scaffold', 'type']);
});

// A live-shaped paper: the model fills only the answer key, by position. The questions carry no `answer`.
const live = (): WorksheetOutput => ({
  title: 't', instructions: 'i',
  sections: [
    { type: 'short_answer', title: 'أ', questions: [{ text: 'ما عاصمة الأردن؟', points: 2 }] },
    { type: 'multiple_choice', title: 'ب', questions: [{ text: 'أي مما يلي صحيح؟', options: ['أ', 'ب', 'ج'], points: 1 }, { text: 'ما ناتج 2 + 2؟', options: ['3', '4', '5'], points: 1 }] },
  ],
  answerKey: [{ num: 1, answer: 'عمّان' }, { num: 2, answer: 'ب' }, { num: 3, answer: '4' }],
} as WorksheetOutput);

test('a live-shaped worksheet (key only in answerKey) converts, with each question\'s own key', () => {
  const plan = bankQuestionsFromPaper(worksheetPaperInputs(live(), 'medium', false));
  assert.equal(plan.skipped.length, 0);
  assert.deepEqual(plan.questions.map(x => x.question.expectedAnswer), [
    { modelAnswer: 'عمّان', keyConcepts: ['عمّان'] },
    { optionIds: ['o2'] },
    { optionIds: ['o2'] },
  ]);
});

test('a teacher\'s corrected key is what gets saved, and a lone question reads its key from its real position', () => {
  const edited = applyWorksheetAnswerEdit(live(), 1, 1, '5');
  const plan = bankQuestionsFromPaper(worksheetPaperInputs(edited, 'medium', false));
  assert.deepEqual(plan.questions[2]!.question.expectedAnswer, { optionIds: ['o3'] });
  // Section 1, question 1 is flat position 3: its key is the third key entry, not the first.
  const one = bankQuestionFromPaper(worksheetQuestionInput(edited, 1, 1, 'medium', false));
  assert.ok(typeof one === 'object');
  assert.deepEqual(one.expectedAnswer, { optionIds: ['o3'] });
  // A one-question copy that keeps the whole key would read entry 1 («عمّان») for it: never build the input that way.
  const clone = { ...edited, sections: [{ ...edited.sections[1]!, questions: [edited.sections[1]!.questions[1]!] }] };
  assert.notDeepEqual(bankQuestionFromPaper(worksheetPaperInputs(clone, 'medium', false)[0]!), one);
});

// The real offline generator, a maths lesson with a worked example and a half-solved question.
const service = new MockAIService();
(service as unknown as { delay: () => Promise<void> }).delay = async () => {};
const LESSON = 'kbl-math-s2-nccd-u6_l3';
const generated = async (over: Partial<AIRequest> = {}) => {
  const lesson = KB_LESSONS.find(l => l.id === LESSON)!;
  return service.generateWorksheet({
    grade: getBookForLesson(lesson)!.gradeId, subject: 'Mathematics', topic: lesson.titleAr, lessonId: LESSON,
    language: 'arabic', numQuestions: 12, difficulty: 'mixed', totalMarks: 30, ...over,
  } as AIRequest);
};

test('real generateWorksheet: the half-solved question is a scaffold, nothing else is', async () => {
  const sheet = await generated();
  const inputs = worksheetPaperInputs(sheet, 'medium', false);
  const plan = bankQuestionsFromPaper(inputs);
  const scaffolds = plan.skipped.filter(s => s.reason === 'scaffold').map(s => inputs[s.index]!.question.text);
  assert.equal(scaffolds.length, 1, `scaffolds: ${JSON.stringify(scaffolds)}`);
  assert.match(scaffolds[0]!, /أكمل الحل/);
  assert.ok(plan.questions.length >= 5, `only ${plan.questions.length} convertible`);
});

test('real generateWorksheet: the paper converts from its answer key alone (no question carries an answer)', async () => {
  const sheet = await generated({ questionTypes: ['multiple_choice', 'short_answer'] });
  const stripped = { ...sheet, sections: sheet.sections.map(s => ({ ...s, questions: s.questions.map(({ answer: _a, ...rest }) => rest) })) } as WorksheetOutput;
  const withKey = bankQuestionsFromPaper(worksheetPaperInputs(stripped, 'medium', false));
  const original = bankQuestionsFromPaper(worksheetPaperInputs(sheet, 'medium', false));
  assert.ok(withKey.questions.length >= 5);
  assert.deepEqual(withKey.questions.map(x => x.question), original.questions.map(x => x.question));
  assert.equal(withKey.skipped.filter(s => s.reason === 'key').length, 0);
});

test('real generateWorksheet: the prior-knowledge review is another lesson\'s, in Arabic and English', async () => {
  for (const [language, title] of [['arabic', /مراجعة سابقة/], ['english', /Prior knowledge review/]] as const) {
    const sheet = await generated({ language, includePriorReview: true, priorKnowledge: ['تعريف المماس والقاطع', 'ميل المستقيم'] });
    const review = sheet.sections.filter(s => title.test(s.title));
    assert.equal(review.length, 1, `${language}: ${sheet.sections.map(s => s.title).join(' | ')}`);
    const inputs = worksheetPaperInputs(sheet, 'medium', false);
    const plan = bankQuestionsFromPaper(inputs);
    const other = plan.skipped.filter(s => s.reason === 'other_lesson').length;
    assert.equal(other, review[0]!.questions.length, language);
    // And only those: no question outside the review is marked.
    assert.equal(inputs.filter(i => i.priorReview).length, review[0]!.questions.length, language);
  }
});
