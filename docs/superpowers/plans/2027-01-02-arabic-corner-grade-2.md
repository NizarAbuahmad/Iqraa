# The Arabic corner, slice 5: Grade 2 spelling and grammar rules — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add the 10 Grade 2 «أَكْتُبُ» lessons (60 `rule-pick` activities) to the Arabic corner «لغتي», with a Grade 1 / Grade 2 switch on its hub, shipped silent.

**Architecture:** A new row kind (`RuleRow`) and a new activity kind (`RulePick`) live beside Grade 1's, in their own files. Grade 1's exports (`ARABIC_ROWS`, `ARABIC_ACTIVITIES`, `ARABIC_LESSONS`) stay Grade 1 only and unchanged; new `ARABIC_ALL_*` exports combine both grades and are what the app and the audio plan read. One new view (`RuleView`) on top of the existing `ChoiceFrame`; the hub copies the Islamic hub's grade switch with its three review fixes built in.

**Tech Stack:** TypeScript, `node --test` (curriculum and mobile service tests), Expo / React Native Web (views are checked by reading their source).

**Spec:** `docs/superpowers/specs/2027-01-01-arabic-corner-grade-2-design.md`

## Global Constraints

- Every Grade 1 activity stays byte-identical (ids, choices, order, answers). Task 1 Step 1 records a fingerprint **before any edit**.
- Grade 1 exports `ARABIC_ROWS`, `ARABIC_ACTIVITIES`, `ARABIC_LESSONS` are not changed in content or type; `arabic.test.ts` (36 rows, 216 activities, 36 lessons) keeps passing untouched.
- The gate `ARABIC_AUDIO_REVIEWED` (`artifacts/mobile/services/arabic/audioGate.ts`) is **not edited**. Grade 2 ships silent.
- The Latin product name is "Iqrra"; the Arabic brand is «إقرأ». The verb «اقرأ» must not appear in locale strings or app source.
- Corner code takes colours from `useColors()`, never `palette` (`cornerTheme.test.ts`). New files must not import `palette`.
- No `sed -i` / `perl -pi`; use the Edit tool (a python exact-replace script is acceptable if diffs are read). `git add` named paths only.
- No model names in code, docs, PR text or commit bodies. Commit trailers:
  `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01VikuhbvfoawebLLmt7X48x`
- No `app.json` `version` bump, no schema change, no API change, no `EXPO_PUBLIC_*` change.
- Mobile tests live only in `artifacts/mobile/services/__tests__/` and cannot import `react-native` or `expo-*`; views and screens are checked by reading their source.
- Arabic is RTL-first; choice text is drawn as written (never recomposed).

## File structure

| File | Responsibility |
| --- | --- |
| `lib/curriculum/src/arabic/types.ts` | add `RuleFamily`, `RuleItem`, `RuleRow`, `RulePick`, `AnyArabicActivity` |
| `lib/curriculum/src/arabic/build.ts` | only `export` the existing `shuffled` and `tanweenForms` (no behaviour change) |
| `lib/curriculum/src/arabic/rules2.ts` (new) | the 10 hand-written Grade 2 rows |
| `lib/curriculum/src/arabic/buildRules.ts` (new) | `buildRuleActivities(row)` → six `RulePick` |
| `lib/curriculum/src/arabic/letters.ts` | add `ARABIC_RULE_ROWS`, `ARABIC_RULE_ACTIVITIES`, `ARABIC_ALL_ACTIVITIES`, `ARABIC_ALL_LESSONS`; widen `activitiesForLesson` |
| `lib/curriculum/src/arabic/audioPlan.ts` | read `ARABIC_ALL_ACTIVITIES`; `rule-pick` case |
| `lib/curriculum/src/arabic/index.ts` | export the new files |
| `lib/curriculum/src/__tests__/arabicGrade2.test.ts` (new) | all curriculum tests for this slice |
| `artifacts/mobile/services/arabic/grade.ts` (new) | pure grade helper |
| `artifacts/mobile/services/arabic/gradeAudio.ts` (new) | `gradeHasAudibleClip` |
| `artifacts/mobile/services/arabic/audioGate.ts` | add `allClipsAudible` (append only; the gate set is untouched) |
| `artifacts/mobile/services/arabicGradeStorage.ts` (new) | `loadArabicGrade` / `saveArabicGrade` (AsyncStorage) |
| `artifacts/mobile/components/arabic/RuleView.tsx` (new) | draws a `RulePick` |
| `artifacts/mobile/app/curriculum/arabic/[lessonId].tsx`, `index.tsx` | handle `rule-pick`; the hub's grade switch |
| `artifacts/mobile/services/locales/ar.ts`, `en.ts` | three grade labels; grade-neutral intro |
| `artifacts/mobile/services/whatsNew.ts` | one entry |
| `docs/status-log.md` | one entry at the top |

---

### Task 1: The Grade 2 rows, the builder and the audio plan (curriculum)

**Files:**
- Modify: `lib/curriculum/src/arabic/types.ts`, `build.ts`, `letters.ts`, `audioPlan.ts`, `index.ts`
- Create: `lib/curriculum/src/arabic/rules2.ts`, `lib/curriculum/src/arabic/buildRules.ts`
- Test: `lib/curriculum/src/__tests__/arabicGrade2.test.ts`

**Interfaces:**
- Consumes: `orderFor`, `shuffled`, `tanweenForms` (`build.ts`); `g2ArabicSem1LessonKbId`, `g2ArabicSem2LessonKbId` (catalogs); `audioSlug`.
- Produces (Task 2 relies on these exact names):
  - types: `RuleFamily`, `RuleItem`, `RuleRow`, `RulePick` (`{ id, lessonId, kind: 'rule-pick', family, reminder, prompt, choices: string[], answer: number, say?: string, sayChoices: boolean }`), `AnyArabicActivity = ArabicActivity | RulePick`
  - `ARABIC_RULE_ROWS: readonly RuleRow[]`, `ARABIC_RULE_ACTIVITIES: readonly RulePick[]`
  - `ARABIC_ALL_ACTIVITIES: readonly AnyArabicActivity[]`
  - `ARABIC_ALL_LESSONS: readonly { lessonId: string; gradeId: 'grade-1' | 'grade-2'; unit: number; key: string; activityIds: string[] }[]`
  - `activitiesForLesson(lessonId): AnyArabicActivity[]`
  - `clipsForActivity(a: AnyArabicActivity): string[]`, `clipsForLesson` (now grade-aware through `ARABIC_ALL_ACTIVITIES`)

