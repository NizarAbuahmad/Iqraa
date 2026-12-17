import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  bankBookNote,
  bankQuestionStem,
  classifyBankError,
  isBankSaveable,
  keyBasisBadge,
  lessonCandidates,
  saveLessonId,
  type BankKeyBasis,
} from '../questionBank.ts';

describe('keyBasisBadge', () => {
  const table: Array<[BankKeyBasis, string, string]> = [
    ['verified', 'checked', 'qbBadgeChecked'],
    ['book-key', 'checked', 'qbBadgeChecked'],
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
    assert.ok(n?.includes('كتاب الطالب ص 61'));
    assert.ok(n?.includes('محسوبة'));
  });
  it('reads the English ones', () => {
    const n = bankBookNote({ origin: 'book', verification }, 'en');
    assert.ok(n?.includes('Student book p. 61'));
    assert.ok(!n?.includes('كتاب'));
  });
  it('is null for a typed row, a null verification or no citation', () => {
    assert.equal(bankBookNote({ origin: 'teacher', verification }, 'ar'), null);
    assert.equal(bankBookNote({ origin: 'book', verification: null }, 'ar'), null);
    assert.equal(bankBookNote({ origin: 'book', verification: { labelAr: 'x' } }, 'ar'), null);
  });
});

describe('bankQuestionStem', () => {
  const cases: Array<[Parameters<typeof bankQuestionStem>[0]['type'], Record<string, unknown>, string]> = [
    ['multiple_choice', { stem: 'س؟' }, 'س؟'],
    ['true_false', { statement: 'عبارة' }, 'عبارة'],
    ['fill_blank', { template: 'ا ___ ب' }, 'ا ___ ب'],
    ['matching', { left: [{ text: 'a' }], right: [{ text: 'b' }] }, 'a'],
    ['short_answer', { prompt: 'p' }, 'p'],
    ['open_ended', { prompt: 'p' }, 'p'],
    ['problem_solving', { prompt: 'p', scenario: 'sc' }, 'p'],
    ['practical_task', { prompt: 'p' }, 'p'],
  ];
  for (const [type, body, expect] of cases) {
    it(type, () => {
      assert.ok(bankQuestionStem({ type, body }, true).includes(expect));
    });
  }
  it('never throws on odd bodies', () => {
    for (const type of ['multiple_choice', 'true_false', 'fill_blank', 'matching', 'short_answer', 'problem_solving'] as const) {
      for (const body of [{}, { stem: 5, statement: null, template: [], prompt: {}, left: 'x', right: [null, 3] }] as Record<string, unknown>[]) {
        assert.equal(typeof bankQuestionStem({ type, body }, false), 'string');
      }
      assert.equal(bankQuestionStem({ type, body: null as unknown as Record<string, unknown> }, true), '');
    }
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
    assert.equal(classifyBankError(e(404)), 'disabled');
    assert.equal(classifyBankError(e(409, 'no_longer_draft')), 'not_draft');
    assert.equal(classifyBankError(e(409)), 'not_draft');
    assert.equal(classifyBankError(e(400, 'objective_required')), 'objective_required');
    assert.equal(classifyBankError(e(400, 'competency_required')), 'competency_required');
    assert.equal(classifyBankError(e(400, 'too_many_questions')), 'too_many');
    assert.equal(classifyBankError(e(429)), 'rate_limited');
    assert.equal(classifyBankError(e(500)), 'other');
    assert.equal(classifyBankError(e(400, 'invalid_request')), 'other');
  });
  it('network failures are offline; junk is other', () => {
    assert.equal(classifyBankError(new TypeError('Network request failed')), 'offline');
    assert.equal(classifyBankError(new Error('boom')), 'other');
    assert.equal(classifyBankError(null), 'other');
    assert.equal(classifyBankError('x'), 'other');
  });
});
