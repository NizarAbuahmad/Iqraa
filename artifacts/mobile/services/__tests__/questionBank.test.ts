import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { questionText } from '../evaluationQuestionText.ts';
import {
  bankBookNote,
  bankQuestionStem,
  classifyBankError,
  isBankSaveable,
  keyBasisBadge,
  lessonCandidates,
  objectiveForLesson,
  splitObjectives,
  COMPETENCY_CHOICES,
  saveLessonId,
  saveTargetLesson,
  bankFailureKey,
  bankScreenParams,
  type BankFailure,
  type BankKeyBasis,
} from '../questionBank.ts';

describe('keyBasisBadge', () => {
  const table: Array<[BankKeyBasis, string, string]> = [
    ['verified', 'checked', 'qbBadgeChecked'],
    ['book-key', 'teacher-key', 'qbBadgeBookKey'],
    ['computed', 'computed', 'qbBadgeComputed'],
    ['teacher', 'owned', 'qbBadgeOwned'],
    ['ai_unchecked', 'unchecked', 'qbBadgeUnchecked'],
    ['admin_approved_ai', 'approved', 'qbBadgeApproved'],
  ];
  for (const [basis, kind, labelKey] of table) {
    it(`${basis} -> ${kind}`, () => {
      assert.deepEqual(keyBasisBadge(basis), { kind, labelKey });
    });
  }
  it('a book key is not «checked»: only the verifier\'s own word is', () => {
    assert.notEqual(keyBasisBadge('book-key').kind, 'checked');
    assert.equal(keyBasisBadge('verified').kind, 'checked');
  });
  it('a teacher key is never «checked»', () => {
    assert.notEqual(keyBasisBadge('teacher').kind, 'checked');
  });
  it('an unknown basis fails closed to unchecked', () => {
    assert.equal(keyBasisBadge('weird' as BankKeyBasis).kind, 'unchecked');
  });
});

describe('bankBookNote', () => {
  const verification = { citationAr: 'كتاب الطالب ص 61', citationEn: 'Student book p. 61', labelAr: 'محسوبة', labelEn: 'Computed' };
  it('reads the Arabic citation and label', () => {
    const n = bankBookNote({ origin: 'book', verification }, 'ar');
    assert.equal(n, 'كتاب الطالب ص 61 · محسوبة');
  });
  it('reads the English ones', () => {
    const n = bankBookNote({ origin: 'book', verification }, 'en');
    assert.equal(n, 'Student book p. 61 · Computed');
    assert.equal(bankBookNote({ origin: 'book', verification: { citationAr: 'ص 5' } }, 'ar'), 'ص 5');
  });
  it('is null for a typed row, a null verification or no citation', () => {
    assert.equal(bankBookNote({ origin: 'teacher', verification }, 'ar'), null);
    assert.equal(bankBookNote({ origin: 'book', verification: null }, 'ar'), null);
    assert.equal(bankBookNote({ origin: 'book', verification: { labelAr: 'x' } }, 'ar'), null);
  });
});

// The editor wraps Latin letters in a left-to-right isolate (U+2066 … U+2069); built from code points, not typed.
const LRI = String.fromCodePoint(0x2066);
const PDI = String.fromCodePoint(0x2069);