- [ ] **Step 1: Record the Grade 1 fingerprint before touching anything**

Run from `/home/user/Iqraa/lib/curriculum`:

```bash
node --experimental-strip-types -e "
import('./src/arabic/letters.ts').then(async m => {
  const { createHash } = await import('node:crypto');
  console.log(createHash('sha256').update(JSON.stringify(m.ARABIC_ACTIVITIES)).digest('hex'), m.ARABIC_ACTIVITIES.length);
});"
```

Expected: a 64-hex digest and `216`. Write both down; they go into the test in Step 2 as `G1_FINGERPRINT` and `216`. Also run `pnpm test` once now and note that it passes (baseline).

- [ ] **Step 2: Write the failing tests**

Create `lib/curriculum/src/__tests__/arabicGrade2.test.ts` (replace `G1_FINGERPRINT` with the digest from Step 1):

```ts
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

const G1_FINGERPRINT = 'REPLACE_WITH_DIGEST_FROM_STEP_1';
const strip = (s: string): string => s.replace(/[ً-ْٰ]/g, '');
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

test('punct: a comma item has the blank before وَ, an exclamation item ends on the blank', () => {
  for (const r of ARABIC_RULE_ROWS.filter(x => x.family === 'punct')) {
    for (const it of r.items) {
      if (it.family !== 'punct') throw new Error('family');
      assert.ok(it.sentence.includes('_____'), it.sentence);
      if (it.answer === 'comma') assert.ok(it.sentence.includes('_____ وَ'), it.sentence);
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
```

- [ ] **Step 3: Run it to see it fail**

Run: `cd /home/user/Iqraa/lib/curriculum && node --experimental-strip-types --test src/__tests__/arabicGrade2.test.ts`
Expected: FAIL (`ARABIC_RULE_ROWS` / `buildRules.ts` do not exist).

- [ ] **Step 4: Add the types**

Append to `lib/curriculum/src/arabic/types.ts`:

```ts

// ---- Grade 2: one spelling or grammar rule per «أَكْتُبُ» lesson ----

export type RuleFamily = 'lam' | 'this' | 'hamza' | 'alif-end' | 'ta-ha' | 'alif-silent' | 'tanween' | 'punct';

export type RuleItem =
  | { family: 'lam'; word: string; answer: 'sun' | 'moon' }
  | { family: 'this'; noun: string; answer: 'm' | 'f' }
  | { family: 'hamza'; word: string; answer: 'wasl' | 'qat' }
  | { family: 'spell'; right: string; wrong: string }
  | { family: 'tanween'; stem: string; mark: TanweenMark }
  | { family: 'punct'; sentence: string; answer: 'comma' | 'excl' };

export type RuleRow = {
  kind: 'rule';
  grade: 2;
  key: string;
  lessonId: string;
  family: RuleFamily;
  /** The one-line reminder shown above each question of the lesson. Ours, not the book's. */
  reminder: string;
  items: RuleItem[];
};

export type RulePick = {
  id: string;
  lessonId: string;
  kind: 'rule-pick';
  family: RuleFamily;
  reminder: string;
  prompt: string;
  choices: string[];
  answer: number;
  /** A word worth speaking as the prompt's clip (absent where speech would give nothing). */
  say?: string;
  /** True only when the choices sound different from each other, so a clip on each helps. */
  sayChoices: boolean;
};

export type AnyArabicActivity = ArabicActivity | RulePick;
```

- [ ] **Step 5: Export two existing helpers**

In `lib/curriculum/src/arabic/build.ts` change `function shuffled<T>(` to `export function shuffled<T>(` and `function tanweenForms(` to `export function tanweenForms(`. Nothing else in that file changes.

- [ ] **Step 6: Write the Grade 2 rows**

Create `lib/curriculum/src/arabic/rules2.ts`:

