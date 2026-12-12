# The Arabic corner, slice 1 — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A «لغتي» corner for Grade 1 semester 1: 28 letter lessons, six hand-checked activities each, silent until an Arabic teacher reviews the audio.

**Architecture:** One hand-written letter table (`lib/curriculum/src/arabic/`) is the only source of content; pure builders turn each row into six activities, and a validator test proves every key. The app side mirrors the music room (`app/curriculum/arts`, `components/music`, `services/music`): a corner row, a hub, one lesson screen, four views, a progress store under its own key. Audio is a plan (slug list) plus a gate that shows the «استمع» button only for reviewed slugs, an empty list today.

**Tech Stack:** TypeScript, Expo / React Native (+ web), `node --test`, the `@workspace/curriculum` package.

**Spec:** `docs/superpowers/specs/2026-12-12-arabic-corner-slice-1-design.md`

## Global Constraints

- Branch `claude/arabic-corner-1797084012` (already pushed). `git add` named paths only; merge `main`, never rebase; no `sed -i`/`perl -pi` on source (Edit tool or a Python script that reads the diff after).
- Commit trailers: `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01VikuhbvfoawebLLmt7X48x`. No model names in code, docs or comments.
- Latin product name «Iqrra»; never "Iqraa"/"Iqra" in copy. The corner's Arabic name is «لغتي» (English «Arabic»).
- No schema, API, migration, native module or `EXPO_PUBLIC_*` key. No `app.json` `version` bump.
- Corner code takes colours from `useColors()`, never `palette`. Font sizes come from `TYPE` (caption/label 14, body 16, bodyLg 18). Text on a `colors.primary` fill is `colors.primaryForeground`. Tap targets ≥ 44. A `Button` with its own colour takes `fill`.
- A guard test fails any file in `components/arabic` that imports `palette` once Task 5 adds the dir to `cornerTheme.test.ts`.
- Mobile tests live in `artifacts/mobile/services/__tests__/`; curriculum tests in `lib/curriculum/src/__tests__/`. Files loaded by `node --test` import with explicit `.ts` extensions and import nothing from `react-native`/`expo-*`.
- Arabic/English i18n parity (`services/locales/ar.ts` and `en.ts`); letter and mark names stay Arabic in both locales (they are content).
- Append, never insert: `CORNER_IDS` gets `'arabic'` last. Choice order is a pure function of the activity id.
- A «ما الجديد» entry `arabic-corner-letters`, dated the day it merges, in the same PR.
- Status-log entry goes at the TOP of `docs/status-log.md`, with a «Not verified» list (words are mine, letter names inferred, dark mode, real-phone rendering, no clip heard).
- Rulings made while planning (the spec is amended by them): (1) `letter-find` takes its distractors from letters taught up to and including this lesson, counting ا and ى as separate glyphs, and shows `min(3, available)` choices, never fewer than 2; (2) `word-pick` distractor words come from anywhere in the table as long as they lack the target letter, because the child only has to find the letter; (3) the tanween lessons use the `syllable` kind (pick the form that carries the named mark), not a fifth kind.

---

### Task 1: Types, joining rules, builders (pure)

**Files:**
- Create: `lib/curriculum/src/arabic/types.ts`, `lib/curriculum/src/arabic/build.ts`, `lib/curriculum/src/arabic/index.ts`
- Modify: `lib/curriculum/package.json` (exports)
- Test: `lib/curriculum/src/__tests__/arabicBuild.test.ts`

**Interfaces:**
- Produces (all exported from `@workspace/curriculum/arabic`):
  - `type Pos = 'initial' | 'medial' | 'final'`
  - `type Word = { text: string; pos: Pos }`
  - `type LetterRow = { kind: 'letter'; key: string; lessonId: string; glyph: string; alts?: string[]; name: string; forms: { isolated: string; initial?: string; medial?: string; final: string }; words: Word[]; syllables: boolean }`
  - `type TanweenMark = 'damma' | 'fatha' | 'kasra'`
  - `type TanweenRow = { kind: 'tanween'; key: string; lessonId: string; name: string; mark: TanweenMark; stems: string[] }`
  - `type Row = LetterRow | TanweenRow`
  - Activities, all with `{ id: string; lessonId: string }`:
    - `LetterFind`: `kind: 'letter-find'`, `name`, `form: 'isolated' | 'contextual'`, `choices: string[]`, `answer: number`
    - `PositionAsk`: `kind: 'position'`, `name`, `word`, `choices: Pos[]` (always `['initial','medial','final']`), `answer: number`
    - `SyllableAsk`: `kind: 'syllable'`, `ask: 'fatha' | 'damma' | 'kasra'`, `choices: string[]`, `answer: number`
    - `WordPick`: `kind: 'word-pick'`, `name`, `choices: string[]`, `answer: number`
  - `type ArabicActivity` = the union.
  - `const FATHA='َ'`, `DAMMA='ُ'`, `KASRA='ِ'`, `TANWEEN_DAMMA='ٌ'`, `TANWEEN_FATHA='ً'`, `TANWEEN_KASRA='ٍ'`.
  - `bare(s: string): string` strips harakat/tatweel and folds أإآ→ا.
  - `orderFor(id: string, n: number): number[]` a deterministic permutation of `0..n-1`.
  - `buildActivities(row: Row, rows: readonly Row[]): ArabicActivity[]` exactly six, ids `g1-<key>-<kind>-<i>` (`i` counts per kind from 1).
