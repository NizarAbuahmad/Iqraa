import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createExplanationLoader, type LessonExplanation } from '../lessonExplanationLoader.ts';

const exp = (variantId: string): LessonExplanation => ({ content: {}, variantId });

/** A fetch the test settles by hand, so two callers can overlap. */
function manual() {
  const calls: string[] = [];
  const settlers: { resolve: (e: LessonExplanation) => void; reject: (e: unknown) => void }[] = [];
  const fetchOne = (id: string, lang: string) => {
    calls.push(`${id}:${lang}`);
    return new Promise<LessonExplanation>((resolve, reject) => settlers.push({ resolve, reject }));
  };
  return { calls, settlers, fetchOne };
}

test('two concurrent callers for one lesson make ONE request and share its result', async () => {
  const m = manual();
  const loader = createExplanationLoader(m.fetchOne);
  const a = loader.get('l1', 'ar');
  const b = loader.get('l1', 'ar');
  assert.equal(m.calls.length, 1);
  m.settlers[0]!.resolve(exp('v1'));
  assert.deepEqual(await a, { status: 'ok', explanation: exp('v1') });
  assert.deepEqual(await b, { status: 'ok', explanation: exp('v1') });
  // Found, so it is remembered: no second request.
  await loader.get('l1', 'ar');
  assert.equal(m.calls.length, 1);
});

test('a different lesson or language is its own request', async () => {
  const m = manual();
  const loader = createExplanationLoader(m.fetchOne);
  void loader.get('l1', 'ar');
  void loader.get('l1', 'en');
  void loader.get('l2', 'ar');
  assert.deepEqual(m.calls, ['l1:ar', 'l1:en', 'l2:ar']);
});

test('a failure reaches every waiting caller and is not kept: the next call asks again', async () => {
  const m = manual();
  const loader = createExplanationLoader(m.fetchOne);
  const a = loader.get('l1', 'ar');
  const b = loader.get('l1', 'ar');
  const boom = new Error('network');
  m.settlers[0]!.reject(boom);
  await assert.rejects(a, boom);
  await assert.rejects(b, boom);
  const again = loader.get('l1', 'ar');
  assert.equal(m.calls.length, 2, 'a failed request must not stay in flight');
  m.settlers[1]!.resolve(exp('v2'));
  assert.deepEqual(await again, { status: 'ok', explanation: exp('v2') });
});

test('the server\'s not_available is an answer, shared, and asked again next time', async () => {
  const m = manual();
  const loader = createExplanationLoader(m.fetchOne);
  const a = loader.get('l1', 'ar');
  const b = loader.get('l1', 'ar');
  m.settlers[0]!.reject({ status: 404, code: 'not_available' });
  assert.deepEqual(await a, { status: 'unavailable' });
  assert.deepEqual(await b, { status: 'unavailable' });
  void loader.get('l1', 'ar');
  assert.equal(m.calls.length, 2);
});

test('a 404 without the code is a failure, not «قريبًا»', async () => {
  const m = manual();
  const loader = createExplanationLoader(m.fetchOne);
  const a = loader.get('l1', 'ar');
  m.settlers[0]!.reject({ status: 404 });
  await assert.rejects(a);
});

test('clear forgets what was found', async () => {
  const m = manual();
  const loader = createExplanationLoader(m.fetchOne);
  const a = loader.get('l1', 'ar');
  m.settlers[0]!.resolve(exp('v1'));
  await a;
  loader.clear();
  void loader.get('l1', 'ar');
  assert.equal(m.calls.length, 2);
});
