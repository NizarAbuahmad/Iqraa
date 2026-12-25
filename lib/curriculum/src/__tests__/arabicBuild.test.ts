// lib/curriculum/src/__tests__/arabicBuild.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bare, orderFor, buildActivities, FATHA, DAMMA, SHADDA, type ShaddaRow, type LetterRow, type TanweenRow, type Row } from '../arabic/index.ts';

const mk = (key: string, glyph: string, words: LetterRow['words'], syllables = true): LetterRow => ({
  kind: 'letter', key, lessonId: `kbl-g1-arabic-s1-nccd-${key}`, glyph, name: glyph,
  forms: { isolated: glyph, initial: `${glyph}ـ`, medial: `ـ${glyph}ـ`, final: `ـ${glyph}` }, words, syllables,
});
const ROWS: Row[] = [
  mk('u1_l6', 'ب', [{ text: 'بَيْتٌ', pos: 'initial' }, { text: 'كَبِيرٌ', pos: 'medial' }, { text: 'عِنَبٌ', pos: 'final' }]),
  mk('u1_l7', 'م', [{ text: 'مَاءٌ', pos: 'initial' }, { text: 'سَمَكٌ', pos: 'medial' }, { text: 'قَلَمٌ', pos: 'final' }]),
  mk('u2_l3', 'ل', [{ text: 'لَيْمُونٌ', pos: 'initial' }, { text: 'قَلَمٌ', pos: 'medial' }, { text: 'جَمَلٌ', pos: 'final' }]),
];

test('bare strips harakat and tatweel and folds alif forms', () => {
  assert.equal(bare('أَسَدٌ'), 'اسد');
  assert.equal(bare('ـبـ'), 'ب');
});

test('orderFor is a deterministic permutation', () => {
  for (const n of [2, 3, 4]) {
    const a = orderFor('x-1', n);
    assert.deepEqual(a, orderFor('x-1', n));
    assert.deepEqual([...a].sort((x, y) => x - y), Array.from({ length: n }, (_, i) => i));
  }
});

test('a letter row builds six activities with the key among the choices exactly once', () => {
  const acts = buildActivities(ROWS[2]!, ROWS);
  assert.equal(acts.length, 6);
  assert.equal(new Set(acts.map(a => a.id)).size, 6);
  for (const a of acts) {
    assert.equal(new Set(a.choices).size, a.choices.length, `${a.id} repeats a choice`);
    assert.ok(a.choices.length >= 2 && a.choices.length <= 3, a.id);
    assert.ok(a.answer >= 0 && a.answer < a.choices.length, a.id);
  }
  const find = acts.find(a => a.kind === 'letter-find')!;
  assert.equal(find.choices[find.answer], 'ل');
  const syl = acts.filter(a => a.kind === 'syllable');
  assert.equal(syl.length, 2);
  assert.equal(syl[0]!.choices[syl[0]!.answer], `ل${FATHA}`);
  assert.equal(syl[1]!.choices[syl[1]!.answer], `ل${DAMMA}`);
});

test('a first row with an alt and no earlier letter swaps both finds for word or position items', () => {
  const F = mkAlt('f', 'ا', [{ text: 'أَسَدٌ', pos: 'initial' }, { text: 'بَابٌ', pos: 'medial' }, { text: 'عَصَا', pos: 'final' }, { text: 'مُوسَى', pos: 'final' }], ['ى'], false);
  const acts = buildActivities(F, [F, B]);
  assert.equal(acts.length, 6);
  assert.ok(!acts.some(a => a.kind === 'letter-find'));
  assertIds(F, acts);
});

test('letter-find never offers a letter that is not yet taught', () => {
  const acts = buildActivities(ROWS[0]!, ROWS).filter(a => a.kind === 'letter-find');
  for (const a of acts) for (const c of a.choices) assert.ok(c.includes('ب'), `${a.id}: ${c}`);
});

test('a tanween row builds six forms-of-one-stem questions', () => {
  const row: TanweenRow = { kind: 'tanween', key: 'u2_l6', lessonId: 'kbl-g1-arabic-s1-nccd-u2_l6', name: 'تنوين الضم', mark: 'damma',
    stems: ['كِتَاب', 'قَلَم', 'وَلَد', 'بَاب', 'بَيْت', 'نَهْر'] };
  const acts = buildActivities(row, [row]);
  assert.equal(acts.length, 6);
  for (const a of acts) {
    assert.equal(a.kind, 'syllable');
    assert.equal(a.choices.length, 3);
    assert.ok(a.choices[a.answer]!.endsWith('ٌ'));
  }
});

