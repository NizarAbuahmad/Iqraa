# Islamic education corner, slice 2 (Grade 2) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add the 17 non-surah Grade 2 Islamic education lessons (102 activities, about 70 new voiced clips) to the existing `islamic` corner, with a Grade 1 / Grade 2 switch on its hub.

**Architecture:** Slice 1's engine (rows → pure builder → views → clip plan behind a hash-bound ear-review gate) gains a `grade` on every row. Activity ids, choice pools, conflicts and lesson ids become per-grade; Grade 1's output must stay byte-identical (progress is keyed by activity id, clips by text). Grade 2 is data (17 hand-cut rows) plus a hub switch and one locale pair; no new view, no native change.

**Tech Stack:** TypeScript (`lib/curriculum`, `node --test` with `--experimental-strip-types`), Expo / React Native (`artifacts/mobile`), ElevenLabs voicing through the existing `islamic-audio-*` scripts.

**Spec:** `docs/superpowers/specs/2026-12-28-islamic-corner-grade-2-design.md` (read it, and slice 1's `2026-12-27-islamic-corner-slice-1-design.md`, first).

## Global Constraints

- **Every sentence a child reads or hears is a contiguous piece of a lesson's printed `main_idea_ar`** (`lib/curriculum/src/data/iqra_curriculum_g2_islamic_sem{1,2}.json`), with the book's own vowel marks. No hadith, dua or verse wording is added. A transcription oddity in the book (for example «دَوْرِ كَبيرٍ») is copied as printed, never corrected from memory.
- A wrong choice is true text from another **Grade 2** lesson (or a single word shown only as an option) and is never also right. Grades never mix in choices.
- Grade 1 activity ids (`g1-isl-s<sem>-<key>-<kind>-N`), choices and clips do not change. Grade 2 ids are `g2-isl-s<sem>-<key>-<kind>-N` (the semester stays in the id: keys repeat across semesters).
- Surah lessons stay with the Quran corner. 17 rows × 6 = **102** Grade 2 activities; 114 + 102 = **216** in all.
- Corner code takes colours from `useColors()`, never `palette`; no hand-written hex in `components/islamic`. Text on a primary fill is `colors.primaryForeground`.
- The Latin product name is "Iqrra"; the Arabic brand is «إقرأ»; the verb «اقرأ» must not appear in locale strings or app source.
- No `sed -i` / `perl -pi` on source (use the Edit tool). `git add` named paths only. No model names in code, docs, commits or PR text.
- Commit trailers: `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01VikuhbvfoawebLLmt7X48x`.
- No `app.json` `version` bump, no schema change, no API change, no `EXPO_PUBLIC_*` change.
- Task 4 spends ElevenLabs credits and needs the owner's ears: it is run by the controller with the owner's go-ahead, not by an implementer subagent. Merge and the production OTA each need the owner's explicit go-ahead.

## File Structure

| File | Change | Responsibility |
| --- | --- | --- |
| `lib/curriculum/src/islamic/types.ts` | modify | `IslamicGrade`, `grade` on rows, optional `wrong` on a cloze |
| `lib/curriculum/src/islamic/pool.ts` | create | `CLOZE_POOL` (Grade 1 only, now carries `grade`) |
| `lib/curriculum/src/islamic/build.ts` | modify | per-grade raw books, lesson ids, tags, ids, choice pools, conflicts |
| `lib/curriculum/src/islamic/rows.ts` | modify | `rowFor(grade)` factory; Grade 1 list renamed `ISLAMIC_ROWS_G1` |
| `lib/curriculum/src/islamic/rows2.ts` | create | the 17 Grade 2 rows, `ISLAMIC_ROWS_G2` |
| `lib/curriculum/src/islamic/lessons.ts` | modify | both grades' rows, `gradeId: 'grade-1' \| 'grade-2'` |
| `lib/curriculum/src/islamic/index.ts` | modify | export `pool.ts`, `rows2.ts` |
| `lib/curriculum/src/__tests__/islamic.test.ts` | modify | per-grade rules, Grade 1 fingerprint, grade isolation |
| `artifacts/mobile/services/islamic/grade.ts` | create | pure: grade options, storage key, parse |
| `artifacts/mobile/services/islamicProgressStorage.ts` | modify | `loadIslamicGrade` / `saveIslamicGrade` |
| `artifacts/mobile/app/curriculum/islamic/index.tsx` | modify | the Grade 1 / Grade 2 switch |
| `artifacts/mobile/services/locales/{ar,en}.ts` | modify | grade labels, neutral intro/hint |
| `artifacts/mobile/services/islamic/audioGate.ts` | modify (Task 4) | new reviewed slugs |
| `artifacts/mobile/public/islamic-audio/` | modify (Task 4) | new clips and manifest |
| `artifacts/mobile/services/whatsNew.ts`, `docs/status-log.md` | modify (Task 5) | entry and write-up |

Run all curriculum commands from `/home/user/Iqraa/lib/curriculum` and mobile ones from `/home/user/Iqraa/artifacts/mobile`.

---

### Task 1: Make the engine grade-aware, Grade 1 byte-identical

**Files:**
- Modify: `lib/curriculum/src/islamic/types.ts`, `build.ts`, `rows.ts`, `lessons.ts`, `index.ts`
- Create: `lib/curriculum/src/islamic/pool.ts`, `lib/curriculum/src/islamic/rows2.ts` (empty list for now)
- Test: `lib/curriculum/src/__tests__/islamic.test.ts`

**Interfaces:**
- Produces (later tasks rely on these exact names):
  - `type IslamicGrade = 1 | 2`; `IslamicRow.grade: IslamicGrade`; `IslamicRow.cloze: { clause: number; word: string; wrong?: [string, string] }`
  - `tagOf(r: Pick<IslamicRow,'grade'|'semester'|'key'>): string` → `'g2:s1:u2_l2'`
  - `rowFor(grade: IslamicGrade)` → `(key, semester, clauses, cloze: [number, string] | [number, string, [string, string]], opts?: { generic?: number[]; steps?: number[] }) => IslamicRow`
  - `ISLAMIC_ROWS_G1`, `ISLAMIC_ROWS_G2`, `ISLAMIC_ROWS` (both, G1 first)
  - `ISLAMIC_LESSONS[].gradeId: 'grade-1' | 'grade-2'`
  - `CONFLICTS` entries are `tagOf` strings (`'g1:s1:u3_l3'`)

- [ ] **Step 1: Record the Grade 1 fingerprint from the current code, before editing anything**

Run (in `lib/curriculum`):

```bash
node --experimental-strip-types -e "Promise.all([import('./src/islamic/index.ts'), import('node:crypto')]).then(([m, c]) => console.log(c.createHash('sha256').update(JSON.stringify(m.ISLAMIC_ACTIVITIES)).digest('hex')))"
```

Expected: one 64-hex line. Keep it: it is `GRADE_1_FINGERPRINT` in step 2.

- [ ] **Step 2: Write the failing tests**

In `src/__tests__/islamic.test.ts` add these imports to the first import block: `tagOf`, `ISLAMIC_ROWS_G1`, and `import { createHash } from 'node:crypto';`. Replace the local `const tag = ...` with `const tag = tagOf;`. Change the steps assertion in the test «generic and step indices are valid…» to `['g1:s1:u3_l3']`. Then append:

```ts
const GRADE_1_FINGERPRINT = '<the hex printed in step 1>';

test('Grade 1 is byte-identical to slice 1: same activities, same ids, same choices', () => {
  const g1 = ISLAMIC_ACTIVITIES.filter(a => a.id.startsWith('g1-'));
  assert.equal(g1.length, 114);
  assert.equal(createHash('sha256').update(JSON.stringify(g1)).digest('hex'), GRADE_1_FINGERPRINT);
});

test('every row has a grade and Grade 1 rows are exactly ISLAMIC_ROWS_G1', () => {
  assert.ok(ISLAMIC_ROWS.every(r => r.grade === 1 || r.grade === 2));
  assert.deepEqual(ISLAMIC_ROWS.filter(r => r.grade === 1), [...ISLAMIC_ROWS_G1]);
  assert.equal(tagOf({ grade: 2, semester: 1, key: 'u2_l2' }), 'g2:s1:u2_l2');
});
```

Replace `'<the hex printed in step 1>'` with the real hex.

- [ ] **Step 3: Run to verify they fail**

Run: `node --experimental-strip-types --test src/__tests__/islamic.test.ts`
Expected: FAIL (`tagOf` / `ISLAMIC_ROWS_G1` are not exported).

- [ ] **Step 4: Implement**

`types.ts`: add above `IslamicRow`

```ts
export type IslamicGrade = 1 | 2;
```

and change the row: add `grade: IslamicGrade;` after `semester`, and the cloze line to

```ts
  cloze: { clause: number; word: string; /** Hand-picked wrong words (Grade 2); absent = drawn from `CLOZE_POOL`. */ wrong?: [string, string] };
```

Update the header comment to «Grades 1–2».

`pool.ts` (new) — move the pool out of `build.ts`, adding `grade: 1` to each entry:

```ts
// The wrong-answer words of the Grade 1 fill-in questions: words the book prints in other lessons.
// Grade 2 rows name their wrong words themselves (`cloze.wrong`), so this pool is Grade 1 only.
import type { IslamicGrade, IslamicSemester } from './types.ts';

export const CLOZE_POOL: readonly { word: string; grade: IslamicGrade; semester: IslamicSemester; key: string }[] = [
  { word: 'الْفيلِ', grade: 1, semester: 1, key: 'u3_l1' },
  { word: 'قُرَيْشٍ', grade: 1, semester: 1, key: 'u3_l2' },
  { word: 'مَكَّةَ', grade: 1, semester: 1, key: 'u3_l1' },
  { word: 'الْأَمْراضِ', grade: 1, semester: 1, key: 'u4_l3' },
  { word: 'الْماءِ', grade: 1, semester: 2, key: 'u4_l2' },
  { word: 'حَليمَةُ', grade: 1, semester: 2, key: 'u3_l3' },
];
```

`build.ts` — apply these edits (keep every other line):
1. Imports: add `import { g2IslamicSem1LessonKbId } from '../catalogs/g2IslamicSem1.ts';`, `import { g2IslamicSem2LessonKbId } from '../catalogs/g2IslamicSem2.ts';`, `import raw3 from '../data/iqra_curriculum_g2_islamic_sem1.json' with { type: 'json' };`, `import raw4 from '../data/iqra_curriculum_g2_islamic_sem2.json' with { type: 'json' };`, `import { CLOZE_POOL } from './pool.ts';`; change the types import to `import type { IslamicActivity, IslamicGrade, IslamicRow } from './types.ts';` (`IslamicSemester` is no longer used here).
2. Replace the `RAW` constant, `rawLesson`, `titleOf`, `lessonIdOf` with:

```ts
const RAW: Record<string, Map<string, RawLesson>> = {
  '1:1': new Map(lessonsOf(raw1).map(l => [l.id, l])),
  '1:2': new Map(lessonsOf(raw2).map(l => [l.id, l])),
  '2:1': new Map(lessonsOf(raw3).map(l => [l.id, l])),
  '2:2': new Map(lessonsOf(raw4).map(l => [l.id, l])),
};

type RowId = Pick<IslamicRow, 'key' | 'semester' | 'grade'>;

export function rawLesson(row: RowId): RawLesson {
  const l = RAW[`${row.grade}:${row.semester}`]!.get(row.key);
  if (!l) throw new Error(`no lesson ${row.key} in grade ${row.grade} semester ${row.semester}`);
  return l;
}
export const titleOf = (row: RowId): string => rawLesson(row).title_ar;
export const unitOf = (row: Pick<IslamicRow, 'key'>): number => Number(/^u(\d+)_/.exec(row.key)![1]);
const LESSON_KB_ID: Record<string, (key: string) => string> = {
  '1:1': g1IslamicSem1LessonKbId,
  '1:2': g1IslamicSem2LessonKbId,
  '2:1': g2IslamicSem1LessonKbId,
  '2:2': g2IslamicSem2LessonKbId,
};
export const lessonIdOf = (row: RowId): string => LESSON_KB_ID[`${row.grade}:${row.semester}`]!(row.key);
```

3. Delete the old `CLOZE_POOL` constant (it now lives in `pool.ts`; keep `BLANK`).
4. Replace `CONFLICTS` and its helpers:

```ts
/**
 * Pairs of lessons (`tagOf`) whose meanings overlap. A wrong choice must never also be right, so one of the pair is
 * never offered as a distractor beside the other.
 */
export const CONFLICTS: readonly (readonly [string, string])[] = [
  ['g1:s1:u3_l3', 'g1:s1:u1_l3'],
  ['g1:s2:u2_l3', 'g1:s2:u3_l2'],
  ['g1:s2:u3_l2', 'g1:s2:u4_l2'],
  ['g1:s2:u3_l2', 'g1:s2:u4_l3'],
  ['g1:s2:u2_l3', 'g1:s2:u4_l2'],
  ['g1:s2:u2_l2', 'g1:s2:u4_l2'],
];
export const tagOf = (r: RowId): string => `g${r.grade}:s${r.semester}:${r.key}`;
const conflicts = (a: IslamicRow, b: IslamicRow): boolean =>
  CONFLICTS.some(([x, y]) => (x === tagOf(a) && y === tagOf(b)) || (y === tagOf(a) && x === tagOf(b)));
```

5. `sameUnit` becomes grade-aware:

```ts
const sameUnit = (a: { grade: IslamicGrade; semester: number; key: string }, b: { grade: IslamicGrade; semester: number; key: string }): boolean =>
  a.grade === b.grade && a.semester === b.semester && unitOf(a) === unitOf(b);
```

6. In `buildIslamicActivities`: `idOf` → ``const idOf = (kind: string, n: number) => `g${row.grade}-isl-s${row.semester}-${row.key}-${kind}-${n}`;``; `others` → `rows.filter(r => r.grade === row.grade && r.semester === row.semester && unitOf(r) !== unitOf(row) && !conflicts(r, row))`; in `cloze`, replace the `usable` / `wrong` lines with:

```ts
    const usable = CLOZE_POOL.filter(p => p.grade === row.grade && !sameUnit(p, row) && !tokens.includes(p.word));
    const wrong = row.cloze.wrong ?? orderFor(id, usable.length).slice(0, 2).map(i => usable[i]!.word);
```

`rows.ts`: replace the `R` helper and export:

```ts
import type { IslamicGrade, IslamicRow, IslamicSemester } from './types.ts';

/** A row builder for one grade. `cloze` is `[clause index, word]`, plus the two wrong words for Grade 2. */
export const rowFor =
  (grade: IslamicGrade) =>
  (
    key: string,
    semester: IslamicSemester,
    clauses: string[],
    cloze: [number, string] | [number, string, [string, string]],
    opts: { generic?: number[]; steps?: number[] } = {},
  ): IslamicRow => ({
    key,
    semester,
    grade,
    clauses,
    cloze: { clause: cloze[0], word: cloze[1], ...(cloze[2] ? { wrong: cloze[2] } : {}) },
    ...opts,
  });

const R = rowFor(1);

export const ISLAMIC_ROWS_G1: readonly IslamicRow[] = [
```

(rename the existing `export const ISLAMIC_ROW_LIST: readonly IslamicRow[] = [`; leave the 19 rows untouched; update the first comment line to «The 19 non-surah Grade 1 lessons»).

`rows2.ts` (new, empty until Task 2):

```ts
// The 17 non-surah Grade 2 lessons, in book order. Task 2 fills it.
import type { IslamicRow } from './types.ts';

export const ISLAMIC_ROWS_G2: readonly IslamicRow[] = [];
```

`lessons.ts`:

```ts
import { buildIslamicActivities, lessonIdOf, unitOf } from './build.ts';
import { ISLAMIC_ROWS_G1 } from './rows.ts';
import { ISLAMIC_ROWS_G2 } from './rows2.ts';
import type { IslamicActivity, IslamicRow, IslamicSemester } from './types.ts';

export const ISLAMIC_ROWS: readonly IslamicRow[] = [...ISLAMIC_ROWS_G1, ...ISLAMIC_ROWS_G2];

export const ISLAMIC_ACTIVITIES: readonly IslamicActivity[] = ISLAMIC_ROWS.flatMap(r => buildIslamicActivities(r, ISLAMIC_ROWS));

export const ISLAMIC_LESSONS: readonly {
  lessonId: string;
  gradeId: 'grade-1' | 'grade-2';
  semester: IslamicSemester;
  unit: number;
  key: string;
  activityIds: string[];
}[] = ISLAMIC_ROWS.map(r => ({
  lessonId: lessonIdOf(r),
  gradeId: r.grade === 1 ? ('grade-1' as const) : ('grade-2' as const),
  semester: r.semester,
  unit: unitOf(r),
  key: r.key,
  activityIds: ISLAMIC_ACTIVITIES.filter(a => a.lessonId === lessonIdOf(r)).map(a => a.id),
}));

export function activitiesForLesson(lessonId: string): IslamicActivity[] {
  return ISLAMIC_ACTIVITIES.filter(a => a.lessonId === lessonId);
}
```

`index.ts` add `export * from './pool.ts';` and `export * from './rows2.ts';`.

In `islamic.test.ts`, `CLOZE_POOL` is still imported from `../islamic/index.ts`; change the pool-lookup test's `find` to `r => r.grade === p.grade && r.semester === p.semester && r.key === p.key`.

- [ ] **Step 5: Run to verify they pass**

Run: `node --experimental-strip-types --test src/__tests__/islamic.test.ts src/__tests__/islamicAudioPlan.test.ts src/__tests__/audioCorner.test.ts`
Expected: all PASS (Grade 1 fingerprint equal, 19 rows, 114 activities).

- [ ] **Step 6: Typecheck and commit**

Run (repo root): `pnpm run typecheck` — expect clean.

```bash
git add lib/curriculum/src/islamic lib/curriculum/src/__tests__/islamic.test.ts
git commit -m "Islamic corner: make the engine grade-aware, Grade 1 unchanged" \
  -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VikuhbvfoawebLLmt7X48x"
```

---

### Task 2: The 17 Grade 2 rows and per-grade rules

**Files:**
- Modify: `lib/curriculum/src/islamic/rows2.ts`, `lib/curriculum/src/islamic/build.ts` (`CONFLICTS`), `lib/curriculum/src/__tests__/islamic.test.ts`, `lib/curriculum/src/__tests__/islamicAudioPlan.test.ts`, `artifacts/mobile/services/__tests__/islamicAudioGate.test.ts`

**Interfaces:**
- Consumes: Task 1's `rowFor`, `tagOf`, `ISLAMIC_ROWS`, `CONFLICTS`.
- Produces: 17 Grade 2 rows, so `ISLAMIC_LESSONS.length === 36`, `ISLAMIC_ACTIVITIES.length === 216`, a larger `ISLAMIC_AUDIO_PLAN` (the new clips Task 4 voices), and a gate test that tolerates unreviewed clips until Task 4.

- [ ] **Step 1: Write the failing tests**

In `islamic.test.ts`: import `ISLAMIC_ROWS_G2` and `rowFor`; add

```ts
const G2 = ISLAMIC_ROWS.filter(r => r.grade === 2);
const G1 = ISLAMIC_ROWS.filter(r => r.grade === 1);

test('Grade 2 rows equal the non-surah lessons of both Grade 2 books', () => {
  const lessons = (raw: unknown) => (raw as { units: { lessons: { id: string; title_ar: string }[] }[] }).units.flatMap(u => u.lessons);
  const expected = [
    ...lessons(raw3).filter(l => !l.title_ar.startsWith('سور')).map(l => `g2:s1:${l.id}`),
    ...lessons(raw4).filter(l => !l.title_ar.startsWith('سور')).map(l => `g2:s2:${l.id}`),
  ].sort();
  assert.equal(expected.length, 17);
  assert.deepEqual(G2.map(tag).sort(), expected);
});

test('Grade 2 has 102 activities in six per lesson, Grade 1 keeps 114, 216 in all, ids unique', () => {
  assert.equal(G1.length, 19);
  assert.equal(G2.length, 17);
  assert.equal(ISLAMIC_ACTIVITIES.length, 216);
  assert.equal(ISLAMIC_ACTIVITIES.filter(a => a.id.startsWith('g2-isl-')).length, 102);
  assert.equal(new Set(ISLAMIC_ACTIVITIES.map(a => a.id)).size, 216);
  assert.equal(ISLAMIC_LESSONS.length, 36);
  assert.equal(new Set(ISLAMIC_LESSONS.map(l => l.lessonId)).size, 36);
});

test('grades never mix: a Grade 2 activity offers only Grade 2 text, and the reverse', () => {
  const textOf = (rows: readonly IslamicRow[]) => new Set(rows.flatMap(r => [titleOf(r), ...r.clauses, r.cloze.word, ...(r.cloze.wrong ?? [])]));
  const g1Text = textOf(G1);
  const g2Text = textOf(G2);
  for (const a of ISLAMIC_ACTIVITIES) {
    if (a.kind === 'order') continue;
    const own = a.id.startsWith('g2-') ? g2Text : g1Text;
    const other = a.id.startsWith('g2-') ? g1Text : g2Text;
    for (const c of a.choices) {
      assert.ok(own.has(c), `${a.id}: «${c}» is not text of its own grade`);
      assert.ok(!other.has(c) || own.has(c), a.id);
    }
  }
});

test('a Grade 2 fill-in names two wrong words: not in its clause, whole words of another Grade 2 lesson', () => {
  for (const r of G2) {
    assert.ok(r.cloze.wrong, `${tag(r)}: Grade 2 rows name their wrong words`);
    const [w1, w2] = r.cloze.wrong!;
    assert.notEqual(w1, w2, tag(r));
    const clauseWords = r.clauses[r.cloze.clause]!.split(' ');
    for (const w of [w1, w2]) {
      assert.ok(!clauseWords.includes(w), `${tag(r)}: wrong word «${w}» is in the clause`);
      const home = G2.find(o => tag(o) !== tag(r) && o.clauses.some(c => c.split(' ').includes(w)));
      assert.ok(home, `${tag(r)}: «${w}» is not a whole word of another Grade 2 lesson`);
    }
  }
});

test('a Grade 2 lesson with one clause keeps it whole: the clause is the printed sentence without its full stop', () => {
  for (const r of G2.filter(x => x.clauses.length === 1)) {
    assert.equal(r.clauses[0], rawLesson(r).main_idea_ar.replace(/[.]$/, ''), tag(r));
  }
});
```

Add the Grade 2 raw imports at the top: `import raw3 from '../data/iqra_curriculum_g2_islamic_sem1.json' with { type: 'json' };` and `import raw4 from '../data/iqra_curriculum_g2_islamic_sem2.json' with { type: 'json' };`.

Adapt the Task-1 tests that were written for 19 rows / one grade (edit in place):
- «the row set equals the non-surah lessons of both Grade 1 books»: compare `G1.map(tag).sort()` to the Grade 1 expectations written as `g1:s1:<id>` / `g1:s2:<id>`.
- «nineteen rows…»: rename to «rows are unique, real and never a surah», assert `ISLAMIC_ROWS.length === 36` and `new Set(ISLAMIC_ROWS.map(tag)).size === 36`.
- «every clause is a verbatim…»: change the clause-count assertion to ``assert.ok(r.clauses.length >= (r.grade === 1 ? 2 : 1), `${tag(r)} has too few clauses`)``; the two-word floor stays.
- «a clause text is never shared…» and «titles are unique…»: key the grouping by `` `${r.grade}:${r.semester}` `` instead of the semester.
- «six activities per lesson, 114 in all…»: delete (replaced by the Grade 2 count test above).
- «the right choice is the lesson's own…»: the `owner` helper becomes ``(row: IslamicRow, text: string) => ISLAMIC_ROWS.find(r => r.grade === row.grade && r.semester === row.semester && r.clauses.includes(text))``; call it as `owner(row, c)`. In the cloze branch, when `row.cloze.wrong` is set assert `a.choices.filter((_, i) => i !== a.answer).sort()` deep-equals `[...row.cloze.wrong].sort()`, else keep the pool assertions.

In `islamicAudioPlan.test.ts` and `artifacts/mobile/services/__tests__/islamicAudioGate.test.ts`: change any assertion that names a fixed clip count (83) to compare against `ISLAMIC_AUDIO_PLAN.length`. In the gate test replace «the reviewed set is exactly the plan…» with the interim form (Task 4 restores equality):

```ts
test('every reviewed clip is a plan clip (clips not yet reviewed stay silent until Task 4 of the Grade 2 plan)', async () => {
  const { ISLAMIC_AUDIO_PLAN } = await import('@workspace/curriculum/islamic');
  const plan = new Set(ISLAMIC_AUDIO_PLAN.map((c: { slug: string }) => c.slug));
  const stray = [...ISLAMIC_AUDIO_REVIEWED].filter(s => !plan.has(s));
  assert.deepEqual(stray, [], 'reviewed slugs that no activity needs');
});
```

- [ ] **Step 2: Run to verify they fail**

Run: `node --experimental-strip-types --test src/__tests__/islamic.test.ts`
Expected: FAIL (`ISLAMIC_ROWS_G2` is empty: 17-lesson and 216-activity assertions).

- [ ] **Step 3: Write the rows**

Replace `rows2.ts` with the following. Every clause is an exact, in-order piece of the lesson's `main_idea_ar`; the test enforces it. Cloze tuples are `[clause index, word, [wrong, wrong]]`.

```ts
// The 17 non-surah Grade 2 lessons, in book order. Hand-cut from each lesson's printed main idea: no word is added or
// changed (a clause may drop a leading word at a cut, never reword). Surah lessons belong to the Quran corner.
// A lesson whose sentence has no comma or «؛» (nine of the 17) keeps it whole as its one clause.
import { rowFor } from './rows.ts';
import type { IslamicRow } from './types.ts';

const R = rowFor(2);

export const ISLAMIC_ROWS_G2: readonly IslamicRow[] = [
  // Semester 1
  R('u1_l1', 1, ['يَقومُ الإيمانُ عَلى عِدَّةِ أَرْكانٍ يُصَدِّقُ بِها الْمُسْلِمُ'], [0, 'أَرْكانٍ', ['صَداقاتٍ', 'أَسْماءِ']]),
  R('u1_l2', 1, [
    'أَعَدَّ اللهُ تَعالى لِمَنْ يَحْرِصُ عَلى تِلاوَةِ الْقُرْآنِ الْكَريمِ',
    'مَنْزِلَةً عالِيَةً في الدُّنْيا وَالآخِرَةِ',
  ], [1, 'عالِيَةً', ['الْخَمْسَةِ', 'يُحِبُّها']]),
  R('u2_l2', 1, [
    'اتَّصَفَ سَيِّدُنا مُحَمَّدٌ صَلّى اللهُ عَلَيْهِ وَسَلَّمَ بِكَثيرٍ مِنَ الأَخْلاقِ الْحَميدَةِ',
    'الصِّدْقِ، وَالأَمانَةِ',
  ], [0, 'الْحَميدَةِ', ['الْغَنَمِ', 'الْبِعْثَةِ']]),
  R('u2_l3', 1, ['أَمَرَنا اللهُ تَعالى بِبِرِّ الْوالِدَيْنِ وَحُبِّهِما وَاحْتِرامِهِما'], [0, 'الْوالِدَيْنِ', ['الْمَكانِ', 'الدُّنْيا']]),
  R('u3_l2', 1, [
    'اللهُ تَعالى هُوَ الرَّزّاقُ',
    'يُعْطي جَميعَ الْمَخْلوقاتِ أَرْزاقَهُمْ',
  ], [1, 'الْمَخْلوقاتِ', ['الصِّفاتِ', 'الشَّرِّ']]),
  R('u3_l3', 1, ['لِلْوُضوءِ أَعْمالٌ يَحْرِصُ الْمُسْلِمُ عَلى أَدائِها'], [0, 'يَحْرِصُ', ['يَفْعَلُ', 'يَصْعُبُ']]),
  R('u4_l1', 1, ['حَثَّنا الإِسْلامُ عَلى حُسْنِ مُعامَلَةِ الأُخْتِ وَمَحَبَّتِها'], [0, 'الأُخْتِ', ['الْمَكانِ', 'الْبِعْثَةِ']]),
  R('u4_l2', 1, ['دَعانا سَيِّدُنا مُحَمَّدٌ صَلّى اللهُ عَلَيْهِ وَسَلَّمَ إِلى التَّحَلّي بِالصِّدْقِ'], [0, 'التَّحَلّي', ['الْغَنَمِ', 'الدُّنْيا']]),
  R('u4_l3', 1, ['أَمَرَنا دينُنا بِتَنْظيفِ الْمَكانِ الَّذي نَعيشُ فيهِ'], [0, 'بِتَنْظيفِ', ['الصِّفاتِ', 'أَسْماءِ']]),
  // Semester 2
  R('u1_l1', 2, [
    'الْقادِرُ اسْمٌ مِنْ أَسْماءِ اللهِ الْحُسْنى',
    'أَنَّ اللهَ تَعالى وَحْدَهُ يَفْعَلُ ما يُريدُ',
    'وَلا يَصْعُبُ عَلَيْهِ شَيْءٌ',
  ], [1, 'يَفْعَلُ', ['الْمَكانِ', 'الْبِعْثَةِ']]),
  R('u1_l3', 2, [
    'الصَّلاةُ رُكْنٌ مِنْ أَرْكانِ الإِسْلامِ الْخَمْسَةِ',
    'فَرَضَها اللهُ تَعالى عَلى الْمُسْلِمِ كُلَّ يَوْمٍ',
  ], [0, 'رُكْنٌ', ['الْغَنَمِ', 'الدُّنْيا']]),
  R('u2_l2', 2, [
    'عَمِلَ سَيِّدُنا مُحَمَّدٌ صَلّى اللهُ عَلَيْهِ وَسَلَّمَ قَبْلَ الْبِعْثَةِ',
    'في رَعْيِ الْغَنَمِ وَالتِّجارَةِ',
  ], [1, 'الْغَنَمِ', ['الْمَكانِ', 'الصِّفاتِ']]),
  R('u2_l3', 2, [
    'حَثَّنا سَيِّدُنا رَسولُ اللهِ صَلّى اللهُ عَلَيْهِ وَسَلَّمَ عَلى الإِحْسانِ إِلى الْجارِ وَتَقْديمِ الْعَوْنِ لَهُ',
    'وَحَذَّرَنا مِنْ إيذائِهِ',
  ], [0, 'الْجارِ', ['الْبِعْثَةِ', 'الدُّنْيا']], { generic: [1] }),
  R('u3_l2', 2, [
    'حُسْنُ الْخُلُقِ مِنَ الصِّفاتِ الَّتي يُحِبُّها اللهُ تَعالى وَرَسولُهُ صَلّى اللهُ عَلَيْهِ وَسَلَّمَ',
    'وَصاحِبُ الْخُلُقِ الْحَسَنِ مَحْبوبٌ عِنْدَ اللهِ تَعالى وَعِنْدَ النّاسِ',
  ], [1, 'مَحْبوبٌ', ['الْغَنَمِ', 'تَرْبِيَتِنا']]),
  R('u3_l3', 2, [
    'يَحُثُّنا الإِسْلامُ عَلى بِناءِ صَداقاتٍ حَسَنَةٍ تُعينُنا عَلى الْخَيْرِ',
    'وَتُبْعِدُنا عَنِ الشَّرِّ',
  ], [0, 'صَداقاتٍ', ['أَسْماءِ', 'الْخَمْسَةِ']], { generic: [1] }),
  R('u4_l2', 2, [
    'حَثَّنا سَيِّدُنا مُحَمَّدٌ صَلّى اللهُ عَلَيْهِ وَسَلَّمَ عَلى إِتْقانِ الْعَمَلِ',
    'لِنَنالَ مَحَبَّةَ اللهِ تَعالى',
  ], [0, 'إِتْقانِ', ['الْغَنَمِ', 'الأُخْتِ']], { generic: [1] }),
  R('u4_l3', 2, [
    'يَحُثُّنا الإِسْلامُ عَلى احْتِرامِ مُعَلِّمينا وَمُعَلِّماتِنا',
    'لِما لَهُمْ مِنْ دَوْرِ كَبيرٍ في تَرْبِيَتِنا وَتَعْليمِنا',
  ], [0, 'احْتِرامِ', ['الْمَكانِ', 'الشَّرِّ']]),
];
```

In `build.ts` add the Grade 2 conflicts (inside `CONFLICTS`, after the Grade 1 pairs). These are the pairs a clash was foreseen for; step 4 can add more:

```ts
  ['g2:s1:u2_l2', 'g2:s1:u4_l2'],
  ['g2:s1:u2_l3', 'g2:s1:u4_l1'],
  ['g2:s2:u2_l3', 'g2:s2:u4_l2'],
  ['g2:s2:u2_l3', 'g2:s2:u3_l2'],
  ['g2:s2:u3_l2', 'g2:s2:u4_l2'],
  ['g2:s2:u3_l2', 'g2:s2:u4_l3'],
  ['g2:s2:u2_l2', 'g2:s2:u4_l2'],
```

- [ ] **Step 4: Run to verify they pass, then read every Grade 2 choice set**

Run: `node --experimental-strip-types --test src/__tests__/islamic.test.ts src/__tests__/islamicAudioPlan.test.ts`
Expected: PASS. If a clause test fails, the clause is not an exact piece of the printed sentence: fix the clause against `src/data/iqra_curriculum_g2_islamic_sem{1,2}.json`, never the test.

Then dump every Grade 2 question to a scratch file outside the repo and **read all 102** (slice 1's review found four wrong-choice-also-right misses only after the fact):

```bash
node --experimental-strip-types -e "import('./src/islamic/index.ts').then(m => { for (const a of m.ISLAMIC_ACTIVITIES.filter(x => x.id.startsWith('g2-'))) { if (a.kind === 'order') continue; const ask = a.kind === 'clause-lesson' ? a.clause : a.kind === 'lesson-clause' ? a.title : a.stem; console.log(a.id + '\n  ask: ' + ask + '\n' + a.choices.map((c, i) => '  ' + (i === a.answer ? '*' : '-') + ' ' + c).join('\n')); } })" > "$SCRATCH/g2-questions.txt"
```

(`$SCRATCH` = the session scratchpad directory.) For each question check, as a Muslim teacher would: every `-` choice is false or clearly not this lesson's text, and no `-` choice is also a correct answer; a fill-in's wrong words make a false or ungrammatical sentence. Fix a clash by adding a `CONFLICTS` pair (lessons) or by changing the row's `wrong` pair (words, each still a whole word of another Grade 2 lesson); then rerun this step. Record in the report what you changed and why.

- [ ] **Step 5: Full curriculum suite, typecheck, gate test**

Run: `pnpm --filter @workspace/curriculum test` — expect all pass (any remaining assertion naming 19 / 114 / 83 is stale: update it to the per-grade or plan-length form, never delete the invariant).
Run (in `artifacts/mobile`): `node --experimental-strip-types --test services/__tests__/islamicAudioGate.test.ts services/__tests__/islamicViews.test.ts` — expect PASS.
Run (repo root): `pnpm run typecheck` — expect clean.
Run: `pnpm --filter @workspace/curriculum run verify` — expect 0 errors.

- [ ] **Step 6: Commit**

```bash
git add lib/curriculum/src/islamic lib/curriculum/src/__tests__ artifacts/mobile/services/__tests__/islamicAudioGate.test.ts
git commit -m "Islamic corner: the 17 Grade 2 lessons (102 activities), per-grade rules" \
  -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VikuhbvfoawebLLmt7X48x"
```

---

### Task 3: The Grade 1 / Grade 2 switch on the hub

**Files:**
- Create: `artifacts/mobile/services/islamic/grade.ts`, `artifacts/mobile/services/__tests__/islamicGrade.test.ts`
- Modify: `artifacts/mobile/services/islamicProgressStorage.ts`, `artifacts/mobile/app/curriculum/islamic/index.tsx`, `artifacts/mobile/services/locales/ar.ts`, `artifacts/mobile/services/locales/en.ts`, `artifacts/mobile/services/__tests__/islamicViews.test.ts`

**Interfaces:**
- Consumes: `ISLAMIC_LESSONS[].gradeId` (Task 1), `SegmentedControl` (`components/generator/SegmentedControl.tsx`: `{ label, options: readonly string[], index, onChange, accent }`), `useAuth`.
- Produces: `IslamicGradeChoice = 1 | 2`, `ISLAMIC_GRADE_OPTIONS`, `islamicGradeKey(accountId)`, `parseGrade(raw)`, `gradeIdOf(g)`; `loadIslamicGrade(accountId)`, `saveIslamicGrade(accountId, g)`; locale keys `islamicGradeLabel`, `islamicGrade1`, `islamicGrade2`.

- [ ] **Step 1: Write the failing tests**

`services/__tests__/islamicGrade.test.ts`:

```ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ISLAMIC_GRADE_OPTIONS, gradeIdOf, islamicGradeKey, parseGrade } from '../islamic/grade.ts';

test('the grade choice defaults to Grade 1 and only «2» selects Grade 2', () => {
  assert.equal(parseGrade(null), 1);
  assert.equal(parseGrade('1'), 1);
  assert.equal(parseGrade('2'), 2);
  assert.equal(parseGrade('3'), 1);
  assert.equal(parseGrade('garbage'), 1);
});

test('options are appended, Grade 1 first; the key is the corner\'s own and per account', () => {
  assert.deepEqual([...ISLAMIC_GRADE_OPTIONS], [1, 2]);
  assert.equal(gradeIdOf(1), 'grade-1');
  assert.equal(gradeIdOf(2), 'grade-2');
  assert.equal(islamicGradeKey('u1'), '@iqra_islamic_grade_v1:u1');
  assert.notEqual(islamicGradeKey('u1'), '@iqra_islamic_v1:u1');
});
```

In `islamicViews.test.ts` append:

```ts
test('the hub switches grade with the shared SegmentedControl, remembers it, and lists only that grade', () => {
  const src = read('app', 'curriculum', 'islamic', 'index.tsx');
  assert.match(src, /<SegmentedControl\b/);
  assert.match(src, /islamicGrade1/);
  assert.match(src, /islamicGrade2/);
  assert.match(src, /loadIslamicGrade/);
  assert.match(src, /saveIslamicGrade/);
  assert.match(src, /gradeIdOf\(/);
  assert.match(src, /l\.gradeId === /);
});
```

- [ ] **Step 2: Run to verify they fail**

Run (in `artifacts/mobile`): `node --test services/__tests__/islamicGrade.test.ts services/__tests__/islamicViews.test.ts`
Expected: FAIL (no `islamic/grade.ts`; hub has no switch).

- [ ] **Step 3: Implement**

`services/islamic/grade.ts`:

```ts
/**
 * Which grade the Islamic education hub shows. The choice is remembered per account on this device, in a key of its
 * own (the progress store is keyed by activity id and is never touched). Pure: loadable by `node --test`.
 */
export type IslamicGradeChoice = 1 | 2;
/** Append new grades; never reorder (the position is what the segmented control moves). */
export const ISLAMIC_GRADE_OPTIONS: readonly IslamicGradeChoice[] = [1, 2];

export const islamicGradeKey = (accountId: string): string => `@iqra_islamic_grade_v1:${accountId}`;
export const parseGrade = (raw: string | null): IslamicGradeChoice => (raw === '2' ? 2 : 1);
export const gradeIdOf = (g: IslamicGradeChoice): 'grade-1' | 'grade-2' => (g === 2 ? 'grade-2' : 'grade-1');
```

`services/islamicProgressStorage.ts`: extend the import `import { islamicGradeKey, parseGrade, type IslamicGradeChoice } from './islamic/grade.ts';` and append:

```ts
/** The grade the hub last showed; Grade 1 when nothing (or nothing readable) is stored. */
export async function loadIslamicGrade(accountId: string): Promise<IslamicGradeChoice> {
  try {
    return parseGrade(await AsyncStorage.getItem(islamicGradeKey(accountId)));
  } catch {
    return 1;
  }
}

export async function saveIslamicGrade(accountId: string, grade: IslamicGradeChoice): Promise<void> {
  try {
    await AsyncStorage.setItem(islamicGradeKey(accountId), String(grade));
  } catch {
    // A grade that cannot be remembered just opens on Grade 1 next time.
  }
}
```

Locale keys, `ar.ts` (next to the other `islamic*` keys; also replace the two Grade-1-specific strings):

```ts
  islamicEntryHint: 'جُمَل من كتاب الصفّين الأول والثاني',
  islamicIntro: 'جُمَل من كتاب التربية الإسلامية: اختر الجواب الصحيح',
  islamicGradeLabel: 'الصف',
  islamicGrade1: 'الصف الأول',
  islamicGrade2: 'الصف الثاني',
```

`en.ts`:

```ts
  islamicEntryHint: 'Sentences from the Grade 1 and Grade 2 books',
  islamicIntro: 'Sentences from the Islamic Education book: pick the right answer',
  islamicGradeLabel: 'Grade',
  islamicGrade1: 'Grade 1',
  islamicGrade2: 'Grade 2',
```

(Replace the existing `islamicEntryHint` / `islamicIntro` lines in each file; do not add duplicates.)

`app/curriculum/islamic/index.tsx` edits:
1. Imports: `import React, { useCallback, useEffect, useMemo, useState } from 'react';`; add `import { useAuth } from '@/context/AuthContext';`, `import { SegmentedControl } from '@/components/generator/SegmentedControl';`, `import { ISLAMIC_GRADE_OPTIONS, gradeIdOf, type IslamicGradeChoice } from '@/services/islamic/grade';`, `import { loadIslamicGrade, saveIslamicGrade } from '@/services/islamicProgressStorage';`. Update the file's header comment: «Grades 1–2».
2. Replace the module-level `GROUPS` with a pure helper:

```ts
const groupsOf = (gradeId: Lesson['gradeId']) => [
  ...new Map(ISLAMIC_LESSONS.filter(l => l.gradeId === gradeId).map(l => [`${l.semester}-${l.unit}`, { semester: l.semester, unit: l.unit }])).values(),
];
```

3. In `IslamicCornerScreen`: after the existing hooks add

```ts
  const { user } = useAuth();
  const accountId = user?.id ?? 'device';
  const [grade, setGrade] = useState<IslamicGradeChoice>(1);
  useEffect(() => {
    let alive = true;
    void loadIslamicGrade(accountId).then(g => { if (alive) setGrade(g); });
    return () => { alive = false; };
  }, [accountId]);
  const gradeId = gradeIdOf(grade);
  const groups = useMemo(() => groupsOf(gradeId), [gradeId]);
```

4. Inside `<CornerFrame>` after the silent-note block and before the groups, add

```tsx
      <View style={{ paddingHorizontal: 16, paddingTop: 12 }}>
        <SegmentedControl
          label={t('islamicGradeLabel')}
          options={[t('islamicGrade1'), t('islamicGrade2')]}
          index={ISLAMIC_GRADE_OPTIONS.indexOf(grade)}
          onChange={i => {
            const next = ISLAMIC_GRADE_OPTIONS[i] ?? 1;
            setGrade(next);
            void saveIslamicGrade(accountId, next);
          }}
          accent={colors.primary}
        />
      </View>
```

5. Replace `{GROUPS.map(g => (` with `{groups.map(g => (` and the lesson filter `ISLAMIC_LESSONS.filter(l => l.semester === g.semester && l.unit === g.unit)` with `ISLAMIC_LESSONS.filter(l => l.gradeId === gradeId && l.semester === g.semester && l.unit === g.unit)`.

- [ ] **Step 4: Run to verify they pass**

Run (mobile): `node --test services/__tests__/islamicGrade.test.ts services/__tests__/islamicViews.test.ts services/__tests__/cornerTheme.test.ts services/__tests__/i18n.test.ts services/__tests__/i18nTerminology.test.ts services/__tests__/whatsNew.test.ts`
Expected: PASS (ar/en parity holds; no «اقرأ»; no `palette`).
Run (repo root): `pnpm run typecheck` — expect clean (if router types complain, delete the git-ignored `artifacts/mobile/.expo/types/router.d.ts` and regenerate; it is not a source change).

- [ ] **Step 5: Look at it in a browser (phone 390 and desktop 1280, Arabic, light and dark)**

Build the web app (`EXPO_PUBLIC_DEMO_MODE=true pnpm run build:web` in `artifacts/mobile`), serve it, and with Playwright check: the hub opens on Grade 1 with 9 + 10 lessons grouped by unit; tapping «الصف الثاني» shows the 17 Grade 2 lessons by semester and unit with real titles (this proves `getLessonById` resolves the Grade 2 ids); a Grade 2 lesson opens and its six activities render (one of each shown kind); reloading remembers Grade 2. Save screenshots in the scratchpad; do not commit them.

- [ ] **Step 6: Commit**

```bash
git add artifacts/mobile/services/islamic/grade.ts artifacts/mobile/services/__tests__/islamicGrade.test.ts artifacts/mobile/services/__tests__/islamicViews.test.ts artifacts/mobile/services/islamicProgressStorage.ts artifacts/mobile/app/curriculum/islamic/index.tsx artifacts/mobile/services/locales/ar.ts artifacts/mobile/services/locales/en.ts
git commit -m "Islamic corner: Grade 1 / Grade 2 switch on the hub" \
  -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VikuhbvfoawebLLmt7X48x"
```

---

### Task 4: Voice, listen to and approve the Grade 2 clips (controller, owner's go-ahead)

Not for an implementer subagent: it spends credits and needs the owner's ears. The controller runs it, asking before each paid step. Reuse slice 1's procedure exactly (voice «Mahmoud - Arabic Teacher» `AaPQgKx5hTECmrEMhiZn`, model `eleven_v3`, `generations_count: 1`, **one take per clip, never repeat a call to retry**; output host `elevenlabsusercontent.com` is allowed).

**Files:**
- Modify: `artifacts/mobile/public/islamic-audio/` (new `.mp3` + `_manifest.json`), `artifacts/mobile/services/islamic/audioGate.ts`, `artifacts/mobile/services/__tests__/islamicAudioGate.test.ts`

- [ ] **Step 1: Print the work list**

Run (in `lib/curriculum`): `pnpm run islamic-audio-worklist -- --out "$SCRATCH/g2-worklist.json"`. The list is every plan clip in voicing order; the clips to voice are those with no file in `artifacts/mobile/public/islamic-audio/` (the 83 Grade 1 clips and any phrase identical to one already voiced are skipped by slug). State the count and the first line of the cost to the owner and ask for the go-ahead.

- [ ] **Step 2: Voice ONE clip containing «صَلّى اللهُ عَلَيْهِ وَسَلَّمَ» first**

Pick the shortest clip containing the formula (a Grade 2 sentence such as `عَمِلَ سَيِّدُنا مُحَمَّدٌ صَلّى اللهُ عَلَيْهِ وَسَلَّمَ قَبْلَ الْبِعْثَةِ`), voice it once with `creative_generate_speech`, download, slow it (`ffmpeg -filter:a atempo=0.85 -codec:a libmp3lame -q:a 2`), process it (`islamic-audio-process`), and have the owner listen before any other clip is spent. If it is wrong, stop and ask: do not retry blind.

- [ ] **Step 3: Voice the rest, one take each**

Voice every remaining clip once, download, slow, then run `pnpm run islamic-audio-process -- <inDir>` (add `--dry-run` first). A clip the pipeline rejects (speech loss, over 12 s) is reported, not trimmed; ask before spending a retake and record each retake.

- [ ] **Step 4: Build the review page and listen**

Run `pnpm run islamic-audio-review` and give the owner the page. They listen to every new clip and approve or send back; the page is hash-bound, so a clip changed after it was heard is refused.

- [ ] **Step 5: Apply the review**

Run `pnpm run islamic-audio-apply -- <reviewed.json> --dry-run`, then without `--dry-run`. Expected: `ISLAMIC_AUDIO_REVIEWED` gains exactly the approved slugs; a redo slug stays out and its activities stay silent.

- [ ] **Step 6: Restore the exact-equality gate test**

In `islamicAudioGate.test.ts` replace the interim test with the slice 1 form (every plan clip is reviewed, and the sets are equal) **only if every clip was approved**; if some were sent back, keep the interim test and record the unreviewed slugs in the status log's *Not verified*. Run `node --test services/__tests__/islamicAudioGate.test.ts` — expect PASS. Check a few new clips load from production only after the merge (Task 5).

- [ ] **Step 7: Commit**

```bash
git add artifacts/mobile/public/islamic-audio artifacts/mobile/services/islamic/audioGate.ts artifacts/mobile/services/__tests__/islamicAudioGate.test.ts
git commit -m "Islamic corner: Grade 2 clips, listened to and approved" \
  -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VikuhbvfoawebLLmt7X48x"
```

---

### Task 5: «ما الجديد», status log, full checks, draft PR

**Files:**
- Modify: `artifacts/mobile/services/whatsNew.ts`, `artifacts/mobile/services/locales/ar.ts`, `artifacts/mobile/services/locales/en.ts`, `docs/status-log.md`, `CLAUDE.md` (only if a sentence there says «Grade 1» for the corner)

- [ ] **Step 1: «ما الجديد» entry (test first)**

Add above the `islamic-corner-grade-1` entry in `WHATS_NEW`:

```ts
  {
    id: 'islamic-corner-grade-2',
    // The day it merges: re-date it if the merge is another day (a later date stays hidden until it comes).
    date: '2026-12-28',
    roles: ['teacher', 'student'],
    titleKey: 'whatsNewIslamic2Title',
    bodyKey: 'whatsNewIslamic2Body',
    route: '/curriculum/islamic',
  },
```

Locale keys, `ar.ts`: `whatsNewIslamic2Title: 'التربية الإسلامية: الصف الثاني',` and `whatsNewIslamic2Body: 'جُمَل من كتاب الصف الثاني بالأنشطة نفسها، مع أصواتها: اختر الدرس، اختر الجملة وأكمل الكلمة.',`; `en.ts`: `whatsNewIslamic2Title: 'Islamic Education: Grade 2',` and `whatsNewIslamic2Body: 'Sentences from the Grade 2 book in the same short activities, with sound: pick the lesson, pick the sentence and fill in the word.',`. Never change a shipped entry's `id`. If the sound of some clips was not approved, drop «مع أصواتها» / «with sound» from the body.
Run `node --test services/__tests__/whatsNew.test.ts services/__tests__/i18n.test.ts` — expect PASS.

- [ ] **Step 2: Status-log entry at the TOP of `docs/status-log.md`**

Title «The Islamic education corner, slice 2: Grade 2 book sentences — 2026-12-28». Sections *Built* (17 lessons, 102 activities, N new clips, the grade switch), *Verified* (the exact test counts you ran, the browser checks, the clip files served after merge), *Not verified* (a real phone and a heard clip on a device, clause cuts and fill-in wrong words against the printed book, any unreviewed slugs, whether the OTA reached devices), *Known limits* (nine lessons keep one whole clause and repeat prompts across kinds; fill-in wrong words are hand-picked and some repeat across lessons («الْغَنَمِ», «الْمَكانِ»), so a child can learn which words are never right; no pictures; no hadith or dua wording; Grade 3 and the surah lessons are later slices). Name the clauses cut at a book comma versus at a conjunction, and any `CONFLICTS` pair added during Task 2's read-through.

- [ ] **Step 3: Everything CI runs**

Run: `pnpm run typecheck`; in `artifacts/mobile` `pnpm test`; in `lib/curriculum` `pnpm test` and `pnpm run verify`; in `artifacts/api-server` `pnpm build && pnpm test`. Expect all green; a failure outside this change (for example a random-draw flake in `lib/math-practice`) is rerun once and reported, never skipped.

- [ ] **Step 4: Commit, push, draft PR**

```bash
git add artifacts/mobile/services/whatsNew.ts artifacts/mobile/services/locales/ar.ts artifacts/mobile/services/locales/en.ts docs/status-log.md
git commit -m "Islamic corner: what's new and status-log entry for Grade 2" \
  -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VikuhbvfoawebLLmt7X48x"
git push -u origin claude/islamic-corner-grade-2
```

Create the PR as a draft with `gh api -X POST repos/nizarabuahmad/iqraa/pulls --input <json file>` (head `claude/islamic-corner-grade-2`, base `main`, `draft: true`, body: what changed, what was verified and not, the caveats above, ending with `🤖 Generated with [Claude Code](https://claude.com/claude-code)` and the session link), then `subscribe_pr_activity`. Marking ready, merging, and the production OTA (`gh workflow run mobile-update.yml -f branch=production`) each wait for the owner's explicit yes.

---

## Self-review

- **Spec coverage:** scope (17 lessons) → Task 2 rows + count test; per-grade ids / lesson ids / choices / conflicts → Tasks 1–2; one-whole-clause rule → Task 2 rows + test; no `steps` → Task 2 (no row sets `steps`; the existing «only table manners has steps» test keeps asserting `['g1:s1:u3_l3']`); hub switch + remembered grade + locale keys → Task 3; audio (new clips only, formula clip first, same pipeline, gate keeps both grades) → Task 4; shipping (entry, log, draft PR, owner gates) → Task 5; testing list → Tasks 1–3 and 5.
- **Placeholders:** the only recorded values are the Task 1 fingerprint (printed by step 1) and Task 4's counts (printed by the worklist); no step says «TODO» or «similar to».
- **Type consistency:** `tagOf` / `rowFor` / `ISLAMIC_ROWS_G2` / `gradeIdOf` / `IslamicGradeChoice` / `loadIslamicGrade` / `saveIslamicGrade` / `islamicGrade1` / `islamicGrade2` / `islamicGradeLabel` are spelled the same wherever they appear.
- **Deviations from the spec, on purpose:** activity ids keep the semester (`g2-isl-s1-u1_l1-…`) because lesson keys repeat across semesters; Grade 2 fill-ins name their wrong words per row (`cloze.wrong`) instead of drawing from a shared pool, because a noun pool makes also-right distractors for noun blanks.
