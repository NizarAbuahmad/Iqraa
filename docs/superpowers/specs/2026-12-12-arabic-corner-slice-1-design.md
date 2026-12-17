# The Arabic corner, slice 1: Grade 1 semester 1 letters

Status: design, approved in chat 2026-12-12 (scope, audio source and "ship silent until the audio is
reviewed" were decided by the owner). The corner follows the music room's shape: `CORNER_IDS` entry, a corner
layout, a hub, hand-written activities validated by a test, progress kept on the device.

## What this slice adds

A corner «لغتي» (Arabic language) for **Grade 1 semester 1**, one lesson per letter lesson of the book
اللغة العربية لغتي (catalog `lib/curriculum/src/catalogs/g1ArabicSem1.ts`, source JSON
`data/iqra_curriculum_g1_arabic_sem1.json`):

| Unit | Letter lessons (book order) |
| --- | --- |
| 1 | ا ى · و · ي · ب · م |
| 2 | ل · د · ن · تنوين الضم · ر · س |
| 3 | ف · ص · ق · تنوين الكسر · ح · ز |
| 4 | ت (مفتوحة) · ة (مربوطة) · ش · تنوين الفتح · ط · ج |
| 5 | ض · ع · ك · و · ي |

That is 28 lessons. Each unit's two opening lessons («أستمع بانتباه وتركيز», «أتحدث بطلاقة») are listening and
speaking skills with nothing to tap, and are left to the book.

The lesson ids are the catalog's own (`kbl-g1-arabic-s1-nccd-u<N>_l<M>`, from `g1ArabicSem1LessonKbId`); the
corner never derives an id from a title.

No schema, API, migration, native module or `EXPO_PUBLIC_*` key is added or required. Progress is on the device.
A web deploy plus an OTA update, no `app.json` `version` bump.

## Out of scope

- Grade 1 semester 2, Grades 2–3 (later slices; the table below is built so they add rows, not code).
- Recording or generating audio. This slice ships the clip *plan* and the app side that plays clips; the
  generator script (a copy of the English one) is slice 2. See *Audio*.
- Handwriting and tracing, picture-based words, free reading of sentences.
- Anything the book's text would have to supply: the book text is not in the repo (title-only catalog).

## Content: one table, activities built from it

The one hand-written source is a **letter table** in `lib/curriculum/src/arabic/letters.ts`. For each of the
lessons above:

- `lessonId`, the letter(s) and their name («الباء»);
- the letter's forms: isolated, initial, medial, final (a letter that does not join forward has no medial or
  initial form; the table says so, and the validator enforces it);
- its short-vowel syllables (فتحة، ضمة، كسرة, plus سكون where the book teaches it): `بَ بُ بِ`;
- three or four **words** that contain it, fully vowelled, with the letter's position in each (beginning,
  middle, end).

A tanween lesson carries its own rows: the three marks on a plain letter, and words that end in one.

Activities are **built from the table by pure functions**, not written one by one: 28 lessons by hand would be
about 200 activities, each a chance for a typo in a child's key. A bug in a builder is caught once by the
validator; a typo in a table row is caught by the same validator. Choice order is a pure function of the
activity id, so a test can predict it and a child sees the same screen on a retry.

### Four activity kinds, six items per lesson

| Kind | The child | Silent-safe prompt |
| --- | --- | --- |
| `letter-find` | taps the shape named in the prompt among three | «أين حرف الباء؟», three shapes |
| `position` | says where the letter sits in a shown word: أوَّل · وسط · آخر | the word is shown, the letter is highlighted |
| `syllable` | picks the syllable named by its vowel among three | «أيُّ كلمةٍ تُقرأ بَ؟» |
| `word-pick` | picks the word that contains the letter among three | prompt names the letter in text |

**Every prompt is answerable without sound.** Audio only repeats what the prompt already says; no activity has
a correct answer that exists only in a clip. That is what lets the corner ship silent.

