import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  FEEDBACK_COMMENT_MAX,
  FEEDBACK_REASONS,
  PROMPT_DELAY_MS,
  buildFeedbackBody,
  feedbackPromptOffKey,
  isPromptOff,
  setPromptOff,
  shouldPrompt,
} from '../feedbackPrompt.ts';
import type { KeyValueStore } from '../publicGames/kvStore.ts';

const memory = (): KeyValueStore & { data: Map<string, string> } => {
  const data = new Map<string, string>();
  return { data, getItem: async k => data.get(k) ?? null, setItem: async (k, v) => { data.set(k, v); } };
};
const broken: KeyValueStore = {
  getItem: async () => { throw new Error('storage unavailable'); },
  setItem: async () => { throw new Error('storage unavailable'); },
};

test('the off switch is per account, so one teacher turning it off does not silence another', () => {
  assert.equal(feedbackPromptOffKey('u1'), '@iqra_feedback_prompt_off_v1:u1');
  assert.notEqual(feedbackPromptOffKey('u1'), feedbackPromptOffKey('u2'));
});

test('the pop-up waits a moment so it never lands on the first look at the result', () => {
  assert.ok(PROMPT_DELAY_MS >= 2000 && PROMPT_DELAY_MS <= 5000);
});

test('shouldPrompt needs a signed-in account that has not turned it off', () => {
  assert.equal(shouldPrompt({ userId: 'u1', off: false }), true);
  assert.equal(shouldPrompt({ userId: 'u1', off: true }), false);
  assert.equal(shouldPrompt({ userId: null, off: false }), false);
  assert.equal(shouldPrompt({ userId: '', off: false }), false);
});

test('prompt is on until someone turns it off, and back on when they switch it on', async () => {
  const store = memory();
  assert.equal(await isPromptOff(store, 'u1'), false);
  await setPromptOff(store, 'u1', true);
  assert.equal(store.data.get(feedbackPromptOffKey('u1')), '1');
  assert.equal(await isPromptOff(store, 'u1'), true);
  assert.equal(await isPromptOff(store, 'u2'), false);
  await setPromptOff(store, 'u1', false);
  assert.equal(await isPromptOff(store, 'u1'), false);
});

test('a store that fails reads as OFF (fail closed) and never throws on write', async () => {
  assert.equal(await isPromptOff(broken, 'u1'), true);
  await assert.doesNotReject(() => setPromptOff(broken, 'u1', true));
});

test('happy with no words sends no comment', () => {
  assert.deepEqual(
    buildFeedbackBody({ materialType: 'quiz', toolId: 'quiz', rating: 'up', reasons: [], comment: '   ' }),
    { materialType: 'quiz', toolId: 'quiz', rating: 'up', comment: '' },
  );
});

test('reasons ride in front of the comment as a stable prefix', () => {
  const body = buildFeedbackBody({
    materialType: 'worksheet',
    toolId: 'homework',
    rating: 'down',
    reasons: ['too_hard', 'off_lesson'],
    comment: '  الأسئلة بعيدة عن الدرس  ',
  });
  assert.equal(body.comment, '[reasons: too_hard, off_lesson] الأسئلة بعيدة عن الدرس');
  assert.equal(body.rating, 'down');
});

test('reasons alone are enough, and unknown or repeated reasons are dropped', () => {
  const body = buildFeedbackBody({
    materialType: 'quiz',
    toolId: 'quiz',
    rating: 'down',
    reasons: ['wrong_answers', 'wrong_answers', 'bogus' as never],
    comment: '',
  });
  assert.equal(body.comment, '[reasons: wrong_answers]');
});

test('reasons are not sent with a happy rating', () => {
  const body = buildFeedbackBody({ materialType: 'quiz', toolId: 'quiz', rating: 'up', reasons: ['too_easy'], comment: 'ممتاز' });
  assert.equal(body.comment, 'ممتاز');
});

test('the comment never exceeds what the API accepts (2000), prefix included', () => {
  assert.equal(FEEDBACK_COMMENT_MAX, 2000);
  const body = buildFeedbackBody({
    materialType: 'quiz',
    toolId: 'quiz',
    rating: 'down',
    reasons: ['other'],
    comment: 'ب'.repeat(5000),
  });
  assert.equal(body.comment.length, FEEDBACK_COMMENT_MAX);
  assert.ok(body.comment.startsWith('[reasons: other] '));
});

test('every reason id is a plain slug the prefix can carry', () => {
  assert.ok(FEEDBACK_REASONS.length >= 4);
  for (const r of FEEDBACK_REASONS) assert.match(r, /^[a-z_]+$/);
});
