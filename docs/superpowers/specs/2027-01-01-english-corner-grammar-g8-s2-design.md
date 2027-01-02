# English corner: Grade 8 Semester 2 grammar — design

**Status:** implemented (PR #1848). **Scope:** grammar activities (Choose, Build, True or false) for the ten Grade 8 Semester 2
lessons whose book statement is a grammar topic: nine already in the English hub, and one (`u9_l4`) that becomes a
**grammar-only hub lesson**. Builds on the authored-items engine (`lib/curriculum/src/englishGrammar.ts`), the grammar-only hub
mechanism (`GRAMMAR_ONLY_LESSONS`, `hubLessonVisible`), the generalised teacher form (`englishGrammarReview.ts`) and the Grade 8
Semester 1 work (`2026-11-04-english-corner-grammar-g8-s1-design.md`, PR #1416) and the Grade 6 work
(`2026-12-25-english-corner-grammar-g6-design.md`, PR #1765), which this copies. Not in this spec: audio, signing off any unit,
the sentence-level vocabulary check, Grade 7, Grade 9's remaining lessons.

## Why

Grade 8 Semester 1 has ten grammar lessons (400 items, PR #1416); Semester 2 has none. Each Semester 2 lesson's `objectives[0]` in
`lib/curriculum/src/data/iqra_curriculum_g8_eng_sem2.json` is an «I can» statement that names the grammar point, so a teacher can
check it against the printed book page (read on 2027-01-01). Ten of Semester 2's 35 lessons are grammar; the others are
vocabulary, reading, listening, speaking and writing lessons, which this work does not touch. The data, engine and teacher form are
the ones Grade 8 Semester 1 already uses, so no new infrastructure is needed.

## Decisions taken (and why)

1. **Semester 2 of Grade 8, ten lessons** (chosen in conversation, 2027-01-01, from the gaps list: Grade 8 has 48 hub
   lessons without grammar, 25 of them in Semester 1 and Semester 2's non-grammar lessons, and Grade 9 has 20). Grade 1 Semester 1 Unit 0 and Grade 2 Semester 1 Unit 3 were looked at first and
   left out on purpose (the book has no grammar line for the first, and a test pins it; the second has no pictures and its
   exclusion is already listed on the Grade 2 form).
2. **Hand-written items, 40 a lesson, 400 in all**: whole sentences of nine words or fewer, a correct answer and a distractor, no
   names, no pictures, no Yes or No, True or false silent, every unit `reviewedBy: null`.
3. **Mostly `form` distractors, three `meaning` sub-topics.** A distractor is `form` (ungrammatical in standard English) or
   `meaning` (grammatical, but excluded by a word in the sentence itself). `meaning` is used only in `u7_l4` `future-marker` 14,
   `u9_l1` `mustnt-vs-dont-have-to` 14 and `u10_l3` `perfect-vs-past-simple` 12: 40 `meaning` and 360 `form` items. Never a
   distractor real English accepts.
4. **`u9_l4` is a grammar-only hub lesson** (listed in `GRAMMAR_ONLY_LESSONS`): it has no vocabulary rows, so it is invisible until a
   teacher signs the unit, as Grade 8 Semester 1's `u5_l4` is. Grade 8 goes from 58 to 59 hub lessons. The other nine lessons are
   in the hub already with words (`u6_l4` 4, `u7_l4` 4, `u10_l3` 5, `u7_l1` 6, the rest more).
5. **One teacher form for Grade 8, now covering both semesters** (chosen in conversation), as Grade 10 has. `GRADE_COPY[8]` is
   reworded from «Semester 1» to «both semesters»; the Semester 1 lessons' pages are unchanged. The committed
   `docs/english-grammar-g8-review.html` and `-sheet.md` grow from 10 to 20 lessons. A teacher who has begun checking the Semester 1
   pages keeps valid pages: only the lead text and the lesson count change.
6. **Overlap with other grades is accepted, copying is not.** Grade 6 (`u6`, `u7`, `u8` of Semester 2) and Grade 10 teach related
   points; the items are written separately and a test refuses a sentence that equals one in Grades 5, 6, 8 (Semester 1), 9 or 10.
7. **Every unit ships `reviewedBy: null`.** Nothing appears to a pupil until a teacher signs the printed form.
8. **No «ما الجديد» entry in this PR.** Nothing is visible to a user until a unit is signed; the entry comes with the PR that sets the
   first `reviewedBy`.

## The sentences

Lesson ids are `kbl-g8-eng-s2-nccd-<id>`. Each `statement` is the book's `objectives[0]`, verbatim, and a test reads it back.

| Lesson | Book statement (`objectives[0]`) | Sub-topics (count: kind) | Example: correct / distractor |
| --- | --- | --- | --- |
| `u6_l1` | use comparative and superlative adjectives to talk about people and objects | `short-er-est` 14 form · `more-most` 14 form · `irregular` 12 form | «My bag is heavier than yours.» heavier / more heavy |
| `u6_l4` | use too and (not) enough to talk about the quantity of something | `too-much-many` 14 form · `enough-noun` 14 form · `too-enough-adjective` 12 form | «We have enough chairs.» enough chairs / enough of chairs |
| `u7_l1` | use going to to talk about future intentions and plans | `be-going-to` 14 form · `going-to-verb` 12 form · `questions-negatives` 14 form | «We are going to visit Petra.» are going to / is going to |
| `u7_l4` | use the Present Continuous to talk about future plans and arrangements | `form` 14 form · `questions-negatives` 12 form · `future-marker` 14 meaning | «I am meeting Dad tomorrow.» am meeting / met |
| `u8_l1` | use will/won't to make predictions about the future | `will-form` 14 form · `wont` 12 form · `will-questions` 14 form | «It will rain tomorrow.» will rain / will rains |
| `u8_l3` | use adverbs to talk about the way we do things | `ly-forms` 14 form · `irregular-adverbs` 14 form · `adjective-or-adverb` 12 form | «He drives carefully.» carefully / careful |
| `u9_l1` | use must, mustn't, have to, don't have to to talk about necessity | `must-forms` 12 form · `have-to-forms` 14 form · `mustnt-vs-dont-have-to` 14 meaning | «It is free, so you don't have to pay.» don't have to / mustn't |
| `u9_l4` (grammar-only) | use should and shouldn't to give an opinion or advice | `should-form` 14 form · `shouldnt` 12 form · `should-questions` 14 form | «You should drink more water.» should drink / should to drink |
| `u10_l1` | use the Present Perfect to talk about experiences | `have-has-participle` 14 form · `irregular-participles` 14 form · `ever-never-form` 12 form | «I have visited Aqaba.» have visited / has visited |
| `u10_l3` | use the Present Perfect to talk about past events that are important now | `already-just-yet` 14 form · `result-now` 14 form · `perfect-vs-past-simple` 12 meaning | «She lost her bag yesterday.» lost / has lost |

Sizes sum to 40 a lesson (400 in all) and are pinned by a test. Examples are illustrative; the written items are the authority and
are listed on the form. As in Grades 6, 8 and 9, a `meaning` sub-topic may switch to `form`, or a size may shrink, during the build
when a distractor turns out to fit; the pinned sizes, the totals and the status log then say so (a shortfall is reported, not
padded).

Rules for every item (Grade 8 Semester 1's and Grade 6's, plus what Grade 6's reviews rejected):

1. Nine words or fewer; one grammar point; what decides the answer is in the sentence.
2. No real person's name (a pronoun, a family word such as `Mum` or `Dad`, or a Jordanian place); nothing religious, political or
   sensitive; school-level words, with few outside the Grade 8 lists (they print on the form for the teacher). No digits.
3. A `form` distractor is ungrammatical in standard English **in every plausible reading of the twin**: no verb that can also be a
   noun (`had work`), no collective noun that takes a plural verb (`the class do`), no progressive an English speaker also says
   (`are you wanting`), no imperative reading (`Somebody call…`), no sentence that reads as a caption with a missing `be` except in
   the one sub-topic that tests it.
4. A `meaning` distractor is used only where a marker in the sentence rules it out:
   - `future-marker` (`u7_l4`): the answer is the Present Continuous, the distractor a past simple or Present Perfect, with
     `tomorrow` or `next <week, month, year, summer, Friday, weekend>` in the sentence; never a present simple and never
     `on Saturday`, where the past also fits.
   - `mustnt-vs-dont-have-to` (`u9_l1`): a clause that states the reason («It is dangerous, so you mustn't touch it.» / «It is
     free, so you don't have to pay.»); the answer is the one the clause forces, the distractor the other, and only these two
     words appear as answer or distractor.
   - `perfect-vs-past-simple` (`u10_l3`): a finished-past marker (`yesterday`, `last week`, `two days ago`, `in` + a year written
     as a word is not allowed: no digits, so use `last year`, `last month`, `a week ago`) rules out the Present Perfect. The
     answer is the past simple and the distractor the Present Perfect; nothing in this sub-topic is decided by `already` or `just`
     (American English accepts the past simple with them).
5. `u10_l1` `ever-never-form` tests the form of the question and the negative with `ever` or `never` in the sentence; `ever` and
   `never` are never swapped for each other (`Have you never…?` is grammatical). `u10_l3` `already-just-yet` uses only the pairs
   already/yet, just/yet, yet/just; a `yet` answer sits in a negative sentence or a question; never `hasn't … already`.
6. `u6_l1`: an irregular comparative (`better`, `worse`) against `gooder`/`more good`/`badder`; never `further`/`farther`; a
   superlative keeps its `the`. `u6_l4`: `too much` goes with an uncountable noun and `too many` with a countable one; `enough`
   comes before a noun and after an adjective; never `very`/`much too`.
7. `u7_l1`: `be` + `going to` + the bare verb; the distractor is a wrong `be`, a missing `to`, or a `-s`/`-ing` verb; never a
   `will` contrast. `u8_l1`: the distractor keeps `will`/`won't` and spoils the verb (`will rains`, `will to rain`, `won't
   rains`); never a present simple result. `u9_l4`: `should` + the bare verb; the distractor is `to`, `-s`, `-ing` or `-ed` after
   it; never `must`/`have to`.
8. `u8_l3`: `-ly` forms and the irregular adverbs `well`, `fast`; the distractor is the adjective where an adverb is needed
   (`carefully` / `careful`), `good` for `well`, `fastly` for `fast` (both a teacher's call on the printed form); `hard` is not
   tested, because its twin `hardly` is a real word with another meaning.
9. A question item whose distractor is a grammatical question in another word order is not written; the twin must be ungrammatical.
10. No sentence equals (ignoring case and punctuation) one in the Grade 5, 6, 8 (Semester 1), 9 or 10 authored lessons or another
    Grade 8 Semester 2 sentence; a twin is never another true sentence of its lesson.

## Where it lives

- **`lib/curriculum/src/englishGrammarG8S2Items.ts`** (new): `G8S2_ITEM_LESSONS`, ten entries `{ lessonId, statement, items }`, built with
  the same `items(topic, kind, rows)` helper as `englishGrammarG8Items.ts`; imports only types from the engine.
- **`lib/curriculum/src/englishGrammarG8.ts`:** `GRAMMAR_UNITS_G8` also includes the ten Semester 2 units (one per lesson,
  `reviewedBy: null`, sorted into hub order by `hubLessonsForGrade(8)`), and `NOT_COVERED_G8` gains ten lists of notes (what each
  lesson leaves out and why; no `"`, `&`, `<`, `>`, no glued «و»).
- **`lib/curriculum/src/englishHub.ts`:** `GRAMMAR_ONLY_LESSONS` gains `kbl-g8-eng-s2-nccd-u9_l4`; the doc comment names it. The plan
  confirms the Grade 8 Semester 2 catalog (`catalogs/g8EngSem2.ts`) carries the lesson and its unit title before building.
- **`lib/curriculum/src/englishGrammarReview.ts`:** `G8S2_ITEM_LESSONS` joins the statement lookup; `GRADE_COPY[8]` is reworded for
  both semesters (title, eyebrow, lead, checks), as `GRADE_COPY[10]` is.
- **Generated docs:** `docs/english-grammar-g8-review.html` and `-sheet.md` are regenerated (`pnpm --filter @workspace/curriculum run
  grammar-sheet`); every other grade's docs stay byte-identical.
- **Docs:** the write-up at the top of `docs/status-log.md` and an index line in `STATUS.md`.

No engine, app, server or schema change. Progress stays on the device, keyed by lesson id.

## Tests

- **Data (`englishGrammarG8S2Items.test.ts`, new):** ten lessons and 400 items with every sub-topic size and kind pinned (40
  `meaning`, 360 `form`); each statement equals `objectives[0]` of its lesson id in the Semester 2 JSON; every sentence nine words or
  fewer, digit-free, unique, the answer once as whole words, a differing twin that is never another true sentence; no capitalised
  name outside a whitelist; no sentence equal to one in the other grades' authored lessons; the rules above as guard tests
  (no `hardly`, the `mustnt-vs-dont-have-to` pairs and `so` clause, the `future-marker` markers and distractor forms, the
  `already-just-yet` pairs, `too much`/`too many` against the noun, `will`/`won't` kept in the `will` distractors, the
  `perfect-vs-past-simple` markers).
- **Units and hub (existing files updated):** `englishGrammarG8.test.ts` now expects twenty units in hub order, all unsigned, none
  offered; `englishHub.test.ts` pins `GRAMMAR_ONLY_LESSONS` with one more id and Grade 8 at 59 lessons; the existing Grade 8 test that
  compares the hub with the lessons that reach `MIN_HUB_WORDS` words adds the grammar-only lesson; the Grade 8 form tests in
  `englishGrammarG8Items.test.ts` (committed form and sheet equal the generator, unit and kind counts) are updated for the
  both-semester form; the other grades' counts and docs are unchanged.
- **App (`artifacts/mobile/services/__tests__/englishGrammarG8S2ItemGames.test.ts`, new):** Choose, Build and True or false on all ten
  lessons, Yes or No on none, True or false silent, rounds non-empty.
- **CI's own list:** `pnpm run typecheck`, curriculum `test` and `verify`, mobile `pnpm test`, api-server build and test.

The screens are checked in a browser at 390 px in Arabic and English with temporary local sign-offs restored afterwards: a Grade 8
Semester 2 lesson without a signed unit shows no grammar row; `u9_l4` is absent from the Grade 8 index until signed; signed, it
appears with only Choose, Build and True or false; no horizontal scroll.

## Open points for the teacher (printed on the form)

1. Does each lesson id match the printed book page and its grammar line?
2. Is any distractor ever acceptable in your classroom, and is every `meaning` item really decided by its marker?
3. Are the sentences clear and at the right level for Grade 8, and is the vocabulary right?
4. Is `mustn't` against `don't have to`, and the Present Perfect against the past simple, a fair thing to test at this level?

## Known limits

- The 400 sentences are ours; a teacher checks each correct answer and distractor on the printed form and may change some.
- Grade 8 Semester 2 has 25 other lessons (vocabulary, reading, speaking, listening, writing) that get no grammar activity here.
- The vocabulary check is a printed list, not a test; no audio is recorded; True or false is silent by design.
- A grammar-only lesson that appears only after a signature is behaviour tested but not yet seen on a device.

## Switching a lesson on

A Grade 8 English teacher signs that lesson's page of `docs/english-grammar-g8-review.html`, printed, and checks the book-page line;
audio is recorded for the correct sentences; then the unit's `reviewedBy` is set in `englishGrammarG8.ts` (with a «ما الجديد» entry).

## Not done here

- Signing off any unit: that is the teacher's.
- Grade 7, and Grade 9's remaining lessons.
