// Pins the teaching-methods advisor: every method carries a checked source, the selection rule returns a
// sensible list for every goal x length, a short session never gets a long method, and each "build" button
// points at a generator option that exists (docs/superpowers/specs/2026-12-04-teaching-methods-advisor-design.md).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  LESSON_STYLE_IDS, METHOD_GOALS, SESSION_MINUTES, TEACHING_METHODS, lessonIdFor, openTarget, suggestMethods, whyLine,
} from '../teachingMethods.ts';
import { ACTIVITY_TYPE_IDS } from '../../constants/activityType.ts';
import { KB_LESSONS } from '../knowledgeBase.ts';
import { getT, type Lang } from '../i18n.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const LANGS: Lang[] = ['ar', 'en'];

test('every method has a source and the date it was checked', () => {
  for (const m of TEACHING_METHODS) {
    assert.ok(m.source.cite.trim().length > 10, `${m.id}: cite`);
    assert.match(m.source.verifiedOn, /^\d{4}-\d{2}-\d{2}$/, `${m.id}: verifiedOn`);
  }
});

test('the library is the five verified methods, in tie-break order', () => {
  assert.deepEqual(
    TEACHING_METHODS.map(m => m.id),
    ['direct-instruction', 'jigsaw', 'guided-inquiry', 'worked-examples', 'retrieval-practice'],
  );
});

test('ids are unique and fits are 0-3', () => {
  assert.equal(new Set(TEACHING_METHODS.map(m => m.id)).size, TEACHING_METHODS.length);
  for (const m of TEACHING_METHODS) {
    for (const g of METHOD_GOALS) assert.ok([0, 1, 2, 3].includes(m.fit[g]), `${m.id}.${g}`);
  }
});

test('every goal x length returns one to three methods; 25 and 45 min return two or three', () => {
  for (const g of METHOD_GOALS) {
    for (const minutes of SESSION_MINUTES) {
      const n = suggestMethods(g, minutes).length;
      assert.ok(n >= 1 && n <= 3, `${g} @ ${minutes} min returned ${n}`);
      // Only two methods hold 15 minutes, so a 15-minute list may honestly be one long.
      if (minutes >= 25) assert.ok(n >= 2, `${g} @ ${minutes} min returned ${n}`);
    }
  }
});

test('a method never appears in a session shorter than it needs', () => {
  for (const g of METHOD_GOALS) {
    for (const minutes of SESSION_MINUTES) {
      for (const m of suggestMethods(g, minutes)) assert.ok(m.minMinutes <= minutes, `${m.id} in ${minutes}`);
    }
    for (const m of suggestMethods(g, 15)) assert.ok(['worked-examples', 'retrieval-practice'].includes(m.id), `${m.id} in 15`);
  }
});

test('the same input always gives the same list, best fit first', () => {
  for (const g of METHOD_GOALS) {
    const a = suggestMethods(g, 45).map(m => m.id);
    assert.deepEqual(a, suggestMethods(g, 45).map(m => m.id));
    const fits = suggestMethods(g, 45).map(m => m.fit[g]);
    assert.deepEqual(fits, [...fits].sort((x, y) => y - x));
  }
});

test('LESSON_STYLE_IDS is the lesson-plan screen\'s own list, in its order', () => {
  const src = readFileSync(join(root, 'app', 'ai-tools', 'lesson-plan.tsx'), 'utf8');
  const m = /const STYLE_IDS = \[([^\]]+)\] as const/.exec(src);
  assert.ok(m, 'STYLE_IDS not found in lesson-plan.tsx');
  const ids = m[1]!.split(',').map(s => s.trim().replace(/['"]/g, ''));
  assert.deepEqual(ids, [...LESSON_STYLE_IDS]);
});

test('every "build" button names a real generator option, by index into the real list', () => {
  for (const m of TEACHING_METHODS) {
    const t = openTarget(m, { lessonId: 'L1', topic: 'x' });
    assert.equal(t.params.lessonId, 'L1');
    assert.equal(t.params.topic, 'x');
    if (m.opens.tool === 'lesson-plan') {
      assert.equal(t.pathname, '/ai-tools/lesson-plan');
      assert.equal(LESSON_STYLE_IDS[Number(t.params.styleIdx)], m.opens.style);
    } else {
      assert.equal(t.pathname, '/ai-tools/activity');
      assert.equal(ACTIVITY_TYPE_IDS[Number(t.params.activityTypeIdx)], m.opens.activityType);
    }
  }
});

test('openTarget keeps the carried params and never mutates them', () => {
  const base = { lessonId: 'L1' };
  openTarget(TEACHING_METHODS[0]!, base);
  assert.deepEqual(base, { lessonId: 'L1' });
});

test('whyLine quotes the lesson\'s own outcome, or its key concept, and never invents one', () => {
  assert.equal(whyLine(undefined, 'ar'), null);
  assert.equal(whyLine('no-such-lesson', 'ar'), null);
  const withObjectives = KB_LESSONS.find(l => l.objectives.some(o => o.trim()));
  assert.ok(withObjectives, 'no lesson with objectives in the KB');
  const line = whyLine(withObjectives!.id, 'ar');
  assert.ok(line && withObjectives!.objectives.some(o => o.trim() === line));
  const conceptOnly = KB_LESSONS.find(
    l => !l.objectives.some(o => o.trim()) && l.keyConceptsAr.some(c => c.trim()),
  );
  if (conceptOnly) assert.ok(conceptOnly.keyConceptsAr.some(c => c.trim() === whyLine(conceptOnly.id, 'ar')));
  // English never quotes the Arabic outcomes: it takes the English key concept.
  const en = whyLine(withObjectives!.id, 'en');
  assert.ok(en === null || withObjectives!.keyConceptsEn.some(c => c.trim() === en));
  if (en !== null) {
    const arabicScript = new RegExp('[' + String.fromCodePoint(0x0600) + '-' + String.fromCodePoint(0x06ff) + ']');
    assert.ok(!withObjectives!.objectives.some(o => o.trim() === en), 'English line is an Arabic objective');
    assert.ok(!arabicScript.test(en), 'English line contains Arabic script');
  }
});

test('every method\'s copy exists in Arabic and English', () => {
  for (const lang of LANGS) {
    const t = getT(lang);
    for (const m of TEACHING_METHODS) {
      for (const key of [m.nameKey, m.stepsKey, m.whenNotKey]) {
        const text = t(key);
        assert.ok(text && text !== key, `${lang}: ${key} missing`);
      }
    }
  }
});

test('lessonIdFor: a carried id wins, a stored pick is used only for the same topic, else nothing', () => {
  const pick = { topic: 'درس أ', lessonId: 'kb-1' };
  assert.equal(lessonIdFor('kb-9', pick, 'درس أ'), 'kb-9');
  assert.equal(lessonIdFor('kb-9', null, undefined), 'kb-9');
  assert.equal(lessonIdFor(undefined, pick, 'درس أ'), 'kb-1');
  assert.equal(lessonIdFor(undefined, pick, 'درس ب'), undefined);
  assert.equal(lessonIdFor(undefined, pick, undefined), undefined);
  assert.equal(lessonIdFor(undefined, null, 'درس أ'), undefined);
  assert.equal(lessonIdFor(undefined, { topic: 'درس أ', lessonId: null }, 'درس أ'), undefined);
});