```ts
// The Grade 2 rule table: one spelling or grammar rule per «أَكْتُبُ» lesson of the book لغتي. The book's text is not in
// the repo (title-only catalog), so every word, sentence and reminder here is ours, fully vowelled, and is checked by
// machine only where a machine can (arabicGrade2.test.ts); the rest is for a teacher to read.
import { g2ArabicSem1LessonKbId } from '../catalogs/g2ArabicSem1.ts';
import { g2ArabicSem2LessonKbId } from '../catalogs/g2ArabicSem2.ts';
import type { RuleFamily, RuleItem, RuleRow, TanweenMark } from './types.ts';

/** Units 1-5 are the semester 1 book, units 6-10 the semester 2 book. */
const lessonKbId = (key: string): string =>
  Number(/^u(\d+)_/.exec(key)![1]) >= 6 ? g2ArabicSem2LessonKbId(key) : g2ArabicSem1LessonKbId(key);

function R(key: string, family: RuleFamily, reminder: string, items: RuleItem[]): RuleRow {
  return { kind: 'rule', grade: 2, key, lessonId: lessonKbId(key), family, reminder, items };
}

const lam = (word: string, answer: 'sun' | 'moon'): RuleItem => ({ family: 'lam', word, answer });
const noun = (n: string, answer: 'm' | 'f'): RuleItem => ({ family: 'this', noun: n, answer });
const hz = (word: string, answer: 'wasl' | 'qat'): RuleItem => ({ family: 'hamza', word, answer });
const sp = (right: string, wrong: string): RuleItem => ({ family: 'spell', right, wrong });
const tw = (stem: string, mark: TanweenMark): RuleItem => ({ family: 'tanween', stem, mark });
const pu = (sentence: string, answer: 'comma' | 'excl'): RuleItem => ({ family: 'punct', sentence, answer });

export const ARABIC_RULE_ROWS_DATA: readonly RuleRow[] = [
  R('u1_l4', 'lam', 'اللَّامُ الشَّمْسِيَّةُ لَا تُنْطَقُ، وَاللَّامُ الْقَمَرِيَّةُ تُنْطَقُ.', [
    lam('الشَّمْسُ', 'sun'), lam('الْقَمَرُ', 'moon'), lam('الدَّرْسُ', 'sun'),
    lam('الْكِتَابُ', 'moon'), lam('النَّهْرُ', 'sun'), lam('الْبَيْتُ', 'moon'),
  ]),
  R('u2_l4', 'this', 'نَقُولُ «هَذَا» لِلْمُذَكَّرِ، وَ«هَذِهِ» لِلْمُؤَنَّثِ.', [
    noun('كِتَابٌ', 'm'), noun('مَدْرَسَةٌ', 'f'), noun('قَلَمٌ', 'm'),
    noun('شَجَرَةٌ', 'f'), noun('بَابٌ', 'm'), noun('حَقِيبَةٌ', 'f'),
  ]),
  R('u3_l4', 'hamza', 'هَمْزَةُ الْوَصْلِ أَلِفٌ بِلَا هَمْزَةٍ (ا) لَا تُنْطَقُ إِذَا وَصَلْنَا الْكَلَامَ، وَهَمْزَةُ الْقَطْعِ (أ، إ) تُنْطَقُ دَائِمًا.', [
    hz('اِسْمٌ', 'wasl'), hz('أَخٌ', 'qat'), hz('اِبْنٌ', 'wasl'),
    hz('أَسَدٌ', 'qat'), hz('اِجْلِسْ', 'wasl'), hz('إِنْسَانٌ', 'qat'),
  ]),
  R('u4_l4', 'alif-end', 'تَنْتَهِي بَعْضُ الْكَلِمَاتِ بِأَلِفٍ قَائِمَةٍ (ا) وَبَعْضُهَا بِأَلِفٍ مَقْصُورَةٍ (ى)؛ نَتَعَلَّمُ كِتَابَةَ كُلِّ كَلِمَةٍ.', [
    sp('عَصَا', 'عَصَى'), sp('مُوسَى', 'مُوسَا'), sp('هُدَى', 'هُدَا'),
    sp('دُنْيَا', 'دُنْيَى'), sp('حَتَّى', 'حَتَّا'), sp('إِلَى', 'إِلَا'),
  ]),
  R('u5_l4', 'ta-ha', 'نَكْتُبُ التَّاءَ الْمَرْبُوطَةَ (ة) فِي آخِرِ كَثِيرٍ مِنَ الْأَسْمَاءِ الْمُؤَنَّثَةِ، وَنَكْتُبُ الْهَاءَ (ه) فِي مِثْلِ «وَجْهٌ» وَ«كِتَابُهُ».', [
    sp('مَدْرَسَةٌ', 'مَدْرَسَهٌ'), sp('شَجَرَةٌ', 'شَجَرَهٌ'), sp('وَرْدَةٌ', 'وَرْدَهٌ'),
    sp('وَجْهٌ', 'وَجْةٌ'), sp('كِتَابُهُ', 'كِتَابُةُ'), sp('بَيْتُهُ', 'بَيْتُةُ'),
  ]),
  R('u6_l4', 'hamza', 'هَمْزَةُ الْوَصْلِ أَلِفٌ بِلَا هَمْزَةٍ (ا) لَا تُنْطَقُ إِذَا وَصَلْنَا الْكَلَامَ، وَهَمْزَةُ الْقَطْعِ (أ، إ) تُنْطَقُ دَائِمًا.', [
    hz('اِثْنَانِ', 'wasl'), hz('أَكَلَ', 'qat'), hz('اِسْتَمِعْ', 'wasl'),
    hz('أَرْضٌ', 'qat'), hz('اِنْتَبِهْ', 'wasl'), hz('إِبْرَةٌ', 'qat'),
  ]),
  R('u7_l4', 'alif-silent', 'فِي بَعْضِ الْكَلِمَاتِ نَنْطِقُ أَلِفًا وَلَا نَكْتُبُهَا، مِثْلَ «ذَلِكَ» وَ«لَكِنْ».', [
    sp('ذَلِكَ', 'ذَالِكَ'), sp('لَكِنْ', 'لَاكِنْ'), sp('هَذَا', 'هَاذَا'),
    sp('هَذِهِ', 'هَاذِهِ'), sp('لَكِنَّ', 'لَاكِنَّ'), sp('هَكَذَا', 'هَاكَذَا'),
  ]),
  R('u8_l4', 'tanween', 'التَّنْوِينُ نُونٌ سَاكِنَةٌ فِي آخِرِ الِاسْمِ لَا تُكْتَبُ؛ نَرْسُمُ بَدَلَهَا ضَمَّتَيْنِ أَوْ فَتْحَتَيْنِ أَوْ كَسْرَتَيْنِ.', [
    tw('كِتَاب', 'fatha'), tw('قَلَم', 'damma'), tw('وَلَد', 'kasra'),
    tw('بَاب', 'fatha'), tw('بَيْت', 'damma'), tw('نَهْر', 'kasra'),
  ]),
  R('u9_l4', 'alif-silent', 'فِي بَعْضِ الْكَلِمَاتِ نَنْطِقُ أَلِفًا وَلَا نَكْتُبُهَا، مِثْلَ «اللَّهُ» وَ«الرَّحْمَنُ» وَ«إِلَهِي».', [
    sp('اللَّهُ', 'اللَّاهُ'), sp('الرَّحْمَنُ', 'الرَّحْمَانُ'), sp('إِلَهِي', 'إِلَاهِي'),
    sp('إِلَهٌ', 'إِلَاهٌ'), sp('إِلَهُنَا', 'إِلَاهُنَا'), sp('الرَّحْمَنِ', 'الرَّحْمَانِ'),
  ]),
  R('u10_l4', 'punct', 'الْفَاصِلَةُ (،) تَفْصِلُ بَيْنَ كَلِمَتَيْنِ مُتَتَابِعَتَيْنِ، وَعَلَامَةُ التَّعَجُّبِ (!) تَأْتِي بَعْدَ جُمْلَةِ التَّعَجُّبِ.', [
    pu('فِي الْحَدِيقَةِ شَجَرٌ _____ وَزَهْرٌ', 'comma'), pu('مَا أَجْمَلَ الْحَدِيقَةَ _____', 'excl'),
    pu('اشْتَرَيْتُ تُفَّاحًا _____ وَمَوْزًا', 'comma'), pu('مَا أَكْبَرَ الْجَمَلَ _____', 'excl'),
    pu('فِي الْحَقِيبَةِ كِتَابٌ _____ وَقَلَمٌ', 'comma'), pu('مَا أَرْوَعَ الْقَمَرَ _____', 'excl'),
  ]),
];
```

