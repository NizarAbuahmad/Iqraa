# The music room («غرفة الموسيقى») in a new arts corner — design

2026-12-04. **Status: design approved in chat by the owner; this file is for review before a plan is written. No code yet.**

## Why

The Jordanian curriculum has a music unit in grades 1–5 and 7–10 (every grade's creative-arts book, unit 2:
«التربية الموسيقية»). Iqrra has five corners and none of them teaches it. A student can drill a maths family or
a chemistry lesson, but cannot practise reading a rhythm, hearing a meter or telling a major interval from a minor
one, which are scoreable skills that the books ask for every year.

Grade 6 is the exception: its arts book (`iqra_curriculum_g6_art_sem1.json`) covers only design and construction.
**The room has no grade 6 content, and says so rather than inventing a lesson.**

## Decisions taken with the owner

- **Main user:** a student practising alone on a phone or tablet. No teacher/projector mode in this version.
- **Grades:** 1–5 and 7–10 (all that have a music unit), delivered in slices (below), not one change.
- **Sound source:** synthesized in code, bundled, offline. No recorded instruments, no licences.
- **Corner:** one new corner, id `arts`, appended after `play`. The music room is its first room; art and drama
  can join later. Until a second room exists the corner opens straight into the music room (no empty
  «قريبًا» tiles).
- **Progress:** on the device only. No schema, no API route, no migration.

## Out of scope

