# Arabic corner, slice 4: Grade 1 semester 2 letters and shadda

Slices 1–3 built the Grade 1 semester 1 letters, their spoken clips and the phone-side clip cache
(see `2026-12-12-arabic-corner-slice-1-design.md` and `2026-12-16-arabic-corner-slice-2-audio-design.md`).
This slice adds the semester 2 lessons that teach a new letter or sign. It reuses the same table,
activity builder, clip pipeline and gate. Only the shadda lesson needs new code.

## Scope

In: lessons u6_l3–u6_l9 (خ ذ غ ث هـ ظ ء) and u7_l3 (الشدّة) of `g1ArabicSem2`. Eight lessons, six activities each.

Out: the listening, speaking, reading-fluency, writing and grammar lessons of units 6–10 (they need the
book's text and pictures, which are not in the repo), and Grades 2–3. Lesson ids come from
`g1ArabicSem2LessonKbId(key)`, never from a title.

## Letters

Seven new `LetterRow`s, appended to `ARABIC_ROWS` after the semester 1 rows (append, never insert).
Each has hand-written, fully vowelled example words with the letter's position, like semester 1.

- خ ث غ هـ ظ: four forms (isolated, initial, medial, final).
- ذ: joins only to the letter before it, so two forms (isolated, final), like و.
- ء: no joined forms. Isolated and final only, with alts أ إ ؤ ئ (as ى is an alt of ا). Its words end in or
  stand on hamza (سَمَاءٌ), so the position question is skipped by the builder's existing rule when fewer than
  two positions occur.

The builder is unchanged: distractors come only from letters already taught (all 28 of semester 1 plus
earlier semester 2 letters), dot-family look-alikes are preferred, and the validator rejects tells.
`DOTS` gets entries for the new letters (خ ذ غ ظ 1, ث 3). The lesson id helper is passed per row, since
`L()` currently binds to the semester 1 helper.

## Shadda lesson

New row kind `shadda` (key `u7_l3`, a list of six words that carry a shadda, fully vowelled) and new
activity kind `shadda-pick`: "which word has the doubled letter?" Three choices: the shadda word and two
semester 1 words without one, order a pure function of the activity id. Answerable without sound.
Six activities, one per word.

Touches: `types.ts` (row and activity types), `build.ts`, the validator tests, a `ShaddaView` in
`components/arabic/` (same shape as `WordPickView`), the lesson screen switch, the audio plan (`spoken()`
returns the choice words as `word` clips) and i18n strings (ar/en parity, no «اقرأ»).

## Audio

New clips are everything the new activities speak that is not already in the 140: letter names, syllables
and words. Expected 60–80. The same pipeline as slice 2: ElevenLabs voice «Mahmoud - Arabic Teacher»,
`eleven_v3`, one take per clip, processing rules and 15% slowdown unchanged, hash-bound ear review by the
user. The plan builder's collision check keeps slugs unique. The lessons ship silent for any clip not in
`ARABIC_AUDIO_REVIEWED` (the gate already skips unreviewed clips), and the prefetch from slice 3 picks the
new lessons up through `clipsForLesson`.

## Hub and catalog

The hub groups lessons by `ARABIC_LESSONS[].unit`, so units 6 and 7 appear with no hub change. The lesson
screen and hub read titles through `getLessonById`, so semester 2 lesson ids must resolve there
(`knowledgeBase.ts`). That is checked first in the plan; if they do not, the registration is a small
addition in this slice.

## Shipping

No schema, API or native change; no `app.json` version bump. A «ما الجديد» entry, and a status-log entry
at the top of `docs/status-log.md`. A merge deploys the web bundle; the production OTA is a separate step.
The merge and the OTA each wait for the user's go-ahead.

## Testing

- `arabicBuild.test.ts` / `arabic.test.ts`: six activities per new lesson, no distractor from an untaught
  letter, choice order deterministic, shadda activities have exactly one correct choice and it carries a shadda.
- `arabicAudioPlan.test.ts`: no slug collisions, every new activity's clips are in the plan.
- `arabicViews.test.ts`: the shadda view renders and scores.
- Guard tests: i18n, i18nTerminology, whatsNew, cornerTheme, typeFloor.

## Known limits (carried into the status-log entry)

Example words and vowel marks are not checked against the printed book (a teacher's job). Playback on a
real phone is not tested by CI. مَعْطَفٌ in semester 1 still has no clip.
