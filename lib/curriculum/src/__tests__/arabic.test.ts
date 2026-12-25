// lib/curriculum/src/__tests__/arabic.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { ARABIC_ROWS, ARABIC_ACTIVITIES, ARABIC_LESSONS, activitiesForLesson, bare, SHADDA, type LetterRow, type ShaddaRow } from '../arabic/index.ts';
import { findG1ArabicSem1LessonByKbId } from '../catalogs/g1ArabicSem1.ts';
import { findG1ArabicSem2LessonByKbId } from '../catalogs/g1ArabicSem2.ts';

const letters = ARABIC_ROWS.filter((r): r is LetterRow => r.kind === 'letter');
const HARAKA = /[ً-ٰٟ]/;

test('36 lessons, 216 activities, ids unique', () => {
  assert.equal(ARABIC_ROWS.length, 36);
  assert.equal(ARABIC_ACTIVITIES.length, 216);
  assert.equal(new Set(ARABIC_ACTIVITIES.map(a => a.id)).size, 216);
});

test('every lessonId is a real lesson of the Grade 1 Arabic books, in book order', () => {
  let last = [0, 0];
  for (const r of ARABIC_ROWS) {
    const hit = findG1ArabicSem1LessonByKbId(r.lessonId) ?? findG1ArabicSem2LessonByKbId(r.lessonId);
    assert.ok(hit, `${r.key}: ${r.lessonId} is not in the catalog`);
    const m = /^u(\d+)_l(\d+)$/.exec(r.key)!;
    const cur = [Number(m[1]), Number(m[2])];
    assert.ok(cur[0]! > last[0]! || (cur[0] === last[0] && cur[1]! > last[1]!), `${r.key} is out of book order`);
    last = cur;
  }
  assert.equal(ARABIC_LESSONS.length, 36);
});

test('the seven semester 2 letters are rows u6_l3..u6_l9, in book order, with semester 2 lesson ids', () => {
  const keys = ['u6_l3', 'u6_l4', 'u6_l5', 'u6_l6', 'u6_l7', 'u6_l8', 'u6_l9'];
  const glyphs = ['خ', 'ذ', 'غ', 'ث', 'ه', 'ظ', 'ء'];
  const rows = ARABIC_ROWS.filter(r => keys.includes(r.key));
  assert.deepEqual(rows.map(r => r.key), keys);
  assert.deepEqual(rows.map(r => (r as LetterRow).glyph), glyphs);
  for (const r of rows) assert.ok(r.lessonId.startsWith('kbl-g1-arabic-s2-'), r.lessonId);
});

test('every word is vowelled, contains its letter, and sits at the position it says', () => {
  for (const r of letters) {
    const targets = [r.glyph, ...(r.alts ?? [])].map(bare);
    for (const w of r.words) {
      assert.ok(HARAKA.test(w.text), `${r.key} ${w.text} is not vowelled`);
      const b = [...bare(w.text)];
      const idx = b.map((c, i) => (targets.includes(c) ? i : -1)).filter(i => i >= 0);
      assert.ok(idx.length > 0, `${r.key}: ${w.text} lacks ${r.glyph}`);
      const ok = w.pos === 'initial' ? idx.includes(0) : w.pos === 'final' ? idx.includes(b.length - 1) : idx.some(i => i > 0 && i < b.length - 1);
      assert.ok(ok, `${r.key}: ${w.text} is not ${w.pos} for ${r.glyph}`);
    }
    assert.ok(r.words.length >= 3, `${r.key} has fewer than 3 words`);
  }
});

test('a letter that does not join forward has no initial or medial form', () => {
  for (const g of ['ا', 'د', 'ر', 'ز', 'و', 'ة', 'ذ', 'ء']) for (const r of letters.filter(x => x.glyph === g)) {
    assert.equal(r.forms.initial, undefined, `${r.key} ${g}`);
    assert.equal(r.forms.medial, undefined, `${r.key} ${g}`);
  }
  for (const g of ['ب', 'م', 'ل', 'ن', 'س', 'ف', 'ص', 'ق', 'ح', 'ت', 'ش', 'ط', 'ج', 'ض', 'ع', 'ك', 'ي', 'خ', 'غ', 'ث', 'ه', 'ظ']) for (const r of letters.filter(x => x.glyph === g)) {
    assert.ok(r.forms.initial && r.forms.medial, `${r.key} ${g} lacks a joining form`);
  }
});

test('every activity has its key among distinct choices; word-pick distractors lack the letter', () => {
  for (const a of ARABIC_ACTIVITIES) {
    assert.equal(new Set(a.choices).size, a.choices.length, a.id);
    assert.ok(a.answer >= 0 && a.answer < a.choices.length, a.id);
    if (a.kind === 'word-pick') {
      const row = letters.find(r => a.id.startsWith(`g1-${r.key}-`))!;
      const targets = [row.glyph, ...(row.alts ?? [])].map(bare);
      a.choices.forEach((c, i) => {
        const has = [...bare(c)].some(ch => targets.includes(ch));
        assert.equal(has, i === a.answer, `${a.id}: ${c}`);
      });
    }
  }
});

test('every row yields six activities; letters have 3+ words, tanween 6+ stems; no tanween stem ends in ة', () => {
  for (const r of ARABIC_ROWS) {
    assert.equal(activitiesForLesson(r.lessonId).length, 6, r.key);
    if (r.kind === 'tanween') {
      assert.ok(r.stems.length >= 6, `${r.key} has fewer than 6 stems`);
      for (const s of r.stems) assert.ok(!s.endsWith('ة'), `${r.key}: ${s} ends in ة`);
    } else assert.ok(r.words.length >= 3, r.key);
  }
});

