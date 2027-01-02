import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  ARABIC_ACTIVITIES, ARABIC_ALL_ACTIVITIES, ARABIC_ALL_LESSONS, ARABIC_RULE_ACTIVITIES, ARABIC_RULE_ROWS,
  ARABIC_AUDIO_PLAN, clipsForActivity, activitiesForLesson, audioSlug,
  TANWEEN_DAMMA, TANWEEN_FATHA, TANWEEN_KASRA,
} from '../arabic/index.ts';
import { g2ArabicSem1LessonKbId } from '../catalogs/g2ArabicSem1.ts';
import { g2ArabicSem2LessonKbId } from '../catalogs/g2ArabicSem2.ts';

const G1_FINGERPRINT = '2c90614d0593d275e5f99959675fff34051396846de983b6eacf7b722be0c885';
const strip = (s: string): string => s.replace(/[\u064B-\u0652\u0670]/g, '');
const SUN = new Set('تثدذرزسشصضطظلن'.split(''));

test('Grade 1 is byte-identical', () => {
  assert.equal(ARABIC_ACTIVITIES.length, 216);
  assert.equal(createHash('sha256').update(JSON.stringify(ARABIC_ACTIVITIES)).digest('hex'), G1_FINGERPRINT);
});

test('ten rule rows, six activities each, unique ids', () => {
  assert.equal(ARABIC_RULE_ROWS.length, 10);
  assert.equal(ARABIC_RULE_ACTIVITIES.length, 60);
  for (const r of ARABIC_RULE_ROWS) {
    assert.equal(r.items.length, 6, r.key);
    assert.equal(ARABIC_RULE_ACTIVITIES.filter(a => a.lessonId === r.lessonId).length, 6, r.key);
  }
  const ids = ARABIC_ALL_ACTIVITIES.map(a => a.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(ARABIC_ALL_ACTIVITIES.length, 216 + 60);
  assert.ok(ARABIC_RULE_ACTIVITIES.every(a => a.id.startsWith('g2-')));
});

test('lesson ids are the catalogs own and only the fourth lesson of ten units', () => {
  const want = new Set([
    ...['u1_l4', 'u2_l4', 'u3_l4', 'u4_l4', 'u5_l4'].map(k => g2ArabicSem1LessonKbId(k)),
    ...['u6_l4', 'u7_l4', 'u8_l4', 'u9_l4', 'u10_l4'].map(k => g2ArabicSem2LessonKbId(k)),
  ]);
  assert.deepEqual(new Set(ARABIC_RULE_ROWS.map(r => r.lessonId)), want);
  const g2 = ARABIC_ALL_LESSONS.filter(l => l.gradeId === 'grade-2');
  assert.equal(g2.length, 10);
  assert.equal(ARABIC_ALL_LESSONS.filter(l => l.gradeId === 'grade-1').length, 36);
  for (const l of g2) assert.equal(l.activityIds.length, 6);
  assert.equal(activitiesForLesson(ARABIC_RULE_ROWS[0]!.lessonId).length, 6);
});

test('every activity is well formed and its answer is a real choice', () => {
  for (const a of ARABIC_RULE_ACTIVITIES) {
    assert.ok(a.choices.length === 2 || a.choices.length === 3, a.id);
    assert.equal(new Set(a.choices).size, a.choices.length, a.id);
    assert.ok(a.answer >= 0 && a.answer < a.choices.length, a.id);
    assert.ok(a.prompt.length > 0 && a.reminder.length > 0, a.id);
  }
});

test('choice order is a pure function of the id (same build twice)', async () => {
  const again = (await import('../arabic/buildRules.ts')).buildRuleActivities;
  for (const r of ARABIC_RULE_ROWS) {
    assert.deepEqual(again(r), ARABIC_RULE_ACTIVITIES.filter(a => a.lessonId === r.lessonId));
  }
});

test('lam: the answer is the sun-letter rule, derived from the first letter after ال', () => {
  for (const r of ARABIC_RULE_ROWS.filter(x => x.family === 'lam')) {
    for (const it of r.items) {
      assert.equal(it.family, 'lam');
      if (it.family !== 'lam') continue;
      const w = strip(it.word);
      assert.ok(w.startsWith('ال'), it.word);
      assert.equal(SUN.has(w[2]!) ? 'sun' : 'moon', it.answer, it.word);
    }
  }
});

test('this: a noun ending in ة is feminine; a masculine noun never ends in ة', () => {
  for (const r of ARABIC_RULE_ROWS.filter(x => x.family === 'this')) {
    for (const it of r.items) {
      if (it.family !== 'this') throw new Error('family');
      const taMarbuta = strip(it.noun).endsWith('ة');
      if (taMarbuta) assert.equal(it.answer, 'f', it.noun);
      if (it.answer === 'm') assert.equal(taMarbuta, false, it.noun);
    }
  }
});

test('hamza: wasl words start with a bare ا, qat words with أ or إ; the two lists are disjoint', () => {
  for (const r of ARABIC_RULE_ROWS.filter(x => x.family === 'hamza')) {
    const seen = new Set<string>();
    for (const it of r.items) {
      if (it.family !== 'hamza') throw new Error('family');
      if (it.answer === 'wasl') assert.equal(it.word[0], 'ا', it.word);
      else assert.ok(it.word[0] === 'أ' || it.word[0] === 'إ', it.word);
      assert.ok(!seen.has(it.word), `repeated ${it.word}`);
      seen.add(it.word);
    }
    assert.ok(r.items.some(i => i.family === 'hamza' && i.answer === 'wasl'));
    assert.ok(r.items.some(i => i.family === 'hamza' && i.answer === 'qat'));
  }
});

test('the two hamza lessons share no word', () => {
  const words = ARABIC_RULE_ROWS.filter(x => x.family === 'hamza').flatMap(r => r.items.map(i => (i.family === 'hamza' ? i.word : '')));
  assert.equal(new Set(words).size, words.length);
});

test('alif-end: the two spellings differ only in the last letter, ا against ى', () => {
  for (const r of ARABIC_RULE_ROWS.filter(x => x.family === 'alif-end')) {
    for (const it of r.items) {
      if (it.family !== 'spell') throw new Error('family');
      const a = strip(it.right), b = strip(it.wrong);
      assert.equal(a.length, b.length, it.right);
      assert.equal(a.slice(0, -1), b.slice(0, -1), it.right);
      assert.deepEqual([a.at(-1), b.at(-1)].sort(), ['ا', 'ى'].sort(), it.right);
    }
  }
});

test('ta-ha: the two spellings differ in exactly one place, ة against ه', () => {
  for (const r of ARABIC_RULE_ROWS.filter(x => x.family === 'ta-ha')) {
    for (const it of r.items) {
      if (it.family !== 'spell') throw new Error('family');
      const a = strip(it.right), b = strip(it.wrong);
      assert.equal(a.length, b.length, it.right);
      const diff = [...a].map((c, i) => [c, b[i]!]).filter(([x, y]) => x !== y);
      assert.equal(diff.length, 1, it.right);
      assert.deepEqual([...diff[0]!].sort(), ['ة', 'ه'].sort(), it.right);
    }
  }
});

test('alif-silent: the wrong spelling is the right one with an extra ا put in', () => {
  for (const r of ARABIC_RULE_ROWS.filter(x => x.family === 'alif-silent')) {
    for (const it of r.items) {
      if (it.family !== 'spell') throw new Error('family');
      const a = strip(it.right), b = strip(it.wrong);
      const ok = [...b].some((c, i) => c === 'ا' && b.slice(0, i) + b.slice(i + 1) === a);
      assert.ok(ok, `${it.right} / ${it.wrong}`);
    }
  }
});

test('no lesson lists a wrong spelling that is another item\'s right one', () => {
  for (const r of ARABIC_RULE_ROWS) {
    const rights = new Set(r.items.flatMap(i => (i.family === 'spell' ? [strip(i.right)] : [])));
    for (const i of r.items) if (i.family === 'spell') assert.ok(!rights.has(strip(i.wrong)), i.wrong);
  }
});

test('tanween: the answer carries exactly the asked mark and the others the other two', () => {
  const MARK = { damma: TANWEEN_DAMMA, fatha: TANWEEN_FATHA, kasra: TANWEEN_KASRA } as const;
  for (const a of ARABIC_RULE_ACTIVITIES.filter(x => x.family === 'tanween')) {
    assert.equal(a.choices.length, 3);
    const marks = a.choices.map(c => (['damma', 'fatha', 'kasra'] as const).filter(m => c.includes(MARK[m])));
    assert.ok(marks.every(m => m.length === 1), a.id);
    assert.equal(new Set(marks.map(m => m[0])).size, 3, a.id);
    assert.ok(a.prompt.includes('تَنْوِينُ'), a.id);
  }
});

test('no wrong spelling is a real word we know of', () => {
  const KNOWN_WORDS = ['عصى', 'إلا', 'كتابة', 'رحمان', 'إله', 'الله', 'هنا', 'متى', 'حتى', 'موسى', 'هدى', 'دنيا', 'قلم', 'وجه', 'بيت'];
  for (const r of ARABIC_RULE_ROWS) {
    for (const it of r.items) {
      if (it.family === 'spell') assert.ok(!KNOWN_WORDS.includes(strip(it.wrong)), it.wrong);
    }
  }
});

test('answer position: a two-choice lesson never puts the answer on one side or strictly alternates', () => {
  const lessons = new Set(ARABIC_RULE_ACTIVITIES.filter(a => a.choices.length === 2).map(a => a.lessonId));
  assert.equal(lessons.size, 9);
  for (const id of lessons) {
    const s = ARABIC_RULE_ACTIVITIES.filter(a => a.lessonId === id).map(a => a.answer);
    assert.ok(s.some((v, i) => i > 0 && v === s[i - 1]), `${id}: ${s.join('')} never repeats`);
    assert.ok(s.some((v, i) => i > 0 && v !== s[i - 1]), `${id}: ${s.join('')} never changes`);
    assert.ok(s.filter(v => v === 0).length >= 2 && s.filter(v => v === 1).length >= 2, `${id}: ${s.join('')}`);
  }
});

test('no reminder of a spelling lesson prints the right spelling of one of its items', () => {
  for (const r of ARABIC_RULE_ROWS.filter(x => x.items.some(i => i.family === 'spell'))) {
    const rem = strip(r.reminder);
    for (const i of r.items) if (i.family === 'spell') assert.ok(!rem.includes(strip(i.right)), `${r.key}: ${i.right}`);
  }
});

test('punct: a comma item is a vocative with text after the blank, an exclamation item ends on the blank', () => {
  for (const r of ARABIC_RULE_ROWS.filter(x => x.family === 'punct')) {
    for (const it of r.items) {
      if (it.family !== 'punct') throw new Error('family');
      assert.ok(it.sentence.includes('_____'), it.sentence);
      if (it.answer === 'comma') {
        assert.ok(it.sentence.startsWith('يَا') && !it.sentence.endsWith('_____'), it.sentence);
      }
      else assert.ok(it.sentence.endsWith('_____') && it.sentence.startsWith('مَا'), it.sentence);
    }
    assert.ok(r.items.some(i => i.family === 'punct' && i.answer === 'comma'));
    assert.ok(r.items.some(i => i.family === 'punct' && i.answer === 'excl'));
  }
});

test('audio plan: Grade 2 words are in the plan, slugs unique, punct items say nothing', () => {
  assert.equal(new Set(ARABIC_AUDIO_PLAN.map(c => c.slug)).size, ARABIC_AUDIO_PLAN.length);
  for (const c of ARABIC_AUDIO_PLAN) assert.equal(audioSlug(c.text), c.slug);
  for (const a of ARABIC_RULE_ACTIVITIES) {
    const slugs = clipsForActivity(a);
    if (a.family === 'punct') assert.equal(slugs.length, 0, a.id);
    else assert.ok(slugs.length > 0, a.id);
    for (const s of slugs) assert.ok(ARABIC_AUDIO_PLAN.some(c => c.slug === s), a.id);
  }
});

test('a speaker is planned for both choices only where the two differ in sound (tanween)', () => {
  for (const a of ARABIC_RULE_ACTIVITIES) assert.equal(a.sayChoices, a.family === 'tanween', a.id);
});
