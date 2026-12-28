# Islamic education corner, slice 1: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A new «التربية الإسلامية» corner for the 19 non-surah Grade 1 lessons, built only from the book's own printed sentences, with 114 activities and a voiced-clip pipeline whose clips play only once the owner has listened (Tasks 1–7 ship the gate empty; Task 8 voiced and approved all 84; a final review then dropped one, leaving 83).

**Architecture:** The Arabic corner is the model, so each piece has a sibling here. A pure data table (`lib/curriculum/src/islamic/rows.ts`) feeds a pure activity builder. The builder is checked against the book JSON by tests. A thin set of React views draws the activities. The audio plan, gate, cache and the four audio scripts are the Arabic ones, parameterised so a second corner can use them instead of copying them.

**Tech Stack:** TypeScript (node `--experimental-strip-types` tests), Expo / React Native Web, expo-router, `@workspace/curriculum` package exports, ElevenLabs voicing through MCP.

**Spec:** `docs/superpowers/specs/2026-12-27-islamic-corner-slice-1-design.md`

## Global Constraints

- Every sentence a child reads or hears is a contiguous piece of a lesson's printed `main_idea_ar` (`lib/curriculum/src/data/iqra_curriculum_g1_islamic_sem{1,2}.json`) with the book's own vowel marks. No hadith, dua or verse wording is added.
- Every wrong choice is a true title, clause or word of another lesson, never an invented statement.
- No `sed -i` / `perl -pi` on source. Use the Edit tool. `git add` named paths only. Check `git diff --stat` for `Bin N -> M bytes` on any text file.
- Mobile tests live only in `artifacts/mobile/services/__tests__/`. A test file there cannot import `react-native` or `expo-*`; read component source as text instead (see `arabicViews.test.ts`).
- Corner code takes colours from `useColors()`, never `palette`. Text on a `colors.primary` fill is `colors.primaryForeground`, never `'#fff'`. No hand-written hex in components.
- The Latin product name is "Iqrra". The Arabic brand is «إقرأ». The quoted verb «اقرأ» must not appear in locale strings or app source.
- A change users can see adds a «ما الجديد» entry to `WHATS_NEW` in `artifacts/mobile/services/whatsNew.ts` (never change a shipped `id`). The write-up goes at the TOP of `docs/status-log.md`, not in `STATUS.md`.
- Voice «Mahmoud - Arabic Teacher» `AaPQgKx5hTECmrEMhiZn`, model `eleven_v3`, `generations_count: 1`, one take per clip, never repeat a speech call to retry. Review approvals are hash-bound. Slug = `'i'` + 8 hex FNV-1a of the exact vowelled text.
- No `app.json` `version` bump (no native change). No schema, API or `EXPO_PUBLIC_*` change.
- Commit trailers on every commit: `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01VikuhbvfoawebLLmt7X48x`. No model names in code, docs, PR text or commit bodies.
- Never push to `main`. Branch: `claude/islamic-corner-slice-1` (already created, spec committed). Spending ElevenLabs credits (Task 8) and merging or dispatching the production OTA each need the owner's go-ahead.

## File Structure

| File | Responsibility |
| --- | --- |
| `lib/curriculum/src/islamic/types.ts` | Row and activity types |
| `lib/curriculum/src/islamic/rows.ts` | The 19 hand-checked rows (data only) |
| `lib/curriculum/src/islamic/build.ts` | Pure builder: six activities per row, title/lessonId lookups from the book JSON, the cloze wrong-word pool |
| `lib/curriculum/src/islamic/lessons.ts` | Assembles `ISLAMIC_ROWS`, `ISLAMIC_ACTIVITIES`, `ISLAMIC_LESSONS`, `activitiesForLesson` |
| `lib/curriculum/src/islamic/audioPlan.ts` | Slugs, the clip plan, `clipsForActivity`, `clipsForLesson` |
| `lib/curriculum/src/islamic/index.ts` | Barrel; `./islamic` export in `lib/curriculum/package.json` |
| `lib/curriculum/src/arabic/gateSource.ts` | Gains `gateSourceFor(reviewedName, baseName)`; old exports unchanged |
| `lib/curriculum/src/arabic/audioWork.ts` | Verdict functions gain an optional speech ceiling |
| `lib/curriculum/scripts/audioCorner.ts` | Resolves `--corner arabic|islamic` into plan, folders, gate file and constant names |
| `lib/curriculum/scripts/{process,apply,…}-arabic-*.ts`, `arabic-audio-*.ts` | Read `--corner` (default `arabic`, so nothing changes for the Arabic corner) |
| `artifacts/mobile/services/islamic/{audioGate,progress}.ts` | Pure gate and progress key |
| `artifacts/mobile/services/{islamicAudio,islamicProgressStorage}.ts`, `audioCacheStore.ts` | Player, prefetch, cache root, AsyncStorage I/O |
| `artifacts/mobile/hooks/useIslamicProgress.ts` | Progress hook |
| `artifacts/mobile/constants/corners.ts`, `app/curriculum/resources.tsx` | Corner row and library tile |
| `artifacts/mobile/app/curriculum/islamic/{_layout,index,[lessonId]}.tsx` | Hub and lesson screens |
| `artifacts/mobile/components/islamic/*.tsx` | `ListenButton`, `ClauseLessonView`, `LessonClauseView`, `ClozeView`, `OrderView` |
| `artifacts/mobile/components/arabic/ChoiceFrame.tsx` | Gains `stack` and `renderListen` props (defaults keep the Arabic corner byte-identical in behaviour) |
| `artifacts/mobile/public/islamic-audio/` | Clips and `_manifest.json` (Task 8) |

---

### Task 1: Rows, builder and their tests

**Files:**
- Create: `lib/curriculum/src/islamic/types.ts`, `rows.ts`, `build.ts`, `lessons.ts`, `index.ts`
- Modify: `lib/curriculum/package.json` (exports map, next to `"./arabic"`)
- Test: `lib/curriculum/src/__tests__/islamic.test.ts`