- [ ] **Step 7: Write the builder**

Create `lib/curriculum/src/arabic/buildRules.ts`:

```ts
import { shuffled, tanweenForms } from './build.ts';
import type { RuleItem, RulePick, RuleRow, TanweenMark } from './types.ts';

const TANWEEN_NAME: Record<TanweenMark, string> = {
  damma: 'تَنْوِينُ الضَّمِّ', fatha: 'تَنْوِينُ الْفَتْحِ', kasra: 'تَنْوِينُ الْكَسْرِ',
};

type Shape = { prompt: string; canonical: string[]; answer: number; say?: string; sayChoices: boolean };

function shapeOf(item: RuleItem): Shape {
  switch (item.family) {
    case 'lam':
      return { prompt: `اللَّامُ فِي «${item.word}»`, canonical: ['شَمْسِيَّةٌ', 'قَمَرِيَّةٌ'], answer: item.answer === 'sun' ? 0 : 1, say: item.word, sayChoices: false };
    case 'this':
      return { prompt: `_____ ${item.noun}`, canonical: ['هَذَا', 'هَذِهِ'], answer: item.answer === 'm' ? 0 : 1, say: item.noun, sayChoices: false };
    case 'hamza':
      return { prompt: `هَمْزَةُ «${item.word}»`, canonical: ['وَصْلٍ', 'قَطْعٍ'], answer: item.answer === 'wasl' ? 0 : 1, say: item.word, sayChoices: false };
    case 'spell':
      // Both spellings sound the same, so only the right word is spoken, once, as the prompt's clip.
      return { prompt: 'اخْتَرِ الْكِتَابَةَ الصَّحِيحَةَ', canonical: [item.right, item.wrong], answer: 0, say: item.right, sayChoices: false };
    case 'tanween': {
      const f = tanweenForms(item.stem);
      return {
        prompt: `اخْتَرِ الْكَلِمَةَ الَّتِي فِيهَا ${TANWEEN_NAME[item.mark]}`,
        canonical: [f.damma, f.fatha, f.kasra],
        answer: (['damma', 'fatha', 'kasra'] as const).indexOf(item.mark),
        sayChoices: true,
      };
    }
    case 'punct':
      return { prompt: item.sentence, canonical: ['،', '!'], answer: item.answer === 'comma' ? 0 : 1, sayChoices: false };
  }
}

/** Exactly six `rule-pick` activities for a rule row, one per item, in the row's order. */
export function buildRuleActivities(row: RuleRow): RulePick[] {
  return row.items.map((item, k) => {
    const id = `g2-${row.key}-rule-pick-${k + 1}`;
    const s = shapeOf(item);
    const sh = shuffled(id, s.canonical, s.answer);
    return {
      id, lessonId: row.lessonId, kind: 'rule-pick' as const, family: row.family, reminder: row.reminder,
      prompt: s.prompt, choices: sh.choices, answer: sh.answer, ...(s.say ? { say: s.say } : {}), sayChoices: s.sayChoices,
    };
  });
}
```

- [ ] **Step 8: Wire the exports in `letters.ts`**

Add imports at the top of `lib/curriculum/src/arabic/letters.ts`:

```ts
import { buildRuleActivities } from './buildRules.ts';
import { ARABIC_RULE_ROWS_DATA } from './rules2.ts';
import type { AnyArabicActivity, RulePick, RuleRow } from './types.ts';
```

Replace the final `activitiesForLesson` function with the block below (keep `ARABIC_ROWS`, `ARABIC_ACTIVITIES`, `ARABIC_LESSONS` exactly as they are):

```ts
export const ARABIC_RULE_ROWS: readonly RuleRow[] = ARABIC_RULE_ROWS_DATA;

export const ARABIC_RULE_ACTIVITIES: readonly RulePick[] = ARABIC_RULE_ROWS.flatMap(r => buildRuleActivities(r));

/** Both grades, Grade 1 first. The app and the audio plan read these; `ARABIC_ACTIVITIES` stays Grade 1 only. */
export const ARABIC_ALL_ACTIVITIES: readonly AnyArabicActivity[] = [...ARABIC_ACTIVITIES, ...ARABIC_RULE_ACTIVITIES];

export const ARABIC_ALL_LESSONS: readonly {
  lessonId: string;
  gradeId: 'grade-1' | 'grade-2';
  unit: number;
  key: string;
  activityIds: string[];
}[] = [
  ...ARABIC_LESSONS,
  ...ARABIC_RULE_ROWS.map(r => ({
    lessonId: r.lessonId,
    gradeId: 'grade-2' as const,
    unit: Number(/^u(\d+)_/.exec(r.key)![1]),
    key: r.key,
    activityIds: ARABIC_RULE_ACTIVITIES.filter(a => a.lessonId === r.lessonId).map(a => a.id),
  })),
];

export function activitiesForLesson(lessonId: string): AnyArabicActivity[] {
  return ARABIC_ALL_ACTIVITIES.filter(a => a.lessonId === lessonId);
}
```

- [ ] **Step 9: Audio plan**

In `lib/curriculum/src/arabic/audioPlan.ts`: change the import to `import type { AnyArabicActivity } from './types.ts';` and `import { ARABIC_ALL_ACTIVITIES, ARABIC_ROWS } from './letters.ts';`; change `function spoken(a: ArabicActivity)` to `function spoken(a: AnyArabicActivity)`, `export function clipsForActivity(a: ArabicActivity)` to `(a: AnyArabicActivity)`; in `buildPlan` iterate `ARABIC_ALL_ACTIVITIES`; in `clipsForLesson` filter `ARABIC_ALL_ACTIVITIES`. Add this case to the `switch (a.kind)` in `spoken`:

```ts
    case 'rule-pick': {
      const out: Spoken[] = [];
      if (a.say) out.push({ text: a.say, kind: 'word' });
      if (a.sayChoices) out.push(...a.choices.map(text => ({ text, kind: 'word' as const })));
      return out;
    }
```

Add to `lib/curriculum/src/arabic/index.ts`: `export * from './rules2.ts';` and `export * from './buildRules.ts';`.

- [ ] **Step 10: Run the new tests**

Run: `cd /home/user/Iqraa/lib/curriculum && node --experimental-strip-types --test src/__tests__/arabicGrade2.test.ts`
Expected: all PASS. If a test about a specific word fails, the data is wrong: fix the **data** (after checking the word), never the test.