test('every letter-find has 2 or 3 choices, and a look-alike distractor from the key\'s dot family when the taught pool has one', () => {
  const DOTS: Record<string, number> = { ب: 1, ت: 2, ن: 1, ي: 2, ج: 1, ح: 0, ش: 3, ض: 1, ص: 0, ق: 2, ف: 1, ز: 1, ر: 0, س: 0, د: 0, ل: 0, م: 0, ك: 0, ع: 0, ط: 0, ا: 0, و: 0, ة: 2, ى: 0, خ: 1, ذ: 1, غ: 1, ث: 3, ه: 0, ظ: 1, ء: 0 };
  const dotsOf = (s: string): number => {
    const d = DOTS[[...bare(s)][0]!];
    assert.notEqual(d, undefined, `no dot count for ${s}`);
    return d!;
  };
  const finds = ARABIC_ACTIVITIES.filter(x => x.kind === 'letter-find');
  // A first row with no earlier taught letter has nothing to offer and swaps its two finds for other items.
  const noPool = letters.filter(r => ARABIC_ROWS.indexOf(r) === 0).length;
  assert.equal(finds.length, (letters.length - noPool) * 2);
  for (const a of finds) {
    assert.ok(a.choices.length >= 2 && a.choices.length <= 3, `${a.id} has ${a.choices.length} choices`);
    const row = letters.find(r => a.id.startsWith(`g1-${r.key}-`))!;
    const keyDots = dotsOf(row.glyph);
    const at = ARABIC_ROWS.findIndex(r => r.key === row.key);
    // Taught pool: earlier rows' letters only; a row's own variant shapes (ى beside ا) are the key, not a distractor.
    const pool = [...letters.filter(r => ARABIC_ROWS.indexOf(r) < at).flatMap(r => [r.glyph, ...(r.alts ?? [])])]
      .filter(g => g !== row.glyph);
    const available = pool.some(g => dotsOf(g) === keyDots);
    const sameDot = a.choices.filter((_, i) => i !== a.answer).some(c => dotsOf(c) === keyDots);
    if (available) assert.ok(sameDot, `${a.id}: a same-dot distractor exists in the pool but was not chosen`);
  }
});

test('no letter-find offers one of its own row\'s alts as a choice', () => {
  for (const a of ARABIC_ACTIVITIES.filter(x => x.kind === 'letter-find')) {
    const row = letters.find(r => a.id.startsWith(`g1-${r.key}-`))!;
    for (const alt of row.alts ?? []) {
      for (const c of a.choices) assert.notEqual(bare(c).replace(/ـ/g, ''), bare(alt), `${a.id} offers ${alt}`);
    }
  }
});

test('the first lesson (no earlier letter) has no letter-find and still six activities', () => {
  const first = ARABIC_ROWS[0]!;
  const acts = ARABIC_ACTIVITIES.filter(a => a.lessonId === first.lessonId);
  assert.equal(acts.length, 6);
  assert.ok(!acts.some(a => a.kind === 'letter-find'));
});

test('activitiesForLesson returns the six of a lesson and nothing for an unknown id', () => {
  assert.equal(activitiesForLesson(ARABIC_ROWS[3]!.lessonId).length, 6);
  assert.equal(activitiesForLesson('nope').length, 0);
});

test('the shadda lesson is u7_l3 of the semester 2 book and its six words each carry a shadda', () => {
  const row = ARABIC_ROWS.find(r => r.kind === 'shadda')!;
  assert.equal(row.key, 'u7_l3');
  assert.ok(row.lessonId.startsWith('kbl-g1-arabic-s2-'));
  assert.ok(findG1ArabicSem2LessonByKbId(row.lessonId));
  assert.equal((row as ShaddaRow).words.length, 6);
  for (const w of (row as ShaddaRow).words) assert.ok(w.includes(SHADDA) && /[ً-ٟ]/.test(w), w);
});

const SEM1_LESSON = 'kbl-g1-arabic-s1-';
const sem1Activities = ARABIC_ACTIVITIES.filter(a => a.lessonId.startsWith(SEM1_LESSON));

test('semester 1 activities offer no semester 2 word', () => {
  const sem2Words = new Set(
    letters.filter(r => Number(/^u(\d+)_/.exec(r.key)![1]) >= 6).flatMap(r => r.words.map(w => w.text)),
  );
  const sem1Words = new Set(
    letters.filter(r => Number(/^u(\d+)_/.exec(r.key)![1]) < 6).flatMap(r => r.words.map(w => w.text)),
  );
  for (const a of sem1Activities.filter(x => x.kind === 'word-pick')) {
    for (const c of a.choices) {
      if (sem1Words.has(c)) continue;
      assert.ok(!sem2Words.has(c), `${a.id} offers the semester 2 word «${c}»`);
    }
  }
});

test('the 168 semester 1 activities are byte-identical to those reviewed and voiced in slices 1-2', () => {
  assert.equal(sem1Activities.length, 168);
  const json = JSON.stringify(sem1Activities.map(a => ({ id: a.id, kind: a.kind, choices: a.choices, answer: a.answer })));
  // Pins the semester 1 activities as reviewed and voiced in slices 1-2 (hash taken from commit ce773e18).
  assert.equal(
    createHash('sha256').update(json).digest('hex'),
    'a34d00429de8e605a3b43584d7ffae687cb25f13909108ebfed2b860705e8ab3',
  );
});
