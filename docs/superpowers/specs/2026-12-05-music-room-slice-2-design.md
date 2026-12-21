# Music room, slice 2 — Grade 1 sound contrast

Status: draft for review. Builds on `2026-12-04-music-room-design.md` (slice 1, merged to the draft PR #1590).
Scope decided with the owner: **Grade 1 only**, picture-first prompts, no spoken audio.

## Goal

A six-year-old who cannot yet read practises alone the six listening contrasts of Grade 1 unit 2
(`u2_l4`–`u2_l9`): hear two sounds, tap the one that matches the ask.

## Global constraints (from slice 1, unchanged)

- Sound is synthesized in code (`services/music/synth.ts`); no recorded or text-to-speech audio.
- Progress is on the device only: no schema, API or native change, so no `app.json` `version` bump.
- Corner code takes colours from `useColors()`, never `palette`. Product Latin name is "Iqrra".
- ar/en strings in `services/i18n.ts` stay in parity; a user-visible change adds a «ما الجديد» entry.
- Mobile tests live in `services/__tests__`; `designScale` ceilings and `ariaState` apply to the new files.
- Append to lists, never insert (activity ids are persisted).

## Lessons and the book's own terms

Source: `lib/curriculum/src/data/iqra_curriculum_g1_creative_arts.json`, unit `u2`. The ask uses the book's words,
vowelled. The plan must confirm the knowledge-base lesson ids (`kbl-g1-arts-s1-nccd-u2_l<n>` by analogy with
slice 1's `G4(n)`), and that the lesson-id check in `music.test.ts` accepts them.

| Lesson | Contrast | Poles asked |
| --- | --- | --- |
| `u2_l4` الصَّوْتُ الْقَوِيُّ وَالصَّوْتُ الضَّعيفُ | gain | قَوِيّ / ضَعيف |
| `u2_l5` السُّرْعَةُ وَالْبُطْءُ | tempo | أَسْرَع / أَبْطَأ |
| `u2_l6` الطَّويلُ وَالْقَصيرُ | note length | أَطْوَل / أَقْصَر |
| `u2_l7` الْمُنْتَظِمُ وَغَيْرُ الْمُنْتَظِمِ | evenness of spacing | مُنْتَظِم / غَيْرُ مُنْتَظِم |
| `u2_l8` الرَّفيعُ وَالْغَليظُ | pitch | أَرْفَع / أَغْلَظ (not "high/low") |
| `u2_l9` الصُّعودُ وَالْهُبوطُ | direction | يَصْعَد / يَهْبِط |

The exact Arabic ask strings are reviewed with the Arabic copy reviewer before the plan is final.

## Content (`lib/curriculum/src/music`)

New activity kind appended to `MusicActivity`:

```ts
type SoundContrastActivity = Base & {
  kind: 'sound-contrast';
  contrast: 'loudness' | 'tempo' | 'length' | 'regularity' | 'pitch' | 'direction';
  /** The pole the child is asked for. */
  ask: 'a' | 'b';          // which pole of the contrast: first-named or second-named
  answer: 0 | 1;           // which card plays that pole
};
```

The two sounds are not stored. `contrastPhrases(contrast)` returns the two phrases (pole a, pole b), differing in
exactly one property:

| Contrast | Pole a / pole b | Fixed across both |
| --- | --- | --- |
| loudness | gain 1.0 / 0.25 | four notes, 262 Hz, 500 ms apart |
| tempo | 120 / 60 quarter/min | four notes, 262 Hz, same gain |
| length | note 1200 ms / 250 ms | pitch, gain, onset spacing |
| regularity | equal gaps / fixed uneven gaps (deterministic) | five notes, pitch, gain |
| pitch | 784 Hz / 262 Hz | length, gain, spacing |
| direction | 262→330→392→523 / reverse | same four notes, spacing, gain |

Margins are chosen to be unmistakable on a phone speaker (loudness ≥12 dB, tempo ×2, length ×4, pitch ×3).

Four activities per lesson, 24 in total, ids `g1-l<n>-contrast-<k>`. Each lesson asks both poles twice and does not
put the answer in the same position more than twice in a row.

Tests (`lib/curriculum` and mobile `services/__tests__`): exactly one property differs between the two phrases and by
at least its margin; every activity's `answer` matches its `ask`; ids unique and lesson ids exist; position balance.

## Screen (`components/music/SoundContrastView.tsx`)

- Two large **neutral** cards (one dot and two dots, in the corner's colours), each with a speaker button under it.
  A card must show nothing that depends on which pole it plays, or the child could answer without listening.
  Tapping a speaker plays only that sound (`playEvents`, which already stops the previous clip); tapping the card
  answers, and only once both speakers have been played (a muted device counts as played: the clip's start was reported).
- The ask carries the pictogram of the pole asked (the big speaker for «أقوى»), plus the one vowelled word. After the
  answer, each card reveals its own pole's pictogram, which is where the picture teaches the contrast.
- **Worked example first.** When a lesson opens, the first activity is preceded by an example: the same two cards,
  asked for the opposite pole, played in turn with the correct card highlighted and no words. «ابدأ» then starts the
  real activity.
- A wrong answer replays both sounds in order with the cards highlighted in turn; there is no failure state.
  With two cards a wrong pick disables that card, so the second pick is always right: a finished activity earns 3
  (first try) or 2 (second), and «2» means "finished". One star is unreachable in this view (the shared
  `starsForAttempts` keeps its 1 for the other views). Best-only, as slice 1.
- Pictograms are `react-native-svg` shapes in `components/music/ContrastPictogram.tsx`, one per pole (for example
  three arcs vs one for loud/soft; a thin vs a thick bar for رفيع/غليظ, the book's own words), coloured from
  `useColors()`. They are drawn by us; they are not the book's art.
- `useReduceMotion()` stops the highlight pulse. Cards carry `accessibilityLabel` and `aria-disabled` per `ariaState`, not `aria-pressed` (wrong for a one-shot answer button; a deliberate deviation).
- Runner (`app/curriculum/arts/[lessonId].tsx`) gains one branch for the new kind and stays the only caller of
  `record`. Hub: Grade 1 appears as a group of six lessons; the plan checks how the hub groups by grade today.

## Accessibility and limits

These activities are listening-first and say so on the intro screen. There is no print-only path for deaf students
(slice 4's reviewed material and teacher input are the place for that); a child who cannot hear the sounds can still
see the pictograms and the highlighted worked example, but cannot answer.

## Not in this slice

`meter-feel`, Grades 2–3 (Fox and Waltz, nay and oud), spoken prompts, instrument timbres, the unit's other lessons
(`u2_l1`–`u2_l3`, `u2_l10`).

## What this will not verify (stated in the PR)

- That a six-year-old understands the ask, and the pictograms against the book's pages.
- Phone-speaker audibility of the low pitch (262 Hz) and of the soft pole (gain 0.25).
- The Arabic wording beyond the reviewer's pass.
- Native playback, as in slice 1.

## Delivery

One plan, about six tasks: contrast generator and tests; the 24 activities and id/lesson tests; pictograms; the view;
runner and hub wiring with i18n and «ما الجديد»; status-log and PR. Subagent-driven, as slice 1.
