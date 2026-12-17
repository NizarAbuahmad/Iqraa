// Pins the shape of the question-bank screen (app/ai-tools/question-bank.tsx): theme colours only, the lesson
// picked by KB id and never behind a condition, the lesson passed to the list call, no KeyboardAvoidingView,
// every qb* string in both languages, and teacher-only. How it LOOKS is checked in the browser, not here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isNonTeacherRoute } from '../routeGating.ts';
import { getT, type Lang } from '../i18n.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const src = readFileSync(join(root, 'app', 'ai-tools', 'question-bank.tsx'), 'utf8');

test('a student or parent is bounced from the screen', () => {
  assert.equal(isNonTeacherRoute('/ai-tools/question-bank'), false);
  assert.equal(isNonTeacherRoute('/profile'), true);
});

test('colour comes from the theme: no palette import, no hex, no rgba', () => {
  assert.doesNotMatch(src, /from '@\/constants\/colors'/);
  assert.doesNotMatch(src, /\bpalette\b/);
  assert.doesNotMatch(src, /#[0-9a-fA-F]{3,8}\b/);
  assert.doesNotMatch(src, /rgba?\(/);
});

test('no KeyboardAvoidingView (the root layout already lifts every screen)', () => {
  assert.doesNotMatch(src, /KeyboardAvoidingView/);
});

test('TopicSelector is mounted inside the lesson card, never behind a condition', () => {
  assert.equal((src.match(/<TopicSelector\b/g) ?? []).length, 1);
  assert.match(src, /<LessonCard[\s\S]*<TopicSelector\b[\s\S]*<\/LessonCard>/);
  assert.doesNotMatch(src, /lessonOpen\s*(\?|&&)/);
  assert.doesNotMatch(src, /(\?|&&)\s*<TopicSelector/);
  assert.match(src, /onSelectionDetail=\{pickedLesson\.onSelectionDetail\}/);
});

test('the lesson is carried by id: usePickedLesson, and that id is what the list call gets', () => {
  assert.match(src, /usePickedLesson\(/);
  assert.match(src, /questionBankApi\.list\(\{[\s\S]*?lessonId\b/);
  assert.match(src, /enabled:\s*!!lessonId/);
});

test('the screen is hidden while the flag is off', () => {
  assert.match(src, /useQuestionBankEnabled\(\)/);
  assert.match(src, /qbUnavailable/);
});

test('the 20 cap is one exported constant, and the too-many string reads it', () => {
  assert.equal((src.match(/export const BANK_COPY_LIMIT = 20;/g) ?? []).length, 1);
  assert.match(src, /t\('qbErrTooMany', BANK_COPY_LIMIT\)/);
  assert.doesNotMatch(src.replace(/export const BANK_COPY_LIMIT = 20;/, ''), /(>=|===|<=|<|>|,|\()\s*20\b/, 'the cap is read from the constant');
});

test('pick mode refreshes the evaluation and goes back; the failures that need a choice keep the selection', () => {
  assert.match(src, /invalidateQueries\(\{ queryKey: \['evaluation', targetId\] \}\)/);
  assert.match(src, /router\.back\(\)/);
  assert.match(src, /objective_required/);
  assert.match(src, /competency_required/);
  assert.match(src, /fallbackObjective\(objectiveIds\)/);
  assert.match(src, /\{ objectiveId \}/);
});

test('rows are checkboxes with aria-checked and a 44-point target', () => {
  assert.match(src, /accessibilityRole="checkbox"/);
  assert.match(src, /aria-checked=\{/);
  assert.match(src, /minHeight: 44/);
});

test('every qb* string the screen uses exists in Arabic and English', () => {
  const keys = [...new Set([...src.matchAll(/\b(qb[A-Z][A-Za-z]+)\b/g)].map(m => m[1]!))];
  assert.ok(keys.length >= 20, `only ${keys.length} qb keys found`);
  for (const lang of ['ar', 'en'] as Lang[]) {
    const t = getT(lang) as (k: string, ...a: unknown[]) => unknown;
    for (const k of keys) {
      const v = t(k, 3);
      assert.ok(typeof v === 'string' && v !== k && v.length > 0, `${lang}: ${k}`);
    }
  }
});
