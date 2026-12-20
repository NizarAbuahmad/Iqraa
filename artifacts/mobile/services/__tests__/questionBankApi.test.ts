import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { makeQuestionBankApi, QuestionBankError } from '../questionBankApi.ts';

type Call = { path: string; init?: RequestInit };

function harness(answer: (call: Call) => { status?: number; body?: unknown; raw?: string }) {
  const calls: Call[] = [];
  const api = makeQuestionBankApi({
    apiFetch: async (path, init) => {
      const call = { path, init };
      calls.push(call);
      const { status = 200, body, raw } = answer(call);
      return new Response(status === 204 ? null : raw ?? JSON.stringify(body ?? {}), { status });
    },
  });
  return { api, calls };
}

async function rejection(p: Promise<unknown>): Promise<QuestionBankError> {
  try {
    await p;
  } catch (e) {
    assert.ok(e instanceof QuestionBankError, `expected QuestionBankError, got ${String(e)}`);
    return e;
  }
  assert.fail('expected a rejection');
}

describe('list', () => {
  it('sends only the set params, encoded', async () => {
    const { api, calls } = harness(() => ({ body: { items: [], total: 0 } }));
    await api.list({ lessonId: 'kbl a&b', scope: 'mine', type: 'matching', difficulty: 'basic', limit: 20, offset: 40 });
    assert.equal(calls[0]!.path, '/question-bank/questions?lessonId=kbl%20a%26b&scope=mine&type=matching&difficulty=basic&limit=20&offset=40');
    await api.list({ lessonId: 'x' });
    assert.equal(calls[1]!.path, '/question-bank/questions?lessonId=x');
  });
  it('returns items and total', async () => {
    const { api } = harness(() => ({ body: { items: [{ id: 'q1' }], total: 9 } }));
    const out = await api.list({ lessonId: 'x' });
    assert.equal(out.total, 9);
    assert.equal(out.items.length, 1);
  });
  it('404 with no code carries status and no code', async () => {
    const { api } = harness(() => ({ status: 404, body: { error: 'Not found' } }));
    const e = await rejection(api.list({ lessonId: 'x' }));
    assert.equal(e.status, 404);
    assert.equal(e.code, undefined);
  });
  it('a non-JSON error body never throws a SyntaxError', async () => {
    for (const raw of ['<html>Bad gateway</html>', '']) {
      const { api } = harness(() => ({ status: 502, raw }));
      const e = await rejection(api.list({ lessonId: 'x' }));
      assert.equal(e.status, 502);
    }
  });
  it('a 2xx that is not a list throws', async () => {
    const { api } = harness(() => ({ raw: '<html>' }));
    await rejection(api.list({ lessonId: 'x' }));
  });
});

describe('saveFromEvaluationQuestion', () => {
  it('POSTs the pair; 201 and 200 both succeed', async () => {
    for (const [status, created] of [[201, true], [200, false]] as const) {
      const { api, calls } = harness(() => ({ status, body: { item: { id: 'b1' }, created } }));
      const out = await api.saveFromEvaluationQuestion({ evaluationQuestionId: 'eq1', lessonId: 'l1' });
      assert.equal(out.created, created);
      assert.equal(calls[0]!.path, '/question-bank/questions');
      assert.equal(calls[0]!.init?.method, 'POST');
      assert.deepEqual(JSON.parse(String(calls[0]!.init?.body)), { evaluationQuestionId: 'eq1', lessonId: 'l1' });
    }
  });
  it('carries the server code', async () => {
    const { api } = harness(() => ({ status: 409, body: { error: 'x', code: 'no_longer_draft' } }));
    const e = await rejection(api.saveFromEvaluationQuestion({ evaluationQuestionId: 'a', lessonId: 'b' }));
    assert.equal(e.code, 'no_longer_draft');
  });
});

describe('retire', () => {
  it('DELETEs the encoded id and accepts 204', async () => {
    const { api, calls } = harness(() => ({ status: 204 }));
    await api.retire('a/b c');
    assert.equal(calls[0]!.path, '/question-bank/questions/a%2Fb%20c');
    assert.equal(calls[0]!.init?.method, 'DELETE');
  });
  it('a 404 rejects with its code', async () => {
    const { api } = harness(() => ({ status: 404, body: { error: 'Question not found', code: 'not_found' } }));
    const e = await rejection(api.retire('x'));
    assert.equal(e.code, 'not_found');
  });
});