describe('bankQuestionStem', () => {
  it('matching: the stem, then left numbered and right lettered, never paired', () => {
    const body = { stem: 'صِل', left: [{ text: 'أ' }, { text: 'ب' }], right: [{ text: 'س' }, { text: 'ص' }] };
    const out = bankQuestionStem({ type: 'matching', body }, false);
    assert.equal(out, ['صِل', '1) أ', '2) ب', '', `${LRI}A${PDI}) س`, `${LRI}B${PDI}) ص`].join('\n'));
    assert.ok(!out.includes('↔'));
  });
  it('fill_blank hides the {{n}} tokens', () => {
    assert.equal(bankQuestionStem({ type: 'fill_blank', body: { template: 'ا {{1}} ب {{2}}' } }, true), 'ا ______ (1) ب ______ (2)');
    assert.equal(bankQuestionStem({ type: 'fill_blank', body: { template: 'ا {{1}}' } }, true), 'ا ______');
  });
  it('matches the editor on the same bodies for all 8 types', () => {
    const bodies: Array<[Parameters<typeof bankQuestionStem>[0] & object, Record<string, unknown>]> = [
      [{ type: 'multiple_choice', body: { stem: 'س؟' } }, {}],
      [{ type: 'true_false', body: { statement: 'عبارة' } }, {}],
      [{ type: 'fill_blank', body: { template: 'ا {{1}} ب {{2}}' } }, {}],
      [{ type: 'matching', body: { stem: 'صِل', left: [{ text: 'أ' }], right: [{ text: 'س' }] } }, {}],
      [{ type: 'matching', body: { left: [{ text: 'أ' }, { text: 'ب' }] } }, {}],
      [{ type: 'short_answer', body: { prompt: 'p' } }, {}],
      [{ type: 'open_ended', body: { prompt: 'p' } }, {}],
      [{ type: 'problem_solving', body: { prompt: 'p', scenario: 's' } }, {}],
      [{ type: 'practical_task', body: { prompt: 'p' } }, {}],
    ];
    for (const [q] of bodies) {
      for (const isAr of [true, false]) {
        const expected = questionText({ type: q.type, body: q.body, expectedAnswer: {} } as never, isAr);
        assert.equal(bankQuestionStem(q, isAr), expected, q.type);
        assert.ok(expected.length > 0);
      }
    }
  });
  it('never throws on odd bodies', () => {
    for (const type of ['multiple_choice', 'true_false', 'fill_blank', 'matching', 'short_answer', 'problem_solving'] as const) {
      for (const body of [{}, { stem: 5, statement: null, template: [], prompt: {}, left: 'x', right: [null, 3] }] as Record<string, unknown>[]) {
        assert.equal(typeof bankQuestionStem({ type, body }, false), 'string');
      }
      assert.equal(bankQuestionStem({ type, body: null as unknown as Record<string, unknown> }, true), '');
    }
    assert.equal(bankQuestionStem(null, true), '');
    assert.equal(bankQuestionStem(undefined, true), '');
    assert.equal(bankQuestionStem({ type: 'multiple_choice', body: {} }, true), '');
  });
});

describe('lessonCandidates / saveLessonId', () => {
  const a = 'o-nccd-chem-s1-u1_l1-0';
  const a2 = 'o-chem-1-1';
  const b = 'o-nccd-chem-s1-u1_l2-0';
  it('dedupes by lesson, keeps order, drops unresolved ids', () => {
    assert.deepEqual(lessonCandidates([a, 'prior:x', b, a2, 'nope']), ['kbl-chem-s1-nccd-u1_l1', 'kbl-chem-s1-nccd-u1_l2']);
  });
  it('is empty for nothing', () => {
    assert.deepEqual(lessonCandidates([]), []);
  });
  it('saveLessonId resolves one objective', () => {
    assert.equal(saveLessonId(b), 'kbl-chem-s1-nccd-u1_l2');
    assert.equal(saveLessonId('prior:x'), undefined);
  });
});

describe('isBankSaveable', () => {
  it('true for the eight bank types only', () => {
    for (const t of ['multiple_choice', 'true_false', 'matching', 'fill_blank', 'short_answer', 'open_ended', 'problem_solving', 'practical_task']) {
      assert.equal(isBankSaveable(t), true, t);
    }
    assert.equal(isBankSaveable('read_aloud'), false);
    assert.equal(isBankSaveable('dictation'), false);
  });
});

describe('classifyBankError', () => {
  const e = (status: number, code?: string) => ({ status, code });
  it('maps the server contract', () => {
    assert.equal(classifyBankError(e(404, 'bank_question_not_found')), 'not_found');
    assert.equal(classifyBankError(e(404, 'not_found')), 'not_found');
    assert.equal(classifyBankError(e(404, 'evaluation_not_found')), 'not_found');
    assert.equal(classifyBankError(e(404)), 'disabled');
    assert.equal(classifyBankError(e(409, 'no_longer_draft')), 'not_draft');
    assert.equal(classifyBankError(e(409)), 'not_draft');
    assert.equal(classifyBankError(e(400, 'objective_required')), 'objective_required');
    assert.equal(classifyBankError(e(400, 'competency_required')), 'competency_required');
    assert.equal(classifyBankError(e(400, 'too_many_questions')), 'paper_full');
    assert.equal(classifyBankError(e(429)), 'rate_limited');
    assert.equal(classifyBankError(e(500)), 'other');
    assert.equal(classifyBankError(e(400, 'invalid_request')), 'other');
  });
  it('network failures are offline; junk is other', () => {
    assert.equal(classifyBankError(new TypeError('Network request failed')), 'offline');
    assert.equal(classifyBankError(Object.assign(new Error('x'), { name: 'AbortError' })), 'offline');
    assert.equal(classifyBankError(new Error('boom')), 'other');
    assert.equal(classifyBankError(null), 'other');
    assert.equal(classifyBankError('x'), 'other');
  });
});