**Interfaces:**
- Produces (used by every later task):
  - `type IslamicSemester = 1 | 2`
  - `type IslamicRow = { key: string; semester: IslamicSemester; clauses: string[]; cloze: { clause: number; word: string }; generic?: number[]; steps?: number[] }`
  - `type IslamicActivity = ClauseLesson | LessonClause | ClozeAsk | OrderAsk` (all carry `id` and `lessonId`)
  - `ClauseLesson = { kind: 'clause-lesson'; clause: string; choices: string[]; answer: number }` (choices are titles)
  - `LessonClause = { kind: 'lesson-clause'; title: string; choices: string[]; answer: number }` (choices are clauses)
  - `ClozeAsk = { kind: 'cloze'; stem: string; clause: string; choices: string[]; answer: number }` (choices are words, `stem` holds `BLANK`)
  - `OrderAsk = { kind: 'order'; steps: string[]; shown: number[] }` (`steps` in the book's order; `shown[k]` is the index into `steps` drawn at position k)
  - `BLANK = '_____'`, `CLOZE_POOL`, `rawLesson(row)`, `titleOf(row)`, `lessonIdOf(row)`, `unitOf(row)`, `buildIslamicActivities(row, rows)`
  - `ISLAMIC_ROWS`, `ISLAMIC_ACTIVITIES`, `ISLAMIC_LESSONS` (`{ lessonId; gradeId: 'grade-1'; semester; unit; key; activityIds }[]`), `activitiesForLesson(lessonId)`
- Consumes: `orderFor` from `../arabic/build.ts`; `g1IslamicSem{1,2}LessonKbId` from `../catalogs/`.

- [ ] **Step 1: Write the types**

`lib/curriculum/src/islamic/types.ts`:

```ts
// Types for the Islamic education corner (Grade 1, book sentences only).

export type IslamicSemester = 1 | 2;

export type IslamicRow = {
  /** Lesson key in its semester's book JSON, e.g. 'u3_l3'. Keys repeat across semesters. */
  key: string;
  semester: IslamicSemester;
  /** The main idea cut into pieces: each an exact, in-order substring of `main_idea_ar`. */
  clauses: string[];
  /** The one clause that becomes a fill-in question, and the whole word taken out of it. */
  cloze: { clause: number; word: string };
  /** Clause indices too generic to say which lesson they belong to («عَلَيْنا أَنْ …»); never asked about by title. */
  generic?: number[];
  /** Clause indices that form a sequence in the book's order; present only where the book lists steps. */
  steps?: number[];
};

type Base = { id: string; lessonId: string };

export type ClauseLesson = Base & { kind: 'clause-lesson'; clause: string; choices: string[]; answer: number };
export type LessonClause = Base & { kind: 'lesson-clause'; title: string; choices: string[]; answer: number };
export type ClozeAsk = Base & { kind: 'cloze'; stem: string; clause: string; choices: string[]; answer: number };
export type OrderAsk = Base & { kind: 'order'; steps: string[]; shown: number[] };

export type IslamicActivity = ClauseLesson | LessonClause | ClozeAsk | OrderAsk;
```

- [ ] **Step 2: Write the rows**

`lib/curriculum/src/islamic/rows.ts`. Copy the Arabic exactly; the tests in Step 4 prove every clause is in the book JSON.

```ts
// The 19 non-surah Grade 1 lessons, in book order. Hand-cut from each lesson's printed main idea: no word is added or
// changed. Surah lessons belong to the Quran corner.
import type { IslamicRow, IslamicSemester } from './types.ts';

const R = (
  key: string,
  semester: IslamicSemester,
  clauses: string[],
  cloze: [number, string],
  opts: { generic?: number[]; steps?: number[] } = {},
): IslamicRow => ({ key, semester, clauses, cloze: { clause: cloze[0], word: cloze[1] }, ...opts });

export const ISLAMIC_ROW_LIST: readonly IslamicRow[] = [
  // Semester 1
  R('u1_l1', 1, ['اللهُ تَعالى خالِقُ كُلِّ شَيْءٍ', 'عَلَيْنا أَنْ نَعْبُدَهُ وَحْدَهُ وَنَشْكُرَهُ عَلى نِعَمِهِ'], [0, 'خالِقُ'], { generic: [1] }),
  R('u1_l2', 1, [
    'يَشْهَدُ المُسْلِمُ أَنَّ اللهَ تَعالى واحِدٌ',
    'أَنَّ سَيِّدَنا مُحَمَّدًا صَلَّى اللهُ عَلَيْهِ وَسَلَّمَ رَسولُ اللهِ',
    'هذا هُوَ الرُّكْنُ الْأَوَّلُ مِنْ أَرْكانِ الْإِسْلامِ',
  ], [0, 'واحِدٌ'], { generic: [2] }),
  R('u1_l3', 1, ['أَقولُ «بِسْمِ اللهِ» عِنْدَ كُلِّ عَمَلٍ', 'لِيَرْضى اللهُ تَعالى عَنّي، وَيَزيدَ حَسَناتي'], [1, 'حَسَناتي']),
  R('u2_l1', 1, ['الْقُرْآنُ الْكَريمُ كِتابُ اللهِ تَعالى', 'عَلَيْنا أَنْ نَتَعَلَّمَهُ وَنَقْرَأَهُ وَنُحافِظَ عَلَيْهِ'], [0, 'كِتابُ'], { generic: [1] }),
  R('u2_l2', 1, [
    'لِتِلاوَةِ الْقُرْآنِ الْكَريمِ آدابٌ',
    'عَلَيْنا تَعَلُّمُها وَالِالْتِزامُ بِها',
    'كَالِاسْتِعاذَةِ، وَالْبَسْمَلَةِ، وَحُسْنِ الِاسْتِماعِ',
  ], [0, 'آدابٌ'], { generic: [1] }),
  R('u3_l1', 1, ['وُلِدَ سَيِّدُنا مُحَمَّدٌ صَلَّى اللهُ عَلَيْهِ وَسَلَّمَ في مَكَّةَ الْمُكَرَّمَةِ', 'عامَ الْفيلِ'], [0, 'وُلِدَ']),
  R('u3_l2', 1, ['رَسولي هُوَ سَيِّدُنا مُحَمَّدُ بْنُ عَبْدِ اللهِ', 'مِنْ قَبيلَةِ قُرَيْشٍ', 'أُمُّهُ آمِنَةُ بِنْتُ وَهَبٍ'], [1, 'قَبيلَةِ']),
  R('u3_l3', 1, [
    'الطَّعامُ مِنْ نِعَمِ اللهِ تَعالى',
    'أَنْ يَقولَ الْمُسْلِمُ قَبْلَ الْأَكْلِ: (بِسْمِ اللهِ)',
    'يَأْكُلَ بِيَدِهِ الْيُمْنى',
    'يَأْكُلَ مِمّا يَليهِ',
  ], [2, 'الْيُمْنى'], { steps: [1, 2, 3] }),
  R('u4_l2', 1, ['لِلِاسْتِئْذانِ آدابٌ', 'تَدُلُّ عَلى خُلُقِ صاحِبِها'], [1, 'خُلُقِ']),
  R('u4_l3', 1, ['حَثَّ الْإِسْلامُ عَلى النَّظافَةِ', 'لِجَمالِ الْمَظْهَرِ', 'لِلْحِمايَةِ مِنَ الْأَمْراضِ وَالْجَراثيمِ'], [0, 'النَّظافَةِ']),
  // Semester 2
  R('u1_l2', 2, [
    'يَقومُ الإِسْلامُ عَلى خَمْسَةِ أَرْكانٍ',
    'الشَّهادَتانِ، وَإِقامُ الصَّلاةِ، وَإيتاءُ الزَّكاةِ',
    'صَوْمُ رَمَضانَ، وَحَجُّ الْبَيْتِ لِمَنِ اسْتطاعَ إِلَيْهِ سَبيلاً',
  ], [0, 'خَمْسَةِ']),
  R('u1_l3', 2, [
    'سَيِّدُنا مُحَمَّدٌ صَلَّى اللهُ عَلَيْهِ وَسَلَّمَ رَسولُ اللهِ تَعالى لِجَميعِ النّاسِ',
    'عَلَيْنا أَنْ نُحِبَّهُ وَنَقْتَدِيَ بِهِ',
  ], [0, 'رَسولُ'], { generic: [1] }),
  R('u1_l4', 2, ['المُسْلِمُ يُكْثِرُ مِنَ الصَّلاةِ عَلى سَيِّدِنا مُحَمَّدٍ', 'بِقَوْلِ: (صَلَّى اللهُ عَلَيْهِ وَسَلَّمَ)'], [0, 'يُكْثِرُ']),
  R('u2_l2', 2, ['الرَّحيمُ اسْمٌ مِنْ أَسْماءِ اللهِ تَعالى الْحُسْنى', 'يَدُلُّ عَلى لُطْفِ اللهِ تَعالى بِكُلِّ مَخْلوقاتِهِ'], [0, 'اسْمٌ']),
  R('u2_l3', 2, ['نَحْمَدُ اللهَ تَعالى في جَميعِ أَحْوالِنا', 'نَشْكُرُهُ عَلى نِعَمِهِ'], [0, 'نَحْمَدُ']),
  R('u3_l2', 2, [
    'الطَّعامُ نِعْمَةٌ مِنْ نِعَمِ اللهِ تَعالى',
    'عَلَيْنا أَنْ نَشْكُرَهُ وَنَحْمَدَهُ عَلَيْها',
    'لا نَذُمُّها؛ اقْتِداءً بِسَيِّدِنا رَسولِ اللهِ صَلَّى اللهُ عَلَيْهِ وَسَلَّمَ',
  ], [0, 'نِعْمَةٌ'], { generic: [1] }),
  R('u3_l3', 2, [
    'بَعْدَ وِلادَةِ سَيِّدِنا مُحَمَّدٍ صَلَّى اللهُ عَلَيْهِ وَسَلَّمَ',
    'أَكْرَمَهُ اللهُ تَعالى بِمُرْضِعَةٍ حَنونَةٍ',
    'اسْمُها حَليمَةُ السَّعْدِيَّةُ رَضِيَ اللهُ عَنْها',
  ], [1, 'حَنونَةٍ']),
  R('u4_l2', 2, ['نَهى الإِسْلامُ عَنِ الإِسْرافِ في الْماءِ', 'إِنْ كانَ الْماءُ كَثيرًا'], [0, 'الإِسْرافِ']),
  R('u4_l3', 2, ['أَمَرَنا الإِسْلامُ بِحُسْنِ مُعامَلَةِ الأُمِّ', 'مَحَبَتِها وَطاعَتِها'], [0, 'مُعامَلَةِ']),
];
```

- [ ] **Step 3: Write the builder**

`lib/curriculum/src/islamic/build.ts`:

```ts
// Pure activity builder for the Islamic education corner. Everything a child sees is a title, a clause or a word that
// the book itself prints: wrong choices are drawn from OTHER lessons, never invented.
import { orderFor } from '../arabic/build.ts';
import { g1IslamicSem1LessonKbId } from '../catalogs/g1IslamicSem1.ts';
import { g1IslamicSem2LessonKbId } from '../catalogs/g1IslamicSem2.ts';
import raw1 from '../data/iqra_curriculum_g1_islamic_sem1.json' with { type: 'json' };
import raw2 from '../data/iqra_curriculum_g1_islamic_sem2.json' with { type: 'json' };
import type { IslamicActivity, IslamicRow, IslamicSemester } from './types.ts';

type RawLesson = { id: string; title_ar: string; main_idea_ar: string };
const lessonsOf = (raw: unknown): RawLesson[] =>
  (raw as { units: { lessons: RawLesson[] }[] }).units.flatMap(u => u.lessons);
const RAW: Record<IslamicSemester, Map<string, RawLesson>> = {
  1: new Map(lessonsOf(raw1).map(l => [l.id, l])),
  2: new Map(lessonsOf(raw2).map(l => [l.id, l])),
};

export function rawLesson(row: Pick<IslamicRow, 'key' | 'semester'>): RawLesson {
  const l = RAW[row.semester].get(row.key);
  if (!l) throw new Error(`no lesson ${row.key} in semester ${row.semester}`);
  return l;
}
export const titleOf = (row: Pick<IslamicRow, 'key' | 'semester'>): string => rawLesson(row).title_ar;
export const unitOf = (row: Pick<IslamicRow, 'key'>): number => Number(/^u(\d+)_/.exec(row.key)![1]);
export const lessonIdOf = (row: Pick<IslamicRow, 'key' | 'semester'>): string =>
  row.semester === 1 ? g1IslamicSem1LessonKbId(row.key) : g1IslamicSem2LessonKbId(row.key);

/** What stands where the word was taken out of a fill-in sentence. */
export const BLANK = '_____';

/**
 * Words the book prints in other lessons, offered as the wrong answers of a fill-in. A row never takes a word from its
 * own semester and unit, so «مَكَّةَ» is never offered beside a question about Quraysh.
 */
export const CLOZE_POOL: readonly { word: string; semester: IslamicSemester; key: string }[] = [
  { word: 'الْفيلِ', semester: 1, key: 'u3_l1' },
  { word: 'قُرَيْشٍ', semester: 1, key: 'u3_l2' },
  { word: 'مَكَّةَ', semester: 1, key: 'u3_l1' },
  { word: 'الْأَمْراضِ', semester: 1, key: 'u4_l3' },
  { word: 'الْماءِ', semester: 2, key: 'u4_l2' },
  { word: 'حَليمَةُ', semester: 2, key: 'u3_l3' },
];

/** Permutes `canonical` by `orderFor` and returns the new index of `answer`. */
function shuffled<T>(id: string, canonical: T[], answer: number): { choices: T[]; answer: number } {
  const order = orderFor(id, canonical.length);
  return { choices: order.map(i => canonical[i]!), answer: order.indexOf(answer) };
}

const sameUnit = (a: { semester: number; key: string }, b: { semester: number; key: string }): boolean =>
  a.semester === b.semester && unitOf(a) === unitOf(b);

/** The clauses of a row that name their lesson (the generic ones are left out). */
const plainClauses = (r: IslamicRow): string[] => r.clauses.filter((_, i) => !r.generic?.includes(i));

/** Exactly six activities for a row; `rows` is the whole table. */
export function buildIslamicActivities(row: IslamicRow, rows: readonly IslamicRow[]): IslamicActivity[] {
  const lessonId = lessonIdOf(row);
  const idOf = (kind: string, n: number) => `g1-isl-s${row.semester}-${row.key}-${kind}-${n}`;
  // Other lessons of the same semester and a different unit: where wrong titles and clauses come from.
  const others = rows.filter(r => r.semester === row.semester && unitOf(r) !== unitOf(row));
  const mine = plainClauses(row);

  const clauseLesson = (n: number): IslamicActivity => {
    const id = idOf('clause-lesson', n);
    const wrong = orderFor(id, others.length).slice(0, 2).map(i => titleOf(others[i]!));
    const s = shuffled(id, [titleOf(row), ...wrong], 0);
    return { id, lessonId, kind: 'clause-lesson', clause: mine[(n - 1) % mine.length]!, choices: s.choices, answer: s.answer };
  };

  const lessonClause = (n: number): IslamicActivity => {
    const id = idOf('lesson-clause', n);
    const right = mine[(n - 1) % mine.length]!;
    const wrong: string[] = [];
    for (const i of orderFor(id, others.length)) {
      const pool = plainClauses(others[i]!);
      wrong.push(pool[orderFor(`${id}:${i}`, pool.length)[0]!]!);
      if (wrong.length === 2) break;
    }
    const s = shuffled(id, [right, ...wrong], 0);
    return { id, lessonId, kind: 'lesson-clause', title: titleOf(row), choices: s.choices, answer: s.answer };
  };

  const cloze = (): IslamicActivity => {
    const id = idOf('cloze', 1);
    const clause = row.clauses[row.cloze.clause]!;
    const tokens = clause.split(' ');
    const at = tokens.indexOf(row.cloze.word);
    const stem = tokens.map((t, i) => (i === at ? BLANK : t)).join(' ');
    const usable = CLOZE_POOL.filter(p => !sameUnit(p, row) && !tokens.includes(p.word));
    const wrong = orderFor(id, usable.length).slice(0, 2).map(i => usable[i]!.word);
    const s = shuffled(id, [row.cloze.word, ...wrong], 0);
    return { id, lessonId, kind: 'cloze', stem, clause, choices: s.choices, answer: s.answer };
  };

  const order = (): IslamicActivity => {
    const id = idOf('order', 1);
    const steps = row.steps!.map(i => row.clauses[i]!);
    let shown = orderFor(id, steps.length);
    // A child must always have something to put right: never draw the steps already in the book's order.
    if (shown.every((v, k) => v === k)) shown = [...shown.slice(1), shown[0]!];
    return { id, lessonId, kind: 'order', steps, shown };
  };

  return [clauseLesson(1), clauseLesson(2), lessonClause(1), lessonClause(2), cloze(), row.steps ? order() : lessonClause(3)];
}
```

- [ ] **Step 4: Write the assembly, barrel and export**

`lib/curriculum/src/islamic/lessons.ts`:

```ts
import { buildIslamicActivities, lessonIdOf, unitOf } from './build.ts';
import { ISLAMIC_ROW_LIST } from './rows.ts';
import type { IslamicActivity, IslamicRow, IslamicSemester } from './types.ts';

export const ISLAMIC_ROWS: readonly IslamicRow[] = ISLAMIC_ROW_LIST;

export const ISLAMIC_ACTIVITIES: readonly IslamicActivity[] = ISLAMIC_ROWS.flatMap(r => buildIslamicActivities(r, ISLAMIC_ROWS));

export const ISLAMIC_LESSONS: readonly {
  lessonId: string;
  gradeId: 'grade-1';
  semester: IslamicSemester;
  unit: number;
  key: string;
  activityIds: string[];
}[] = ISLAMIC_ROWS.map(r => ({
  lessonId: lessonIdOf(r),
  gradeId: 'grade-1' as const,
  semester: r.semester,
  unit: unitOf(r),
  key: r.key,
  activityIds: ISLAMIC_ACTIVITIES.filter(a => a.lessonId === lessonIdOf(r)).map(a => a.id),
}));

export function activitiesForLesson(lessonId: string): IslamicActivity[] {
  return ISLAMIC_ACTIVITIES.filter(a => a.lessonId === lessonId);
}
```

`lib/curriculum/src/islamic/index.ts`:

```ts
export * from './types.ts';
export * from './build.ts';
export * from './rows.ts';
export * from './lessons.ts';
```

In `lib/curriculum/package.json`, add `"./islamic": "./src/islamic/index.ts",` directly after the `"./arabic"` line of `exports`.

- [ ] **Step 5: Write the tests**

`lib/curriculum/src/__tests__/islamic.test.ts`:

```ts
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
```

- [ ] **Step 6: Run the tests**

Run: `cd lib/curriculum && pnpm test 2>&1 | tail -30`
Expected: the new `islamic.test.ts` passes and nothing else changes. If a clause test fails with «…is not, in order, in the main idea», fix the clause in `rows.ts` by copying the exact characters from the book JSON (do not edit the JSON). If a pool-word test fails, correct the word the same way.

- [ ] **Step 7: Run the curriculum verifier and typecheck**

Run: `cd lib/curriculum && pnpm run verify 2>&1 | tail -5 && cd ../.. && pnpm run typecheck 2>&1 | tail -5`
Expected: 0 errors in both.

- [ ] **Step 8: Commit**

```bash
git add lib/curriculum/src/islamic lib/curriculum/package.json lib/curriculum/src/__tests__/islamic.test.ts
git commit -m "Islamic corner: Grade 1 rows and activity builder

19 lessons, 114 activities, every sentence a verbatim piece of the book's own
main idea. Wrong choices are always true text from another lesson.

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VikuhbvfoawebLLmt7X48x"
```

---

### Task 2: The audio clip plan

**Files:**
- Create: `lib/curriculum/src/islamic/audioPlan.ts`
- Modify: `lib/curriculum/src/islamic/index.ts`
- Test: `lib/curriculum/src/__tests__/islamicAudioPlan.test.ts`

**Interfaces:**
- Consumes: `ISLAMIC_ACTIVITIES`, `IslamicActivity` (Task 1); the `Clip` type from `../arabic/audioPlan.ts` (`{ slug: string; text: string; kind: 'letter' | 'syllable' | 'word' }`).
- Produces: `ISLAMIC_AUDIO_PREFIX = 'islamic-audio'`, `islamicSlug(text): string`, `ISLAMIC_AUDIO_PLAN: readonly Clip[]` (every clip `kind: 'word'`, sorted by slug), `clipsForActivity(a): string[]`, `clipsForLesson(lessonId): string[]`. Name the two functions `islamicClipsForActivity` and `islamicClipsForLesson` so the barrel does not clash with the Arabic names in a consumer that imports both.

- [ ] **Step 1: Write the failing test**

`lib/curriculum/src/__tests__/islamicAudioPlan.test.ts`:

```ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ISLAMIC_AUDIO_PLAN, ISLAMIC_ACTIVITIES, ISLAMIC_ROWS, islamicSlug, islamicClipsForActivity, islamicClipsForLesson, lessonIdOf,
} from '../islamic/index.ts';

test('slugs are ASCII, stable, start with i, and differ per text', () => {
  assert.equal(islamicSlug('عامَ الْفيلِ'), islamicSlug('عامَ الْفيلِ'));
  assert.notEqual(islamicSlug('عامَ الْفيلِ'), islamicSlug('عامَ الْفيلُ'));
  assert.match(islamicSlug('عامَ الْفيلِ'), /^i[0-9a-f]{8}$/);
});

test('every spoken string of every activity has a clip, and no clip is planned that nothing speaks', () => {
  const have = new Set(ISLAMIC_AUDIO_PLAN.map(c => c.slug));
  for (const a of ISLAMIC_ACTIVITIES) for (const s of islamicClipsForActivity(a)) assert.ok(have.has(s), `${a.id}: ${s}`);
  const used = new Set(ISLAMIC_ROWS.flatMap(r => islamicClipsForLesson(lessonIdOf(r))));
  assert.deepEqual([...used].sort(), ISLAMIC_AUDIO_PLAN.map(c => c.slug).sort());
});

test('the plan is sorted by slug, slugs are unique and match their text', () => {
  const slugs = ISLAMIC_AUDIO_PLAN.map(c => c.slug);
  assert.deepEqual(slugs, [...slugs].sort());
  assert.equal(new Set(slugs).size, slugs.length);
  for (const c of ISLAMIC_AUDIO_PLAN) {
    assert.equal(islamicSlug(c.text), c.slug);
    assert.equal(c.kind, 'word');
  }
});

test('the cloze sentence is spoken only as a whole, with its three words', () => {
  const a = ISLAMIC_ACTIVITIES.find(x => x.kind === 'cloze')!;
  if (a.kind !== 'cloze') throw new Error('unreachable');
  assert.deepEqual(islamicClipsForActivity(a), [a.clause, ...a.choices].map(islamicSlug));
});

test('every lesson has clips', () => {
  for (const r of ISLAMIC_ROWS) assert.ok(islamicClipsForLesson(lessonIdOf(r)).length >= 6, r.key);
});
```

- [ ] **Step 2: Run it to make sure it fails**

Run: `cd lib/curriculum && node --experimental-strip-types --test src/__tests__/islamicAudioPlan.test.ts 2>&1 | tail -8`
Expected: FAIL, `islamicSlug` is not exported.

- [ ] **Step 3: Implement**

`lib/curriculum/src/islamic/audioPlan.ts`:

```ts
// The Islamic corner's audio clip plan: one slug per spoken string. Pure data, no platform imports.
import type { Clip } from '../arabic/audioPlan.ts';
import { ISLAMIC_ACTIVITIES } from './lessons.ts';
import type { IslamicActivity } from './types.ts';

export const ISLAMIC_AUDIO_PREFIX = 'islamic-audio';

/** 'i' + 8 hex digits of the 32-bit FNV-1a hash of the exact (vowelled) text. */
export function islamicSlug(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return 'i' + (h >>> 0).toString(16).padStart(8, '0');
}

function spoken(a: IslamicActivity): string[] {
  switch (a.kind) {
    case 'clause-lesson':
      return [a.clause, ...a.choices];
    case 'lesson-clause':
      return [a.title, ...a.choices];
    case 'cloze':
      return [a.clause, ...a.choices];
    case 'order':
      return [...a.steps];
  }
}

/** Slugs this activity may speak, in the order it speaks them. */
export function islamicClipsForActivity(a: IslamicActivity): string[] {
  return spoken(a).map(islamicSlug);
}

function buildPlan(): readonly Clip[] {
  const bySlug = new Map<string, Clip>();
  for (const a of ISLAMIC_ACTIVITIES) {
    for (const text of spoken(a)) {
      const slug = islamicSlug(text);
      const have = bySlug.get(slug);
      if (have && have.text !== text) throw new Error(`audio slug collision: ${slug} for «${have.text}» and «${text}»`);
      if (!have) bySlug.set(slug, { slug, text, kind: 'word' });
    }
  }
  return [...bySlug.values()].sort((x, y) => (x.slug < y.slug ? -1 : x.slug > y.slug ? 1 : 0));
}

export const ISLAMIC_AUDIO_PLAN: readonly Clip[] = buildPlan();

/** Slugs spoken by the activities of one lesson. */
export function islamicClipsForLesson(lessonId: string): string[] {
  return Array.from(new Set(ISLAMIC_ACTIVITIES.filter(a => a.lessonId === lessonId).flatMap(islamicClipsForActivity)));
}
```

Add `export * from './audioPlan.ts';` to `lib/curriculum/src/islamic/index.ts`.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `cd lib/curriculum && node --experimental-strip-types --test src/__tests__/islamic.test.ts src/__tests__/islamicAudioPlan.test.ts 2>&1 | tail -8`
Expected: all pass. Note the number of planned clips (`node --experimental-strip-types -e "import('./src/islamic/index.ts').then(m=>console.log(m.ISLAMIC_AUDIO_PLAN.length))"`) for the owner's credit question in Task 8.

- [ ] **Step 5: Commit**

```bash
git add lib/curriculum/src/islamic/audioPlan.ts lib/curriculum/src/islamic/index.ts lib/curriculum/src/__tests__/islamicAudioPlan.test.ts
git commit -m "Islamic corner: audio clip plan

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VikuhbvfoawebLLmt7X48x"
```

---

### Task 3: One audio toolchain for both corners

The four Arabic audio scripts hard-code the Arabic plan, folder, gate file and constant names, and the speech ceiling (6 s) rejects a sentence of ten words. This task parameterises them with `--corner`, default `arabic`, so the Arabic behaviour is unchanged and its tests keep passing.

**Files:**
- Modify: `lib/curriculum/src/arabic/gateSource.ts`, `lib/curriculum/src/arabic/audioWork.ts`
- Create: `lib/curriculum/scripts/audioCorner.ts`
- Modify: `lib/curriculum/scripts/process-arabic-audio.ts`, `arabic-audio-worklist.ts`, `arabic-audio-review.ts`, `apply-arabic-review.ts`; `lib/curriculum/package.json` scripts
- Test: `lib/curriculum/src/__tests__/audioCorner.test.ts`

**Interfaces:**
- Produces:
  - `gateSourceFor(reviewedName: string, baseName: string): { withReviewed; withBaseUrl; reviewedSlugs; baseUrlOf }`. The four old exports of `gateSource.ts` are now `gateSourceFor('ARABIC_AUDIO_REVIEWED', 'ARABIC_AUDIO_BASE_URL')` destructured, with the same signatures.
  - `arabicClipVerdict(stats, maxSpeechS?: number)` and `arabicProcessedVerdict(before, after, maxSpeechS?: number)`; the default stays `MAX_SPEECH_S` from `englishAudioProcess.ts` (6).
  - `ISLAMIC_MAX_SPEECH_S = 12` exported from `audioWork.ts`.
  - `audioCorner(args: readonly string[]): AudioCorner` with `AudioCorner = { name: 'arabic' | 'islamic'; plan: readonly Clip[]; clipsDir: string; gateFile: string; reviewedName: string; baseName: string; maxSpeechS: number }`.

- [ ] **Step 1: Write the failing tests**

`lib/curriculum/src/__tests__/audioCorner.test.ts`:

```ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gateSourceFor, withReviewed, reviewedSlugs, baseUrlOf } from '../arabic/gateSource.ts';
import { arabicClipVerdict, arabicProcessedVerdict, ISLAMIC_MAX_SPEECH_S } from '../arabic/audioWork.ts';
import { audioCorner } from '../../scripts/audioCorner.ts';

const GATE = `export const ISLAMIC_AUDIO_REVIEWED: ReadonlySet<string> = new Set<string>([
]);
export const ISLAMIC_AUDIO_BASE_URL: string = '';
`;

test('the Islamic gate rewrites its own two constants and leaves the Arabic names alone', () => {
  const g = gateSourceFor('ISLAMIC_AUDIO_REVIEWED', 'ISLAMIC_AUDIO_BASE_URL');
  const next = g.withBaseUrl(g.withReviewed(GATE, [{ slug: 'iaaaaaaaa', text: 'x' }]), 'https://x.test/islamic-audio');
  assert.deepEqual(g.reviewedSlugs(next), ['iaaaaaaaa']);
  assert.equal(g.baseUrlOf(next), 'https://x.test/islamic-audio');
  assert.throws(() => withReviewed(GATE, []), /ARABIC_AUDIO_REVIEWED/);
  assert.throws(() => reviewedSlugs(GATE), /ARABIC_AUDIO_REVIEWED/);
  assert.throws(() => baseUrlOf(GATE), /ARABIC_AUDIO_BASE_URL/);
});

test('a long sentence passes with the Islamic ceiling and is too long with the default', () => {
  const stats = { speechS: 8, maxDb: -3, leadS: 0.1, trailS: 0.1 } as Parameters<typeof arabicClipVerdict>[0];
  assert.deepEqual(arabicClipVerdict(stats), { ok: false, reason: 'too-long' });
  assert.deepEqual(arabicClipVerdict(stats, ISLAMIC_MAX_SPEECH_S), { ok: true });
  assert.equal(ISLAMIC_MAX_SPEECH_S, 12);
  assert.equal(typeof arabicProcessedVerdict, 'function');
});

test('--corner picks the plan, folder, gate and constant names; the default is Arabic', () => {
  const a = audioCorner([]);
  assert.equal(a.name, 'arabic');
  assert.match(a.clipsDir, /public\/arabic-audio$/);
  assert.match(a.gateFile, /services\/arabic\/audioGate\.ts$/);
  assert.equal(a.reviewedName, 'ARABIC_AUDIO_REVIEWED');
  const i = audioCorner(['--corner', 'islamic']);
  assert.equal(i.name, 'islamic');
  assert.match(i.clipsDir, /public\/islamic-audio$/);
  assert.match(i.gateFile, /services\/islamic\/audioGate\.ts$/);
  assert.equal(i.reviewedName, 'ISLAMIC_AUDIO_REVIEWED');
  assert.equal(i.baseName, 'ISLAMIC_AUDIO_BASE_URL');
  assert.equal(i.maxSpeechS, 12);
  assert.ok(i.plan.length > 0 && i.plan.every(c => c.slug.startsWith('i')));
  assert.throws(() => audioCorner(['--corner', 'quran']), /corner/);
});
```

- [ ] **Step 2: Run to make sure it fails**

Run: `cd lib/curriculum && node --experimental-strip-types --test src/__tests__/audioCorner.test.ts 2>&1 | tail -8`
Expected: FAIL (`gateSourceFor` and `audioCorner` not defined).

- [ ] **Step 3: Generalise `gateSource.ts`**

Replace the whole file with:

```ts
// Rewrites the two constants in a corner's services/<corner>/audioGate.ts. Pure string functions; the apply script does the I/O.
export function gateSourceFor(reviewedName: string, baseName: string) {
  const REVIEWED_RE = new RegExp(`export const ${reviewedName}: ReadonlySet<string> = new Set<string>\\([\\s\\S]*?\\);`);
  const BASE_RE = new RegExp(`export const ${baseName}: string = '[^']*';`);
  const BASE_CAPTURE = new RegExp(`export const ${baseName}: string = '([^']*)';`);

  return {
    withReviewed(source: string, approved: readonly { slug: string; text: string }[]): string {
      if (!REVIEWED_RE.test(source)) throw new Error(`${reviewedName} declaration not found`);
      const body = approved.length === 0
        ? 'new Set<string>();'
        : `new Set<string>([\n${approved.map(a => `  '${a.slug}', // ${a.text}`).join('\n')}\n]);`;
      return source.replace(REVIEWED_RE, () => `export const ${reviewedName}: ReadonlySet<string> = ${body}`);
    },
    withBaseUrl(source: string, url: string): string {
      if (!BASE_RE.test(source)) throw new Error(`${baseName} declaration not found`);
      if (url.includes("'")) throw new Error('base URL must not contain a quote');
      return source.replace(BASE_RE, () => `export const ${baseName}: string = '${url}';`);
    },
    /** The slugs now in the gate's reviewed set, in file order. */
    reviewedSlugs(source: string): string[] {
      const m = REVIEWED_RE.exec(source);
      if (!m) throw new Error(`${reviewedName} declaration not found`);
      return [...m[0].matchAll(/^\s*'([^']+)',/gm)].map(x => x[1]);
    },
    baseUrlOf(source: string): string {
      const m = BASE_CAPTURE.exec(source);
      if (!m) throw new Error(`${baseName} declaration not found`);
      return m[1];
    },
  };
}

