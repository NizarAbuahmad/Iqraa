import assert from 'node:assert/strict';
import test from 'node:test';

import { loadContent } from '../loadContent.ts';

test('a download that fails once is tried again', async () => {
  let calls = 0;
  const out = await loadContent(async () => {
    calls += 1;
    if (calls === 1) throw new Error('Loading module failed');
    return 'book';
  });
  assert.equal(out, 'book');
  assert.equal(calls, 2);
});

test('a download that keeps failing is named as one, with its cause', async () => {
  const cause = new Error('Requiring unknown module "12"');
  let calls = 0;
  await assert.rejects(
    loadContent(async () => { calls += 1; throw cause; }),
    (e: unknown) => (e as { code?: string }).code === 'content_load_failed' && (e as Error).cause === cause,
  );
  assert.equal(calls, 2);
});
