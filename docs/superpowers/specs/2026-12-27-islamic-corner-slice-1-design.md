# Islamic education corner, slice 1: Grade 1, book sentences only

The Arabic corner (slices 1–4) is the model: a table of hand-checked rows, a pure activity builder, thin
React views, an ear-reviewed audio clip pipeline behind a gate. This corner reuses that machinery for the
Grade 1 Islamic education (التربية الإسلامية) lessons. Surah lessons stay with the Quran corner.

## The rule that shapes everything

Religious text must be exact, and nothing here may be written from memory. **Every sentence a child reads or
hears is a contiguous piece of a lesson's printed main idea** (`main_idea_ar` in
`lib/curriculum/src/data/iqra_curriculum_g1_islamic_sem{1,2}.json`), with the book's own vowel marks. No
hadith, dua or verse wording is added. A child is never shown a false religious statement: every wrong
choice is itself a true clause of another lesson, or a single word shown only as an option (see Cloze).

## Scope

In: the 19 non-surah lessons of Grade 1, both semesters.

- Semester 1: u1_l1 الخالق, u1_l2 الشهادتان, u1_l3 بسم الله أبدأ, u2_l1 كتابي القرآن الكريم, u2_l2 آداب تلاوة القرآن,
  u3_l1 ولادة النبي ﷺ, u3_l2 نسب رسولي ﷺ, u3_l3 آداب الطعام, u4_l2 آداب الاستئذان, u4_l3 نظافتي.
- Semester 2: u1_l2 أركان الإسلام, u1_l3 رسولي محمد ﷺ, u1_l4 الصلاة على النبي ﷺ, u2_l2 الرحيم, u2_l3 الحمد لله,
  u3_l2 نعمة الطعام, u3_l3 رضاعة النبي ﷺ, u4_l2 نعمة الماء, u4_l3 أمي.

Out: the 7 surah lessons (Quran corner), Grades 2–3, hadith/dua text (needs a source the owner supplies),
pictures. Lesson ids come from `g1IslamicSem{1,2}LessonKbId(key)`, never from a title.

## Data

`lib/curriculum/src/islamic/rows.ts`: one row per lesson: `{ key, semester, clauses[], steps?, generic?, cloze[] }`.

- `clauses`: the main idea cut at the book's own commas and conjunctions into 2–5 pieces, each an exact
  substring of `main_idea_ar` (a test checks it, and that the pieces in order, joined, give back the whole
  sentence apart from the cut points). Verbatim, vowelled, no edits.
- `steps`: present only on the table-manners lesson (`s1:u3_l3`) in this slice; it names the clauses that are
  steps of a sequence, used by the order activity. The five pillars are left unordered because their words are
  single words, not sentence-like clauses. `generic`: indices of clauses too plain to tell lessons apart; they
  are skipped as lesson-title cues.
- `cloze`: one entry `{ clause, word, wrong[2] }`. `word` is one word of the clause; `wrong` are two
  words hand-picked from other lessons' clauses that cannot also complete the clause. A test checks `word`
  occurs in the clause, `wrong` do not occur in it, and each wrong word occurs in another lesson.

The 19 rows are written once, by hand, and the owner or a teacher can check them against the printed book
(the clauses are the book's own sentence, so this is quick). `verify` fails any row that breaks the rules above.

## Activities (six per lesson, ids `g1-isl-<key>-<kind>-N`)

1. `clause-lesson` (×2): hear or read a clause, pick which of three lesson titles it belongs to. Distractor
   titles come from other lessons of the same semester.
2. `lesson-clause` (×2): given the lesson title, pick its clause from three; distractors are true clauses of
   other lessons.
3. `cloze` (×1): the clause with one word blanked, pick the word; the full clause is shown and spoken after a
   correct answer.
4. `order` (×1, rows with `steps` only: `s1:u3_l3`): put the clauses of the sentence in the book's order.
   Rows without a sequence take a third `lesson-clause` instead, so every lesson has exactly six. A row with fewer than three clauses repeats none: its activities use each clause at most once per kind, and the row must have at least two clauses (a test). A row cycles up to three clauses per kind, so a two-clause lesson repeats a clause across kinds (not within a kind, unless the lesson has fewer plain clauses than asks).

Choice order is a pure function of the activity id (reload-stable). No activity needs a picture. Answers are
all derived from the rows, not written separately.

## Screens

New corner `islamic`: route `/curriculum/islamic`, hub grouped by unit (as `app/curriculum/arabic/index.tsx`),
lesson screen `[lessonId].tsx`, views in `components/islamic/` (one `ClauseChoiceView`, one `ClozeView`, one
`OrderView`, all on the existing `ChoiceFrame` pattern). A `CornerThemeProvider` layout, a `CORNERS` row with its
own hue, library tile, locale strings (ar/en parity, no «اقرأ», brand «إقرأ»), and the `cornerTheme`,
`typeFloor` and `i18n` guards pass. The library lists it beside the Arabic and Quran corners.

## Audio

Every clause, every lesson title and every cloze word is a clip: voice «Mahmoud - Arabic Teacher», model
`eleven_v3`, one take each, slowed 15%, processed by the existing rules, hash-bound ear review by the owner.
The slug is `'i' + 8-hex FNV-1a` of the exact vowelled text, in `artifacts/mobile/public/islamic-audio/`, with a
manifest, a plan (`islamicAudioPlan`) and a gate (`ISLAMIC_AUDIO_REVIEWED`) that mirror the Arabic ones, so a clip
plays only once the owner has listened and approved it (all 84 were approved on 2026-12-27; one was dropped after review, so the gate lists 83). The phone-side cache from Arabic slice 3 gets a second root
for this folder. The «صَلَّى اللهُ عَلَيْهِ وَسَلَّمَ» formula is checked by ear first.

## Shipping

«ما الجديد» entry (`islamic-corner-grade-1`), a status-log entry, draft PR, merge and the production OTA each on
the owner's go-ahead. No native change, no schema change, no API change.

## Testing

Curriculum: row rules (substring, cloze, steps/generic), builder determinism and uniqueness of ids, 19×6 = 114
activities, no activity whose choices repeat, every clip in the plan has a slug without collisions.
Mobile: view routing, gate, prefetch gap test (only clips with no file), corner guards. A mocked-API browser
check of the hub and one lesson of each kind.

## Known limits

Not tested on a real phone. Clause cuts and cloze choices are mine and need the owner's or a teacher's eye
against the printed book. No pictures, so the lessons are text and sound. The surah lessons, hadith wording and
Grades 2–3 are later slices.