// ---- Binding rules: fixtures with alts, a later row, a row without syllables ----

const mkAlt = (key: string, glyph: string, words: LetterRow['words'], alts?: string[], syllables = true): LetterRow => ({
  ...mk(key, glyph, words, syllables), ...(alts ? { alts } : {}),
});
const baseOf = (c: string): string => bare(c).replace(/ـ/g, '');

const B = mkAlt('b', 'ب', [{ text: 'بَيْتٌ', pos: 'initial' }, { text: 'كَبِيرٌ', pos: 'medial' }, { text: 'عِنَبٌ', pos: 'final' }]);
const A = mkAlt('a', 'ا', [{ text: 'أَسَدٌ', pos: 'initial' }, { text: 'مَاءٌ', pos: 'medial' }, { text: 'عَصَا', pos: 'final' }], ['أ', 'إ']);
const M = mkAlt('m', 'م', [{ text: 'مَاءٌ', pos: 'initial' }, { text: 'سَمَكٌ', pos: 'medial' }, { text: 'مَكْتَبَةٌ', pos: 'initial' }]);
const N = mkAlt('n', 'ن', [{ text: 'نَهْرٌ', pos: 'initial' }, { text: 'سَنَةٌ', pos: 'medial' }, { text: 'لَبَنٌ', pos: 'final' }], ['ں']);
const H = mkAlt('h', 'ه', [{ text: 'هِلَالٌ', pos: 'initial' }, { text: 'نَهْرٌ', pos: 'medial' }, { text: 'وَجْهٌ', pos: 'final' }], ['ة']);
const TH = mkAlt('th', 'ث', [{ text: 'ثَوْبٌ', pos: 'initial' }], ['ڽ']); // never taught before the rows above
const Z = mkAlt('z', 'ظ', [{ text: 'ظَهْرٌ', pos: 'initial' }, { text: 'نَظَرٌ', pos: 'initial' }], undefined, false);
const TABLE: Row[] = [B, A, M, N, H, TH, Z];

function assertIds(row: Row, acts: ReturnType<typeof buildActivities>): void {
  const seen: Record<string, number> = {};
  for (const a of acts) {
    const m = new RegExp(`^g1-${row.key}-([a-z-]+)-(\\d+)$`).exec(a.id);
    assert.ok(m, `bad id ${a.id}`);
    assert.equal(m![1], a.kind, a.id);
    seen[a.kind] = (seen[a.kind] ?? 0) + 1;
    assert.equal(Number(m![2]), seen[a.kind], `${a.id} is not ${seen[a.kind]} of its kind`);
  }
}

test('ids are g1-<key>-<kind>-<i> and i counts per kind from 1', () => {
  assert.deepEqual(buildActivities(A, TABLE).map(a => a.id).sort(), [
    'g1-a-letter-find-1', 'g1-a-letter-find-2', 'g1-a-position-1', 'g1-a-syllable-1', 'g1-a-syllable-2', 'g1-a-word-pick-1',
  ]);
  // no syllables and one word position: the four tail items are all word-picks
  assert.deepEqual(buildActivities(Z, TABLE).map(a => a.id), [
    'g1-z-letter-find-1', 'g1-z-letter-find-2', 'g1-z-word-pick-1', 'g1-z-word-pick-2', 'g1-z-word-pick-3', 'g1-z-word-pick-4',
  ]);
  for (const r of TABLE) {
    const acts = buildActivities(r, TABLE);
    assert.equal(acts.length, 6, r.key);
    assertIds(r, acts);
  }
});

test('position: word is one of the row words, choices fixed, answer is the word position', () => {
  let seen = 0;
  for (const r of TABLE.filter((x): x is LetterRow => x.kind === 'letter')) {
    for (const a of buildActivities(r, TABLE)) {
      if (a.kind !== 'position') continue;
      seen++;
      const w = r.words.find(x => x.text === a.word);
      assert.ok(w, `${a.id}: ${a.word} is not a word of ${r.key}`);
      assert.deepEqual(a.choices, ['initial', 'medial', 'final']);
      assert.equal(a.choices[a.answer], w!.pos);
    }
  }
  // B is first in the table (no earlier letter), so its two finds became position items: 3 there, 1 each for A, M, N, H.
  assert.equal(seen, 7);
  // a row with no variety of position never gets a position item
  assert.ok(buildActivities(Z, TABLE).every(a => a.kind !== 'position'));
});