describe('choosing an objective for a copy', () => {
  it('finds only an objective of the browsed lesson, never "any with a lesson"', () => {
    const lessonId = 'kbl-math-s2-nccd-u6_l2';
    assert.equal(objectiveForLesson(['o-nccd-u6_l2-2'], lessonId), 'o-nccd-u6_l2-2');
    assert.equal(objectiveForLesson(['o-nccd-u6_l2-2'], 'kbl-math-s2-nccd-u6_l1'), undefined, 'another lesson\'s objective is not a match');
    assert.equal(objectiveForLesson(['o-nccd-u6_l2-2', 'o-nccd-u6_l2-3'], lessonId), undefined, 'two of this lesson: the teacher chooses');
    assert.equal(objectiveForLesson(['prior:x'], lessonId), undefined);
    assert.equal(objectiveForLesson(undefined, lessonId), undefined);
    assert.equal(objectiveForLesson(['whatever'], undefined), undefined);
  });
  it('splits an evaluation\'s objectives by the browsed lesson and drops ids with no lesson', () => {
    assert.deepEqual(splitObjectives(['prior:a', 'nope'], 'x'), { here: [], other: [] });
    assert.deepEqual(splitObjectives(['prior:a', 'o-nccd-u6_l2-2'], 'kbl-math-s2-nccd-u6_l2'), { here: ['o-nccd-u6_l2-2'], other: [] });
    assert.deepEqual(splitObjectives(['o-nccd-u6_l2-2'], 'elsewhere'), { here: [], other: ['o-nccd-u6_l2-2'] });
    assert.deepEqual(splitObjectives(undefined, 'x'), { here: [], other: [] });
  });
  it('offers the four competencies the server accepts', () => {
    assert.deepEqual(COMPETENCY_CHOICES.map(c => c.key), ['knowledge', 'understanding', 'application', 'critical_thinking']);
  });
});

describe('saveTargetLesson', () => {
  const objective = 'o-nccd-chem-s1-u1_l2-0';
  const q = (over: Record<string, unknown>) => ({ type: 'multiple_choice', objectiveId: objective, body: { stem: 'س؟' }, ...over });
  it('is the lesson of the question\'s objective for a saveable question', () => {
    assert.equal(saveTargetLesson(q({})), 'kbl-chem-s1-nccd-u1_l2');
  });
  it('is undefined for a type the bank cannot hold', () => {
    assert.equal(saveTargetLesson(q({ type: 'read_aloud' })), undefined);
    assert.equal(saveTargetLesson(q({ type: 'dictation' })), undefined);
  });
  it('is undefined for a paper question (no text to save)', () => {
    assert.equal(saveTargetLesson(q({ type: 'open_ended', body: {} })), undefined);
  });
  it('is undefined for a question that was copied from the bank', () => {
    assert.equal(saveTargetLesson(q({ aiMetadata: { bankQuestionId: 'bq-1', bankKeyBasis: 'verified' } })), undefined);
    assert.equal(saveTargetLesson(q({ aiMetadata: { other: 1 } })), 'kbl-chem-s1-nccd-u1_l2');
  });
  it('is undefined when the objective has no curriculum lesson', () => {
    assert.equal(saveTargetLesson(q({ objectiveId: 'prior:x' })), undefined);
  });
});

describe('bankFailureKey', () => {
  it('maps every failure to a qb string, the same ones the screen shows', () => {
    const table: Array<[BankFailure, string]> = [
      ['disabled', 'qbErrDisabled'], ['not_found', 'qbErrNotFound'], ['not_draft', 'qbErrNotDraft'],
      ['objective_required', 'qbErrObjective'], ['competency_required', 'qbErrCompetency'], ['paper_full', 'qbErrPaperFull'],
      ['rate_limited', 'qbErrRate'], ['offline', 'qbErrOffline'], ['other', 'qbErrOther'],
    ];
    for (const [f, key] of table) assert.equal(bankFailureKey(f), key, f);
  });
});

describe('bankScreenParams', () => {
  it('carries the evaluation and, when a lesson resolves, that lesson with its picker positions', () => {
    const p = bankScreenParams('ev-1', ['o-nccd-chem-s1-u1_l1-0', 'o-nccd-chem-s1-u1_l2-0'], 'ar');
    assert.equal(p.evaluationId, 'ev-1');
    assert.equal(p.lessonId, 'kbl-chem-s1-nccd-u1_l1');
    assert.ok(p.topic && p.topic.length > 0, 'the lesson title travels with the id');
    assert.equal(typeof p.gradeIdx, 'string');
    assert.equal(typeof p.subjectIdx, 'string');
  });
  it('is the evaluation alone when no objective resolves to a lesson', () => {
    assert.deepEqual(bankScreenParams('ev-1', ['prior:x'], 'ar'), { evaluationId: 'ev-1' });
    assert.deepEqual(bankScreenParams('ev-1', [], 'en'), { evaluationId: 'ev-1' });
  });
});