Distractors are other letters of the same book **already taught** (this lesson or an earlier one), never a
letter the child has not met, and never one that differs from the key by a visible tell. The validator rejects
a distractor set where the key is the only member of its dot-count / shape-family (a child could answer by
"the one with two dots").

## Audio

The English pipeline is the pattern (`englishAudioPlan.ts`, `englishAudio.ts`, the audio cache): a **plan**
lists one clip per `audioSlug` (letter, syllable, word) with the text to say; the app plays
`<ARABIC_AUDIO_BASE_URL>/<slug>.mp3` through the existing audio cache.

This slice ships:

- `lib/curriculum/src/arabic/audioPlan.ts`: the plan, pure, with a test that every spoken string in an activity
  has a slug and every slug is unique.
- `artifacts/mobile/services/arabicAudio.ts`: `playArabicClip(slug)`, and `arabicAudioAvailable()`.
- The «استمع» button in an activity renders **only when `ARABIC_AUDIO_BASE_URL` is set *and* the clip's slug is
  in the reviewed list** (`ARABIC_AUDIO_REVIEWED`, empty today). Until then the corner is
  silent and shows no button, rather than a button that does nothing. When a lesson's clips are reviewed by an
  Arabic teacher, that lesson's slugs join the list in a one-line PR.

No device speech fallback: the phone's voice varies, and many Android devices have no Arabic voice.

## The app side

- `constants/corners.ts`: an `arabic` row, appended to `CORNER_IDS` (append, never insert). Colour, motif,
  glyph and drawing follow the corner table; the theme is checked by `cornerTheme.test.ts`.
- `app/curriculum/arabic/`: `_layout.tsx` (mounts `CornerThemeProvider`), `index.tsx` (hub: units, lessons in
  book order, stars per lesson), `[lessonId].tsx` (runs a lesson's six activities in order).
- `components/arabic/`: one view per kind, a shared prompt/choices frame, and a `LetterGlyph` that draws a
  letter large with its harakat. Arabic is drawn as real text; no letter is ever mirrored or reshaped by hand.
- Progress, stars and the runner are the music room's, reused (`starsForAttempts`: 3 / 2 / 1; a wrong choice is
  disabled and the rest stay).
- Entry points: the curriculum corners list and the tour need no registration of their own, per the corner
  rules; a **«ما الجديد»** entry `arabic-corner-letters` (teacher + student, route `/curriculum/arabic`), dated
  the day it merges.
- Locale keys in `ar.ts` and `en.ts` (parity checked); an English name for the corner is «Arabic».

## Verification

- `lib/curriculum` tests: the letter table (every lesson id exists in the catalog; forms obey joining rules;
  every word is vowelled, contains its letter at the stated position; no distractor from a letter not yet
  taught); builders produce six items, the key is among the choices exactly once, no duplicate choices;
  determinism of choice order.
- Mobile: the audio gate (silent by default, shown for a reviewed slug), and the existing guards.
- A real-app Playwright pass: open the hub, play one lesson of each of the four kinds on a phone viewport in
  Arabic and English, light and dark, and read the screenshots.

## Not verified, and said so in the status log

- Words are chosen by me from common Grade 1 vocabulary; the book's own example words are not in the repo, so a
  teacher must confirm them and swap any the book does not use.
- Letter names and the harakat set per lesson are inferred from the lesson titles.
- Dark mode, tap-target comfort and Arabic shaping of every glyph on a real phone.
- No clip exists or has been heard; the corner is silent by design until `ARABIC_AUDIO_REVIEWED` is filled.

## Risks

- A letter drawn in isolation can shape differently from its joined form in some fonts; the validator checks the
  table's forms, and the Playwright pass checks the rendering, but a phone font is the final word.
- Tanween rows are the least regular; if the table cannot express one cleanly it is dropped from slice 1 and the
  lesson stays unlisted rather than shipped half-right.