const arabic = gateSourceFor('ARABIC_AUDIO_REVIEWED', 'ARABIC_AUDIO_BASE_URL');
export const { withReviewed, withBaseUrl, reviewedSlugs, baseUrlOf } = arabic;
```

- [ ] **Step 4: Give the verdicts a ceiling**

In `lib/curriculum/src/arabic/audioWork.ts` make these edits (Edit tool, one each):

1. In the import from `'../englishAudioProcess.ts'`, keep `MAX_SPEECH_S`. Add below `ARABIC_MIN_SPEECH_S`:

```ts
/** A whole sentence of Islamic education is longer than an isolated word: its clips may hold up to 12 s of speech. */
export const ISLAMIC_MAX_SPEECH_S = 12;
```

2. Change `export function arabicClipVerdict(stats: ClipStats): ClipVerdict {` to `export function arabicClipVerdict(stats: ClipStats, maxSpeechS: number = MAX_SPEECH_S): ClipVerdict {` and `if (stats.speechS > MAX_SPEECH_S)` to `if (stats.speechS > maxSpeechS)`.

3. Change `export function arabicProcessedVerdict(before: ClipStats, after: ClipStats): ProcessedVerdict {` to `…(before: ClipStats, after: ClipStats, maxSpeechS: number = MAX_SPEECH_S): ProcessedVerdict {` and `const v = arabicClipVerdict(after);` to `const v = arabicClipVerdict(after, maxSpeechS);`.

- [ ] **Step 5: Write `scripts/audioCorner.ts`**

```ts
// Which corner an audio script works on: `--corner arabic` (the default) or `--corner islamic`.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ARABIC_AUDIO_PLAN } from '../src/arabic/index.ts';
import type { Clip } from '../src/arabic/audioPlan.ts';
import { ISLAMIC_MAX_SPEECH_S } from '../src/arabic/audioWork.ts';
import { ISLAMIC_AUDIO_PLAN } from '../src/islamic/index.ts';
import { MAX_SPEECH_S } from '../src/englishAudioProcess.ts';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');

export type AudioCorner = {
  name: 'arabic' | 'islamic';
  plan: readonly Clip[];
  clipsDir: string;
  gateFile: string;
  reviewedName: string;
  baseName: string;
  maxSpeechS: number;
};

export function audioCorner(args: readonly string[]): AudioCorner {
  const i = args.indexOf('--corner');
  const name = i < 0 ? 'arabic' : args[i + 1];
  if (name === 'arabic') {
    return {
      name, plan: ARABIC_AUDIO_PLAN, maxSpeechS: MAX_SPEECH_S,
      clipsDir: path.join(repo, 'artifacts/mobile/public/arabic-audio'),
      gateFile: path.join(repo, 'artifacts/mobile/services/arabic/audioGate.ts'),
      reviewedName: 'ARABIC_AUDIO_REVIEWED', baseName: 'ARABIC_AUDIO_BASE_URL',
    };
  }
  if (name === 'islamic') {
    return {
      name, plan: ISLAMIC_AUDIO_PLAN, maxSpeechS: ISLAMIC_MAX_SPEECH_S,
      clipsDir: path.join(repo, 'artifacts/mobile/public/islamic-audio'),
      gateFile: path.join(repo, 'artifacts/mobile/services/islamic/audioGate.ts'),
      reviewedName: 'ISLAMIC_AUDIO_REVIEWED', baseName: 'ISLAMIC_AUDIO_BASE_URL',
    };
  }
  throw new Error(`--corner must be arabic or islamic, got ${String(name)}`);
}
```

- [ ] **Step 6: Switch the four scripts to `audioCorner`**

Read each script, then apply with the Edit tool. In every script, add near the top, after the imports: `import { audioCorner } from './audioCorner.ts';` and `import { gateSourceFor } from '../src/arabic/gateSource.ts';`, and right after `const args = process.argv.slice(2);` add:

```ts
const corner = (() => {
  try {
    return audioCorner(args);
  } catch (e) {
    console.error((e as Error).message);
    process.exit(2);
  }
})();
const gate = gateSourceFor(corner.reviewedName, corner.baseName);
```

Add `'--corner'` to each script's set of value-taking flags, so its value is never read as the positional argument (`valueFlags` in `process-arabic-audio.ts`; look for the equivalent list in the other three). Then, per script:

- `process-arabic-audio.ts`: `DEFAULT_OUT` → `corner.clipsDir`; the default gate path → `corner.gateFile`; `reviewedSlugs(...)` → `gate.reviewedSlugs(...)`; `voicingOrder()` → `voicingOrder(corner.plan)`; `arabicClipVerdict(stats)` → `arabicClipVerdict(stats, corner.maxSpeechS)`; `arabicProcessedVerdict(before, after)` → `arabicProcessedVerdict(before, after, corner.maxSpeechS)`. Drop the now-unused `reviewedSlugs` and `ARABIC_AUDIO_PLAN` imports.
- `arabic-audio-worklist.ts`: `voicingOrder()` → `voicingOrder(corner.plan)`.
- `arabic-audio-review.ts`: default `--clips` → `corner.clipsDir`; `voicingOrder()` → `voicingOrder(corner.plan)`; default `--out` → `.superpowers/${corner.name}-audio-review.html`.
- `apply-arabic-review.ts`: default `--clips` → `corner.clipsDir`; default `--gate` → `corner.gateFile`; `voicingOrder()` → `voicingOrder(corner.plan)`; `parseReview(JSON.parse(...))` → `parseReview(JSON.parse(...), corner.plan)`; `reviewedSlugs`/`baseUrlOf`/`withReviewed`/`withBaseUrl` → the same names on `gate`.

In `lib/curriculum/package.json` add after the four `arabic-audio-*` scripts:

```json
"islamic-audio-worklist": "node --experimental-strip-types scripts/arabic-audio-worklist.ts --corner islamic",
"islamic-audio-process": "node --experimental-strip-types scripts/process-arabic-audio.ts --corner islamic",
"islamic-audio-review": "node --experimental-strip-types scripts/arabic-audio-review.ts --corner islamic",
"islamic-audio-apply": "node --experimental-strip-types scripts/apply-arabic-review.ts --corner islamic",
```

(Match the existing quoting and trailing-comma style of that block.)

- [ ] **Step 7: Run everything that touches the Arabic pipeline**

Run: `cd lib/curriculum && pnpm test 2>&1 | tail -15`
Expected: all pass, including `arabicAudioReview`, `arabicAudioWork` and the new `audioCorner` tests.

Run: `cd lib/curriculum && pnpm run arabic-audio-worklist 2>&1 | head -3 && pnpm run islamic-audio-worklist 2>&1 | head -3`
Expected: the first prints the Arabic list (`a…` slugs), the second the Islamic one (`i…` slugs).

Run: `cd lib/curriculum && node --experimental-strip-types scripts/process-arabic-audio.ts --corner islamic /tmp/none --dry-run 2>&1 | tail -3`
Expected: a normal «kept 0 … missing N of N» summary for the Islamic plan, not a usage error.

- [ ] **Step 8: Commit**

```bash
git add lib/curriculum/src/arabic/gateSource.ts lib/curriculum/src/arabic/audioWork.ts lib/curriculum/scripts lib/curriculum/package.json lib/curriculum/src/__tests__/audioCorner.test.ts
git commit -m "Audio scripts: --corner arabic|islamic

The four scripts read the corner's plan, folder, gate file and constant names
from one place. Default stays Arabic, so nothing changes there. Islamic
sentences may hold up to 12 s of speech.

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VikuhbvfoawebLLmt7X48x"
```

---

### Task 4: Phone-side gate, player, cache, progress

**Files:**
- Create: `artifacts/mobile/services/islamic/audioGate.ts`, `artifacts/mobile/services/islamic/progress.ts`, `artifacts/mobile/services/islamicAudio.ts`, `artifacts/mobile/services/islamicProgressStorage.ts`, `artifacts/mobile/hooks/useIslamicProgress.ts`
- Modify: `artifacts/mobile/services/audioCacheStore.ts`
- Test: `artifacts/mobile/services/__tests__/islamicAudioGate.test.ts`, `islamicProgress.test.ts`

**Interfaces:**
- Consumes: `islamicClipsForLesson` (Task 2); the Arabic equivalents as models: `services/arabic/audioGate.ts`, `services/arabicAudio.ts`, `services/arabicProgressStorage.ts`, `hooks/useArabicProgress.ts`, `arabicAudioCache` in `audioCacheStore.ts`, `claimAudio` / `registerAudioStop` in `audioExclusive.ts`.
- Produces: `ISLAMIC_AUDIO_REVIEWED`, `ISLAMIC_AUDIO_BASE_URL`, `islamicClipAudible(slug, reviewed, baseUrl)`, `islamicClipUrl(slug, baseUrl)`; `playIslamicClip(slug): Promise<void>`, `prefetchIslamicLesson(lessonId): () => void`; `islamicProgressKey(accountId)`; `useIslamicProgress()` returning the same shape as `useArabicProgress()` (`{ progress, ready, record, reload }`).

- [ ] **Step 1: Write the failing tests**

`artifacts/mobile/services/__tests__/islamicAudioGate.test.ts`:

```ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { islamicClipAudible, islamicClipUrl, ISLAMIC_AUDIO_REVIEWED, ISLAMIC_AUDIO_BASE_URL } from '../islamic/audioGate.ts';

test('a clip is audible only when it is reviewed and a base URL is set', () => {
  const rev = new Set(['iaaaaaaaa']);
  assert.equal(islamicClipAudible('iaaaaaaaa', rev, 'https://x.test/islamic-audio'), true);
  assert.equal(islamicClipAudible('ibbbbbbbb', rev, 'https://x.test/islamic-audio'), false);
  assert.equal(islamicClipAudible('iaaaaaaaa', rev, ''), false);
});

test('islamicClipUrl never doubles the slash', () => {
  assert.equal(islamicClipUrl('iaaaaaaaa', 'https://x.test/islamic-audio'), 'https://x.test/islamic-audio/iaaaaaaaa.mp3');
  assert.equal(islamicClipUrl('iaaaaaaaa', 'https://x.test/islamic-audio//'), 'https://x.test/islamic-audio/iaaaaaaaa.mp3');
});

test('every reviewed clip is a plan clip with a file and a manifest entry, and a base URL is set only then', async () => {
  const { readFileSync, existsSync } = await import('node:fs');
  const { join } = await import('node:path');
  const { ISLAMIC_AUDIO_PLAN } = await import('@workspace/curriculum/islamic');
  const dir = join(import.meta.dirname, '..', '..', 'public', 'islamic-audio');
  const plan = new Set(ISLAMIC_AUDIO_PLAN.map((c: { slug: string }) => c.slug));
  const manifest = existsSync(join(dir, '_manifest.json')) ? JSON.parse(readFileSync(join(dir, '_manifest.json'), 'utf8')) : {};
  for (const slug of ISLAMIC_AUDIO_REVIEWED) {
    assert.ok(plan.has(slug), slug + ' is not in the plan');
    assert.ok(existsSync(join(dir, slug + '.mp3')), slug + ' has no clip file');
    assert.ok(manifest[slug], slug + ' has no manifest entry');
  }
  assert.equal(ISLAMIC_AUDIO_BASE_URL !== '', ISLAMIC_AUDIO_REVIEWED.size > 0);
});

test('every lesson has clips to prefetch', async () => {
  const { islamicClipsForLesson, ISLAMIC_LESSONS } = await import('@workspace/curriculum/islamic');
  for (const l of ISLAMIC_LESSONS) assert.ok(islamicClipsForLesson(l.lessonId).length > 0, l.lessonId);
});
```

`artifacts/mobile/services/__tests__/islamicProgress.test.ts`:

```ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { islamicProgressKey, recordStars, EMPTY_PROGRESS } from '../islamic/progress.ts';
import { arabicProgressKey } from '../arabic/progress.ts';

test('the Islamic corner keeps its own stars, apart from the Arabic corner', () => {
  assert.equal(islamicProgressKey('u1'), '@iqra_islamic_v1:u1');
  assert.notEqual(islamicProgressKey('u1'), arabicProgressKey('u1'));
});

test('a lower score never replaces a higher one', () => {
  const a = recordStars(EMPTY_PROGRESS, 'g1-isl-x', 3);
  assert.equal(recordStars(a, 'g1-isl-x', 1).stars['g1-isl-x'], 3);
});
```

- [ ] **Step 2: Run to make sure they fail**

Run: `cd artifacts/mobile && node --experimental-strip-types --test services/__tests__/islamicAudioGate.test.ts services/__tests__/islamicProgress.test.ts 2>&1 | tail -8`
Expected: FAIL (modules missing).

- [ ] **Step 3: Pure gate and progress**

`artifacts/mobile/services/islamic/audioGate.ts`. Keep the two declarations in exactly this form, because `gateSourceFor` rewrites them by regex:

```ts
/**
 * The Islamic education corner's audio gate. The corner ships silent: a clip plays only when its slug is on the
 * reviewed list AND a base URL is configured. Both are empty today, so nothing is audible until the owner has
 * listened to a clip and added its slug here (`pnpm --filter @workspace/curriculum run islamic-audio-apply`).
 * Pure: no React Native, loadable by `node --test`.
 */

/** Slugs of clips a person has listened to and approved. Append only after listening. */
export const ISLAMIC_AUDIO_REVIEWED: ReadonlySet<string> = new Set<string>([
]);

/** Where reviewed clips are hosted; '' means no audio is served at all. */
export const ISLAMIC_AUDIO_BASE_URL: string = '';

export const islamicClipAudible = (slug: string, reviewed: ReadonlySet<string>, baseUrl: string): boolean =>
  baseUrl !== '' && reviewed.has(slug);

export const islamicClipUrl = (slug: string, baseUrl: string): string =>
  `${baseUrl.replace(/\/+$/, '')}/${slug}.mp3`;
```

`artifacts/mobile/services/islamic/progress.ts`:

```ts
/**
 * What the Islamic education corner remembers per account on this device. The shape, the parse and the "a lower
 * score never replaces a higher one" rule are the music room's (`music/progress.ts`); only the storage key is the
 * corner's own, so the corners never read or overwrite each other's stars. Pure: loadable by `node --test`.
 */
export { EMPTY_PROGRESS, lessonStars, parseProgress, recordStars } from '../music/progress.ts';
export type { MusicProgress as IslamicProgress } from '../music/progress.ts';

export const islamicProgressKey = (accountId: string): string => `@iqra_islamic_v1:${accountId}`;
```

- [ ] **Step 4: Cache root, player, storage, hook**

Open `artifacts/mobile/services/audioCacheStore.ts`, read `arabicAudioCache` (line ~73) and the `sharedArabic` declaration, and add an exact sibling `islamicAudioCache(urlFor)` with its own shared variable and `root: 'islamic-audio'`.

Create `artifacts/mobile/services/islamicAudio.ts` as a copy of `artifacts/mobile/services/arabicAudio.ts` with these replacements (every occurrence): `Arabic`→`Islamic`, `arabic`→`islamic`, `ARABIC`→`ISLAMIC`, `clipsForLesson`→`islamicClipsForLesson`, `from '@workspace/curriculum/arabic'`→`from '@workspace/curriculum/islamic'`, `./arabic/audioGate`→`./islamic/audioGate`, `registerAudioStop('arabic'`→`registerAudioStop('islamic'`, `claimAudio('arabic')`→`claimAudio('islamic')`. Rewrite the header comment so it names the Islamic corner. Open `artifacts/mobile/services/audioExclusive.ts` and, if the owner ids are a closed union or list, add `'islamic'` to it.

Create `artifacts/mobile/services/islamicProgressStorage.ts` as a copy of `arabicProgressStorage.ts` with the same renaming (`loadArabicProgress`→`loadIslamicProgress`, `saveArabicProgress`→`saveIslamicProgress`, `arabicProgressKey`→`islamicProgressKey`, `./arabic/progress.ts`→`./islamic/progress.ts`, `ArabicProgress`→`IslamicProgress`, `LoadedArabicProgress`→`LoadedIslamicProgress`).

Create `artifacts/mobile/hooks/useIslamicProgress.ts` as a copy of `useArabicProgress.ts` with the same renaming and imports from the Islamic files.

- [ ] **Step 5: Run the tests and the type check**

Run: `cd artifacts/mobile && node --experimental-strip-types --test services/__tests__/islamicAudioGate.test.ts services/__tests__/islamicProgress.test.ts 2>&1 | tail -8`
Expected: all pass.
Run: `cd ../.. && pnpm run typecheck 2>&1 | tail -5`
Expected: no errors.

- [ ] **Step 6: Commit**

```bash
git add artifacts/mobile/services/islamic artifacts/mobile/services/islamicAudio.ts artifacts/mobile/services/islamicProgressStorage.ts artifacts/mobile/services/audioCacheStore.ts artifacts/mobile/services/audioExclusive.ts artifacts/mobile/hooks/useIslamicProgress.ts artifacts/mobile/services/__tests__/islamicAudioGate.test.ts artifacts/mobile/services/__tests__/islamicProgress.test.ts
git commit -m "Islamic corner: silent audio gate, player, cache and progress

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VikuhbvfoawebLLmt7X48x"
```

(Drop `audioExclusive.ts` from `git add` if it needed no change.)

---

### Task 5: The corner's identity, library tile and copy

**Files:**
- Modify: `artifacts/mobile/constants/corners.ts`, `artifacts/mobile/app/curriculum/resources.tsx`, `artifacts/mobile/services/locales/ar.ts`, `artifacts/mobile/services/locales/en.ts`, `artifacts/mobile/services/__tests__/cornerTheme.test.ts`
- Create: `artifacts/mobile/app/curriculum/islamic/_layout.tsx`

**Interfaces:**
- Produces: `CornerId` gains `'islamic'`; `CORNERS.islamic` with `route: '/curriculum/islamic'`; `CORNER_IDS` ends `…, 'arabic', 'islamic'`; locale keys below, used by Task 6.

- [ ] **Step 1: Locale keys (both files, same keys)**

Add these keys next to the `arabic*` block in `ar.ts` and `en.ts`. Never write the quoted verb «اقرأ», and write the brand «إقرأ» only where the product is named.

| Key | ar | en |
| --- | --- | --- |
| `islamicTitle` | `التربية الإسلامية` | `Islamic Education` |
| `islamicEntryHint` | `جُمَل من كتاب الصف الأول` | `Sentences from the Grade 1 book` |
| `islamicIntro` | `جُمَل من كتاب التربية الإسلامية للصف الأول: اختر الجواب الصحيح` | `Sentences from the Grade 1 Islamic Education book: pick the right answer` |
| `islamicSilentNote` | `الأصوات ستُضاف بعد أن تُراجَع.` | `Sounds will be added once they have been checked.` |
| `islamicEmpty` | `لا توجد أنشطة لهذا الدرس بعد.` | `There are no activities for this lesson yet.` |
| `islamicSemesterUnitN` | `الفصل {0} – الوحدة {1}` (use the same placeholder style as `arabicUnitN`) | `Semester {0} – Unit {1}` |
| `islamicLessonStars` | same pattern as `arabicLessonStars` | same |
| `islamicActivityN` | same pattern as `arabicActivityN` | same |
| `islamicNext` | `التالي` | `Next` |
| `islamicLessonDone` | `أحسنت! أنهيت الدرس` | `Well done! Lesson finished` |
| `islamicBackToLessons` | `العودة إلى الدروس` | `Back to lessons` |
| `islamicListen` | `استمع` | `Listen` |
| `islamicAskTitle` | `لأيّ درس تنتمي هذه الجملة؟` | `Which lesson is this sentence from?` |
| `islamicAskClause` | `اختر الجملة التي تنتمي إلى هذا الدرس` | `Pick the sentence that belongs to this lesson` |
| `islamicAskCloze` | `اختر الكلمة الناقصة` | `Pick the missing word` |
| `islamicAskOrder` | `رتّب الخطوات كما في الكتاب` | `Put the steps in the book's order` |
| `islamicOrderPicked` | `رتّبتَ` | `Placed` |

Read how `arabicUnitN`, `arabicLessonStars` and `arabicActivityN` are written in both locale files and copy their placeholder syntax exactly. If a nearby term list or a guard (`i18nTerminology`) rejects a word, change the word, not the guard.

- [ ] **Step 2: Corner row**

In `artifacts/mobile/constants/corners.ts`:
1. Extend `CornerId` with `| 'islamic'`.
2. Add after the `arabic:` entry (inspect `CORNERS` first and choose a `light`/`dark` hue that no other corner uses, and a `drawing` and `motif` already in `GlyphId` / `MotifId`; reusing another corner's drawing and motif is allowed, as the Arabic corner does):

```ts
  // «التربية الإسلامية»: Grade 1 sentences from the book. Indigo, apart from every other corner's hue.
  islamic: {
    id: 'islamic', route: '/curriculum/islamic', icon: 'book-outline', drawing: 'quran', motif: 'stars', motifOpacity: 0.12, glyph: 'د',
    light: light('#3730A3', '#4338CA', '#EEF2FF', '#E0E7FF'),
    dark: dark('#3730A3', '#A5B4FC', '#1E1B4B', '#312E81'),
  },
```

Replace `drawing: 'quran'` / `motif: 'stars'` / the hex values if the Quran corner already uses them in a way the guard rejects, or if `'quran'` is not a `GlyphId`.
3. Append `'islamic'` to `CORNER_IDS` (append, never insert).

- [ ] **Step 3: Layout and library tile**

`artifacts/mobile/app/curriculum/islamic/_layout.tsx`:

```tsx
import { Stack } from 'expo-router';
import { CornerThemeProvider } from '@/context/CornerTheme';

/** Every screen under /curriculum/islamic takes the Islamic education corner's hue (constants/corners.ts). */
export default function IslamicCornerLayout() {
  return (
    <CornerThemeProvider corner="islamic">
      <Stack screenOptions={{ headerShown: false, animation: 'fade' }} />
    </CornerThemeProvider>
  );
}
```

In `artifacts/mobile/app/curriculum/resources.tsx`, find the `arabic` tile (around line 726: `key: 'arabic', … ...cornerTile('arabic'), go: () => router.push('/curriculum/arabic' as never)`) and add a sibling directly after it:

```tsx
      key: 'islamic', icon: 'book-outline' as const, title: t('islamicTitle'), desc: t('islamicEntryHint'), ...cornerTile('islamic'),
      go: () => router.push('/curriculum/islamic' as never),
```

keeping the surrounding object and array syntax exactly as the `arabic` entry has it.

- [ ] **Step 4: Extend the guard tests**

In `artifacts/mobile/services/__tests__/cornerTheme.test.ts`:
- line ~37: the expected `CORNER_IDS` list gets `'islamic'` appended;
- the `dirs` list (line ~150): add `join(root, 'components', 'islamic'),` after the `arabic` line;
- the library-tile loop (line ~172): add `'islamic'` to the array.

Then run the whole mobile suite once to find any other test that enumerates corners (`libraryCoverage`, `libraryLayout`, anything reading `CORNER_IDS`) and extend it the same way.

- [ ] **Step 5: Run the checks**

Run: `cd artifacts/mobile && node --experimental-strip-types --test services/__tests__/cornerTheme.test.ts 2>&1 | tail -15`
Expected: pass. If a contrast pair fails, the test names it; adjust the four hex values of `islamic` until it passes and the hue is still unlike the others.
Run: `cd artifacts/mobile && pnpm test 2>&1 | tail -12` and `cd ../.. && pnpm run typecheck 2>&1 | tail -5`
Expected: pass (the layout is not yet linked to a route screen; that is Task 6).

- [ ] **Step 6: Commit**

```bash
git add artifacts/mobile/constants/corners.ts artifacts/mobile/app/curriculum/resources.tsx artifacts/mobile/app/curriculum/islamic/_layout.tsx artifacts/mobile/services/locales/ar.ts artifacts/mobile/services/locales/en.ts artifacts/mobile/services/__tests__/cornerTheme.test.ts
git commit -m "Islamic corner: identity, library tile and copy

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VikuhbvfoawebLLmt7X48x"
```

(Add any other test file you had to extend.)

---

### Task 6: Screens and views

**Files:**
- Modify: `artifacts/mobile/components/arabic/ChoiceFrame.tsx`
- Create: `artifacts/mobile/components/islamic/{ListenButton,ClauseLessonView,LessonClauseView,ClozeView,OrderView}.tsx`, `artifacts/mobile/app/curriculum/islamic/index.tsx`, `artifacts/mobile/app/curriculum/islamic/[lessonId].tsx`
- Test: `artifacts/mobile/services/__tests__/islamicViews.test.ts`

**Interfaces:**
- Consumes: Tasks 1, 4, 5 (`ISLAMIC_LESSONS`, `activitiesForLesson`, `islamicSlug`, the activity types, `playIslamicClip`, `prefetchIslamicLesson`, `useIslamicProgress`, the locale keys); existing `ChoiceFrame`, `CornerFrame`, `CornerGrid`, `PressableScale`, `useSurface`, `ActionButton`, `starsForAttempts`.
- Produces: the four views, each `({ activity, onDone }: { activity: …; onDone: (stars: Stars) => void })`.

- [ ] **Step 1: Write the failing source test**

`artifacts/mobile/services/__tests__/islamicViews.test.ts`:

```ts
// A source-reading guard for the Islamic corner's views (the components import react-native, so they cannot be loaded here).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (...p: string[]) => readFileSync(join(root, ...p), 'utf8');
const dir = join(root, 'components', 'islamic');

test('the choice views finish once through ChoiceFrame, stacked, with the Islamic listen button', () => {
  for (const v of ['ClauseLessonView', 'LessonClauseView', 'ClozeView']) {
    const src = read('components', 'islamic', `${v}.tsx`);
    assert.match(src, /<ChoiceFrame\b/, `${v} does not use ChoiceFrame`);
    assert.match(src, /\bstack\b/, `${v} does not stack its choices`);
    assert.match(src, /renderListen=/, `${v} does not pass the Islamic listen button`);
  }
});

test('ChoiceFrame keeps its guards and offers stack and renderListen', () => {
  const frame = read('components', 'arabic', 'ChoiceFrame.tsx');
  assert.match(frame, /doneRef\.current = true;[\s\S]*?onDone\(/);
  assert.match(frame, /stack\?: boolean/);
  assert.match(frame, /renderListen\?:/);
});

test('the listen button is hidden unless the clip is reviewed', () => {
  const src = read('components', 'islamic', 'ListenButton.tsx');
  assert.match(src, /if \(!islamicClipAudible\([^)]*\)\)\s*return null/);
  assert.match(src, /playIslamicClip/);
});

test('the cloze view shows the whole sentence, and speaks it, only once solved', () => {
  const src = read('components', 'islamic', 'ClozeView.tsx');
  assert.match(src, /activity\.stem/);
  assert.match(src, /activity\.clause/);
  assert.match(src, /solved/);
});

test('the order view guards a double finish and scores with starsForAttempts', () => {
  const src = read('components', 'islamic', 'OrderView.tsx');
  assert.match(src, /doneRef/);
  assert.match(src, /starsForAttempts/);
  assert.match(src, /activity\.shown/);
});

test('no view imports palette or draws a hand-written hex', () => {
  for (const f of readdirSync(dir)) {
    const src = readFileSync(join(dir, f), 'utf8');
    assert.doesNotMatch(src, /\bpalette\b/, `${f} imports palette`);
    assert.doesNotMatch(src, /#[0-9A-Fa-f]{6}\b/, `${f} has a hand-written hex colour`);
  }
});

test('the lesson screen routes all four kinds and keys every view by the activity id', () => {
  const src = read('app', 'curriculum', 'islamic', '[lessonId].tsx');
  for (const [kind, view] of [['clause-lesson', 'ClauseLessonView'], ['lesson-clause', 'LessonClauseView'], ['cloze', 'ClozeView'], ['order', 'OrderView']]) {
    assert.match(src, new RegExp(`'${kind}'`), `lesson screen lacks ${kind}`);
    assert.match(src, new RegExp(`<${view}\\b[^>]*key=\\{activity!\\.id\\}`), `${view} is not keyed by activity!.id`);
  }
  assert.match(src, /prefetchIslamicLesson/);
});

test('every lesson of the corner resolves in the knowledge base', async () => {
  const { ISLAMIC_LESSONS } = await import('@workspace/curriculum/islamic');
  const { getLessonById } = await import('../knowledgeBase.ts');
  for (const l of ISLAMIC_LESSONS) assert.ok(getLessonById(l.lessonId), `${l.lessonId} is not in the knowledge base`);
});

test('the hub lists lessons by semester and unit and shows the silent note while nothing is reviewed', () => {
  const src = read('app', 'curriculum', 'islamic', 'index.tsx');
  assert.match(src, /ISLAMIC_LESSONS/);
  assert.match(src, /islamicSemesterUnitN/);
  assert.match(src, /ISLAMIC_AUDIO_REVIEWED\.size === 0/);
});
```

If importing `../knowledgeBase.ts` in the last test pulls in something `node --test` cannot load, replace that test with the same check done against `lessonIdOf` and the catalog helpers (`g1IslamicSem1LessonKbId` / `…Sem2…`) and report that `getLessonById` was not testable here.

- [ ] **Step 2: Run to make sure it fails**

Run: `cd artifacts/mobile && node --experimental-strip-types --test services/__tests__/islamicViews.test.ts 2>&1 | tail -10`
Expected: FAIL (files missing).

- [ ] **Step 3: Extend `ChoiceFrame`**

Edit `artifacts/mobile/components/arabic/ChoiceFrame.tsx` (Edit tool):
1. In `ChoiceFrameProps` add:

```ts
  /** One choice per row, full width, sentence-sized text: for choices that are whole sentences or titles. */
  stack?: boolean;
  /** Draws the Listen control for a slug; defaults to the Arabic corner's. */
  renderListen?: (slug: string) => React.ReactNode;
```

2. Add both to the destructured props, and add `const listen = (slug: string) => (renderListen ? renderListen(slug) : <ListenButton slug={slug} />);`. Replace the two `<ListenButton slug={…} />` uses with `listen(…)`.
3. The choices container: `flexDirection: stack ? 'column' : isRTL ? 'row-reverse' : 'row'`, `flexWrap: stack ? 'nowrap' : 'wrap'`, and in stack mode `alignItems: 'stretch'`. Each choice's wrapping `View` gets `width: '100%'` in stack mode, the `Pressable` gets `alignSelf: 'stretch'`, `minWidth: 0` and `paddingVertical: SPACE.md`, and its text style in stack mode is `{ color: colors.foreground, fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.bodyLg, lineHeight: TYPE.bodyLg * 1.7, textAlign: 'center', writingDirection: 'rtl' }`. When `stack` is unset, every style stays exactly as it is.

Run the Arabic view tests (`arabicViews`) after this edit; they must still pass untouched.

- [ ] **Step 4: The views**

`artifacts/mobile/components/islamic/ListenButton.tsx` (same shape as the Arabic one, with the Islamic gate and player):

```tsx
import React from 'react';
import { Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { ICON } from '@/constants/icons';
import { RADIUS } from '@/constants/theme';
import { ISLAMIC_AUDIO_BASE_URL, ISLAMIC_AUDIO_REVIEWED, islamicClipAudible } from '@/services/islamic/audioGate';
import { playIslamicClip } from '@/services/islamicAudio';

/** Plays one reviewed clip. Draws nothing unless the clip is audible: every activity is answerable by sight alone. */
export function ListenButton({ slug }: { slug: string }) {
  const colors = useColors();
  const { t } = useLanguage();
  if (!islamicClipAudible(slug, ISLAMIC_AUDIO_REVIEWED, ISLAMIC_AUDIO_BASE_URL)) return null;
  return (
    <Pressable
      onPress={() => void playIslamicClip(slug)}
      accessibilityRole="button"
      accessibilityLabel={t('islamicListen')}
      style={{ minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center', borderRadius: RADIUS.md, borderWidth: 2, borderColor: colors.primary }}
    >
      <Ionicons name="volume-high" size={ICON.lg} color={colors.primary} />
    </Pressable>
  );
}
```

`ClauseLessonView.tsx`:

```tsx
import React from 'react';
import { Text, View } from 'react-native';
import type { ClauseLesson } from '@workspace/curriculum/islamic';
import { islamicSlug } from '@workspace/curriculum/islamic';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { TYPE } from '@/constants/theme';
import type { Stars } from '@/services/music/taps';
import { ChoiceFrame } from '@/components/arabic/ChoiceFrame';
import { ListenButton } from './ListenButton';

/** Hear or read a sentence from the book, pick the lesson it belongs to. */
export function ClauseLessonView({ activity, onDone }: { activity: ClauseLesson; onDone: (stars: Stars) => void }) {
  const { t } = useLanguage();
  const colors = useColors();
  return (
    <ChoiceFrame
      prompt={t('islamicAskTitle')}
      stage={
        <View style={{ alignItems: 'center', gap: 8 }}>
          <Text style={{ color: colors.foreground, fontSize: TYPE.bodyLg * 1.15, lineHeight: TYPE.bodyLg * 2, textAlign: 'center', writingDirection: 'rtl' }}>
            {activity.clause}
          </Text>
          <ListenButton slug={islamicSlug(activity.clause)} />
        </View>
      }
      choices={activity.choices}
      glyphs={false}
      stack
      answer={activity.answer}
      onDone={onDone}
      renderListen={slug => <ListenButton slug={slug} />}
      choiceSlugs={activity.choices.map(islamicSlug)}
    />
  );
}
```

`LessonClauseView.tsx`: the same, with `LessonClause`, `prompt={t('islamicAskClause')}`, the stage showing `activity.title` (with its `ListenButton`), choices being clauses, `choiceSlugs={activity.choices.map(islamicSlug)}`, `stack`, `glyphs={false}`, `renderListen`.

`ClozeView.tsx`:

```tsx
import React, { useState } from 'react';
import { Text, View } from 'react-native';
import type { ClozeAsk } from '@workspace/curriculum/islamic';
import { islamicSlug } from '@workspace/curriculum/islamic';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { TYPE } from '@/constants/theme';
import type { Stars } from '@/services/music/taps';
import { ChoiceFrame } from '@/components/arabic/ChoiceFrame';
import { ListenButton } from './ListenButton';

/**
 * A sentence with one word missing. The whole sentence is neither shown nor spoken until the right word is picked,
 * so its clip cannot give the answer away.
 */
export function ClozeView({ activity, onDone }: { activity: ClozeAsk; onDone: (stars: Stars) => void }) {
  const { t } = useLanguage();
  const colors = useColors();
  const [solved, setSolved] = useState(false);
  return (
    <ChoiceFrame
      prompt={t('islamicAskCloze')}
      stage={
        <View style={{ alignItems: 'center', gap: 8 }}>
          <Text style={{ color: colors.foreground, fontSize: TYPE.bodyLg * 1.15, lineHeight: TYPE.bodyLg * 2, textAlign: 'center', writingDirection: 'rtl' }}>
            {solved ? activity.clause : activity.stem}
          </Text>
          {solved ? <ListenButton slug={islamicSlug(activity.clause)} /> : null}
        </View>
      }
      choices={activity.choices}
      glyphs
      answer={activity.answer}
      onDone={stars => {
        setSolved(true);
        onDone(stars);
      }}
      renderListen={slug => <ListenButton slug={slug} />}
      choiceSlugs={activity.choices.map(islamicSlug)}
    />
  );
}
```

`stack` is also required on `ClozeView` by the source test: single words in a stacked column are fine, so pass `stack` there too and keep `glyphs`.

`OrderView.tsx`: put the book's steps in order by tapping. State: `picked: number[]` (indices into `activity.steps` placed so far, always `0..picked.length-1`), `attempts` (starts 1; add 1 per wrong tap), `doneRef`. Draw the placed steps first, numbered, then the remaining steps in `activity.shown` order as full-width `Pressable`s (min height 64, 3-px border like `ChoiceFrame`, `borderColor: colors.border`, `backgroundColor: colors.card`, text `ReadexPro_600SemiBold` `TYPE.bodyLg`, `writingDirection: 'rtl'`) with a `ListenButton` beside each (`islamicSlug(activity.steps[i])`). A tap on step `i`: if `i === picked.length` push it; if that was the last, `doneRef.current = true` then `onDone(starsForAttempts(attempts))`; otherwise `attempts += 1` and show `t('musicTryAgain')`. Show `t('musicCorrect')` once done. Prompt `t('islamicAskOrder')`. All colours from `useColors()`, `aria-selected` / `aria-disabled` on the placed and finished rows as in `ChoiceFrame`.

- [ ] **Step 5: Hub and lesson screens**

`artifacts/mobile/app/curriculum/islamic/index.tsx` is `app/curriculum/arabic/index.tsx` adapted:
- imports `ISLAMIC_LESSONS` from `@workspace/curriculum/islamic`, `useIslamicProgress`, `lessonStars` from `@/services/islamic/progress`, `ISLAMIC_AUDIO_REVIEWED` from `@/services/islamic/audioGate`;
- groups by `(semester, unit)`: `const GROUPS = [...new Map(ISLAMIC_LESSONS.map(l => [`${l.semester}-${l.unit}`, { semester: l.semester, unit: l.unit }])).values()]` (already in book order); each group's header is `t('islamicSemesterUnitN', g.semester, g.unit)` and lists `ISLAMIC_LESSONS.filter(l => l.semester === g.semester && l.unit === g.unit)`;
- `LessonRow` pushes `/curriculum/islamic/${lesson.lessonId}`, shows the KB title and `t('islamicLessonStars', earned, possible)`, with an `Ionicons name="book-outline"`;
- `CornerFrame title={t('islamicTitle')} subtitle={t('islamicIntro')}`, and the silent note `{ISLAMIC_AUDIO_REVIEWED.size === 0 && …t('islamicSilentNote')}`.

`artifacts/mobile/app/curriculum/islamic/[lessonId].tsx` is `app/curriculum/arabic/[lessonId].tsx` adapted: `activitiesForLesson` from `@workspace/curriculum/islamic`, `useIslamicProgress`, `prefetchIslamicLesson`, the `islamic*` keys, back route `/curriculum/islamic`, and the four views, each rendered as `{activity!.kind === 'clause-lesson' ? <ClauseLessonView key={activity!.id} activity={activity!} onDone={onDone} /> : null}` and likewise for `'lesson-clause'`, `'cloze'`, `'order'`.

- [ ] **Step 6: Run the checks**

Run: `cd artifacts/mobile && node --experimental-strip-types --test services/__tests__/islamicViews.test.ts services/__tests__/arabicViews.test.ts services/__tests__/cornerTheme.test.ts 2>&1 | tail -15`
Expected: all pass.
Run: `pnpm test 2>&1 | tail -12` (silent for minutes; that is normal) and `cd ../.. && pnpm run typecheck 2>&1 | tail -5`
Expected: 0 failures, no type errors.

- [ ] **Step 7: Look at it in a browser (do not skip)**

Start the web app (`pnpm run dev:mobile:web`, `MOBILE_PORT` if 8081 is taken) with a mocked or local API as the Arabic slice did, open `/curriculum/islamic`, and check on a phone-width and a desktop-width window, light and dark, RTL: the hub groups, one lesson of each kind (the table-manners lesson has the order activity), a wrong tap then a right tap, and that the cloze sentence stays hidden until solved. Save screenshots under the scratchpad. Report anything you could not check.

- [ ] **Step 8: Commit**

```bash
git add artifacts/mobile/components/arabic/ChoiceFrame.tsx artifacts/mobile/components/islamic artifacts/mobile/app/curriculum/islamic artifacts/mobile/services/__tests__/islamicViews.test.ts
git commit -m "Islamic corner: hub, lesson screen and the four activity views

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VikuhbvfoawebLLmt7X48x"
```

---

### Task 7: «ما الجديد», status log, spec correction

**Files:**
- Modify: `artifacts/mobile/services/whatsNew.ts`, `artifacts/mobile/services/locales/ar.ts`, `artifacts/mobile/services/locales/en.ts`, `docs/status-log.md`, `docs/superpowers/specs/2026-12-27-islamic-corner-slice-1-design.md`

- [ ] **Step 1: Correct the spec**

In the spec, change the `ordered` line to say that only the table-manners lesson (`s1:u3_l3`) carries `steps` in this slice, and that the five pillars are left unordered because their words are single, not sentence-like. Replace «`ordered`: true only where the book states a sequence (the five pillars, the table manners)» with the accurate sentence, and rename `ordered`/`skipTitle` wording to `steps`/`generic` where the spec used the old names. Also record that a row has up to three clauses per kind cycled, so a two-clause lesson repeats a clause across kinds (not within a kind unless it has fewer plain clauses than asks).

- [ ] **Step 2: The «ما الجديد» entry**

Read `whatsNew.ts` and its test to copy the exact entry shape of `arabic-corner-semester-2`. Add an entry `islamic-corner-grade-1`: roles teacher and student, route `/curriculum/islamic`, dated the day it merges (use today's date if it is still before the merge, and move it if the merge slips), keys `whatsNewIslamicTitle` / `whatsNewIslamicBody` in both locales:

- ar title `التربية الإسلامية`; body `جُمَل من كتاب الصف الأول، أنشطة قصيرة: اختر الدرس، اختر الجملة، أكمل الكلمة ورتّب الخطوات.`
- en title `Islamic Education`, body `Sentences from the Grade 1 book in short activities: pick the lesson, pick the sentence, fill in the word and put the steps in order.`

It says nothing about sound. Run `node --experimental-strip-types --test services/__tests__/whatsNew.test.ts services/__tests__/i18n*.test.ts` from `artifacts/mobile`; fix until green.

- [ ] **Step 3: Status-log entry**

At the TOP of `docs/status-log.md` add «The Islamic education corner, slice 1: Grade 1 book sentences — 2026-12-27» following the neighbours' layout: what was built (19 lessons, 114 activities, wording rule, the shared audio toolchain), what was verified (the commands and counts from this plan), what was NOT verified (real phone, the clause cuts and cloze choices against the printed book, the clips until Task 8 is done, dark mode / RTL if not checked), known limits (no pictures, no hadith or dua wording, ambiguous cloze wrong words are hand-judged, sentences repeat across kinds for two-clause lessons).

- [ ] **Step 4: Check and commit**

Run: `cd artifacts/mobile && pnpm test 2>&1 | tail -8`
Expected: 0 failures.

```bash
git add artifacts/mobile/services/whatsNew.ts artifacts/mobile/services/locales/ar.ts artifacts/mobile/services/locales/en.ts docs/status-log.md docs/superpowers/specs/2026-12-27-islamic-corner-slice-1-design.md
git commit -m "Islamic corner: what's new, status log, spec correction

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VikuhbvfoawebLLmt7X48x"
```

---

### Task 8: Voicing and ear review (needs the owner)

**This task spends the owner's ElevenLabs credits and needs the owner's ears. Do not start it, and do not push, until the owner says go. Stop and ask.** The code PR (Tasks 1–7) is complete and ships silent without it.

**Files:**
- Create: `artifacts/mobile/public/islamic-audio/<slug>.mp3` and `_manifest.json`
- Modify: `artifacts/mobile/services/islamic/audioGate.ts` (by the apply script only)

- [ ] **Step 1: Count and confirm.** Print the plan size and the first sentences: `cd lib/curriculum && pnpm run islamic-audio-worklist -- --out <scratchpad>/islamic-worklist.json`. Tell the owner the number of clips and that each costs one take, then wait for the go-ahead.
- [ ] **Step 2: Voice each clip once.** For each worklist entry, call `mcp__ElevenLabs__creative_generate_speech` once with voice `AaPQgKx5hTECmrEMhiZn`, model `eleven_v3`, `generations_count: 1`, the exact vowelled text. Never repeat a call to retry. Download each result to a raw folder in the scratchpad named `<slug>.mp3` (host `elevenlabsusercontent.com` is allowed). The صَلَّى اللهُ عَلَيْهِ وَسَلَّمَ formula appears in several sentences: voice one such clip first and ask the owner to listen before voicing the rest.
- [ ] **Step 3: Process.** `cd lib/curriculum && pnpm run islamic-audio-process -- <raw folder>`. Clips the speech rules reject are listed; re-voice each rejected clip exactly once and re-process, or report it as unvoiced. Re-serialise `_manifest.json` with 2-space indent if the tool changed the indentation (the diff must show only added entries).
- [ ] **Step 4: Build the listening page** with `pnpm run islamic-audio-review`, publish it as an owner-only artifact (guide first), and give the owner the link. Wait for the exported review file; never approve a clip the owner did not.
- [ ] **Step 5: Apply the review.** `pnpm run islamic-audio-apply -- <reviewed.json> --base-url https://app.iqrra.com/islamic-audio`. Delete any raw or retake mp3 that is not in the plan from `public/islamic-audio/`. Run `cd artifacts/mobile && node --experimental-strip-types --test services/__tests__/islamicAudioGate.test.ts` and extend that test's last case (the way `arabicAudioGate.test.ts` does) so only clips with no file at all count as gaps.
- [ ] **Step 6: Commit** `public/islamic-audio`, `services/islamic/audioGate.ts` and the test as «Islamic corner: N reviewed clips». Update the status-log entry's "Verified / Not verified" for what was actually heard.

---

### Task 9: Whole-branch verification and hand-off

- [ ] **Step 1:** Run what CI runs: `pnpm run typecheck`; `cd lib/curriculum && pnpm test && pnpm run verify`; `cd artifacts/mobile && pnpm test`; `cd artifacts/api-server && pnpm build && pnpm test` (the API is untouched, but CI runs it); `cd artifacts/math-verifier && python -X utf8 test_equations.py`. All must pass; report any that were not run.
- [ ] **Step 2:** `git diff origin/main --stat` must show no `Bin` line for a text file, no `.env`, no `app.json` change, and nothing outside the File Structure table.
- [ ] **Step 3:** Push `claude/islamic-corner-slice-1` and open a **draft** PR (REST: `gh api repos/nizarabuahmad/iqraa/pulls --input <file>`), mirroring the repo's PR template headings, body ending with `🤖 Generated with [Claude Code](https://claude.com/claude-code)` and the session link. State plainly in the body what was and was not verified and that the corner ships silent. Subscribe to its activity.
- [ ] **Step 4:** Mark ready, merge `main` in whenever the branch falls behind (never rebase), and auto-merge only on the owner's go-ahead. The production OTA (`gh api -X POST repos/nizarabuahmad/iqraa/actions/workflows/mobile-update.yml/dispatches -f ref=main -f 'inputs[branch]=production'`) is a separate step that needs the owner's explicit go-ahead.

---

## Self-review

**Spec coverage:** scope and 19 lessons → Task 1 rows; verbatim clauses and true wrong choices → Task 1 tests; activities (clause→lesson, lesson→clause, cloze, order) → Task 1 builder and Task 6 views; corner, hub, hue, library tile, locale parity → Tasks 5–6; audio plan, slug `i…`, gate, silent ship → Tasks 2, 4; shared toolchain and 12 s ceiling → Task 3; clips, ear review, base URL → Task 8; «ما الجديد», status log, draft PR, OTA on go-ahead → Tasks 7, 9; prefetch cache root → Task 4. Spec changes (steps only on table manners, `generic`/`steps` names, repeated clauses for two-clause lessons) are written back into the spec in Task 7 Step 1.

**Placeholder scan:** the copied-with-renames files in Task 4 name every replacement; the two edits in Task 6 (`LessonClauseView`, `OrderView`) and the hub/lesson screens describe precisely which file they adapt and every change. No step says "TBD".

**Type consistency:** `IslamicRow.generic`/`steps`, `BLANK`, `CLOZE_POOL`, `titleOf`, `lessonIdOf`, `unitOf`, `rawLesson`, `islamicSlug`, `islamicClipsForActivity`, `islamicClipsForLesson`, `ISLAMIC_AUDIO_PLAN`, `gateSourceFor`, `audioCorner`, `ISLAMIC_MAX_SPEECH_S`, `islamicClipAudible`, `islamicClipUrl`, `playIslamicClip`, `prefetchIslamicLesson`, `useIslamicProgress` are spelled the same in every task that uses them.
