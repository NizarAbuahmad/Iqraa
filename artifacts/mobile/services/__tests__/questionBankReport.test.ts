import { test } from 'node:test';
import assert from 'node:assert/strict';
import { REPORT_REASON_MAX, capReason, classifyReportError, markReported } from '../questionBankReport.ts';
import { QuestionBankError } from '../questionBankApi.ts';

test('the reason is capped at 500 characters', () => {
  assert.equal(REPORT_REASON_MAX, 500);
  assert.equal(capReason('x'.repeat(600)).length, 500);
  assert.equal(capReason('short'), 'short');
});

test('a sent id is remembered without changing the old set', () => {
  const before: ReadonlySet<string> = new Set(['a']);
  const after = markReported(before, 'b');
  assert.ok(after.has('a') && after.has('b'));
  assert.equal(before.has('b'), false);
});

test('a 404 means the question is gone; anything else is a retry', () => {
  assert.equal(classifyReportError(new QuestionBankError('nope', 404)), 'gone');
  assert.equal(classifyReportError(new QuestionBankError('bad', 400, 'invalid_reason')), 'retry');
  assert.equal(classifyReportError(new QuestionBankError('boom', 500)), 'retry');
  assert.equal(classifyReportError(new Error('offline')), 'retry');
  assert.equal(classifyReportError(undefined), 'retry');
});