test('word-pick: the row word is among the choices and every distractor lacks the letter', () => {
  let seen = 0;
  for (const r of TABLE.filter((x): x is LetterRow => x.kind === 'letter')) {
    const letters = [r.glyph, ...(r.alts ?? [])].map(bare);
    for (const a of buildActivities(r, TABLE)) {
      if (a.kind !== 'word-pick') continue;
      seen++;
      const target = a.choices[a.answer]!;
      assert.ok(r.words.some(w => w.text === target), `${a.id}: key ${target} is not a word of ${r.key}`);
      assert.ok(letters.some(l => bare(target).includes(l)), `${a.id}: key lacks the letter`);
      a.choices.forEach((c, i) => {
        if (i !== a.answer) for (const l of letters) assert.ok(!bare(c).includes(l), `${a.id}: ${c} holds ${l}`);
      });
      assert.equal(new Set(a.choices).size, a.choices.length);
    }
  }
  assert.ok(seen >= 7);
});

test('word-pick: an alt counts as the target letter', () => {
  // Only م supplies words; مَكْتَبَةٌ holds the alt ة but not ه, so it must be kept out; مَاءٌ is the only fit.
  const acts = buildActivities(H, [M, H]).filter(a => a.kind === 'word-pick');
  assert.ok(acts.length >= 1);
  for (const a of acts) {
    assert.ok(!a.choices.includes('مَكْتَبَةٌ'), a.id);
    assert.equal(a.choices.length, 3, a.id); // target + مَاءٌ + سَمَكٌ
  }
  // a row word holding ONLY the alt (no ه) is a valid key, and another word holding the alt is no distractor
  const hAlt = mkAlt('h2', 'ه', [{ text: 'مَدْرَسَةٌ', pos: 'final' }, { text: 'هِلَالٌ', pos: 'final' }], ['ة']);
  assert.ok(!bare('مَدْرَسَةٌ').includes('ه'), 'fixture: the word holds only the alt');
  const picks = buildActivities(hAlt, [M, hAlt]).filter(a => a.kind === 'word-pick');
  const onAlt = picks.filter(a => a.choices[a.answer] === 'مَدْرَسَةٌ');
  assert.ok(onAlt.length >= 1, 'the alt-only word is used as a key');
  for (const a of onAlt) assert.ok(!a.choices.includes('مَكْتَبَةٌ'), a.id);
  for (const a of picks) {
    assert.ok(hAlt.words.some(w => w.text === a.choices[a.answer]), a.id);
    assert.ok(!a.choices.includes('مَكْتَبَةٌ'), a.id);
  }
});

test('letter-find on later rows offers only taught letters and respects the alts', () => {
  const letters = TABLE.filter((x): x is LetterRow => x.kind === 'letter');
  for (let i = 1; i < letters.length; i++) {
    const r = letters[i]!;
    const taught = new Set(letters.slice(0, i + 1).flatMap(x => [x.glyph, ...(x.alts ?? [])].map(baseOf)));
    const own = new Set([r.glyph, ...(r.alts ?? [])].map(baseOf));
    for (const a of buildActivities(r, TABLE)) {
      if (a.kind !== 'letter-find') continue;
      assert.equal(a.choices.length, Math.min(3, i + 1), a.id);
      for (const c of a.choices) assert.ok(taught.has(baseOf(c)), `${a.id}: ${c} is not taught`);
      const keys = a.choices.filter(c => own.has(baseOf(c)));
      assert.equal(keys.length, 1, `${a.id}: the key letter (or its alt) is offered ${keys.length} times`);
      assert.equal(a.choices[a.answer], a.form === 'isolated' ? r.forms.isolated : (r.forms.initial ?? r.forms.final));
    }
  }
  // the untaught ث and its alt never show in earlier rows
  for (const r of [B, A, M, N, H]) {
    for (const a of buildActivities(r, TABLE)) {
      if (a.kind === 'letter-find') for (const c of a.choices) assert.ok(!/[ثڽ]/.test(c), `${a.id}: ${c}`);
    }
  }
  // the target's own alt is not offered beside it
  for (const a of buildActivities(N, TABLE)) if (a.kind === 'letter-find') assert.ok(!a.choices.includes('ں'), a.id);
});