- [ ] **Step 11: The whole curriculum suite**

Run: `cd /home/user/Iqraa/lib/curriculum && pnpm test && pnpm run verify` and `cd /home/user/Iqraa && pnpm run typecheck`.
Expected: all pass, 0 verify errors, typecheck clean. Existing Arabic tests (`arabic.test.ts`, `arabicAudioPlan.test.ts`, `arabicBuild.test.ts`, `arabicAudioWork.test.ts`) must pass **unchanged**. If one of them asserts something now false because the plan gained Grade 2 clips (for example that every plan clip has a file), scope that assertion to Grade 1 lessons and say so in the report; never weaken it otherwise.

- [ ] **Step 12: Commit**

```bash
git add lib/curriculum/src/arabic/types.ts lib/curriculum/src/arabic/build.ts lib/curriculum/src/arabic/rules2.ts lib/curriculum/src/arabic/buildRules.ts lib/curriculum/src/arabic/letters.ts lib/curriculum/src/arabic/audioPlan.ts lib/curriculum/src/arabic/index.ts lib/curriculum/src/__tests__/arabicGrade2.test.ts
git diff --cached --stat
git commit -m "Arabic corner Grade 2: ten rule lessons, sixty activities, audio plan" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VikuhbvfoawebLLmt7X48x"
```

(If Step 11 made you touch an existing test, add it to the `git add` and name it in the report.)

---

### Task 2: The app side — grade helper, rule view, lesson screen and hub

**Files:**
- Create: `artifacts/mobile/services/arabic/grade.ts`, `services/arabic/gradeAudio.ts`, `services/arabicGradeStorage.ts`, `components/arabic/RuleView.tsx`
- Modify: `services/arabic/audioGate.ts` (append one function), `app/curriculum/arabic/[lessonId].tsx`, `app/curriculum/arabic/index.tsx`, `services/locales/ar.ts`, `services/locales/en.ts`
- Test: `services/__tests__/arabicGrade.test.ts` (new), `arabicViews.test.ts`, `arabicAudioGate.test.ts`

**Interfaces:**
- Consumes (Task 1): `ARABIC_ALL_LESSONS`, `activitiesForLesson`, `clipsForLesson`, `audioSlug`, `RulePick`.
- Produces: `ARABIC_GRADE_OPTIONS`, `arabicGradeKey`, `parseGrade`, `gradeIdOf`, `ArabicGradeChoice`; `allClipsAudible(slugs, reviewed, baseUrl)`; `gradeHasAudibleClip(gradeId, reviewed, baseUrl)`; `loadArabicGrade`, `saveArabicGrade`; `RuleView`.

- [ ] **Step 1: Write the failing tests**

Create `artifacts/mobile/services/__tests__/arabicGrade.test.ts`:

```ts
import test from 'node:test';
import assert from 'node:assert/strict';
import { ARABIC_GRADE_OPTIONS, arabicGradeKey, gradeIdOf, parseGrade } from '../arabic/grade.ts';
import { allClipsAudible } from '../arabic/audioGate.ts';
import { gradeHasAudibleClip } from '../arabic/gradeAudio.ts';

test('the grade options are appended, never reordered', () => {
  assert.deepEqual([...ARABIC_GRADE_OPTIONS], [1, 2]);
});

test('the stored grade parses to 1 unless it is exactly "2"', () => {
  assert.equal(parseGrade('2'), 2);
  assert.equal(parseGrade('1'), 1);
  assert.equal(parseGrade(null), 1);
  assert.equal(parseGrade('3'), 1);
  assert.equal(parseGrade(''), 1);
});

test('the key is per account and versioned; the grade ids map', () => {
  assert.equal(arabicGradeKey('u1'), '@iqra_arabic_grade_v1:u1');
  assert.equal(gradeIdOf(1), 'grade-1');
  assert.equal(gradeIdOf(2), 'grade-2');
});

test('allClipsAudible is all-or-none and false for an empty list', () => {
  const rev = new Set(['aaaaaaaa', 'bbbbbbbb']);
  assert.equal(allClipsAudible(['aaaaaaaa', 'bbbbbbbb'], rev, 'https://x.test'), true);
  assert.equal(allClipsAudible(['aaaaaaaa', 'cccccccc'], rev, 'https://x.test'), false);
  assert.equal(allClipsAudible([], rev, 'https://x.test'), false);
  assert.equal(allClipsAudible(['aaaaaaaa'], rev, ''), false);
});

test('a grade with no reviewed clip is silent; Grade 2 is silent while the gate holds only Grade 1 clips', () => {
  assert.equal(gradeHasAudibleClip('grade-2', new Set(), 'https://x.test'), false);
  assert.equal(gradeHasAudibleClip('grade-2', new Set(['a00000000']), 'https://x.test'), false);
  assert.equal(gradeHasAudibleClip('grade-1', new Set(), 'https://x.test'), false);
});
```

Append to `artifacts/mobile/services/__tests__/arabicViews.test.ts` (read the file first and reuse its existing `read` helper and imports; add these tests in its style):

```ts
test('RuleView draws a rule-pick through ChoiceFrame and gives the choices speakers only when every one is audible', () => {
  const src = read('components/arabic/RuleView.tsx');
  assert.match(src, /ChoiceFrame/);
  assert.match(src, /allClipsAudible\(/);
  assert.match(src, /activity\.sayChoices/);
  assert.doesNotMatch(src, /from '@\/constants\/colors'|palette/);
});

test('the lesson screen draws rule-pick and reads the combined activities', () => {
  const src = read('app/curriculum/arabic/[lessonId].tsx');
  assert.match(src, /activity!\.kind === 'rule-pick'/);
  assert.match(src, /RuleView/);
});

test('the Arabic hub has a grade switch that never overwrites a tap, never flashes, and follows the grade for its silent note', () => {
  const src = read('app/curriculum/arabic/index.tsx');
  assert.match(src, /SegmentedControl/);
  assert.match(src, /ARABIC_GRADE_OPTIONS/);
  assert.match(src, /userPicked\.current = true/);
  assert.match(src, /if \(!userPicked\.current\) setGrade\(g\)/);
  assert.match(src, /gradeReady/);
  assert.match(src, /gradeHasAudibleClip\(gradeId,/);
  assert.match(src, /saveArabicGrade\(accountId, next\)/);
  assert.match(src, /ARABIC_ALL_LESSONS/);
  assert.doesNotMatch(src, /ARABIC_AUDIO_REVIEWED\.size === 0/);
});
```

