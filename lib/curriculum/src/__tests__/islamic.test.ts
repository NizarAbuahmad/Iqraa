import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ISLAMIC_ROWS, ISLAMIC_ACTIVITIES, ISLAMIC_LESSONS, activitiesForLesson, rawLesson, titleOf, lessonIdOf, unitOf,
  buildIslamicActivities, CLOZE_POOL, BLANK, type IslamicRow,
} from '../islamic/index.ts';

const tag = (r: { semester: number; key: string }) => `s${r.semester}:${r.key}`;
const rowOf = (lessonId: string) => ISLAMIC_ROWS.find(r => lessonIdOf(r) === lessonId)!;

test('nineteen rows, one per non-surah Grade 1 lesson (19), none twice, none a surah', () => {
  assert.equal(ISLAMIC_ROWS.length, 19);
  assert.equal(new Set(ISLAMIC_ROWS.map(tag)).size, 19);
  for (const r of ISLAMIC_ROWS) {
    assert.ok(rawLesson(r), tag(r));
    assert.doesNotMatch(titleOf(r), /^سور/, `${tag(r)} is a surah lesson`);
    assert.ok(lessonIdOf(r).length > 0, tag(r));
  }
});

test('every clause is a verbatim, in-order, whole piece of the lesson\'s printed main idea', () => {
  for (const r of ISLAMIC_ROWS) {
    const main = rawLesson(r).main_idea_ar;
    let from = 0;
    for (const c of r.clauses) {
      const at = main.indexOf(c, from);
      assert.ok(at >= 0, `${tag(r)}: «${c}» is not, in order, in the main idea`);
      from = at + c.length;
      assert.equal(c, c.trim(), `${tag(r)}: untrimmed clause`);
      assert.doesNotMatch(c, /[،؛.:,]$/, `${tag(r)}: «${c}» ends on punctuation`);
      assert.ok(c.split(' ').length >= 2, `${tag(r)}: «${c}» is one word`);
    }
    assert.ok(r.clauses.length >= 2, `${tag(r)} has fewer than two clauses`);
  }
});

test('a clause text is never shared by two lessons of one semester', () => {
  for (const s of [1, 2]) {
    const all = ISLAMIC_ROWS.filter(r => r.semester === s).flatMap(r => r.clauses);
    assert.equal(new Set(all).size, all.length, `semester ${s} repeats a clause`);
  }
});

test('titles are unique within a semester', () => {
  for (const s of [1, 2]) {
    const t = ISLAMIC_ROWS.filter(r => r.semester === s).map(titleOf);
    assert.equal(new Set(t).size, t.length);
  }
});

test('the cloze word is one whole word of its clause, found exactly once', () => {
  for (const r of ISLAMIC_ROWS) {
    const c = r.clauses[r.cloze.clause];
    assert.ok(c, tag(r));
    assert.equal(c!.split(' ').filter(t => t === r.cloze.word).length, 1, `${tag(r)}: «${r.cloze.word}» in «${c}»`);
  }
});

test('generic and step indices are valid; every row keeps a clause that names its lesson; only table manners has steps', () => {
  for (const r of ISLAMIC_ROWS) {
    for (const i of [...(r.generic ?? []), ...(r.steps ?? [])]) assert.ok(i >= 0 && i < r.clauses.length, tag(r));
    assert.ok(r.clauses.length - (r.generic?.length ?? 0) >= 1, `${tag(r)} has no plain clause`);
    if (r.steps) assert.ok(r.steps.length >= 3 && r.steps.every((v, k) => k === 0 || v > r.steps![k - 1]!), tag(r));
  }
  assert.deepEqual(ISLAMIC_ROWS.filter(r => r.steps).map(tag), ['s1:u3_l3']);
});

test('every wrong-word pool entry is a whole word of a clause of the lesson it names', () => {
  for (const p of CLOZE_POOL) {
    const row = ISLAMIC_ROWS.find(r => r.semester === p.semester && r.key === p.key);
    assert.ok(row, `${p.word}: no such lesson`);
    assert.ok(row!.clauses.some(c => c.split(' ').includes(p.word)), `${p.word} is not a word of ${p.key}`);
  }
});

