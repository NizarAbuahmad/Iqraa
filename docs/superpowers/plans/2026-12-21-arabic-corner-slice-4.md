# The Arabic corner, slice 4 (Grade 1 semester 2 letters and shadda) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add the eight semester 2 lessons that teach a new letter or sign (خ ذ غ ث هـ ظ ء and الشدّة), each with six activities, plus their spoken clips, with the audio reviewed by ear before it is switched on.

**Architecture:** The seven letters are new rows in the existing hand-written table `lib/curriculum/src/arabic/letters.ts`; the builder, validators and views already handle them. The shadda lesson adds one row kind (`shadda`), one activity kind (`shadda-pick`) and one view. Clips go through the slice 2 pipeline unchanged. Lesson ids for units 6+ come from `g1ArabicSem2LessonKbId`.

**Tech Stack:** TypeScript, `node --test` (explicit `.ts` import extensions), Expo / React Native (RTL), ElevenLabs via the session's MCP tools, ffmpeg.

**Spec:** `docs/superpowers/specs/2026-12-21-arabic-corner-slice-4-design.md`

## Global Constraints

- Lesson ids come from `g1ArabicSem2LessonKbId(key)` for keys `u6_*` and `u7_*`, never from a title. Rows are appended to `ARABIC_ROWS` (positions are persisted), never inserted.
- Files loaded by `node --test` use explicit `.ts` import extensions and import nothing from `react-native` / `expo-*`. Mobile tests live in `artifacts/mobile/services/__tests__/`, curriculum tests in `lib/curriculum/src/__tests__/`.
- No `sed -i` / `perl -pi` on source (Arabic text, `${...}`). Use the Edit tool or write files with node. A `git diff --stat` line reading `Bin N -> M bytes` for a text file means corruption.
- Arabic text in code is copied exactly as written in this plan (a clip slug is the hash of the exact vowelled string, so the order of a shadda and its vowel matters). Do not retype or normalise it.
- Corner code takes colours from `useColors()`, never `palette`; no hand-written hex in `components/arabic/`.
- A clip is audible only when its slug is in `ARABIC_AUDIO_REVIEWED` and `ARABIC_AUDIO_BASE_URL` is non-empty. Nothing marks a slug reviewed except a person's `reviewed.json`. The new lessons ship silent for any clip not yet reviewed.
- ar/en locale parity; the verb «اقرأ» is banned by `i18nTerminology` in locale strings; the Latin product name is «Iqrra». No model names in code, docs, commits or PR text.
- No schema, API, native module or `EXPO_PUBLIC_*` change; `app.json` `version` unchanged.
- `git add` named paths only; commit trailers are the ones the session reminder gives. Never push to `main`; PR is a draft.

## File Structure

- `lib/curriculum/src/arabic/types.ts` — add `ShaddaRow`, `ShaddaPick`, `SHADDA`; widen `Row` and `ArabicActivity`.
- `lib/curriculum/src/arabic/build.ts` — add `shaddaActivities`; route `buildActivities`.
- `lib/curriculum/src/arabic/letters.ts` — semester-aware lesson ids, seven letter rows, one shadda row.
- `lib/curriculum/src/arabic/audioPlan.ts` — `spoken()` case for `shadda-pick`.
- `artifacts/mobile/components/arabic/ShaddaView.tsx` — new view.
- `artifacts/mobile/app/curriculum/arabic/[lessonId].tsx` — render the new kind.
- `artifacts/mobile/services/locales/{ar,en}.ts` — `arabicAskShadda`, «ما الجديد» strings.
- `artifacts/mobile/services/whatsNew.ts` — entry.
- Tests: `lib/curriculum/src/__tests__/{arabic,arabicBuild,arabicAudioPlan}.test.ts`, `artifacts/mobile/services/__tests__/{arabicViews,arabicAudioGate}.test.ts`.
- `artifacts/mobile/public/arabic-audio/` + `_manifest.json`, `artifacts/mobile/services/arabic/audioGate.ts` — Tasks 4 and 6 only.
- `docs/status-log.md` — entry at the top.

---

### Task 1: The seven letter rows