- [ ] **Step 2: Run to see them fail**

Run: `cd /home/user/Iqraa/artifacts/mobile && node --experimental-strip-types --test services/__tests__/arabicGrade.test.ts services/__tests__/arabicViews.test.ts`
Expected: FAIL (files do not exist yet / patterns absent).

- [ ] **Step 3: Pure helpers**

Create `artifacts/mobile/services/arabic/grade.ts`:

```ts
/**
 * Which grade the Arabic corner's hub shows. Remembered per account on this device, in a key of its own (the progress
 * store is keyed by activity id and is never touched). Pure: loadable by `node --test`.
 */
export type ArabicGradeChoice = 1 | 2;
/** Append new grades; never reorder (the position is what the segmented control moves). */
export const ARABIC_GRADE_OPTIONS: readonly ArabicGradeChoice[] = [1, 2];

export const arabicGradeKey = (accountId: string): string => `@iqra_arabic_grade_v1:${accountId}`;
export const parseGrade = (raw: string | null): ArabicGradeChoice => (raw === '2' ? 2 : 1);
export const gradeIdOf = (g: ArabicGradeChoice): 'grade-1' | 'grade-2' => (g === 2 ? 'grade-2' : 'grade-1');
```

Create `artifacts/mobile/services/arabic/gradeAudio.ts`:

```ts
/**
 * Whether a grade has any sound a child can hear today. The hub's "sounds come later" note follows the SELECTED grade.
 * Pure: loadable by `node --test`.
 */
import { ARABIC_ALL_LESSONS, clipsForLesson } from '@workspace/curriculum/arabic';
import { arabicClipAudible } from './audioGate.ts';

export const gradeHasAudibleClip = (gradeId: string, reviewed: ReadonlySet<string>, baseUrl: string): boolean =>
  ARABIC_ALL_LESSONS.some(l => l.gradeId === gradeId && clipsForLesson(l.lessonId).some(s => arabicClipAudible(s, reviewed, baseUrl)));
```

Append to `artifacts/mobile/services/arabic/audioGate.ts` (after the existing functions; do **not** touch `ARABIC_AUDIO_REVIEWED`):

```ts

/** True only when every slug is audible (and there is at least one): a row of speakers must not be partial, or the missing one points at the answer. */
export const allClipsAudible = (slugs: readonly string[], reviewed: ReadonlySet<string>, baseUrl: string): boolean =>
  slugs.length > 0 && slugs.every(s => arabicClipAudible(s, reviewed, baseUrl));
```

Create `artifacts/mobile/services/arabicGradeStorage.ts`:

```ts
import AsyncStorage from '@react-native-async-storage/async-storage';
import { arabicGradeKey, parseGrade, type ArabicGradeChoice } from './arabic/grade.ts';

/** The grade the hub last showed; Grade 1 when nothing (or nothing readable) is stored. */
export async function loadArabicGrade(accountId: string): Promise<ArabicGradeChoice> {
  try {
    return parseGrade(await AsyncStorage.getItem(arabicGradeKey(accountId)));
  } catch {
    return 1;
  }
}

export async function saveArabicGrade(accountId: string, grade: ArabicGradeChoice): Promise<void> {
  try {
    await AsyncStorage.setItem(arabicGradeKey(accountId), String(grade));
  } catch {
    // A grade that cannot be remembered just opens on Grade 1 next time.
  }
}
```

(Check how `islamicProgressStorage.ts` imports AsyncStorage and copy that exact import line if it differs.)

- [ ] **Step 4: The view**

Create `artifacts/mobile/components/arabic/RuleView.tsx`:

```tsx
import React from 'react';
import { Text } from 'react-native';
import { audioSlug, type RulePick } from '@workspace/curriculum/arabic';
import { useColors } from '@/hooks/useColors';
import { TYPE } from '@/constants/theme';
import type { Stars } from '@/services/music/taps';
import { ARABIC_AUDIO_BASE_URL, ARABIC_AUDIO_REVIEWED, allClipsAudible } from '@/services/arabic/audioGate';
import { ChoiceFrame } from './ChoiceFrame';

/**
 * One rule question: the lesson's one-line reminder above, the question, two or three big choices. A speaker on the
 * prompt's word only where that clip is approved; a speaker on each choice only when EVERY choice has an approved clip,
 * so a missing clip can never mark the answer.
 */
export function RuleView({ activity, onDone }: { activity: RulePick; onDone: (stars: Stars) => void }) {
  const colors = useColors();
  const choiceSlugs = activity.sayChoices ? activity.choices.map(audioSlug) : undefined;
  const showChoiceSpeakers = choiceSlugs !== undefined && allClipsAudible(choiceSlugs, ARABIC_AUDIO_REVIEWED, ARABIC_AUDIO_BASE_URL);
  return (
    <ChoiceFrame
      prompt={activity.prompt}
      stage={
        <Text style={{ color: colors.mutedForeground, fontSize: TYPE.caption, textAlign: 'center', writingDirection: 'rtl' }}>
          {activity.reminder}
        </Text>
      }
      choices={activity.choices}
      glyphs
      answer={activity.answer}
      onDone={onDone}
      promptSlug={activity.say ? audioSlug(activity.say) : undefined}
      choiceSlugs={showChoiceSpeakers ? choiceSlugs : undefined}
    />
  );
}
```

Note: `ChoiceFrame` falls back to its own speaker only when `renderListen` is missing AND a slug is given; with `choiceSlugs` undefined no choice gets a speaker. Do not pass partial slugs.

- [ ] **Step 5: The lesson screen**

In `artifacts/mobile/app/curriculum/arabic/[lessonId].tsx`: add `import { RuleView } from '@/components/arabic/RuleView';` after the `ShaddaView` import, and add this line after the `shadda-pick` line inside the `<View key={activity!.id}>`:

```tsx
              {activity!.kind === 'rule-pick' ? <RuleView key={activity!.id} activity={activity!} onDone={onDone} /> : null}
```

`activitiesForLesson` already returns both grades (Task 1); no other change in this file.

- [ ] **Step 6: The hub**