Art and drama rooms. Teacher/projector mode. Recorded instruments. Teacher visibility of a student's practice
(that is a schema change, like draft PR #730 for the English corner). A free-play keyboard. Singing or microphone
scoring. Any model-generated content: every key is written by hand and checked by code.

## Content: what each band teaches

Lesson ids below are the ones in `lib/curriculum/src/data/iqra_curriculum_g*_creative_arts.json`. Activities carry
a `lessonId`, never a title.

| Band | Lessons (examples) | Activity kinds |
| --- | --- | --- |
| G1 | `g1` u2_l4–l9: loud/soft, fast/slow, long/short, steady/unsteady, high/low, rising/falling | `sound-contrast`: hear two sounds, pick the one that is louder / faster / higher… |
| G2–3 | g2 u2_l1 (Fox and Waltz feel), g3 u2_l1 (nay and oud) | `sound-contrast`, `meter-feel` (two beats vs three) |
| G4–5 | g4 u2_l1–l4 (quarter, half, eighth, sixteenth), u2_l5 (staff, treble clef), u2_l6 (2, 3, 4 meters); g5 u2_l1–l3 (half rest, whole note, late accent), u2_l6 (two-line rhythm reading) | `rhythm-read`, `rhythm-echo`, `staff-read`, `meter-id` |
| G7–9 | g7 u2_l1–l3 (dotted values, 3/8, dynamics); g8 u2_l1–l3 (triplet, 6/8, mp/mf); g9 u2_l1–l3 (7/4, pp/ff) | `rhythm-read`, `rhythm-echo`, `meter-id`, `dynamics-id` |
| G10 | g10 u2_l1–l2 (dotted values, meter), u2_l6 (major, minor, perfect intervals), u2_l8 (reading practice) | `interval-id`, `rhythm-read`, `staff-read` |
| Last slice | Arabic rhythm cycles (g7 Wahda, g8 Bamb, g9 Nawakht, g10 Aqsaq; g5 Saidi), instruments and forms (qalab) | `iqaa-id`, `instrument-card`, `form-card` |

The last row is gated: the rhythm-cycle patterns, instrument facts and form definitions must be copied from the
Ministry books and reviewed by a music teacher. **They are never written from memory**, because a model's or a
developer's recollection of an Arabic iqa' reads confidently either way.

### Activity kinds

- `sound-contrast` — two short sounds are played; the student picks the one that matches the ask. The two sounds
  differ in exactly one property (loudness, tempo, pitch, length, regularity).
- `rhythm-read` — a notated bar is shown; the student picks which of four played rhythms matches it (or the
  reverse: hear one, pick the notation).
- `rhythm-echo` — a rhythm is played with a visual beat; the student taps it back. Scored by `scoreTaps`.
- `staff-read` — a note on the treble staff; the student names it (and, for hearing, plays it back).
- `meter-id` — hear a bar pattern with accents; pick 2/3/4 (and 3/8, 6/8, 7/4 in later grades).
- `dynamics-id` — hear the same phrase at two loudness levels, or a crescendo; name pp / mp / mf / ff.
- `interval-id` — hear two notes; name the interval (major, minor, perfect), G10.

## Architecture

Three units, each testable under bare `node --test` (no React Native import at module scope):

1. **`lib/curriculum/src/music/`** — the data (activities, keyed by `lessonId`) and the types. Pure, shared.
2. **`artifacts/mobile/services/music/`** — `renderPhrase` (events → WAV bytes), `scoreTaps`, notation and meter
   helpers, the progress store, and a thin `playPhrase` wrapper over `expo-audio`. Only the wrapper touches
   `expo-audio`, so everything else loads in `node --test`, as `routeGating.ts` and `fetchWithTimeout.ts` do.
3. **`artifacts/mobile/app/curriculum/arts/`** — `_layout.tsx` (mounts `CornerThemeProvider`), `index.tsx` (the
   music room: grade, then lesson list), `[lessonId].tsx` (the activity runner), plus components under
   `components/music/`.

### The sound engine

`renderPhrase(events, { tempo, sampleRate })` turns a list of `{ time, duration, kind: 'note' | 'hit', pitch?,
accent?, gain }` into **one** 16-bit mono WAV, which `expo-audio` plays as a single clip. Notes are a sine/triangle
mix with a short attack and decay; hits (drum-like) are filtered noise bursts with distinct timbres (low/high). Two
notes in a phrase can never drift apart because they are samples in one buffer, which a clip-per-note design
(many `play()` calls, tens of milliseconds of start jitter each) cannot promise.

**Unverified, and the first thing the plan does:** that `expo-audio` plays a WAV built at runtime (a cached file
or a data URI) on Android, iOS and web. A throwaway spike settles it before anything depends on it. If it fails on
a platform, the fallback is pre-rendered clips for single notes on that platform; rhythm scoring is unaffected
because it never reads the audio clock.

### Scoring

`scoreTaps(expected, taps, tolerance)` is a pure function over times in milliseconds relative to the moment
playback was requested, plus a measured latency offset. Taps are never compared with audio-position callbacks:
phone audio latency varies by device and output (Bluetooth adds 150–300 ms), so the room measures it once
(«اضغط مع النبضة», a 4-beat calibration) and subtracts it. Each expected onset is matched to at most one tap
within the tolerance; an unmatched onset is a miss, an unmatched tap is an extra. The result is hits, misses,
extras and mean absolute error, and a star rating is a function of those only.

### Content validator

A test walks every activity and fails on: an unknown `lessonId`; a lesson that belongs to another grade than the
activity says; a rhythm bar whose durations do not add to its time signature (computed, not asserted); an answer
index outside its choices; two choices in a `sound-contrast` that differ in more than the asked property; a
`sound-contrast` where the key is not unique. This is a computed check, so nothing here is labelled «تم التحقق»:
it says the key is consistent with the activity, not that the activity matches the book.

### Corner plumbing

- Append `arts` to `CornerId`, `CORNERS` and `CORNER_IDS` in `constants/corners.ts` (append, never insert). New
  colour pair and a motif; `cornerTheme.test.ts` measures every pair, including white text on the band.
- A new glyph drawing in `constants/glyphs.ts` for the library tile (`glyphs.test.ts`: used or listed in `HELD`).
- `CornerThemeProvider` only in `app/curriculum/arts/_layout.tsx`; corner code takes colours from `useColors()`,
  never `palette` (`cornerTheme.test.ts` fails otherwise).
- Library tile order (`CORNER_IDS`) appends; the library screen needs no other edit if it reads the table.
- A «ما الجديد» entry in `services/whatsNew.ts`, dated the day it merges. A new tool's entry also names a
  `toolId`; the room is a corner, not a tool, so it uses a route entry and says so in the PR.
- Roles: open to every role that can open the other corners. No new gate.

### Progress

AsyncStorage, per account, one record per `lessonId`: best stars and a last-played date. It follows the tour's
and the Academy's convention (`@iqra_…_v1:<accountId>`). Progress does not follow a user to a new device; the
same limit the Academy accepted. A failed or unreadable store is never treated as «done».

### Accessibility and platform

Every sound has a visual twin: a pulsing beat marker, highlighted notes, an on-screen loudness bar. A deaf or
hard-of-hearing student, or one in a silent classroom, can still do `rhythm-read`, `staff-read`, `meter-id`
(from the printed beat grouping) and `dynamics-id` (from the marks), though a few activities are listening-first by
nature and say so. `useReduceMotion()` stops the pulse from scaling; tap targets are 44 points; the room works in
RTL, with notation itself always drawn left-to-right (music is not mirrored). Playing goes through `claimAudio`
(`services/audioExclusive.ts`) so it never overlaps Quran or English audio. It is best-effort like
`gameSounds.ts`: a clip that cannot play is silent, never an error, and the activity says «تعذّر تشغيل الصوت» with
a retry.

Arabic-Indic digits next to operators scramble on web (see CLAUDE.md): time signatures such as 3/8 and 6/8 are
drawn as stacked numerals through `forceLtr`/`displayLtr` in `services/mathCalc.ts`, and checked in a browser, not
only in tests.

## What ships when

| Slice | Scope | Needs |
| --- | --- | --- |
| 1 | Engine + spike, corner shell, G4–5 note values, rests, meters, rhythm read/echo | the audio spike |
| 2 | G1–3 `sound-contrast` and `meter-feel` | slice 1 |
| 3 | G7–10 staff, dotted values, triplets, 3/8 6/8 7/4, dynamics, intervals | slice 1 |
| 4 | Arabic rhythm cycles, instrument cards, forms | a reviewed source and a music teacher |

Each slice is its own plan and PR. It is a web deploy plus an OTA update, because nothing touches `api-server`,
`lib/db` or a native module: no `app.json` `version` bump (`expo-audio` is already a dependency), no migration, no
`EXPO_PUBLIC_*` key.

## Tests (all under `services/__tests__/`, the only mobile glob that runs)

- `renderPhrase`: deterministic bytes for a fixed input; correct RIFF header; sample count equals duration ×
  rate; no clipping; silence between events.
- `scoreTaps`: exact, early, late, extra taps, missed onsets, tolerance boundary, latency offset.
- Notation helpers: bar totals, dotted and triplet arithmetic, meter grouping.
- The content validator (above), over every shipped activity.
- Progress store: write, read, corrupt value, unreadable store is not «done».
- `cornerTheme`, `glyphs`, `whatsNew` and corner-order checks extend naturally.
- **Not testable in `node --test`:** that a phone's speaker plays the clip and that a tap feels in time. Slice 1's
  checklist says so and asks for a check on a real Android phone and a browser before it ships.

## Open questions for the plan, not for this review

- Exact tempo range and tolerance windows (a first guess, tuned on a real phone).
- Whether `staff-read` ships in slice 1 or 3 (the G4 lesson is u2_l5; staff drawing is the largest UI piece).
- Colour and motif for the `arts` corner (a design pass against the existing five hues).