**Files:**
- Modify: `lib/curriculum/src/arabic/letters.ts`
- Modify: `lib/curriculum/src/__tests__/arabic.test.ts`
- Modify: `lib/curriculum/src/__tests__/arabicAudioPlan.test.ts` (only if it pins a clip count)

**Interfaces:**
- Consumes: `g1ArabicSem2LessonKbId(key: string): string` from `../catalogs/g1ArabicSem2.ts`; `findG1ArabicSem2LessonByKbId` from the same file.
- Produces: `ARABIC_ROWS` with 35 rows (28 + 7); `ARABIC_ACTIVITIES` with 210; `ARABIC_LESSONS` with 35.

- [ ] **Step 1: Write the failing tests.** In `arabic.test.ts`:
  - Change the counts test to `ARABIC_ROWS.length === 35`, `ARABIC_ACTIVITIES.length === 210`, unique ids `210`, and `ARABIC_LESSONS.length === 35` (the second test too).
  - In the "every lessonId is a real lesson" test, look the id up in whichever catalog owns it: `findG1ArabicSem1LessonByKbId(r.lessonId) ?? findG1ArabicSem2LessonByKbId(r.lessonId)` (import the sem 2 finder). Book order across the two semesters already holds because keys sort by unit then lesson.
  - In the joining test, add `'ذ', 'ء'` to the non-joining glyph list and `'خ', 'غ', 'ث', 'ه', 'ظ'` to the joining list.
  - Add:
```ts
test('the seven semester 2 letters are rows u6_l3..u6_l9, in book order, with semester 2 lesson ids', () => {
  const keys = ['u6_l3', 'u6_l4', 'u6_l5', 'u6_l6', 'u6_l7', 'u6_l8', 'u6_l9'];
  const glyphs = ['خ', 'ذ', 'غ', 'ث', 'ه', 'ظ', 'ء'];
  const rows = ARABIC_ROWS.filter(r => keys.includes(r.key));
  assert.deepEqual(rows.map(r => r.key), keys);
  assert.deepEqual(rows.map(r => (r as LetterRow).glyph), glyphs);
  for (const r of rows) assert.ok(r.lessonId.startsWith('kbl-g1-arabic-s2-'), r.lessonId);
});
```
- [ ] **Step 2: Run, expect FAIL.** `cd lib/curriculum && node --experimental-strip-types --test src/__tests__/arabic.test.ts` — fails on the counts.
- [ ] **Step 3: Implement.** In `letters.ts`:
  - Add `import { g1ArabicSem2LessonKbId } from '../catalogs/g1ArabicSem2.ts';`.
  - Add, above `L`:
```ts
/** Units 1-5 are the semester 1 book, units 6-10 the semester 2 book. */
const lessonKbId = (key: string): string =>
  Number(/^u(\d+)_/.exec(key)![1]) >= 6 ? g1ArabicSem2LessonKbId(key) : g1ArabicSem1LessonKbId(key);
```
  - In `L` and `T` replace `g1ArabicSem1LessonKbId(key)` with `lessonKbId(key)`.
  - Append these rows to `ARABIC_ROWS`, after the last semester 1 row (copy exactly):
```ts
  L('u6_l3', 'خ', 'الخاء', { isolated: 'خ', initial: 'خـ', medial: 'ـخـ', final: 'ـخ' }, 'خُبْزٌ:initial نَخْلَةٌ:medial أَخٌ:final', true),
  L('u6_l4', 'ذ', 'الذال', { isolated: 'ذ', final: 'ـذ' }, 'ذَهَبٌ:initial حِذَاءٌ:medial أُسْتَاذٌ:final', true),
  L('u6_l5', 'غ', 'الغين', { isolated: 'غ', initial: 'غـ', medial: 'ـغـ', final: 'ـغ' }, 'غَابَةٌ:initial بَغْلٌ:medial فَرَاغٌ:final', true),
  L('u6_l6', 'ث', 'الثاء', { isolated: 'ث', initial: 'ثـ', medial: 'ـثـ', final: 'ـث' }, 'ثَوْبٌ:initial كَثِيرٌ:medial حَدِيثٌ:final', true),
  L('u6_l7', 'ه', 'الهاء', { isolated: 'ه', initial: 'هـ', medial: 'ـهـ', final: 'ـه' }, 'هِلَالٌ:initial نَهْرٌ:medial وَجْهٌ:final', true),
  L('u6_l8', 'ظ', 'الظاء', { isolated: 'ظ', initial: 'ظـ', medial: 'ـظـ', final: 'ـظ' }, 'ظَبْيٌ:initial عَظْمٌ:medial لَفْظٌ:final', true),
  L('u6_l9', 'ء', 'الهمزة', { isolated: 'ء', final: 'ء' }, 'سَمَاءٌ:final جُزْءٌ:final رَئِيسٌ:medial سُؤَالٌ:medial', false, ['ؤ', 'ئ']),
```
  `ء` has the alts `ؤ ئ` only: `bare()` folds `أ إ` to `ا`, so listing them would make every alif word "contain" the letter. Its position question works because its words fall in two positions.