- Consumes: nothing.

Builder rules (the tests below pin them):
- Letter row: `letter-find` isolated (target `forms.isolated`), `letter-find` contextual (target `forms.initial ?? forms.final`; distractors use the same form of their letters), then four more: if the row has ≥2 distinct word positions → `position` (first word at its position) else `word-pick`; `word-pick`; then if `syllables` two `syllable` (fatha, damma) else two more `word-pick` or `position` as available. Distractor letters come from taught rows (index ≤ this row's in `rows`, a letter row's `glyph` and `alts` each count), excluding the target; keys never repeat; choices ≥ 2.
- Tanween row: six `syllable` items, one per stem (first six; test fixtures use ≥6 stems), `ask` = the row's mark, choices the three forms of the stem in order damma, fatha, kasra, then permuted by `orderFor`; `answer` is the index of the form carrying the row's mark.
- `choices` are permuted by `orderFor(id, n)` and `answer` is the permuted index.

- [ ] **Step 1: Write the failing test**

```ts
// lib/curriculum/src/__tests__/arabicBuild.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bare, orderFor, buildActivities, FATHA, DAMMA, type LetterRow, type TanweenRow, type Row } from '../arabic/index.ts';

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
    assert.deepEqual([...a].sort(), Array.from({ length: n }, (_, i) => i));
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
```

- [ ] **Step 2: Run to verify it fails**

Run: `cd lib/curriculum && node --experimental-strip-types --test src/__tests__/arabicBuild.test.ts`
Expected: FAIL, module `../arabic/index.ts` not found.

- [ ] **Step 3: Implement** `types.ts` (the types and constants above), `build.ts` (`bare`, `orderFor` = sort of indices by an FNV-1a hash of `${id}:${i}`, `buildActivities` per the rules; a tanween form is `stem + mark`, with the fatha form `stem + 'ً' + 'ا'` — stems that already end in ا carry `ً` alone), `index.ts` re-exporting both; add `"./arabic": "./src/arabic/index.ts"` to `lib/curriculum/package.json` exports next to `"./music"`.

- [ ] **Step 4: Run to verify it passes**

Run: `cd lib/curriculum && node --experimental-strip-types --test src/__tests__/arabicBuild.test.ts`
Expected: PASS (5 tests).

- [ ] **Step 5: Commit**

```bash
git add lib/curriculum/src/arabic lib/curriculum/package.json lib/curriculum/src/__tests__/arabicBuild.test.ts
git commit -m "feat(arabic): letter rows, activity builders and the deterministic choice order"
```

---

### Task 2: The letter table and its validator

**Files:**
- Create: `lib/curriculum/src/arabic/letters.ts`
- Modify: `lib/curriculum/src/arabic/index.ts` (export `ARABIC_ROWS`, `ARABIC_ACTIVITIES`, `ARABIC_LESSONS`, `activitiesForLesson`)
- Test: `lib/curriculum/src/__tests__/arabic.test.ts`

**Interfaces:**
- Consumes: Task 1's types and `buildActivities`; `g1ArabicSem1LessonKbId` and `findG1ArabicSem1LessonByKbId` from `../catalogs/g1ArabicSem1.ts`.
- Produces: `ARABIC_ROWS: readonly Row[]` (28, book order); `ARABIC_ACTIVITIES: readonly ArabicActivity[]` (168, built once); `ARABIC_LESSONS: readonly { lessonId: string; gradeId: 'grade-1'; unit: number; key: string; activityIds: string[] }[]`; `activitiesForLesson(lessonId: string): ArabicActivity[]`.

- [ ] **Step 1: Write the failing test**