test('letter-find prefers a distractor from the key dot family', () => {
  for (const a of buildActivities(N, TABLE)) {
    if (a.kind === 'letter-find') assert.ok(a.choices.some(c => baseOf(c) === 'ب'), `${a.id}: ${a.choices}`);
  }
});

test('letter-find uses the same form for the distractors', () => {
  const ctx = buildActivities(M, TABLE).find(a => a.kind === 'letter-find' && a.form === 'contextual')!;
  for (const c of ctx.choices) assert.ok(c.includes('ـ'), c);
});

test('tanween rows of every mark key the form that carries the mark', () => {
  const stems = ['كِتَاب', 'قَلَم', 'عَصَا', 'بَاب', 'بَيْت', 'نَهْر'];
  const marks = { damma: 'ٌ', fatha: 'ً', kasra: 'ٍ' } as const;
  for (const mark of ['damma', 'fatha', 'kasra'] as const) {
    const row: TanweenRow = { kind: 'tanween', key: `t_${mark}`, lessonId: `kbl-g1-arabic-s1-nccd-t_${mark}`, name: mark, mark, stems };
    const acts = buildActivities(row, [row]);
    assert.equal(acts.length, 6);
    acts.forEach((a, k) => {
      assert.equal(a.kind, 'syllable');
      if (a.kind !== 'syllable') return;
      assert.equal(a.id, `g1-t_${mark}-syllable-${k + 1}`);
      assert.equal(a.ask, mark);
      const stem = stems[k]!;
      const want = {
        damma: stem + marks.damma,
        fatha: stem + marks.fatha + (stem.endsWith('ا') ? '' : 'ا'),
        kasra: stem + marks.kasra,
      };
      assert.deepEqual([...a.choices].sort(), [want.damma, want.fatha, want.kasra].sort(), a.id);
      assert.equal(a.choices[a.answer], want[mark], a.id);
    });
    // the stem ending in ا takes the fatha mark alone
    const alone = acts[2]!;
    assert.equal(alone.kind, 'syllable');
    const choices: string[] = alone.choices;
    if (mark === 'fatha') assert.equal(choices[alone.answer], 'عَصَاً');
    else assert.ok(choices.includes('عَصَاً'));
  }
});

test('buildActivities is deterministic', () => {
  const tan: TanweenRow = { kind: 'tanween', key: 't1', lessonId: 'kbl-g1-arabic-s1-nccd-t1', name: 't', mark: 'kasra',
    stems: ['كِتَاب', 'قَلَم', 'عَصَا', 'بَاب', 'بَيْت', 'نَهْر'] };
  for (const r of [...TABLE, tan]) assert.deepEqual(buildActivities(r, [...TABLE, tan]), buildActivities(r, [...TABLE, tan]), r.key);
});

test('a shadda row builds six shadda-pick items: one choice carries a shadda, the others none and are taught words', () => {
  const row: ShaddaRow = { kind: 'shadda', key: 'u7_l3', lessonId: 'kbl-x', words: ['جَدَّةٌ', 'قِطَّةٌ', 'سُلَّمٌ', 'مُعَلِّمٌ', 'حَمَّامٌ', 'كُرَّاسَةٌ'] };
  const acts = buildActivities(row, [...ROWS, row]);
  assert.equal(acts.length, 6);
  assert.equal(new Set(acts.map(a => a.id)).size, 6);
  const taught = new Set(ROWS.flatMap(r => (r.kind === 'letter' ? r.words.map(w => w.text) : [])));
  acts.forEach((a, k) => {
    assert.equal(a.kind, 'shadda-pick');
    assert.equal(a.choices.length, 3);
    assert.equal(new Set(a.choices).size, 3);
    assert.equal(a.choices[a.answer], row.words[k]);
    a.choices.forEach((c, i) => {
      assert.equal(c.includes(SHADDA), i === a.answer, `${a.id}: ${c}`);
      if (i !== a.answer) assert.ok(taught.has(c), `${a.id}: ${c} is not a taught word`);
    });
  });
  assert.deepEqual(acts, buildActivities(row, [...ROWS, row]));
});