- [ ] **Step 4: Run, expect PASS.** The same command, then the whole curriculum suite: `cd lib/curriculum && pnpm test`. If the build tests flag a near-duplicate, a distractor from an untaught letter or a word that fails the "contains its letter at the stated position" check, fix the row's words (keep them vowelled, three or more, and checked by the test), not the test.
- [ ] **Step 5: Update the audio-plan test only if it pins a number.** `arabicAudioPlan.test.ts` currently asserts relationships, not counts; if it pins 141, change it to the new plan length (print `ARABIC_AUDIO_PLAN.length` once and use that value).
- [ ] **Step 6: Commit.**
```bash
git add lib/curriculum/src/arabic/letters.ts lib/curriculum/src/__tests__/arabic.test.ts lib/curriculum/src/__tests__/arabicAudioPlan.test.ts
git commit -m "feat(arabic): the seven letters of unit 6 (semester 2)"
```

---

### Task 2: The shadda row and activity (curriculum library)

**Files:**
- Modify: `lib/curriculum/src/arabic/types.ts`, `build.ts`, `letters.ts`, `audioPlan.ts`
- Modify: `lib/curriculum/src/__tests__/arabic.test.ts`, `arabicBuild.test.ts`, `arabicAudioPlan.test.ts`

**Interfaces:**
- Consumes: Task 1's `lessonKbId`, `orderFor`, `shuffled` (private in `build.ts`).
- Produces: `ShaddaRow = { kind: 'shadda'; key: string; lessonId: string; words: string[] }`; `ShaddaPick = Base & { kind: 'shadda-pick'; choices: string[]; answer: number }`; `export const SHADDA = 'ّ'` (U+0651); `Row` and `ArabicActivity` widened; `ARABIC_ROWS.length === 36`, `ARABIC_ACTIVITIES.length === 216`, `ARABIC_LESSONS.length === 36`.

- [ ] **Step 1: Write the failing tests.**
  - `arabicBuild.test.ts`:
```ts
import { SHADDA, type ShaddaRow } from '../arabic/index.ts';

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
```
  - `arabic.test.ts`: counts become `36 / 216 / 216 / 36`; add
```ts
test('the shadda lesson is u7_l3 of the semester 2 book and its six words each carry a shadda', () => {
  const row = ARABIC_ROWS.find(r => r.kind === 'shadda')!;
  assert.equal(row.key, 'u7_l3');
  assert.ok(row.lessonId.startsWith('kbl-g1-arabic-s2-'));
  assert.ok(findG1ArabicSem2LessonByKbId(row.lessonId));
  assert.equal((row as ShaddaRow).words.length, 6);
  for (const w of (row as ShaddaRow).words) assert.ok(w.includes(SHADDA) && /[ً-ٟ]/.test(w), w);
});
```
    (import `SHADDA`, `ShaddaRow`). The test file's `letters` filter and per-letter tests are unchanged.
  - `arabicAudioPlan.test.ts`: the "no clip planned that nothing speaks" test already walks `ARABIC_ROWS`; add an assertion that every `shadda-pick` choice has a clip in the plan.
- [ ] **Step 2: Run, expect FAIL** (missing exports / kinds).
- [ ] **Step 3: Implement.**
  - `types.ts`: add