Rewrite `artifacts/mobile/app/curriculum/arabic/index.tsx`'s imports, types and screen as below (keep `LessonRow` and `styles` as they are, except the `Lesson` type line).

Imports and types (replace the existing import of `ARABIC_LESSONS`, the `Lesson` type and `UNITS`):

```tsx
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
```
```tsx
import { ARABIC_ALL_LESSONS } from '@workspace/curriculum/arabic';
import { useAuth } from '@/context/AuthContext';
import { ARABIC_GRADE_OPTIONS, gradeIdOf, type ArabicGradeChoice } from '@/services/arabic/grade';
import { gradeHasAudibleClip } from '@/services/arabic/gradeAudio';
import { loadArabicGrade, saveArabicGrade } from '@/services/arabicGradeStorage';
import { SegmentedControl } from '@/components/generator/SegmentedControl';
import { ARABIC_AUDIO_BASE_URL, ARABIC_AUDIO_REVIEWED } from '@/services/arabic/audioGate';
```
```tsx
type Lesson = (typeof ARABIC_ALL_LESSONS)[number];

const unitsOf = (gradeId: string): number[] =>
  [...new Set(ARABIC_ALL_LESSONS.filter(l => l.gradeId === gradeId).map(l => l.unit))].sort((a, b) => a - b);
```

(Use the exact import paths the Islamic hub `app/curriculum/islamic/index.tsx` uses for `useAuth` and `SegmentedControl`; copy them from there. Remove the now-duplicate `ARABIC_AUDIO_REVIEWED` import line.)

Screen body (replace `ArabicCornerScreen`):

```tsx
export default function ArabicCornerScreen() {
  const colors = useColors();
  const { t, isRTL } = useLanguage();
  const { progress, ready, reload } = useArabicProgress();
  // Coming back from a lesson re-reads the store, or the hub would keep showing the stars it had on first mount.
  useFocusEffect(useCallback(() => { void reload(); }, [reload]));
  const { user } = useAuth();
  const accountId = user?.id ?? 'device';
  const [grade, setGrade] = useState<ArabicGradeChoice>(1);
  // The stored grade is read asynchronously. Until it lands the grade list is not drawn (no Grade 1 flash for a
  // returning Grade 2 child), and a tap made before it lands is never overwritten by it.
  const [gradeReady, setGradeReady] = useState(false);
  const userPicked = useRef(false);
  useEffect(() => {
    let alive = true;
    userPicked.current = false;
    setGradeReady(false);
    void loadArabicGrade(accountId).then(g => {
      if (!alive) return;
      if (!userPicked.current) setGrade(g);
      setGradeReady(true);
    });
    return () => { alive = false; };
  }, [accountId]);
  const gradeId = gradeIdOf(grade);
  const units = useMemo(() => unitsOf(gradeId), [gradeId]);
  const gradeSilent = !gradeHasAudibleClip(gradeId, ARABIC_AUDIO_REVIEWED, ARABIC_AUDIO_BASE_URL);

  return (
    <CornerFrame title={t('arabicTitle')} subtitle={t('arabicIntro')}>
      {gradeReady && gradeSilent && (
        <Text style={{ color: colors.mutedForeground, fontSize: TYPE.caption, paddingHorizontal: 16, paddingTop: 12, textAlign: isRTL ? 'right' : 'left' }}>
          {t('arabicSilentNote')}
        </Text>
      )}
      {gradeReady && <View style={{ paddingHorizontal: 16, paddingTop: 12 }}>
        <SegmentedControl
          label={t('arabicGradeLabel')}
          options={[t('arabicGrade1'), t('arabicGrade2')]}
          index={ARABIC_GRADE_OPTIONS.indexOf(grade)}
          onChange={i => {
            const next = ARABIC_GRADE_OPTIONS[i] ?? 1;
            userPicked.current = true;
            setGrade(next);
            void saveArabicGrade(accountId, next);
          }}
          accent={colors.primary}
        />
      </View>}
      {gradeReady && units.map(unit => (
        <View key={unit}>
          <Text
            accessibilityRole="header"
            style={{ color: colors.mutedForeground, fontFamily: 'ReadexPro_500Medium', fontSize: TYPE.caption, paddingHorizontal: 16, paddingTop: 16, textAlign: isRTL ? 'right' : 'left' }}
          >
            {t('arabicUnitN', unit)}
          </Text>
          <CornerGrid>
            {ARABIC_ALL_LESSONS.filter(l => l.gradeId === gradeId && l.unit === unit).map(lesson => {
              const { earned, possible } = ready ? lessonStars(progress, lesson.activityIds) : { earned: 0, possible: lesson.activityIds.length * 3 };
              return <LessonRow key={lesson.lessonId} lesson={lesson} earned={earned} possible={possible} />;
            })}
          </CornerGrid>
        </View>
      ))}
    </CornerFrame>
  );
}
```

Copy the original `paddingTop`/`style` values of the unit header exactly from the current file if they differ from the above.

- [ ] **Step 7: Locale strings**

In `services/locales/ar.ts` add next to the other `arabic*` keys: `arabicGradeLabel: 'الصف'`, `arabicGrade1: 'الصف الأول'`, `arabicGrade2: 'الصف الثاني'`, and change `arabicIntro` to `'تدرّب على الحروف والكلمات وقواعد الكتابة من كتاب لغتي'`. In `services/locales/en.ts` add `arabicGradeLabel: 'Grade'`, `arabicGrade1: 'Grade 1'`, `arabicGrade2: 'Grade 2'` and change `arabicIntro` to a grade-neutral line in the same style as its current text (read it first; keep the meaning "practise letters, words and spelling rules from the لغتي book"). The verb «اقرأ» must not appear.

- [ ] **Step 8: Run tests and checks**

Run: `cd /home/user/Iqraa/artifacts/mobile && node --experimental-strip-types --test services/__tests__/arabicGrade.test.ts services/__tests__/arabicViews.test.ts services/__tests__/arabicAudioGate.test.ts services/__tests__/arabicCurriculum.test.ts services/__tests__/cornerTheme.test.ts` then the whole suite `pnpm test` (slow, prints nothing until the end), then `cd /home/user/Iqraa && pnpm run typecheck`.
Expected: all pass. If `arabicAudioGate.test.ts` fails on a Grade 2 lesson (for example "every lesson has clips"), the lessons it loops over must be the Grade 1 ones; scope it by `gradeId`, and add one assertion that every Grade 2 lesson except the punctuation lesson has at least one planned clip. Say so in the report.