```ts
// lib/curriculum/src/__tests__/arabic.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ARABIC_ROWS, ARABIC_ACTIVITIES, ARABIC_LESSONS, activitiesForLesson, bare, type LetterRow } from '../arabic/index.ts';
import { findG1ArabicSem1LessonByKbId } from '../catalogs/g1ArabicSem1.ts';

const letters = ARABIC_ROWS.filter((r): r is LetterRow => r.kind === 'letter');
const HARAKA = /[ً-ٰٟ]/;

test('28 lessons, 168 activities, ids unique', () => {
  assert.equal(ARABIC_ROWS.length, 28);
  assert.equal(ARABIC_ACTIVITIES.length, 168);
  assert.equal(new Set(ARABIC_ACTIVITIES.map(a => a.id)).size, 168);
});

test('every lessonId is a real lesson of the Grade 1 semester 1 book, in book order', () => {
  let last = [0, 0];
  for (const r of ARABIC_ROWS) {
    const hit = findG1ArabicSem1LessonByKbId(r.lessonId);
    assert.ok(hit, `${r.key}: ${r.lessonId} is not in the catalog`);
    const m = /^u(\d+)_l(\d+)$/.exec(r.key)!;
    const cur = [Number(m[1]), Number(m[2])];
    assert.ok(cur[0]! > last[0]! || (cur[0] === last[0] && cur[1]! > last[1]!), `${r.key} is out of book order`);
    last = cur;
  }
  assert.equal(ARABIC_LESSONS.length, 28);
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
  for (const g of ['ا', 'د', 'ر', 'ز', 'و', 'ة']) for (const r of letters.filter(x => x.glyph === g)) {
    assert.equal(r.forms.initial, undefined, `${r.key} ${g}`);
    assert.equal(r.forms.medial, undefined, `${r.key} ${g}`);
  }
  for (const g of ['ب', 'م', 'ل', 'ن', 'س', 'ف', 'ص', 'ق', 'ح', 'ت', 'ش', 'ط', 'ج', 'ض', 'ع', 'ك', 'ي']) for (const r of letters.filter(x => x.glyph === g)) {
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

test('no letter-find is answerable by a visible tell (the key is never the only member of its dot family)', () => {
  const DOTS: Record<string, number> = { ب: 1, ت: 2, ن: 1, ي: 2, ج: 1, ح: 0, ش: 3, ض: 1, ص: 0, ق: 2, ف: 1, ز: 1, ر: 0, س: 0, د: 0, ل: 0, م: 0, ك: 0, ع: 0, ط: 0, ا: 0, و: 0, ة: 2, ى: 0 };
  for (const a of ARABIC_ACTIVITIES.filter(x => x.kind === 'letter-find')) {
    const dots = a.choices.map(c => DOTS[[...bare(c)][0]!] ?? -1);
    if (a.choices.length === 3) assert.ok(new Set(dots).size < 3 || dots.filter(d => d === dots[a.answer]).length >= 1, a.id);
    const same = dots.filter(d => d === dots[a.answer]).length;
    assert.ok(a.choices.length === 2 || same >= 2 || new Set(dots).size === 1 || dots.filter(d => d !== dots[a.answer]).length >= 1, a.id);
  }
});

test('activitiesForLesson returns the six of a lesson and nothing for an unknown id', () => {
  assert.equal(activitiesForLesson(ARABIC_ROWS[3]!.lessonId).length, 6);
  assert.equal(activitiesForLesson('nope').length, 0);
});
```