describe('copyToEvaluation', () => {
  it('POSTs the body to the evaluation path', async () => {
    const { api, calls } = harness(() => ({ status: 201, body: { created: [{ id: 'n' }], totalMarks: 7 } }));
    const out = await api.copyToEvaluation('ev 1', { bankQuestionIds: ['a', 'b'], objectiveId: 'o1' });
    assert.equal(calls[0]!.path, '/evaluations/ev%201/questions/from-bank');
    assert.equal(calls[0]!.init?.method, 'POST');
    assert.deepEqual(JSON.parse(String(calls[0]!.init?.body)), { bankQuestionIds: ['a', 'b'], objectiveId: 'o1' });
    assert.equal(out.totalMarks, 7);
    assert.equal(out.created.length, 1);
  });
  it('a code-less 404 (evaluation missing) is evaluation_not_found, not a disabled feature', async () => {
    const { api } = harness(() => ({ status: 404, body: { error: 'Evaluation not found' } }));
    const e = await rejection(api.copyToEvaluation('e', { bankQuestionIds: ['a'] }));
    assert.equal(e.status, 404);
    assert.equal(e.code, 'evaluation_not_found');
  });
  it('a coded 404 keeps its code', async () => {
    const { api } = harness(() => ({ status: 404, body: { error: 'Question not found', code: 'bank_question_not_found' } }));
    const e = await rejection(api.copyToEvaluation('e', { bankQuestionIds: ['a'] }));
    assert.equal(e.code, 'bank_question_not_found');
  });
  it('carries the 400 code', async () => {
    const { api } = harness(() => ({ status: 400, body: { error: 'x', code: 'objective_required', bankQuestionId: 'a' } }));
    const e = await rejection(api.copyToEvaluation('e', { bankQuestionIds: ['a'] }));
    assert.equal(e.status, 400);
    assert.equal(e.code, 'objective_required');
  });
});

describe('saveContent', () => {
  const question = {
    type: 'short_answer' as const, body: { prompt: 'p' }, expectedAnswer: { modelAnswer: 'a' }, difficulty: 'standard' as const, marks: 2,
  };
  it('POSTs { lessonId, question } only; 201 created, 200 already there', async () => {
    for (const [status, created] of [[201, true], [200, false]] as const) {
      const { api, calls } = harness(() => ({ status, body: { item: { id: 'b1' }, created } }));
      const out = await api.saveContent({ lessonId: 'l1', question });
      assert.equal(out.created, created);
      assert.equal(calls[0]!.path, '/question-bank/questions');
      assert.equal(calls[0]!.init?.method, 'POST');
      const sent = JSON.parse(String(calls[0]!.init?.body));
      assert.deepEqual(sent, { lessonId: 'l1', question });
      assert.ok(!('origin' in sent));
    }
  });
  it('a 400 surfaces its code', async () => {
    const { api } = harness(() => ({ status: 400, body: { error: 'x', code: 'type_not_supported' } }));
    const e = await rejection(api.saveContent({ lessonId: 'l1', question }));
    assert.equal(e.status, 400);
    assert.equal(e.code, 'type_not_supported');
  });
  it('a 2xx without an item throws', async () => {
    const { api } = harness(() => ({ status: 201, body: {} }));
    await rejection(api.saveContent({ lessonId: 'l1', question }));
  });
});

describe('report', () => {
  it('POSTs {reason} to the question\'s report path, encoded, and maps 201 to created', async () => {
    const { api, calls } = harness(() => ({ status: 201, body: { reported: true, created: true } }));
    assert.deepEqual(await api.report('q 1', 'المفتاح خطأ'), { created: true });
    assert.equal(calls[0]!.path, '/question-bank/questions/q%201/report');
    assert.equal(calls[0]!.init?.method, 'POST');
    assert.deepEqual(JSON.parse(String(calls[0]!.init?.body)), { reason: 'المفتاح خطأ' });
  });
  it('omits the reason when empty or blank, and maps 200 to created false', async () => {
    const { api, calls } = harness(() => ({ status: 200, body: { reported: true, created: false } }));
    assert.deepEqual(await api.report('q1', '   '), { created: false });
    assert.deepEqual(JSON.parse(String(calls[0]!.init?.body)), {});
    await api.report('q1');
    assert.deepEqual(JSON.parse(String(calls[1]!.init?.body)), {});
  });
  it('404 and 400 throw a QuestionBankError with status and code', async () => {
    const { api } = harness(() => ({ status: 404, body: { error: 'x', code: 'not_found' } }));
    const e = await rejection(api.report('q1'));
    assert.equal(e.status, 404);
    assert.equal(e.code, 'not_found');
    const { api: api2 } = harness(() => ({ status: 400, body: { code: 'invalid_reason' } }));
    assert.equal((await rejection(api2.report('q1', 'x'))).code, 'invalid_reason');
  });
});