test('six activities per lesson, 114 in all, ids unique, lesson ids match', () => {
  assert.equal(ISLAMIC_ACTIVITIES.length, 114);
  assert.equal(new Set(ISLAMIC_ACTIVITIES.map(a => a.id)).size, 114);
  assert.equal(ISLAMIC_LESSONS.length, 19);
  for (const l of ISLAMIC_LESSONS) {
    assert.equal(l.activityIds.length, 6, l.lessonId);
    assert.deepEqual(activitiesForLesson(l.lessonId).map(a => a.id), l.activityIds);
  }
});

test('three distinct choices and a valid answer on every choice activity', () => {
  for (const a of ISLAMIC_ACTIVITIES) {
    if (a.kind === 'order') continue;
    assert.equal(a.choices.length, 3, a.id);
    assert.equal(new Set(a.choices).size, 3, a.id);
    assert.ok(a.answer >= 0 && a.answer < 3, a.id);
  }
});

test('the right choice is the lesson\'s own; every wrong choice is true text from another lesson', () => {
  const titles = new Set(ISLAMIC_ROWS.map(titleOf));
  const owner = (sem: number, text: string): IslamicRow | undefined => ISLAMIC_ROWS.find(r => r.semester === sem && r.clauses.includes(text));
  for (const a of ISLAMIC_ACTIVITIES) {
    const row = rowOf(a.lessonId);
    const plain = row.clauses.filter((_, i) => !row.generic?.includes(i));
    if (a.kind === 'clause-lesson') {
      assert.equal(a.choices[a.answer], titleOf(row), a.id);
      assert.ok(plain.includes(a.clause), `${a.id}: asks a generic or foreign clause`);
      a.choices.forEach((t, i) => { if (i !== a.answer) assert.ok(titles.has(t) && t !== titleOf(row), a.id); });
    } else if (a.kind === 'lesson-clause') {
      assert.equal(a.title, titleOf(row), a.id);
      assert.ok(plain.includes(a.choices[a.answer]!), `${a.id}: the answer is not a plain clause of the lesson`);
      a.choices.forEach((c, i) => {
        if (i === a.answer) return;
        const o = owner(row.semester, c);
        assert.ok(o && tag(o) !== tag(row) && unitOf(o) !== unitOf(row), `${a.id}: wrong clause «${c}» is not another unit's clause`);
        assert.ok(!o!.generic?.includes(o!.clauses.indexOf(c)), `${a.id}: a generic clause used as a distractor`);
      });
    } else if (a.kind === 'cloze') {
      assert.equal(a.choices[a.answer], row.cloze.word, a.id);
      assert.equal(a.clause, row.clauses[row.cloze.clause], a.id);
      assert.equal(a.stem.split(BLANK).length, 2, `${a.id}: the blank must appear once`);
      assert.equal(a.stem.replace(BLANK, row.cloze.word), a.clause, a.id);
      const pool = new Set(CLOZE_POOL.map(p => p.word));
      a.choices.forEach((w, i) => {
        if (i === a.answer) return;
        assert.ok(pool.has(w) && !a.clause.split(' ').includes(w), a.id);
        const src = CLOZE_POOL.find(p => p.word === w)!;
        assert.ok(!(src.semester === row.semester && unitOf(src) === unitOf(row)), `${a.id}: wrong word from the same unit`);
      });
    } else {
      assert.deepEqual(a.steps, row.steps!.map(i => row.clauses[i]), a.id);
      assert.deepEqual([...a.shown].sort(), a.steps.map((_, i) => i), `${a.id}: shown is not a permutation`);
      assert.ok(!a.shown.every((v, k) => v === k), `${a.id}: shown is already in book order`);
    }
  }
});

test('building twice gives the same activities', () => {
  const again = ISLAMIC_ROWS.flatMap(r => buildIslamicActivities(r, ISLAMIC_ROWS));
  assert.deepEqual(again, ISLAMIC_ACTIVITIES);
});