```ts
export type ShaddaRow = { kind: 'shadda'; key: string; lessonId: string; words: string[] };
export type Row = LetterRow | TanweenRow | ShaddaRow;
export type ShaddaPick = Base & { kind: 'shadda-pick'; choices: string[]; answer: number };
export type ArabicActivity = LetterFind | PositionAsk | SyllableAsk | WordPick | ShaddaPick;
export const SHADDA = 'ّ';
```
    (replace the existing `Row` and `ArabicActivity` lines; keep the order so `Base` is defined first.)
  - `build.ts`: import `SHADDA` and `ShaddaRow`; add
```ts
function shaddaActivities(row: ShaddaRow, rows: readonly Row[]): ArabicActivity[] {
  const at = rows.findIndex(r => r.key === row.key);
  const taught = at < 0 ? rows : rows.slice(0, at);
  const pool = Array.from(new Set(
    taught.flatMap(r => (r.kind === 'letter' ? r.words.map(w => w.text) : [])),
  )).filter(w => !w.includes(SHADDA));
  return row.words.slice(0, 6).map((word, k) => {
    const id = `g1-${row.key}-shadda-pick-${k + 1}`;
    const picks = orderFor(id, pool.length).slice(0, 2).map(i => pool[i]!);
    const s = shuffled(id, [word, ...picks], 0);
    return { id, lessonId: row.lessonId, kind: 'shadda-pick' as const, choices: s.choices, answer: s.answer };
  });
}
```
    and make `buildActivities` return `shaddaActivities(row, rows)` for `row.kind === 'shadda'`, the tanween builder for `'tanween'`, else the letter builder. `letterActivities`'s `taught`/`others` filters already narrow on `kind === 'letter'`.
  - `letters.ts`: add `S(key, words)` returning a `ShaddaRow` with `lessonId: lessonKbId(key)`, and append (copy exactly) `S('u7_l3', ['جَدَّةٌ', 'قِطَّةٌ', 'سُلَّمٌ', 'مُعَلِّمٌ', 'حَمَّامٌ', 'كُرَّاسَةٌ'])` as the last row of `ARABIC_ROWS`. Every other place that filters rows by `kind` keeps working; fix whatever the typechecker flags.
  - `audioPlan.ts`: in `spoken()` add `case 'shadda-pick': return a.choices.map(text => ({ text, kind: 'word' as const }));`.
- [ ] **Step 4: Run, expect PASS.** `cd lib/curriculum && pnpm test && pnpm run verify`; then from the repo root `pnpm run typecheck`. Expect only the three pre-existing errors (`app/ai-tools/teaching-methods.tsx`, `app/teaching-strategies/[id].tsx`, `app/teaching-strategies/index.tsx`) plus errors in the mobile files Task 3 fixes; if the mobile lesson screen or a view fails typecheck on the widened union, that is Task 3's work, so leave it.
- [ ] **Step 5: Commit** the changed files by name: `git commit -m "feat(arabic): the shadda lesson and its activity kind"`.

---

### Task 3: The shadda view and the lesson screen

**Files:**
- Create: `artifacts/mobile/components/arabic/ShaddaView.tsx`
- Modify: `artifacts/mobile/app/curriculum/arabic/[lessonId].tsx`
- Modify: `artifacts/mobile/services/locales/ar.ts`, `en.ts`
- Modify: `artifacts/mobile/services/__tests__/arabicViews.test.ts`

**Interfaces:**
- Consumes: `ShaddaPick` and `audioSlug` from `@workspace/curriculum/arabic`; `ChoiceFrame` (props `prompt`, `choices`, `glyphs`, `answer`, `onDone`, optional `choiceSlugs`).
- Produces: `ShaddaView({ activity, onDone })`; locale key `arabicAskShadda`.

- [ ] **Step 1: Write the failing test.** In `arabicViews.test.ts`: add `'ShaddaView'` to `views`; add `'shadda-pick'` to the kinds in "the lesson screen routes all four kinds" (rename it "…all five kinds"); add
```ts
test('ShaddaView asks the shadda question', () => {
  const src = read('components', 'arabic', 'ShaddaView.tsx');
  assert.match(src, /arabicAskShadda/);
  assert.match(src, /choiceSlugs=/);
});
```
  The "keys every view by the activity id" test then also requires `<ShaddaView … key={activity!.id}`.
