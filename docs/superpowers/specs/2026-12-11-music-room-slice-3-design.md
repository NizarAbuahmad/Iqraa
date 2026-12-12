# The music room, slice 3: staff, delayed stress, two-line reading (Grades 4–5)

Status: design, approved in chat 2026-12-11. Builds on slice 1
(`2026-12-04-music-room-design.md`) and slice 2 (`2026-12-05-music-room-slice-2-design.md`), both merged
(#1590). Read slice 1 first: the engine, the corner, the progress store and the content validator are reused
unchanged.

## What this slice adds

The three Grade 4–5 lessons slice 1 left out, 18 hand-written activities, six per lesson:

| Lesson | Id suffix | Kind | What the child does |
| --- | --- | --- | --- |
| Grade 4 — «المُدَرَّجُ الموسيقيُّ ومِفتاحُ (صول)» | `kbl-g4-arts-s1-nccd-u2_l5` | `staff-read` | Names, places and recognises notes on the treble staff |
| Grade 5 — «النَّبْرُ المُتَأَخِّرُ» | `kbl-g5-arts-s1-nccd-u2_l3` | `stress-id` | Hears or reads where the accent falls in a bar and tells strong-beat stress from delayed stress |
| Grade 5 — «قِراءةٌ إيقاعيَّةٌ مِنْ خَطَّيْنِ» | `kbl-g5-arts-s1-nccd-u2_l6` | `two-line-read` | Reads one rhythm line, hears it with a second, and picks the written second line |

No schema, API, migration, native module or `EXPO_PUBLIC_*` key. Progress stays on the device in the existing
store. A web deploy plus an OTA update, no `app.json` `version` bump.

## Out of scope

- Grade 5 u2_l5 «الصَّعيدي، سَنْكين سَماعي»: Arabic rhythm cycles, gated to slice 4 until a music teacher
  reviews the patterns (they are never written from memory).
- Drawing the clef or notes by hand (the objectives ask for it; the room can only score recognition, and says so).
- Ledger lines, sharps and flats, bass clef, key signatures.
- Grades 2–3 (`meter-feel`) and Grades 7–10 (dotted values, triplets, dynamics, intervals).
- Singing, microphone scoring, a free-play keyboard.

## Shared rules (inherited, restated because they bind every new activity)

- Every key is written by hand and checked by code. No model-generated content.
- A child must not be able to answer without the information the lesson teaches. Anything that gives the answer
  away (a distractor that differs by a visible tell, a card that plays longer for one answer) is a defect.
- `onDone` fires once; only the runner records progress; stars are 3 on the first try, 2 on the second, 1 after
  that (`starsForAttempts`); a wrong answer disables that choice and keeps the others.
- Corner code takes colours from `useColors()`, never `palette`. Font sizes come from `TYPE`. Icon and tap-target
  sizes follow the existing guards (`designScale`, `iconSystem`, `ariaState`, `typeFloor`).
- Music notation is never mirrored: it reads left to right in an RTL screen. Arabic prompts and note names stay
  RTL text beside it.
- Activity ids are new, never reused; append to the lists, never insert (positions are persisted).

## 1. `staff-read` (Grade 4 u2_l5)

### Note names and range

Solfège, because the lesson's own title says «مِفتاح (صول)»: **دو ري مي فا صول لا سي**. The arts book's text is
not in the repo (only each lesson's objectives), so this rests on that title; it is recorded as an assumption in
the status log and should be confirmed against the book by whoever has it.

The staff has five lines and four spaces: nine positions, numbered 0 (bottom line) to 8 (top line).

| Position | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Where | line 1 | space 1 | line 2 | space 2 | line 3 | space 3 | line 4 | space 4 | line 5 |
| Note | مي | فا | صول | لا | سي | دو | ري | مي | فا |

Lines, bottom to top, are مي صول سي ري فا; spaces are فا لا دو مي. One table in
`lib/curriculum/src/music/staff.ts` is the only source of these names; the drawing, the tests and the pitch all
read it. Pitch for the reward sound is the equal-tempered frequency of that note (مي = E4 = 329.63 Hz up to
فا = F5 = 698.46 Hz).

### Activity shape

```ts
export type StaffMode = 'name' | 'line-or-space' | 'place' | 'clef';
export type StaffReadActivity = Base & {
  kind: 'staff-read';
  mode: StaffMode;
  /** Position 0-8 on the staff. Unused by `clef`. */
  pos: number;
  /** `name`: four position-independent solfège names (indices into SOLFEGE), the answer among them. */
  choices?: readonly number[];
  answer?: number;
};
```

Per lesson, six activities: two `name`, one `line-or-space`, two `place`, one `clef`.

- `name`: a note is drawn; the child picks one of four solfège names. The four are the right name and three
  others; they must be distinct, and at least one wrong choice is a neighbouring position (a line/space mix-up is
  the mistake the lesson is about).
- `line-or-space`: a note is drawn; pick «على خط» or «في فراغ». Two choices.
- `place`: a name is shown (the teacher «dictating» a note); the child taps the staff. The staff shows nine tap
  targets; the answer is the position whose name equals the asked name, **the one whose name is unique inside the
  range** (مي and فا occur twice, as a line and as a space an octave apart; a `place` item asks only for
  names that occur once: دو ري صول لا سي). The validator enforces this.
- `clef`: three clef drawings; pick the treble clef (the other two are a bass clef and the clef reversed). One
  answer.

A correct answer plays the note's pitch (a short reward; a `place`/`name` item plays the asked note). The screen
works with sound off: this is the one slice-3 kind whose answer needs no listening, so a student who cannot hear
can complete it.

### Drawing

`components/music/StaffNotation.tsx` (react-native-svg, vector only): five lines, a note head per `pos`, the
treble clef as an SVG path, tap targets for `place`. A single `staffGeometry(pos)` (pure, in
`services/music/staff.ts`) maps a position to a y coordinate and tells which lines are drawn through the head;
the tests pin it. The Unicode clef character is not used: it is missing from Android system fonts and from many
web fonts.

## 2. `stress-id` (Grade 5 u2_l3)

Delayed stress (النَّبْرُ المُتَأَخِّرُ): the accent that should land on the strong beats lands on the weak ones.

```ts
export type StressActivity = Base & {
  kind: 'stress-id';
  mode: 'hear' | 'read';
  beats: 2 | 3 | 4;
  /** Beat indices (0-based) that are accented in the bar that is played or drawn. */
  accents: readonly number[];
  /** `hear`: the two bars (accent sets). Card `answer` is the delayed one. */
  other?: readonly number[];
  answer: 0 | 1;
};
```

- `hear`: two bars with the same notes at the same tempo; only where the accent falls differs. One has the accent
  on the strong beat (beat 0, and beat 2 in 4/4), the other has it moved to a weak beat. The child picks the
  card with the delayed stress. Same neutral cards, listen-both-first gate and wrong-answer replay as
  `SoundContrastView`, built from the same pieces; there is no worked-example card or pictogram (Grade 5 reads).
- `read`: one bar is drawn with accent marks (`>`) over some of its notes; the child says «النبر على الضربات
  القوية» or «النبر متأخر». A correct answer plays the bar. The strong beats of a bar are the beats the existing
  meter code already treats as accented, so `strongBeats(beats)` is added there and shared by both modes.

Six per lesson: three `hear`, three `read`, mixing 2, 3 and 4 beats. The accent is a louder, slightly longer hit
(gain and duration only), never a pitch change, so the two cards differ in exactly one property. `BarNotation`
gets an `accents` prop that draws a `>` above a symbol; it changes nothing else.

## 3. `two-line-read` (Grade 5 u2_l6)

```ts
export type TwoLineActivity = Base & {
  kind: 'two-line-read';
  sig: TimeSig;
  top: Bar;
  choices: readonly Bar[];   // candidate bottom lines
  answer: number;
};
```

The top line is drawn and played; the child hears the top and bottom together and picks which written bottom line
was played with it. Both lines are rendered into the one clip as two voices, top at a higher pitch than bottom
(a fixed pair, so the child can follow each), and the synth already mixes overlapping events.

- The choices are four bottom lines. Exactly one equals the played bottom line; the others differ from it and from
  each other in what they sound like (`soundKey` differs), and each fits `sig`.
- A choice is drawn as the top line over that candidate, aligned in time. Rhythm notation is already
  proportional to duration (`UNIT_W` per sixteenth), so the two rows share one left margin and one unit width,
  and a beat in the top row sits straight above the same beat in the bottom row. A pure `alignRows` test pins that
  a note starting at unit *u* has the same x in both rows.
- Play once before the answer buttons unlock, as in the other kinds; replay is free.

Six per lesson over 2/4, 3/4 and 4/4, using only the note values and rests slice 1 already draws.

## Hub, runner, content

- The runner (`app/curriculum/arts/[lessonId].tsx`) branches on three more kinds; the hub (`index.tsx`) lists
  the three lessons. Lesson ids and Grade 4 and 5 chips already exist.
- The hub's subtitle is reworded once to stop saying «rhythm only»: it now says what the room covers (it was
  deferred twice and is cheapest here, in the same file).
- Activities live in `lib/curriculum/src/music/activities.ts`, appended after the slice-2 entries; shared types
  in the same module. `MusicLesson.gradeId` already derives from the lesson id.
- New strings in `services/i18n.ts` in Arabic and English with parity; the «ما الجديد» entry is a new one
  (`music-room-staff`, teacher + student, route `/curriculum/arts`, dated the day it merges); `music-room`'s id
  and body are not touched.

## Tests (`services/__tests__/`, plus `lib/curriculum`'s own suite)

- `staff` table: nine positions, names as in the table, lines and spaces as listed, frequencies ascending.
- `staffGeometry`: y strictly monotonic in `pos`; ledger lines never needed in range.
- Content validator, per kind: `staff-read` choices distinct and containing the answer, `place` asks only unique
  names, `clef` has one correct drawing; `stress-id` accent indices inside the bar, `hear` bars differ only in
  accents, never equal; `two-line-read` every bar fits `sig`, exactly one choice sounds like the played line,
  choices pairwise different by `soundKey`; every activity's `lessonId` exists in the Grade 4 or 5 arts data.
- `stressPhrase`: the two cards' events differ only in accent gain and duration; total length equal.
- `twoLinePhrase`: both voices present, lengths equal the bar, no clipping.
- Existing guards: `cornerTheme`, `glyphs`, `designScale`, `typeFloor`, `ariaState`, `iconSystem`, `i18n`,
  `whatsNew`, corner order.

Not testable in `node --test`: how the clef and note heads look, whether the two rows line up on a real screen,
and how the accent sounds on a phone speaker.

## Known risks, stated up front

- **The treble clef is a hand-drawn SVG path** and may look wrong. It needs a look in a browser (phone and
  desktop, light and dark) before the PR is marked ready, and a comparison with the book's page.
- **Note names are inferred from the lesson title**, not read from the book.
- **A delayed accent may be too subtle on a phone speaker.** Gain and length margins are first guesses, to be
  tuned from phone reports, like slice 1's tolerances.
- **Two-line alignment** is proven in pure code but not seen on a device.
- Drawing the clef or writing notes (objectives 2 and 3 of the staff lesson) is replaced by recognition and
  placement; the log says so and does not claim the lesson is covered.

## Plan outline (for the plan, not for review)

1. Content types, staff table and the three activity kinds' data and validators.
2. Pure services: `staff.ts` geometry, `stressPhrase`, `twoLinePhrase`, and their tests.
3. `StaffNotation` and `staff-read` screen.
4. `stress-id` screen and the `BarNotation` accent prop.
5. `two-line-read` screen.
6. Runner and hub wiring, strings, «ما الجديد», status-log entry.
