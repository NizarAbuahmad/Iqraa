/**
 * "Try it for real" from www.iqrra.com/academy: which `next` the app accepts, and
 * when it opens it. Spec: docs/superpowers/specs/2026-12-08-public-academy-design.md §4.
 *
 * Run:
 *   node --import ./scripts/registerTestAlias.mjs --experimental-strip-types --test \
 *     services/__tests__/pendingDestination.test.ts
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ACADEMY_LESSONS, academyLesson } from '../academy.ts';
import {
  ACADEMY_TRY_PATHS,
  PENDING_MAX_AGE_MS,
  acceptNext,
  academyTryPath,
  decodePending,
  encodePending,
  nextFromUrl,
  pendingAction,
} from '../pendingDestination.ts';

const NOW = Date.parse('2026-12-09T10:00:00Z');
const teacher = { id: 'u1', role: 'teacher', gradeIds: ['grade-10'], subjectIds: ['mathematics'], createdAt: '2026-12-09T09:00:00Z' };

test('a tool lesson tries its tool route; a screen lesson its screen; route groups are dropped', () => {
  assert.equal(academyTryPath(academyLesson('quiz')!), '/ai-tools/quiz');
  assert.equal(academyTryPath(academyLesson('lesson-plan')!), '/ai-tools/lesson-plan');
  assert.equal(academyTryPath(academyLesson('mistakes')!), '/evaluations');
  assert.equal(academyTryPath(academyLesson('today')!), '/');
});

test('every try path is a plain absolute app path, and home is not in the allowlist', () => {
  for (const lesson of ACADEMY_LESSONS) {
    const p = academyTryPath(lesson);
    assert.match(p, /^\/[a-z0-9/-]*$/, `${lesson.id}: ${p}`);
  }
  assert.equal(ACADEMY_TRY_PATHS.has('/'), false);
  assert.ok(ACADEMY_TRY_PATHS.has('/ai-tools/quiz'));
});

test('acceptNext takes only an exact allowlisted path', () => {
  assert.equal(acceptNext('/ai-tools/quiz'), '/ai-tools/quiz');
  for (const bad of ['https://evil.example/', '//evil.example', '/ai-tools/quiz?x=1', '/ai-tools/quiz/', '/', '/admin', '', 42, null, undefined]) {
    assert.equal(acceptNext(bad), null, String(bad));
  }
});

test('nextFromUrl reads `next` only on the register and login screens', () => {
  assert.equal(nextFromUrl('https://app.iqrra.com/register?next=%2Fai-tools%2Fquiz'), '/ai-tools/quiz');
  assert.equal(nextFromUrl('https://app.iqrra.com/login?next=/evaluations'), '/evaluations');
  assert.equal(nextFromUrl('https://app.iqrra.com/classes?next=/evaluations'), null);
  assert.equal(nextFromUrl('https://app.iqrra.com/register?next=https://evil.example'), null);
  assert.equal(nextFromUrl('https://app.iqrra.com/register'), null);
  assert.equal(nextFromUrl('not a url'), null);
});

test('a stored destination round-trips, expires after a day, and is re-checked on read', () => {
  assert.equal(decodePending(encodePending('/ai-tools/quiz', NOW), NOW + 1000), '/ai-tools/quiz');
  assert.equal(decodePending(encodePending('/ai-tools/quiz', NOW), NOW + PENDING_MAX_AGE_MS + 1), null);
  assert.equal(decodePending(encodePending('/ai-tools/quiz', NOW + 10 * 60_000), NOW), null); // from the future
  assert.equal(decodePending(JSON.stringify({ path: '/admin', at: NOW }), NOW), null);
  assert.equal(decodePending('{not json', NOW), null);
  assert.equal(decodePending(null, NOW), null);
});

test('pendingAction waits for sign-in, setup and the home screen, then goes once', () => {
  const base = { user: teacher, pathname: '/', isLoading: false, gradeSetupSkipped: false, pending: '/ai-tools/quiz' as string | null | undefined };
  assert.deepEqual(pendingAction(base), { kind: 'go', path: '/ai-tools/quiz' });
  assert.deepEqual(pendingAction({ ...base, pending: undefined }), { kind: 'wait' });
  assert.deepEqual(pendingAction({ ...base, pending: null }), { kind: 'none' });
  assert.deepEqual(pendingAction({ ...base, isLoading: true }), { kind: 'wait' });
  assert.deepEqual(pendingAction({ ...base, user: null }), { kind: 'wait' });
  assert.deepEqual(pendingAction({ ...base, pathname: '/register' }), { kind: 'wait' });
  assert.deepEqual(pendingAction({ ...base, pathname: '/teacher-profile' }), { kind: 'wait' });
  assert.deepEqual(pendingAction({ ...base, user: { ...teacher, gradeIds: [], subjectIds: [] } }), { kind: 'wait' });
  assert.deepEqual(pendingAction({ ...base, user: { ...teacher, role: 'student' } }), { kind: 'discard' });
  assert.deepEqual(pendingAction({ ...base, user: { ...teacher, role: 'parent' } }), { kind: 'discard' });
});