- [ ] **Step 2: Run, expect FAIL.** `cd artifacts/mobile && node --experimental-strip-types --test services/__tests__/arabicViews.test.ts`.
- [ ] **Step 3: Implement.**
  - `ShaddaView.tsx` (modelled on `WordPickView.tsx`):
```tsx
import React from 'react';
import type { ShaddaPick } from '@workspace/curriculum/arabic';
import { audioSlug } from '@workspace/curriculum/arabic';
import { useLanguage } from '@/context/LanguageContext';
import type { Stars } from '@/services/music/taps';
import { ChoiceFrame } from './ChoiceFrame';

/** Pick the word that has a shadda. */
export function ShaddaView({ activity, onDone }: { activity: ShaddaPick; onDone: (stars: Stars) => void }) {
  const { t } = useLanguage();
  return (
    <ChoiceFrame
      prompt={t('arabicAskShadda')}
      choices={activity.choices}
      glyphs
      answer={activity.answer}
      onDone={onDone}
      choiceSlugs={activity.choices.map(audioSlug)}
    />
  );
}
```
  - `[lessonId].tsx`: import `ShaddaView` beside the others and add, after the word-pick line, `{activity!.kind === 'shadda-pick' ? <ShaddaView key={activity!.id} activity={activity!} onDone={onDone} /> : null}`.
  - Locales: `ar.ts` `arabicAskShadda: 'اختر الكلمة التي فيها شدّة',`; `en.ts` `arabicAskShadda: 'Pick the word that has a shadda',` — next to the other `arabicAsk*` keys.
- [ ] **Step 4: Run.** The view test, then `pnpm test` in `artifacts/mobile` (minutes, prints nothing until it ends), then the root `pnpm run typecheck` (three pre-existing errors only).
- [ ] **Step 5: Check the screen in a browser.** `pnpm run dev:mobile:web`, open `/curriculum/arabic`, check unit 6 and unit 7 appear with their lesson titles, open «الشَّدَّةُ» and خ, answer one question each, in phone width and with RTL. Report what you saw; a screenshot is not required.
- [ ] **Step 6: Commit** by name: `git commit -m "feat(arabic): the shadda view and lesson routing"`.

---

### Task 4: Voice, process and slow the new clips (controller-run)

Not dispatched to a subagent: it uses the session's ElevenLabs tools and spends credits.

- [ ] **Step 1: List the new clips.** `cd lib/curriculum && pnpm run arabic-audio-worklist -- --out <scratchpad>/worklist.json`; the new clips are the worklist entries whose slug has no file in `artifacts/mobile/public/arabic-audio/`. Write the count and the list in the ledger. Expect about 60–80, in `voicingOrder` (letters, then syllables, then words).
- [ ] **Step 2: Voice them.** On one flow, with voice `AaPQgKx5hTECmrEMhiZn`, model `eleven_v3`, `generations_count: 1`, prompt = the clip's exact `text`. Never repeat a call to retry (it charges again). Estimate the cost first and tell the user if it needs confirmation.
- [ ] **Step 3: Download** each as `<slug>.mp3` into a fresh scratchpad folder (`curl -s -m 30`; links expire, so download as each batch completes).
- [ ] **Step 4: Slow and process.** Slow each raw file 15% (`ffmpeg -y -i in.mp3 -filter:a atempo=0.85 out.mp3`) into a second folder, then run `pnpm run arabic-audio-process <that folder>`. This is the slice 2 result by a different order (slice 2 slowed the processed clips and then re-hashed them): slowing first means the written file is the processed file and its manifest hash is already right. Re-voice a rejected clip once only if its text is genuinely ambiguous (never repeat a take of the same text); list any clip that still fails as a known limit, as مَعْطَفٌ was.
- [ ] **Step 5: Check.** Every new slug has an mp3, a manifest entry with a sha256, and a plan entry; no existing reviewed clip changed (`git diff --stat` shows only added files plus `_manifest.json`).
- [ ] **Step 6: Build the review page** `pnpm run arabic-audio-review` and publish it as a private artifact for the user (an artifact viewer cannot download, so the user tells me which words are flagged, or "all good"). Do not touch `audioGate.ts` yet.
- [ ] **Step 7: Commit** the clips and manifest by name (`git add artifacts/mobile/public/arabic-audio/<each new file> artifacts/mobile/public/arabic-audio/_manifest.json`); never `-A`.

