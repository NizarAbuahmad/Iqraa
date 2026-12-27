import { test } from 'node:test';
import assert from 'node:assert/strict';
import { matchMathFamily } from '@workspace/math-practice';
import { KB_LESSONS, getLessonById } from '../knowledgeBase.ts';
import { buildFormatQuestion } from '../ai/worksheetFormats.ts';

const build = (kind: 'match' | 'graph', id: string) => {
  const kb = getLessonById(id)!;
  return buildFormatQuestion(kind, { topic: kb.titleAr, kb, lang: 'ar', subject: 'الرياضيات', session: new Set(), points: 6 });
};

test('a unit-1 lesson of another grade or subject never gets a Grade 10 family by its id', () => {
  const leaked = KB_LESSONS.filter(l => !l.id.startsWith('kbl-math-') && /_(l[1-4]|lab)$/.test(l.id))
    .filter(l => matchMathFamily('', { ...l, titleAr: '', titleEn: '' }) !== null);
  assert.deepEqual(leaked.map(l => l.id), []);
});

test('«ارسم» is built for the Grade 10 systems lessons, not only the lab', () => {
  for (const id of ['kbl-math-s1-nccd-u1_l1', 'kbl-math-s1-nccd-u1_l2']) {
    for (let i = 0; i < 20; i++) assert.equal(build('graph', id)?.section.questions[0]!.format!.kind, 'graph', id);
  }
});

test('«صِل» is built for a lower-grade maths lesson from its own generator', () => {
  for (const id of ['kbl-g3-math-s1-nccd-u1_l1', 'kbl-g7-math-s1-nccd-u1_l4']) {
    const f = build('match', id)?.section.questions[0]!.format;
    assert.ok(f?.kind === 'match' && f.left.length >= 4, id);
  }
});

test('«صِل» never prints the same question twice', () => {
  const kb = getLessonById('kbl-g1-math-s1-nccd-u5_l2')!;
  for (let i = 0; i < 100; i++) {
    const f = buildFormatQuestion('match', { topic: kb.titleAr, kb, lang: 'en', subject: 'الرياضيات', session: new Set(), points: 6 })?.section.questions[0]!.format;
    if (f?.kind === 'match') assert.equal(new Set(f.left).size, f.left.length, f.left.join(' | '));
  }
});

test('a digital-skills GeoGebra lesson gets no maths items', () => {
  const kb = getLessonById('kbl-g6-digital-s1-nccd-u7_l1')!;
  assert.equal(matchMathFamily(kb.titleAr, kb), null);
});