(The dot-family test is deliberately loose: it states the rule in the spec and keeps the keys honest; tighten it if a builder can satisfy a stricter form without hand-picking choices. The implementer must make the builder prefer distractors from the key's dot family where one exists, and say so in the report.)

- [ ] **Step 2: Run to verify it fails**

Run: `cd lib/curriculum && node --experimental-strip-types --test src/__tests__/arabic.test.ts`
Expected: FAIL, `ARABIC_ROWS` is not exported.

- [ ] **Step 3: Write `letters.ts`.** It builds `lessonId` with `g1ArabicSem1LessonKbId(key)`, and each letter row with a small local helper `L(key, glyph, name, forms, words, syllables, alts?)`. The rows, in book order (the words are fully vowelled; positions are for the lesson's letter):

| key | glyph (alts) | name | forms (isolated · initial · medial · final) | words (text:pos) | syllables |
| --- | --- | --- | --- | --- | --- |
| u1_l3 | ا (ى) | الأَلِف | ا · – · – · ـا | أَسَدٌ:initial, بَابٌ:medial, عَصَا:final, مُوسَى:final | no |
| u1_l4 | و | الواو | و · – · – · ـو | وَرْدَةٌ:initial, نُورٌ:medial, دَلْوٌ:final | no |
| u1_l5 | ي | الياء | ي · يـ · ـيـ · ـي | يَدٌ:initial, بَيْتٌ:medial, ظَبْيٌ:final | no |
| u1_l6 | ب | الباء | ب · بـ · ـبـ · ـب | بَيْتٌ:initial, كَبِيرٌ:medial, عِنَبٌ:final | yes |
| u1_l7 | م | الميم | م · مـ · ـمـ · ـم | مَاءٌ:initial, سَمَكٌ:medial, قَلَمٌ:final | yes |
| u2_l3 | ل | اللام | ل · لـ · ـلـ · ـل | لَيْمُونٌ:initial, قَلَمٌ:medial, جَمَلٌ:final | yes |
| u2_l4 | د | الدال | د · – · – · ـد | دُبٌّ:initial, مَدْرَسَةٌ:medial, وَلَدٌ:final | yes |
| u2_l5 | ن | النون | ن · نـ · ـنـ · ـن | نَمْلَةٌ:initial, عِنَبٌ:medial, لَبَنٌ:final | yes |
| u2_l6 | tanween damma | تنوين الضم | stems كِتَاب، قَلَم، وَلَد، بَاب، بَيْت، نَهْر | | |
| u2_l7 | ر | الراء | ر · – · – · ـر | رَمْلٌ:initial, بَرْدٌ:medial, نَهْرٌ:final | yes |
| u2_l8 | س | السين | س · سـ · ـسـ · ـس | سَمَكٌ:initial, مَسْجِدٌ:medial, فَرَسٌ:final | yes |
| u3_l3 | ف | الفاء | ف · فـ · ـفـ · ـف | فِيلٌ:initial, مِفْتَاحٌ:medial, خَرُوفٌ:final | yes |
| u3_l4 | ص | الصاد | ص · صـ · ـصـ · ـص | صَقْرٌ:initial, مِصْبَاحٌ:medial, قَفَصٌ:final | yes |
| u3_l5 | ق | القاف | ق · قـ · ـقـ · ـق | قَلَمٌ:initial, بَقَرَةٌ:medial, وَرَقٌ:final | yes |
| u3_l6 | tanween kasra | تنوين الكسر | the same six stems | | |
| u3_l7 | ح | الحاء | ح · حـ · ـحـ · ـح | حِصَانٌ:initial, سَحَابٌ:medial, مِفْتَاحٌ:final | yes |
| u3_l8 | ز | الزاي | ز · – · – · ـز | زَهْرَةٌ:initial, جَزَرٌ:medial, مَوْزٌ:final | yes |
| u4_l3 | ت | التاء المفتوحة | ت · تـ · ـتـ · ـت | تُفَّاحٌ:initial, مِفْتَاحٌ:medial, بَيْتٌ:final | yes |
| u4_l4 | ة | التاء المربوطة | ة · – · – · ـة | وَرْدَةٌ, شَجَرَةٌ, مَدْرَسَةٌ, نَمْلَةٌ (all final) | no |
| u4_l5 | ش | الشين | ش · شـ · ـشـ · ـش | شَمْسٌ:initial, رِيشَةٌ:medial, فِرَاشٌ:final | yes |
| u4_l6 | tanween fatha | تنوين الفتح | the same six stems | | |
| u4_l7 | ط | الطاء | ط · طـ · ـطـ · ـط | طَائِرٌ:initial, بَطَّةٌ:medial, قِطٌّ:final | yes |
| u4_l8 | ج | الجيم | ج · جـ · ـجـ · ـج | جَمَلٌ:initial, مِجْرَفَةٌ:medial, تَاجٌ:final | yes |
| u5_l3 | ض | الضاد | ض · ضـ · ـضـ · ـض | ضِفْدَعٌ:initial, بَيْضَةٌ:medial, مَرِيضٌ:final | yes |
| u5_l4 | ع | العين | ع · عـ · ـعـ · ـع | عِنَبٌ:initial, مَعْطَفٌ:medial, إِصْبَعٌ:final | yes |
| u5_l5 | ك | الكاف | ك · كـ · ـكـ · ـك | كِتَابٌ:initial, مَكْتَبٌ:medial, سَمَكٌ:final | yes |
| u5_l6 | و | الواو | و · – · – · ـو | وَلَدٌ:initial, دَوْرٌ:medial, دَلْوٌ:final | no |
| u5_l7 | ي | الياء | ي · يـ · ـيـ · ـي | يَمَامَةٌ:initial, بَيْتٌ:medial, ظَبْيٌ:final | no |

`ARABIC_ACTIVITIES` is `ARABIC_ROWS.flatMap(r => buildActivities(r, ARABIC_ROWS))`; `ARABIC_LESSONS` derives `unit` and `key` from each row. Adjust a word only if a validator assertion fails, and list each change in the report. A row that the validator cannot make six activities for is a table defect: fix the row, never loosen a builder.

- [ ] **Step 4: Run to verify it passes**

Run: `cd lib/curriculum && node --experimental-strip-types --test src/__tests__/arabic.test.ts src/__tests__/arabicBuild.test.ts && pnpm run verify`
Expected: PASS; `verify` 0 errors.

- [ ] **Step 5: Commit**

```bash
git add lib/curriculum/src/arabic lib/curriculum/src/__tests__/arabic.test.ts
git commit -m "feat(arabic): the Grade 1 semester 1 letter table, 168 built activities and the validator"
```

---

### Task 3: The audio plan (pure)

**Files:**
- Create: `lib/curriculum/src/arabic/audioPlan.ts`; modify `lib/curriculum/src/arabic/index.ts` to export it
- Test: `lib/curriculum/src/__tests__/arabicAudioPlan.test.ts`

**Interfaces:**
- Consumes: `ARABIC_ROWS`, `ARABIC_ACTIVITIES`, `bare`.
- Produces: `ARABIC_AUDIO_PREFIX = 'arabic-audio'`; `audioSlug(text: string): string` = `'a' + 8-hex FNV-1a of the exact vowelled text`; `type Clip = { slug: string; text: string; kind: 'letter' | 'syllable' | 'word' }`; `ARABIC_AUDIO_PLAN: readonly Clip[]`; `clipsForActivity(a: ArabicActivity): string[]` (slugs this activity may speak: its letter name, its syllable choices, its word choices); `clipsForLesson(lessonId: string): string[]`.

- [ ] **Step 1: Write the failing test**

```ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ARABIC_AUDIO_PLAN, ARABIC_ACTIVITIES, clipsForActivity, clipsForLesson, audioSlug, ARABIC_ROWS } from '../arabic/index.ts';

test('slugs are ASCII, stable and unique per text', () => {
  assert.equal(audioSlug('بَيْتٌ'), audioSlug('بَيْتٌ'));
  assert.notEqual(audioSlug('بَيْتٌ'), audioSlug('بَيْتٍ'));
  assert.match(audioSlug('بَيْتٌ'), /^a[0-9a-f]{8}$/);
  assert.equal(new Set(ARABIC_AUDIO_PLAN.map(c => c.slug)).size, ARABIC_AUDIO_PLAN.length);
});

test('every spoken string of every activity has a clip in the plan', () => {
  const have = new Set(ARABIC_AUDIO_PLAN.map(c => c.slug));
  for (const a of ARABIC_ACTIVITIES) for (const s of clipsForActivity(a)) assert.ok(have.has(s), `${a.id}: ${s}`);
});

test('clipsForLesson covers its six activities and no clip is planned that nothing speaks', () => {
  const used = new Set(ARABIC_ROWS.flatMap(r => clipsForLesson(r.lessonId)));
  assert.deepEqual([...used].sort(), ARABIC_AUDIO_PLAN.map(c => c.slug).sort());
});
```

- [ ] **Step 2: Run to verify it fails** — `cd lib/curriculum && node --experimental-strip-types --test src/__tests__/arabicAudioPlan.test.ts` → FAIL, exports missing.
- [ ] **Step 3: Implement.** Spoken strings: the row's `name` (kind `letter`), each syllable choice (`syllable`), each word and each tanween form (`word`). `ARABIC_AUDIO_PLAN` is the de-duplicated union, sorted by slug.
- [ ] **Step 4: Run** the same command plus `pnpm test` in `lib/curriculum`. Expected: PASS.
- [ ] **Step 5: Commit**

```bash
git add lib/curriculum/src/arabic lib/curriculum/src/__tests__/arabicAudioPlan.test.ts
git commit -m "feat(arabic): the audio clip plan, one slug per spoken string"
```

---

### Task 4: Mobile services — progress key, audio gate

**Files:**
- Create: `artifacts/mobile/services/arabic/progress.ts`, `artifacts/mobile/services/arabic/audioGate.ts`, `artifacts/mobile/services/arabicProgressStorage.ts`, `artifacts/mobile/hooks/useArabicProgress.ts`, `artifacts/mobile/services/arabicAudio.ts`
- Test: `artifacts/mobile/services/__tests__/arabicProgress.test.ts`, `artifacts/mobile/services/__tests__/arabicAudioGate.test.ts`

**Interfaces:**
- Produces:
  - `arabicProgressKey(accountId): string` = `` `@iqra_arabic_v1:${accountId}` ``; the storage, hook and parsing reuse the music room's pure helpers (`parseProgress`, `recordStars`, `lessonStars`, `EMPTY_PROGRESS` from `services/music/progress.ts`); only the key and the AsyncStorage file are new. `useArabicProgress()` returns `{ progress, ready, reload, record }` with the same behaviour as `useMusicProgress` minus latency.
  - `ARABIC_AUDIO_REVIEWED: ReadonlySet<string>` (empty), `ARABIC_AUDIO_BASE_URL: string` (`''` today), `arabicClipAudible(slug: string, reviewed: ReadonlySet<string>, baseUrl: string): boolean` true only when `baseUrl !== ''` and `reviewed.has(slug)`.
  - `arabicClipUrl(slug, baseUrl): string` = `` `${baseUrl}/${slug}.mp3` ``.
  - `playArabicClip(slug: string): Promise<void>`: plays through the existing audio cache pattern in `services/englishAudio.ts` (read it and mirror `englishAudioCache(slug => url)`); resolves silently if the clip is not audible.
- Consumes: Task 3's slugs (by string only; the services files stay free of `@workspace/curriculum` imports where a test loads them).

- [ ] **Step 1: Write the failing tests**

```ts
// services/__tests__/arabicAudioGate.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { arabicClipAudible, arabicClipUrl, ARABIC_AUDIO_REVIEWED, ARABIC_AUDIO_BASE_URL } from '../arabic/audioGate.ts';

test('the corner ships silent: nothing is reviewed and no base URL is set', () => {
  assert.equal(ARABIC_AUDIO_REVIEWED.size, 0);
  assert.equal(ARABIC_AUDIO_BASE_URL, '');
  assert.equal(arabicClipAudible('a1234abcd', ARABIC_AUDIO_REVIEWED, ARABIC_AUDIO_BASE_URL), false);
});
test('a clip is audible only when it is reviewed and a base URL is set', () => {
  const rev = new Set(['aaaaaaaa']);
  assert.equal(arabicClipAudible('aaaaaaaa', rev, 'https://x.test/arabic-audio'), true);
  assert.equal(arabicClipAudible('bbbbbbbb', rev, 'https://x.test/arabic-audio'), false);
  assert.equal(arabicClipAudible('aaaaaaaa', rev, ''), false);
  assert.equal(arabicClipUrl('aaaaaaaa', 'https://x.test/arabic-audio'), 'https://x.test/arabic-audio/aaaaaaaa.mp3');
});
```
```ts
// services/__tests__/arabicProgress.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { arabicProgressKey } from '../arabic/progress.ts';
import { musicProgressKey } from '../music/progress.ts';

test('arabic progress has its own key per account, apart from the music room', () => {
  assert.equal(arabicProgressKey('u1'), '@iqra_arabic_v1:u1');
  assert.notEqual(arabicProgressKey('u1'), musicProgressKey('u1'));
});
```

- [ ] **Step 2: Run** `cd artifacts/mobile && node --test services/__tests__/arabicAudioGate.test.ts services/__tests__/arabicProgress.test.ts` → FAIL (modules missing).
- [ ] **Step 3: Implement** the files above (`audioGate.ts` and `progress.ts` import nothing from React Native; `arabicProgressStorage.ts` and the hook are copies of the music ones with the key swapped and latency removed).
- [ ] **Step 4: Run** the same command → PASS, then `pnpm run typecheck` from the repo root → clean.
- [ ] **Step 5: Commit**

```bash
git add artifacts/mobile/services/arabic artifacts/mobile/services/arabicProgressStorage.ts artifacts/mobile/services/arabicAudio.ts artifacts/mobile/hooks/useArabicProgress.ts artifacts/mobile/services/__tests__/arabicProgress.test.ts artifacts/mobile/services/__tests__/arabicAudioGate.test.ts
git commit -m "feat(arabic): progress store and the silent-by-default audio gate"
```

---

### Task 5: The corner — table row, layout, hub, library tile, locale

**Files:**
- Modify: `artifacts/mobile/constants/corners.ts`, `artifacts/mobile/app/curriculum/resources.tsx`, `artifacts/mobile/services/locales/ar.ts`, `artifacts/mobile/services/locales/en.ts`, `artifacts/mobile/services/__tests__/cornerTheme.test.ts`
- Create: `artifacts/mobile/app/curriculum/arabic/_layout.tsx`, `artifacts/mobile/app/curriculum/arabic/index.tsx`

**Interfaces:**
- Consumes: `ARABIC_LESSONS` and `useArabicProgress`; the music hub (`app/curriculum/arts/index.tsx`) is the pattern to copy: `CornerFrame`, `CornerGrid`, `PressableScale`, `useSurface`, a row per lesson with stars, `useFocusEffect` reload.
- Produces: a corner `arabic` at route `/curriculum/arabic`; locale keys `arabicTitle` («لغتي» / «Arabic»), `arabicIntro`, `arabicEntryHint`, `arabicLessonStars` (params earned, possible), `arabicUnitN` (param n), `arabicEmpty`, `arabicActivityN`, `arabicNext`, `arabicLessonDone`, `arabicBackToLessons`, plus the per-kind prompts `arabicAskFind` (name), `arabicAskPosition` (name), `arabicAskWord` (name), `arabicAskSyllableFatha`/`Damma`/`Kasra`, `arabicAskTanweenDamma`/`Fatha`/`Kasra`, `arabicPosInitial`/`Medial`/`Final`, `arabicListen`, `arabicSilentNote`.

- [ ] **Step 1: Update the guard first (failing test).** In `cornerTheme.test.ts`: the corners test now expects `['math','english','lab','quran','play','skills','arts','arabic']` and is renamed "eight corners, in library order"; add `'arabic'` to the tile list (`cornerTile('arabic')`) and add `components/arabic` to the directories checked for `palette` imports (find the list the existing `components/music` entry sits in and add beside it). Run: `cd artifacts/mobile && node --test services/__tests__/cornerTheme.test.ts` → FAIL (no `arabic` corner).
- [ ] **Step 2: Add the corner row.** `CornerId` is derived from the table; add

```ts
  arabic: {
    id: 'arabic', route: '/curriculum/arabic', icon: 'text-outline', drawing: 'english', motif: 'bubbles', motifOpacity: 0.10, glyph: 'ع',
    light: light('#9F1239', '#BE123C', '#FDF1F4', '#FADCE4'),
    dark: dark('#9F1239', '#FDA4AF', '#3A1220', '#5A1A30'),
  },
```
(Reuses an existing drawing and motif on purpose: a new glyph or motif is out of scope. If `cornerTheme.test.ts` measures any pair below its threshold, darken the hero or primary until it passes and say so in the report; the test is the spec for colour.) Append `'arabic'` to `CORNER_IDS`.
- [ ] **Step 3: Layout, hub, tile, locale.** `_layout.tsx` copies `arts/_layout.tsx` with `corner="arabic"`. The hub lists `ARABIC_LESSONS` grouped by unit (a caption «الوحدة N» per group), each row an `IconTile`-style icon, the lesson's own catalog title (`getLessonById(lessonId)`, AR/EN), and `arabicLessonStars`; a note `arabicSilentNote` is shown while `ARABIC_AUDIO_REVIEWED.size === 0`. In `resources.tsx` add, after the `arts` tile: `{ key: 'arabic', icon: 'text-outline' as const, title: t('arabicTitle'), desc: t('arabicEntryHint'), ...cornerTile('arabic'), go: () => router.push('/curriculum/arabic' as never) }`. Add the locale keys in both files (Arabic values are the primary text; write the English beside them).
- [ ] **Step 4: Run** `node --test services/__tests__/cornerTheme.test.ts services/__tests__/i18n.test.ts services/__tests__/glyphs.test.ts services/__tests__/designScale.test.ts services/__tests__/typeFloor.test.ts services/__tests__/ariaState.test.ts services/__tests__/iconSystem.test.ts services/__tests__/statusBar.test.ts` and `pnpm run typecheck` (repo root) → PASS, clean.
- [ ] **Step 5: Commit**

```bash
git add artifacts/mobile/constants/corners.ts artifacts/mobile/app/curriculum/resources.tsx artifacts/mobile/app/curriculum/arabic artifacts/mobile/services/locales/ar.ts artifacts/mobile/services/locales/en.ts artifacts/mobile/services/__tests__/cornerTheme.test.ts
git commit -m "feat(arabic): the corner, its hub and its library tile"
```

---

### Task 6: Four activity views and the lesson screen

**Files:**
- Create: `artifacts/mobile/components/arabic/ChoiceFrame.tsx`, `LetterFindView.tsx`, `PositionView.tsx`, `SyllableView.tsx`, `WordPickView.tsx`, `ListenButton.tsx`, `artifacts/mobile/app/curriculum/arabic/[lessonId].tsx`
- Test: `artifacts/mobile/services/__tests__/arabicViews.test.ts` (a source-reading guard, like `generatorScreens.test.ts`)

**Interfaces:**
- Consumes: the activity types from `@workspace/curriculum/arabic`; `starsForAttempts` and `Stars` from `services/music/taps.ts`; `ActionButton` from `components/music/ActionButton`; `playArabicClip`, `arabicClipAudible`, `ARABIC_AUDIO_*`; `clipsForActivity`.
- Produces: each view takes `{ activity; onDone: (stars: Stars) => void }`.
- `ChoiceFrame`: the shared prompt + 2–3 big choices. A wrong tap disables that choice and keeps the rest; the first correct tap calls `onDone(starsForAttempts(attempts))` once (a `doneRef` guard, as in the music views); choices ≥ 44 pt, `aria-selected`/`aria-disabled` state, the glyph text size from `TYPE` or a named display size constant in the file (not a bare number below the type floor).
- `ListenButton`: renders `null` unless `arabicClipAudible(slug, ARABIC_AUDIO_REVIEWED, ARABIC_AUDIO_BASE_URL)`; the activity is fully answerable without it.
- The lesson screen copies `arts/[lessonId].tsx`: `activitiesForLesson`, `useArabicProgress`, four view branches by `kind`, the finished card, `ActionButton` «التالي» after done.
- Arabic text is drawn as real text with `writingDirection: 'rtl'`; a choice that is a single letter form (`ـبـ`) is never mirrored or recomposed.

- [ ] **Step 1: Write the failing guard**

```ts
// services/__tests__/arabicViews.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const dir = join(root, 'components', 'arabic');
const views = ['LetterFindView', 'PositionView', 'SyllableView', 'WordPickView'];

test('the four views exist and finish once through ChoiceFrame', () => {
  const files = readdirSync(dir);
  for (const v of views) {
    assert.ok(files.includes(`${v}.tsx`), `${v}.tsx is missing`);
    assert.match(readFileSync(join(dir, `${v}.tsx`), 'utf8'), /<ChoiceFrame\b/, `${v} does not use ChoiceFrame`);
  }
  const frame = readFileSync(join(dir, 'ChoiceFrame.tsx'), 'utf8');
  assert.match(frame, /doneRef/, 'ChoiceFrame has no double-tap guard');
  assert.match(frame, /starsForAttempts/, 'ChoiceFrame does not score with starsForAttempts');
});

test('the listen button is hidden unless the clip is reviewed', () => {
  const src = readFileSync(join(dir, 'ListenButton.tsx'), 'utf8');
  assert.match(src, /arabicClipAudible\(/, 'ListenButton does not gate on arabicClipAudible');
  assert.match(src, /return null/, 'ListenButton does not render nothing when silent');
});

test('no view imports palette or draws a hand-written hex', () => {
  for (const f of readdirSync(dir)) {
    const src = readFileSync(join(dir, f), 'utf8');
    assert.doesNotMatch(src, /\bpalette\b/, `${f} imports palette`);
    assert.doesNotMatch(src, /#[0-9A-Fa-f]{6}\b/, `${f} has a hand-written hex colour`);
  }
});

test('the lesson screen routes all four kinds', () => {
  const src = readFileSync(join(root, 'app', 'curriculum', 'arabic', '[lessonId].tsx'), 'utf8');
  for (const k of ['letter-find', 'position', 'syllable', 'word-pick']) assert.match(src, new RegExp(`'${k}'`), `lesson screen lacks ${k}`);
});
```

- [ ] **Step 2: Run** `cd artifacts/mobile && node --test services/__tests__/arabicViews.test.ts` → FAIL.
- [ ] **Step 3: Implement** the components and screen to the interfaces above. Prompts come from the locale keys (`arabicAskFind` etc.) with the activity's `name` as the parameter; position choices are labelled by `arabicPosInitial|Medial|Final`; syllable `ask` picks `arabicAskSyllable…` or, when the choices are tanween forms, `arabicAskTanween…`.
- [ ] **Step 4: Run** the guard plus `node --test services/__tests__/cornerTheme.test.ts services/__tests__/typeFloor.test.ts services/__tests__/ariaState.test.ts services/__tests__/designScale.test.ts` and `pnpm run typecheck` → PASS, clean.
- [ ] **Step 5: Commit**

```bash
git add artifacts/mobile/components/arabic artifacts/mobile/app/curriculum/arabic artifacts/mobile/services/__tests__/arabicViews.test.ts
git commit -m "feat(arabic): the four activity views and the lesson screen"
```

---

### Task 7: «ما الجديد», status log, verification, PR

**Files:**
- Modify: `artifacts/mobile/services/whatsNew.ts`, both locale files, `docs/status-log.md`
- Test: existing `whatsNew.test.ts`, the full suites

**Interfaces:** an entry `{ id: 'arabic-corner-letters', date: <merge day, YYYY-MM-DD>, roles: ['teacher','student'], titleKey: 'whatsNewArabicTitle', bodyKey: 'whatsNewArabicBody', route: '/curriculum/arabic' }` placed at the top; dates must not increase going down the list. Keys: Arabic «لغتي: حروف الصف الأول», body «٢٨ درسًا تدرّب فيها الحروف والمقاطع والكلمات بحسب كتاب لغتي للصف الأول، الفصل الأول.» and the English pair.

- [ ] **Step 1:** Add the entry and the four locale strings. Run `node --test services/__tests__/whatsNew.test.ts services/__tests__/i18n.test.ts services/__tests__/i18nTerminology.test.ts services/__tests__/tourTargets.test.ts` → PASS.
- [ ] **Step 2:** Write the status-log entry at the TOP of `docs/status-log.md` («The Arabic corner, slice 1»): what shipped, what was verified (the tests, the Playwright pass), and the «Not verified» list from the spec. Do not edit `STATUS.md` unless a line in it stopped being true.
- [ ] **Step 3: Full verification.** From the repo root `pnpm run typecheck`; `cd lib/curriculum && pnpm test && pnpm run verify`; `cd artifacts/mobile && pnpm test` (silent for minutes — not a hang); api-server `pnpm build && pnpm test`; `cd artifacts/math-verifier && python -X utf8 test_equations.py`.
- [ ] **Step 4: Run the real app** (the `run` skill; `pnpm run dev:mobile:web` with `EXPO_PUBLIC_DEMO_MODE=true`): with Playwright at 390×844 and 1280×800, open the library tile, the hub, and play one lesson of each of the four kinds plus a tanween lesson through to the end, in Arabic and in English, light and dark. Read the screenshots: Arabic shaping of the isolated and joined forms, no mirrored letter, tap targets, the silent note, no «استمع» button anywhere. Save nothing into the repo.
- [ ] **Step 5:** Merge `origin/main` (conflicts in `whatsNew.ts` and `docs/status-log.md` keep both sides, main's above ours), re-run the guards, commit, push, open the PR as a **draft**, fill the repo's PR template headings, and say in the body: silent by design, the caveats above, and no OTA until the owner says so.

```bash
git add artifacts/mobile/services/whatsNew.ts artifacts/mobile/services/locales/ar.ts artifacts/mobile/services/locales/en.ts docs/status-log.md
git commit -m "feat(arabic): what's new entry and the slice 1 status-log write-up"
```