---

### Task 5: «ما الجديد», status-log, verification, draft PR

**Files:**
- Modify: `artifacts/mobile/services/whatsNew.ts`, `locales/ar.ts`, `locales/en.ts`, `docs/status-log.md`

- [ ] **Step 1: «ما الجديد».** Add keys `whatsNewArabicSem2Title` / `whatsNewArabicSem2Body` to both locales, e.g. ar `'لغتي: حروف الفصل الثاني والشدّة'` / `'٨ دروس جديدة: الخاء والذال والغين والثاء والهاء والظاء والهمزة، ودرس الشدّة، من كتاب لغتي للصف الأول، الفصل الثاني.'`; en `'Arabic: semester 2 letters and the shadda'` / `'8 new lessons: the letters khaa, dhaal, ghayn, thaa, haa, zhaa and hamza, and the shadda, from the Grade 1 Arabic book, semester 2.'` (no «اقرأ»). Add an entry at the right place (dates non-increasing downward) with id `arabic-corner-semester-2`, `date` the day it merges (re-date if it lands later), `roles: ['teacher', 'student']`, `route: '/curriculum/arabic'`. Run `whatsNew`, `i18n` and `i18nTerminology` tests.
- [ ] **Step 2: Status-log entry** at the very top of `docs/status-log.md`, titled «The Arabic corner, slice 4: semester 2 letters and shadda — 2026-12-21»; What / Verified / Not verified / Known limits, with the real test counts and the real clip count and failures. Carry forward: not tested on a real phone; example words not checked against the printed book (a teacher's job); the new lessons are silent until the review is applied.
- [ ] **Step 3: Run what CI runs:** `pnpm run typecheck` (three pre-existing errors only); `cd lib/curriculum && pnpm test && pnpm run verify`; `cd artifacts/mobile && pnpm test`; api-server `pnpm build && pnpm test` is unaffected and can be skipped, saying so in the PR.
- [ ] **Step 4: Push and open a draft PR** (`gh api` REST only): `git push -u origin claude/arabic-slice-4-letters-shadda`, then `POST repos/nizarabuahmad/iqraa/pulls` with the body headings What / Verified / Not verified and the closing lines the session reminder gives; then `subscribe_pr_activity`. Mark ready and merge only on the user's go-ahead.

---

### Task 6: Apply the review and switch the sound on (after the user's ear review)

- [ ] **Step 1:** Wait for the user's flagged words or «all good». For flagged clips: re-voice once each only if the text is ambiguous, otherwise leave them silent and list them as known limits. Never treat a notification as approval.
- [ ] **Step 2:** Write `reviewed.json` from the user's answer (approve all but the flagged), run `pnpm run arabic-audio-apply <reviewed.json> --dry-run`, then for real. It refuses on a hash mismatch; never edit the gate by hand.
- [ ] **Step 3:** Update `arabicAudioGate.test.ts`'s lesson prefetch expectation (only مَعْطَفٌ and any flagged clip are unreviewed), re-run the mobile suite, push, and update the status-log entry's counts. Merging, and the production OTA (`gh api -X POST repos/nizarabuahmad/iqraa/actions/workflows/mobile-update.yml/dispatches -f ref=main -f 'inputs[branch]=production'`), each wait for the user's explicit go-ahead.

---

## Self-review

- **Spec coverage:** seven letter rows (Task 1) ✓; ذ two forms and ء alts (Task 1) ✓; shadda row, activity, view, audio plan, i18n (Tasks 2–3) ✓; audio pipeline and ear review (Tasks 4, 6) ✓; hub needs no change and the catalog already holds units 6 and 7 in `knowledgeBase.ts` (checked) ✓; «ما الجديد», status-log, no version bump (Task 5) ✓; testing list ✓. The spec's line that lesson ids might need registering in `knowledgeBase.ts` is resolved: `curriculumG1ArabicSem2` is already imported there.
- **Placeholders:** none; the clip count in Task 4 is read from the worklist at run time on purpose.
- **Types:** `ShaddaRow`, `ShaddaPick`, `SHADDA`, `lessonKbId`, `shaddaActivities` and `arabicAskShadda` are named the same in every task.
