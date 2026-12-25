// Pins the teaching-methods advisor: every method carries a checked source, the selection rule returns a
// sensible list for every goal x length, a short session never gets a long method, and each "build" button
// points at a generator option that exists (docs/superpowers/specs/2026-12-04-teaching-methods-advisor-design.md).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  LESSON_STYLE_IDS, METHOD_GOALS, SESSION_MINUTES, TEACHING_METHODS, lessonIdFor, methodHandoff, openTarget, suggestMethods, whyLine,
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

// ---- The generator says which method sent the teacher (added 2026-12-25) ----

test('openTarget carries the method id, and the goal and length when given', () => {
  const jigsaw = TEACHING_METHODS.find(m => m.id === 'jigsaw')!;
  const plain = openTarget(jigsaw, { topic: 'x' });
  assert.equal(plain.params.method, 'jigsaw');
  assert.equal(plain.params.mGoal, undefined);
  const full = openTarget(jigsaw, { topic: 'x' }, { goal: 'apply', minutes: 45 });
  assert.equal(full.params.mGoal, 'apply');
  assert.equal(full.params.mMin, '45');
  assert.equal(full.params.topic, 'x');
});

test('methodHandoff shows the chosen method with the advisor\'s other picks', () => {
  const h = methodHandoff({ method: 'jigsaw', mGoal: 'apply', mMin: '45' }, { tool: 'activity', activityType: 'group' });
  assert.equal(h?.method.id, 'jigsaw');
  const expected = suggestMethods('apply', 45).map(m => m.id).filter(id => id !== 'jigsaw');
  assert.deepEqual(h?.others.map(m => m.id), expected);
  assert.ok(h!.others.length >= 1, 'at 45 minutes for «تطبيق» there is more than one pick');
});

test('methodHandoff has no alternatives without a valid goal and length, and never lists the method itself', () => {
  const cur = { tool: 'activity', activityType: 'group' } as const;
  assert.deepEqual(methodHandoff({ method: 'jigsaw' }, cur)?.others, []);
  assert.deepEqual(methodHandoff({ method: 'jigsaw', mGoal: 'nope', mMin: '45' }, cur)?.others, []);
  assert.deepEqual(methodHandoff({ method: 'jigsaw', mGoal: 'apply', mMin: '7' }, cur)?.others, []);
  for (const g of METHOD_GOALS) for (const m of SESSION_MINUTES) {
    const h = methodHandoff({ method: 'jigsaw', mGoal: g, mMin: String(m) }, cur);
    assert.ok(!h!.others.some(o => o.id === 'jigsaw'));
  }
});

test('methodHandoff is null for an unknown id, the other tool, or once the preset was changed', () => {
  assert.equal(methodHandoff({}, { tool: 'activity', activityType: 'group' }), null);
  assert.equal(methodHandoff({ method: 'made-up' }, { tool: 'activity', activityType: 'group' }), null);
  // jigsaw opens the activity generator, not the lesson plan
  assert.equal(methodHandoff({ method: 'jigsaw' }, { tool: 'lesson-plan', style: 'collaborative', blended: false }), null);
  // the teacher moved the activity type away from the method's preset
  assert.equal(methodHandoff({ method: 'jigsaw' }, { tool: 'activity', activityType: 'individual' }), null);
  // a lesson-plan method: other style, or two styles blended
  assert.ok(methodHandoff({ method: 'direct-instruction' }, { tool: 'lesson-plan', style: 'direct', blended: false }));
  assert.equal(methodHandoff({ method: 'direct-instruction' }, { tool: 'lesson-plan', style: 'inquiry', blended: false }), null);
  assert.equal(methodHandoff({ method: 'direct-instruction' }, { tool: 'lesson-plan', style: 'direct', blended: true }), null);
});

test('both generators render the method card and the advisor sends goal and length', () => {
  for (const file of ['app/ai-tools/activity.tsx', 'app/ai-tools/lesson-plan.tsx']) {
    const src = readFileSync(join(root, file), 'utf8');
    assert.match(src, /methodHandoff\(params,/, `${file}: reads the hand-off`);
    assert.match(src, /<MethodHandoffCard /, `${file}: draws the card`);
  }
  const advisor = readFileSync(join(root, 'app/ai-tools/teaching-methods.tsx'), 'utf8');
  assert.match(advisor, /openTarget\(method, base, shownFor/, 'advisor passes the goal and length it listed for');
});

test('the hand-off card text exists in both languages', () => {
  for (const lang of LANGS) {
    const t = getT(lang);
    for (const k of ['tmHandoffTitle', 'tmHandoffNoteActivity', 'tmHandoffNoteLesson', 'tmHandoffOthers', 'tmHandoffSwitch'] as const) {
      assert.ok(t(k).trim().length > 5, `${lang}:${k}`);
    }
  }
});