- [ ] **Step 9: Look at it in a browser**

Build and open the web app (`cd artifacts/mobile && pnpm run dev:mobile:web`, or the documented `build:web` + static server, with `EXPO_PUBLIC_DEMO_MODE=true`), as a student or teacher, at phone (390) and desktop (1280) widths, Arabic, light and dark: the hub opens on Grade 1 with its 36 lessons; Grade 2 lists 10 lessons with real titles; a reload remembers Grade 2 with no Grade 1 flash; a Grade 2 lesson opens at «النشاط 1 من 6» with the reminder above the question; all six activities of one lesson from each of three different families are answerable (a wrong tap fades, the right one celebrates); the «الأصوات ستُضاف» note shows on Grade 2. Record what you saw (and anything you could not check) in the report.

- [ ] **Step 10: Commit**

```bash
git add artifacts/mobile/services/arabic/grade.ts artifacts/mobile/services/arabic/gradeAudio.ts artifacts/mobile/services/arabic/audioGate.ts artifacts/mobile/services/arabicGradeStorage.ts artifacts/mobile/components/arabic/RuleView.tsx 'artifacts/mobile/app/curriculum/arabic/[lessonId].tsx' artifacts/mobile/app/curriculum/arabic/index.tsx artifacts/mobile/services/locales/ar.ts artifacts/mobile/services/locales/en.ts artifacts/mobile/services/__tests__/arabicGrade.test.ts artifacts/mobile/services/__tests__/arabicViews.test.ts
git diff --cached --stat
git commit -m "Arabic corner Grade 2: rule view, grade switch on the hub" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VikuhbvfoawebLLmt7X48x"
```

(Add any existing test file you had to touch in Step 8 to the `git add`.)

---

### Task 3: «ما الجديد», the status log, the checks and the draft PR

**Files:**
- Modify: `artifacts/mobile/services/whatsNew.ts`, `artifacts/mobile/services/locales/ar.ts`, `en.ts`, `docs/status-log.md`
- Test: `artifacts/mobile/services/__tests__/whatsNew.test.ts` (already checks keys, date and route)

**Interfaces:**
- Consumes: the existing entry `arabic-corner-semester-2` in `whatsNew.ts` as the exact shape to copy.
- Produces: one entry `arabic-corner-grade-2`.

- [ ] **Step 1: The «ما الجديد» entry**

Read the `arabic-corner-semester-2` entry in `artifacts/mobile/services/whatsNew.ts` and add a new entry of the same shape at the position the file's own ordering rule requires (newest where the others are newest): `id: 'arabic-corner-grade-2'`, `route: '/curriculum/arabic'`, the same `roles` as the semester-2 entry, `titleKey: 'whatsNewArabic2Title'`, `bodyKey: 'whatsNewArabic2Body'`, and the date **of the day the PR will merge** (today's UTC date, `2027-01-02`, unless you are told the merge will be later; it may be re-dated in this same PR before merging, but never changed after it ships). Add the two keys to `ar.ts` and `en.ts`:
- ar title: `'لغتي للصف الثاني'`; body: `'صار في ركن لغتي دروس قواعد الكتابة للصف الثاني: اللام الشمسية والقمرية، وهذا وهذه، وهمزة الوصل والقطع، والتنوين، وغيرها. اختر الصف من أعلى الصفحة.'` (no mention of sound: the clips are not approved yet).
- en title: `'Arabic, Grade 2'`; body: `'The Arabic corner now has the Grade 2 spelling and grammar rules: sun and moon letters, this and that, joining and cutting hamza, tanween and more. Choose the grade at the top of the page.'`

Run `node --experimental-strip-types --test services/__tests__/whatsNew.test.ts` from `artifacts/mobile`. Expected: PASS.

- [ ] **Step 2: The status-log entry**

Insert at the **top** of `docs/status-log.md` (directly under the header block, above the newest section) a section titled `## The Arabic corner, slice 5: Grade 2 spelling and grammar rules (لغتي) — <date of the day you write it>` with: what was built (10 lessons, 60 `rule-pick` activities, the hub switch, the new view, the audio-plan growth and that it ships **silent**); what the tests check by machine (sun letter, gender by ة, hamza first letter, the one-letter spelling differences, the inserted alif, the tanween mark, the punctuation shape) and what only a teacher can check (the example words, sentences and the ten reminders are ours, not the book's; the book text is not in the repo); what was verified in the browser (from Task 2 Step 9, stated as it was) and what was **not** (a real phone, any audio, the book's own exercises); known limits (no pictures, listening / speaking / reading / «أَبْنِي لُغَتِي» lessons left out, six activities per lesson from six items so a lesson repeats no item, the punctuation lesson has no sound); and the next step (voicing about N clips: count them with the worklist command in Task 4).

- [ ] **Step 3: The full checks CI runs**

Run from `/home/user/Iqraa`: `pnpm run typecheck`; `cd lib/curriculum && pnpm test && pnpm run verify`; `cd artifacts/mobile && pnpm test`; `cd artifacts/api-server && pnpm build && pnpm test`; `cd artifacts/math-verifier && python -X utf8 test_equations.py`. Expected: all pass. Report the counts.

- [ ] **Step 4: Commit**

```bash
git add artifacts/mobile/services/whatsNew.ts artifacts/mobile/services/locales/ar.ts artifacts/mobile/services/locales/en.ts docs/status-log.md
git diff --cached --stat
git commit -m "Arabic corner Grade 2: what's new and status log" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VikuhbvfoawebLLmt7X48x"
```

---

### Task 4 (not part of the first PR): voice the clips

Done by the controller with the owner after Task 3 merges, as the Islamic Grade 2 slice did, never by an implementer subagent: the owner approves the credit spend; `cd lib/curriculum && pnpm run arabic-audio-worklist -- --out <file>` lists what is missing; one take per clip with the voice «Mahmoud - Arabic Teacher» (`eleven_v3`, `generations_count: 1`, slowed with `atempo=0.85`), no retry without the owner's word; `arabic-audio-process`, `arabic-audio-review`, the owner's ear review, `arabic-audio-apply`, then a small PR that adds only the approved slugs to `ARABIC_AUDIO_REVIEWED` and the clip files, and updates the «ما الجديد» entry's body only if it then promises sound.
