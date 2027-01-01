# English corner: Grade 6 grammar (both semesters) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give the eight Grade 6 units (both semesters) grammar activities built from 320 hand-written items, one grammar lesson per unit attached to the unit's existing hub lesson, every unit hidden until a teacher signs it off.

**Architecture:** Everything the Grade 5, 8, 9 and 10 work built is reused unchanged: the authored-items engine (`GrammarUnit.items`, `unitSentences`, `kind: 'form' | 'meaning'`, silent True or false, `buildCap(6)` = 9) and the generalised teacher form (`renderGrammarReviewHtml`, `NOT_COVERED`, `GRADE_COPY`). Grade 6 adds one data file (`englishGrammarG6Items.ts`), one units file (`englishGrammarG6.ts`), a `GRADE_COPY[6]` entry, a Grade 6 form and sheet, and tests. **No hub change:** the eight Grade 6 hub lessons `kbl-g6-eng-s{1,2}-nccd-u{1..8}_l1` already exist with 25–52 words each, so `englishHub.ts` and `GRAMMAR_ONLY_LESSONS` are not touched; only a lesson's grammar cards wait for sign-off (`offeredGrammar` returns null until `reviewedBy`).

**Tech Stack:** TypeScript, `node --test` (curriculum and mobile suites), the `grammar-sheet` script.

**Spec:** `docs/superpowers/specs/2026-12-25-english-corner-grammar-g6-design.md` (approved 2026-12-29, draft PR #1765). Models: `docs/superpowers/plans/2026-11-27-english-corner-grammar-g8-s1.md` and its spec; the Grade 8 files `lib/curriculum/src/englishGrammarG8Items.ts`, `englishGrammarG8.ts`, `__tests__/englishGrammarG8Items.test.ts`, `__tests__/englishGrammarG8.test.ts` and `artifacts/mobile/services/__tests__/englishGrammarG8ItemGames.test.ts` are the templates to copy from.

## Global Constraints

- All eight Grade 6 units ship `reviewedBy: null`; no sign-off is ever committed (browser checks use temporary local sign-offs set with the Edit tool and restored with `git checkout <file>`; `grep -rc "LOCAL CHECK" lib/curriculum/src artifacts/mobile` must be 0 everywhere before the last commit).
- **`lib/curriculum/src/englishHub.ts` is not modified** (`git diff origin/main -- lib/curriculum/src/englishHub.ts` is empty at the end). Grade 6 stays at 8 hub lessons, none grammar-only.
- The Grade 1–5, 8, 9 and 10 grammar sheets and forms and the four reading forms stay byte-identical (tests pin them). The Grade 6 sheet and form are new.
- Every sentence is 9 words or fewer (`buildCap(6)` is 9), so Build always takes it whole.
- A distractor is `form` (ungrammatical in standard English) or `meaning` (grammatical but excluded by a word in the sentence itself). Never a form real English accepts. **`meaning` items exist only in three sub-topics: `u1_l1` `habit-vs-now-markers` (12), `u7_l1` `future-markers` (8), `u8_l1` `must-cant-deduction` (12): 32 in all; the other 288 are `form`.**
- True or false on authored items is silent; false twins are never voiced (`allGrammarSpoken` omits them).
- No real or book-character name in any sentence; a family word (`Mum`, `Dad`) or a Jordanian place name (`Amman`, `Aqaba`, `Petra`) is fine. Nothing religious, political or sensitive. No digits in a sentence.
- Arabic not-covered notes and form copy: no `"`, `&`, `<` or `>` in a note (the form does not escape runs); write the Arabic conjunction «و» with a space before an English word, never glued.
- Extensionless relative imports do not work under `node --test`: use explicit `.ts`.
- No `sed -i`/`perl -pi` on source; use the Edit or Write tool. `git diff --stat` must show no `Bin N -> M bytes` line; new files must have no NUL bytes.
- Stage named paths only (never `git add -A` or `.`) and check `git diff --cached --stat` before each commit.
- Commits end with the two attribution trailer lines given in the session's instructions (`Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01D1TReadGL7F7nC91Wxx8ez`); no model identifier appears anywhere else in a pushed file.
- The Latin product name is «Iqrra» in copy; repo and package names stay Iqraa.
- Work on branch `ccr-d9db5f6c-mgwkuo` (draft PR #1765, which already holds the spec). Do not push from a subagent; the controller pushes.
- With the sandbox's `R2_*` variables set, `r2.test.ts` fails by design: run the curriculum suite with `env -u R2_ACCESS_KEY_ID -u R2_BUCKET -u R2_ENDPOINT -u R2_SECRET_ACCESS_KEY`. Never print or read any `.env` file or environment value.
- No «ما الجديد» entry in this change (nothing is visible until a unit is signed); the PR body says so.

## File Structure

- **Create `lib/curriculum/src/englishGrammarG6Items.ts`:** `G6_ITEM_LESSONS` (eight entries in hub order), header comment, the `items(topic, kind, rows)` helper and `L(s)` = `` `kbl-g6-eng-${s}` `` (ids look like `kbl-g6-eng-s1-nccd-u1_l1`). Shape and helper identical to `englishGrammarG8Items.ts`.
- **Create `lib/curriculum/src/englishGrammarG6.ts`:** `GRAMMAR_UNITS_G6` (one unit per lesson, `reviewedBy: null`, `patterns: []`, `slots: {}`, sorted by `hubLessonsForGrade(6)` order) and `NOT_COVERED_G6`. Same shape as `englishGrammarG8.ts`.
- **Modify `lib/curriculum/src/englishGrammar.ts`:** import `GRAMMAR_UNITS_G6` and add it to `GRAMMAR_UNITS` (line 380, between `GRAMMAR_UNITS_G5` and `GRAMMAR_UNITS_G8`).
- **Modify `lib/curriculum/src/englishGrammarReview.ts`:** import `NOT_COVERED_G6` and `G6_ITEM_LESSONS`; add `6: NOT_COVERED_G6` to the `NOT_COVERED` map (line 46); add `...G6_ITEM_LESSONS` to the statement lookup in `renderAuthoredUnit` (line 201); add a `6: {…}` entry to `GRADE_COPY` (insert it before the `8: {` entry, line 431).
- **Modify `lib/curriculum/scripts/grammar-sheet.ts`:** `6` is added to the grade list (line 28) and to the header comment. Generate `docs/english-grammar-g6-review.html` and `docs/english-grammar-g6-sheet.md`.
- **Modify `lib/curriculum/src/__tests__/englishAudioPlan.test.ts`:** the teen-register test's allowed grades `[5, 8, 9, 10]` become `[5, 6, 8, 9, 10]` (line 59), with its title and message.
- **Tests:** create `lib/curriculum/src/__tests__/englishGrammarG6Items.test.ts` and `…/englishGrammarG6.test.ts`; create `artifacts/mobile/services/__tests__/englishGrammarG6ItemGames.test.ts`.
- **Docs:** top of `docs/status-log.md`, `STATUS.md` «Recent changes» line (and the log's section count), the spec's status line.

## What the books say, and how it is quoted

Grade 6's curriculum JSON has no `objectives`, so a lesson's `statement` is the book's own *Scope and sequence* grammar line for its unit (the Scope and sequence table at the front of each semester's Pupil's Book; in `lib/curriculum/src/data/extracted/g6-eng-s{1,2}-student-book.json` it is `text[3]` and `text[4]`), in the form `<point>; <point> — e.g. <book example sentences>`. Every point name and every example below was checked against that text (letters-only, lower-case comparison) on 2026-12-29. The Semester 2 text layer is noisy (OCR); the comparison ignores everything that is not a letter, which is why it matches.

Statements (verbatim; straight apostrophes):

| Lesson | `statement` |
| --- | --- |
| `kbl-g6-eng-s1-nccd-u1_l1` | `Present simple and Present continuous; State verbs — e.g. I play volleyball after school. I'm sitting straight now. He prefers doing photography.` |
| `kbl-g6-eng-s1-nccd-u2_l1` | `could/couldn't, had to/didn't have to; Comparative adverbs — e.g. We could write. We had to use a pen. It takes photos better.` |
| `kbl-g6-eng-s1-nccd-u3_l1` | `Relative pronouns; Past continuous — e.g. A stadium is a place where you can watch sports matches. What was she doing when it started to rain?` |
| `kbl-g6-eng-s1-nccd-u4_l1` | `Present perfect with already, just and yet; Sense verbs — e.g. I've just swept the floor. It smells delicious.` |
| `kbl-g6-eng-s2-nccd-u5_l1` | `too and not … enough; Present passive — e.g. The sweater is too plain. It's made of leather.` |
| `kbl-g6-eng-s2-nccd-u6_l1` | `Indefinite pronouns; should/shouldn't, must/mustn't, need to/don't need to — e.g. Are you going anywhere nice? You mustn't be late to school.` |
| `kbl-g6-eng-s2-nccd-u7_l1` | `Present perfect with since and for; Present continuous for future arrangements — e.g. I've lived here for ten years. I'm going to the ice rink tomorrow.` |
| `kbl-g6-eng-s2-nccd-u8_l1` | `may, might, could, can't, must; First conditional — e.g. It may be a bird. If you touch a snake, it will bite you.` |

## Refinements of the spec (they implement the spec's own rule, «never a distractor real English accepts»)

The spec's table names the traps; writing the rows showed a few more, so the contract below is slightly tighter than the spec in these places. Each is listed in the final report to the user.

1. `u1_l1` `habit-vs-now-markers`: `after school`, `today`, `tonight` are not markers (the progressive is fine for an arrangement), and a bare `now` is not a now-marker (the simple present is fine in «Now we go home»). Habit markers: `every …`, `usually`, `often`, `rarely`, `on <Weekday>s`. Now markers: `Look!`, `Listen!`, `right now`, `at the moment`. 6 habit rows and 6 now rows.
2. `u7_l1` `future-markers`: `on Saturday` is not a marker (a past sentence takes it too). Markers: `tomorrow`, `next week`, `next month`, `next year`, `next summer`, `next Friday`, `next weekend`. The distractor is a past simple or a present perfect, never a present simple.
3. `u1_l1` `state-verbs`: only `know`, `prefer`, `like`, `want`, `need`, `own`, `understand`, `believe` (never `love`, `hate`, `have`, `see`, `think`, `feel`, `enjoy`, `sound`, `look`, whose progressive is accepted in some sense).
4. `u3_l1` relative words: the distractor is always a word that cannot stand there: `who` for a person is distracted by `where` or `when`; `where` by `who` or `when`; `that`/`which` (answer) by `who` or `where`; `when` by `who` only. `which` and `that` are never a distractor.
5. `u4_l1` `already-just-yet`: the only allowed (answer, distractor) pairs are `already`/`yet`, `just`/`yet` and `yet`/`just`. `hasn't … already` is never written (real English accepts it). A `yet` answer sits in a negative sentence or a question.
6. `u6_l1` `someone-something-somewhere`: a `some-` against `any-` swap in a positive sentence is not reliably wrong, so this sub-topic tests the **singular verb** after a `some-` compound (`Someone is …` / `are`), as the book teaches.
7. `u7_l1` `since-for`: no `ago` (`since ten years ago` is grammatical), no weekday or month, no meal (`for lunch`) in the sentence.
8. `u5_l1` `passive-by-agent`: the answer is the participle plus `by` (`worn by`); the distractor is a wrong verb form plus `by` (`wear by`); the preposition itself is never swapped.
9. `u8_l1`: `would` appears nowhere in the lesson (text or distractor); the `if`-sub-topics' distractors are agreement errors, `-ing` forms and `will` after `if`, never a present simple or `would` in the result clause.

## The content contract (Tasks 1 and 2)

Sub-topics, sizes and kinds (each lesson sums to 40; 320 in all; 32 `meaning`, 288 `form`). The sub-topic name is the item's `topic` and is printed on the teacher's form. The example rows only show the shape (`text` / answer / distractor); the implementer writes all of the pinned rows.

**`u1_l1` (Unit 1 Free-time fun) — Present simple and continuous; state verbs**

| Sub-topic | What decides the answer, allowed distractors | Example rows |
| --- | --- | --- |
| `habit-vs-now-markers` 12 meaning (6 habit, 6 now) | Marker per refinement 1. Habit rows answer with the simple form, distractor the progressive; now rows answer with the progressive, distractor the simple. | `She plays volleyball every day.` / plays / is playing · `Look! The boy is riding his bike.` / is riding / rides |
| `present-simple-questions-negatives` 8 form | `Do`/`Does` + subject + base; `doesn't`/`don't` + base. Distractors: `Does you`, `Do she`, `doesn't plays`, `He don't`. | `Do you play volleyball after school?` / Do / Does · `Does she go to the museum on Fridays?` / Does / Do |
| `present-continuous` 8 form | `am/is/are` + `-ing`. Distractors: missing be (`She sitting`), wrong be (`They is`), `is write`. Never `is read` (a grammatical passive). | `I am sitting straight now.` / am sitting / sitting · `She is not writing a diary.` / is not writing / is not write |
| `state-verbs` 12 form | Refinement 3: the verb in its simple form; distractor its progressive (`am knowing`, `is preferring`, `Are you wanting`). | `I know this game.` / know / am knowing · `He prefers doing photography.` / prefers / is preferring |

**`u2_l1` (Unit 2 Technology) — could/couldn't, had to/didn't have to; comparative adverbs**

| Sub-topic | What decides the answer, allowed distractors | Example rows |
| --- | --- | --- |
| `could-couldnt` 8 form | `could`/`couldn't` + base verb. Distractors: `to` before the verb, `-s`, `-ed`, `-ing` after it. Never `can't` for `couldn't` (a real present). | `We could write letters.` / write / to write · `Could you send a message?` / send / sends |
| `had-to` 12 form | `had to` + base; `didn't have to` / `Did … have to`. Distractors: `had` without `to`, `didn't had to`, `didn't has to`. No `must` or `have to` contrast. | `We had to use a pen.` / had to / had · `He didn't have to write.` / have to / had to |
| `adverbs-more-ly` 8 form | `more` + an `-ly` adverb. Distractors: `-lier` (`quicklier`), `more` + the adjective (`more clear`). | `It does everything more quickly than before.` / more quickly / quicklier · `She speaks more clearly now.` / more clearly / more clear |
| `short-and-irregular-adverbs` 12 form | `faster`, `harder`, `better`, `worse`, `earlier`, `later`. Distractors: `more fast`, `more hard`, `gooder`, `badder`, `worser`. **Never `more badly`** (accepted). | `He runs faster than his brother.` / faster / more fast · `She sings better than me.` / better / gooder |

**`u3_l1` (Unit 3 Places) — relative pronouns; past continuous**

| Sub-topic | What decides the answer, allowed distractors | Example rows |
| --- | --- | --- |
| `who` 5 form | A person noun before it. Distractor `where` or `when` (refinement 4). | `He is the doctor who helped me.` / who / where |
| `where` 5 form | A place noun before it. Distractor `who` or `when`. | `A stadium is a place where we watch sports.` / where / who |
| `that-which` 5 form | A thing noun; the answer is `that` or `which`. Distractor `who` or `where`. | `What is the book that you want to read?` / that / who |
| `when` 5 form | A time noun (`the time`, `the day`). Distractor `who`. | `I remember the time when you came.` / when / who |
| `past-continuous-form` 10 form | `was`/`were` + `-ing`. Distractors: wrong be (`I were`, `They was`), missing be (`She reading`). Never `was read`. | `She was reading when it started to rain.` / was reading / were reading · `I was sleeping when the phone rang.` / was sleeping / were sleeping |
| `past-continuous-questions-negatives` 10 form | `Was`/`Were` + subject + `-ing`; wh-word + was/were + subject + `-ing`; `wasn't`/`weren't`. Distractors: `Was you`, statement order in a wh-question, wrong agreement. | `What was she doing when it rained?` / was she doing / she was doing · `Were you sleeping at ten?` / Were / Was |

**`u4_l1` (Unit 4 Happy homes) — present perfect with already/just/yet; sense verbs**

| Sub-topic | What decides the answer, allowed distractors | Example rows |
| --- | --- | --- |
| `have-has-participle` 8 form | `have`/`has` + past participle. Distractors: `have` for `has` (`She have`), the base verb for a participle (`has sweep`), a doubled auxiliary. Never a past simple for a participle. | `She has cleared the table.` / has / have · `We have swept the floor.` / swept / sweep |
| `already-just-yet` 12 form | Refinement 5: only the pairs already/yet, just/yet, yet/just. | `I've just swept the floor.` / just / yet · `I've already eaten lunch.` / already / yet · `She hasn't cleared the table yet.` / yet / just · `Have you finished your homework yet?` / yet / just |
| `sense-verbs-adjective` 12 form | `smells`, `tastes`, `feels`, `looks`, `sounds` + an adjective; distractor the `-ly` adverb. `feels` only with touch or temperature adjectives (`soft`, `smooth`, `rough`, `warm`, `cold`, `wet`, `dry`). **Never** `good`/`well`, never an intensifier (`terribly`, `really`, `awfully`, `extremely`, `badly`). | `It smells delicious.` / delicious / deliciously · `This blanket feels warm.` / warm / warmly |
| `taste-like` 8 form | `What does it taste/smell/feel like?` and `It tastes/smells like …`. Distractors: `do` for `does`, `-s` after `does`, `alike`. Never `of` or `as`. | `What does it taste like?` / does / do · `It smells like fresh bread.` / like / alike |

**`u5_l1` (Unit 5 Favourite clothes) — too / not … enough; present passive**

| Sub-topic | What decides the answer, allowed distractors | Example rows |
| --- | --- | --- |
| `too-adjective` 8 form | `too` + adjective. Distractor `too much` or `enough` before the adjective. Never `very` or `much too`. | `The sweater is too plain.` / too / too much · `This hat is too small for me.` / too / enough |
| `adjective-enough` 12 form | Adjective + `enough` (positive, negative, question, or before `to`). The answer is the two words (`formal enough`); the distractor is `enough formal`. | `They aren't formal enough.` / formal enough / enough formal · `He is tall enough to reach it.` / tall enough / enough tall |
| `passive-is-are` 12 form | `am/is/are` + past participle (`made of`, `used for`). Distractors: the base verb (`is make`), wrong be (`Gloves is used`). Never `is read` or `are read`. | `It is made of leather.` / is made / is make · `Gloves are used for keeping hands warm.` / are used / is used |
| `passive-by-agent` 8 form | Refinement 8: participle + `by`. | `These boots are worn by climbers.` / worn by / wear by · `The hats are made by hand.` / made by / make by |

**`u6_l1` (Unit 6 Adventures) — indefinite pronouns; should, must, need to**

| Sub-topic | What decides the answer, allowed distractors | Example rows |
| --- | --- | --- |
| `someone-something-somewhere` 8 form | Refinement 6: a positive sentence with `someone`, `somebody`, `something` or `somewhere`; the answer is the singular verb (`is`, `was`, `has`, `smells`), the distractor the plural one. | `Someone is waiting outside.` / is / are · `Something smells delicious in the kitchen.` / smells / smell |
| `any-no-pronouns` 12 form | A **negative** sentence with an `any-` compound (`anyone`, `anybody`, `anything`, `anywhere`); the distractor is the matching `no-` word (`no one`, `nobody`, `nothing`, `nowhere`), a double negative. Never a `some-` distractor. | `We aren't going anywhere today.` / anywhere / nowhere · `She doesn't need anything.` / anything / nothing |
| `should-shouldnt` 8 form | `should`/`shouldn't` + base. Distractors: `to`, `-s`, `-ing`, `-ed` after it. | `You should take some medicine.` / take / to take · `Should I call an ambulance?` / call / calls |
| `must-need-to` 12 form | `must`/`mustn't` + base; `need to`/`don't need to` + base. Distractors: `must to`, `mustn't to`, `don't needs to`, `don't need` + bare verb. No `have to` contrast. | `You must do your homework.` / do / to do · `They don't need to wait for anyone.` / need / needs · `You don't need to hurry.` / need to / need |

**`u7_l1` (Unit 7 Entertainment) — present perfect with since/for; present continuous for future arrangements**

| Sub-topic | What decides the answer, allowed distractors | Example rows |
| --- | --- | --- |
| `since-for` 12 form | Refinement 7. `since` + a point in time or a clause (`since I was five`, `since last summer`, `since yesterday`); `for` + a period (`for ten years`, `for a long time`). The swap is the distractor. Present perfect only. | `I've had this costume since I was five.` / since / for · `She has lived here for ten years.` / for / since |
| `how-long-have` 8 form | `How long` + have/has + subject + participle. Distractors: statement order (`you have had`), `have` for `has`, a base verb for a participle. Never `did`/`do` (a real, different question). | `How long have you had that costume?` / have you had / you have had · `How long has she lived here?` / has / have |
| `future-markers` 8 meaning | Refinement 2. Answer the present continuous (`are flying`), distractor a past simple (`flew`) or present perfect (`have flown`). | `We are flying to Aqaba tomorrow.` / are flying / flew · `I am visiting my granny next week.` / am visiting / visited |
| `future-continuous-form` 12 form | The book's «present continuous for future arrangements»: `am/is/are` + `-ing` + a future time (`tomorrow`, `tonight`, `next …`, `on Saturday`, `this weekend`). Distractors: missing be (`I going`), `aren't fly`, `Do you meeting`. | `I'm going to the ice rink tomorrow.` / I'm going / I going · `Are you meeting your cousin tonight?` / Are / Do |

**`u8_l1` (Unit 8 Awesome animals) — may/might/could/can't/must; first conditional**

| Sub-topic | What decides the answer, allowed distractors | Example rows |
| --- | --- | --- |
| `may-might-could` 8 form | `may`/`might`/`could` + base. Distractors: `to`, `-s`, a conjugated `be`. | `It may be a bird.` / be / to be · `It might rain this afternoon.` / rain / rains |
| `must-cant-deduction` 12 meaning | A clue clause, then `so`, then `must` or `can't` + be + adjective/noun. The answer is the one the clue forces; the distractor is the other. Only `must` and `can't` appear as answer or distractor (never `may`, `might`, `could`). | `He is always first, so he must be clever.` / must / can't · `She is crying, so she can't be happy.` / can't / must |
| `if-clause` 6 form | `if` + present simple. Distractors: `-s` with `you` (`If you touches`), `-ing`, `will` after `if` (`If you will touch`). | `If you touch a snake, it will bite you.` / touch / touches |
| `will-clause` 8 form | Result clause `will`/`won't` + base. Distractors keep `will`/`won't` and spoil the verb (`will bites`, `will to bite`, `won't gets`). Never a present simple or `would`. | `If it rains, we will stay at home.` / will stay / will stays · `If you give it water, it won't get thirsty.` / won't get / won't gets |
| `if-negatives-questions` 6 form | `If you don't …`, and questions with `if`. Distractors: `doesn't` with `you`, `will happens`, a question in statement order. | `If you don't feed it, it will die.` / don't feed / doesn't feed · `What will happen if you touch it?` / will happen / will happens |

Authoring rules, every item:

1. Nine words or fewer; one grammar point; what decides the answer is in the sentence.
2. In a `meaning` sub-topic the distractor is grammatical but a marker in the sentence rules it out (a reviewer must be able to say which word excludes it). If you cannot write the pinned number of such items for a sub-topic without a distractor that could fit real English, write fewer and **report the shortfall** instead of padding.
3. A `form` distractor is ungrammatical in standard English; never a form real English accepts. If a teacher could dispute a row, note it in your report.
4. `answer` appears exactly once as whole words, case-sensitive; trailing punctuation stays in `text` (the engine moves it to the distractor).
5. No name; no repeated `text` within a lesson; a twin (the sentence with the distractor in place) must never equal another true sentence of the lesson; no `text` equal (ignoring case and punctuation) to a sentence in the Grade 5, 8, 9 or 10 authored lessons (a test checks).
6. A question item whose distractor is a grammatical question in another word order is not written; the twin must be ungrammatical.
7. Vocabulary from the unit's own words and plain school words; few words outside the function-word list (they print on the form for the teacher). No digits.
8. Spread the rows: different subjects, verbs and nouns inside a sub-topic; no two rows that differ only in one noun (the engine's duplicate check is by exact text, a reviewer's is by feel).

Item helper (copy it into the new data file): `items(topic, kind, rows)` with `type Row = [text: string, answer: string, distractor: string]`.

---

### Task 1: Wiring, wording, and Semester 1 lessons u1_l1, u2_l1, u3_l1, u4_l1

**Files:**
- Create: `lib/curriculum/src/englishGrammarG6Items.ts`, `lib/curriculum/src/englishGrammarG6.ts`
- Modify: `lib/curriculum/src/englishGrammar.ts`, `lib/curriculum/src/englishGrammarReview.ts`, `lib/curriculum/scripts/grammar-sheet.ts`, `lib/curriculum/src/__tests__/englishAudioPlan.test.ts`
- Create tests: `lib/curriculum/src/__tests__/englishGrammarG6Items.test.ts`, `…/englishGrammarG6.test.ts`
- Generate: `docs/english-grammar-g6-review.html`, `docs/english-grammar-g6-sheet.md`

**Interfaces:**
- Consumes: `GrammarItem` (`englishGrammar.ts`), `GrammarUnit`, `hubLessonsForGrade`, `hubLesson`, `unitSentences`, `grammarUnit`, `grammarUnitsForGrade`, `allGrammarSpoken`, `offeredGrammar`, `renderGrammarSheet`, `renderGrammarReviewHtml`.
- Produces: `G6_ITEM_LESSONS` (4 entries now, 8 after Task 2, each `{ lessonId, statement, items }`); `GRAMMAR_UNITS_G6`; `NOT_COVERED_G6: Record<string, string[]>`; Grade 6 present in `GRAMMAR_UNITS`; `renderGrammarReviewHtml(6)` and `renderGrammarSheet(6)` working; the two generated Grade 6 documents.

- [ ] **Step 1: Write the failing tests.**

Create `lib/curriculum/src/__tests__/englishGrammarG6.test.ts`:

```ts
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { GRAMMAR_UNITS_G6, NOT_COVERED_G6 } from '../englishGrammarG6.ts';
import { offeredGrammar } from '../englishGrammar.ts';

const L = (u: string) => `kbl-g6-eng-${/^u[1-4]_/.test(u) ? 's1' : 's2'}-nccd-${u}`;
const IDS = ['u1_l1', 'u2_l1', 'u3_l1', 'u4_l1'].map(L);

describe('Grade 6 grammar units', () => {
  it('are the grammar lessons in hub order, all unsigned', () => {
    assert.deepEqual(GRAMMAR_UNITS_G6.map(u => u.lessonId), IDS);
    for (const u of GRAMMAR_UNITS_G6) {
      assert.equal(u.reviewedBy, null, u.lessonId);
      assert.equal(offeredGrammar(u.lessonId), null, u.lessonId);
      assert.deepEqual(u.patterns, []);
    }
  });
  it('have a not-covered note each, in plain text the form can print', () => {
    assert.deepEqual(Object.keys(NOT_COVERED_G6).sort(), [...IDS].sort());
    for (const id of IDS) {
      const notes = NOT_COVERED_G6[id]!;
      assert.ok(notes.length >= 3, id);
      for (const n of notes) {
        assert.ok(!/["&<>]/.test(n), `${id}: ${n}`);
        assert.ok(!/[ء-ي]و[A-Za-z]|(^|\s)و[A-Za-z]/.test(n), `${id}: «و» glued to an English word: ${n}`);
      }
    }
  });
});
```

Create `lib/curriculum/src/__tests__/englishGrammarG6Items.test.ts` with exactly this content:

```ts
/**
 * Grade 6 grammar on the authored lessons (docs/superpowers/specs/2026-12-25-english-corner-grammar-g6-design.md):
 * the lessons, their book statements, the item rules and the audio list. The wrongness of a distractor and the force of a
 * marker are a teacher's call on the printed form; these tests only catch a malformed item and the traps the spec names.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GRAMMAR_UNITS, allGrammarSpoken, grammarUnit, grammarUnitsForGrade, offeredGrammar, renderGrammarSheet, unitSentences } from '../englishGrammar.ts';
import { renderGrammarReviewHtml } from '../englishGrammarReview.ts';
import { G6_ITEM_LESSONS } from '../englishGrammarG6Items.ts';
import { G5_ITEM_LESSONS } from '../englishGrammarG5Items.ts';
import { G8_ITEM_LESSONS } from '../englishGrammarG8Items.ts';
import { G9_ITEM_LESSONS } from '../englishGrammarG9Items.ts';
import { G10_ITEM_LESSONS } from '../englishGrammarG10Items.ts';
import { GRAMMAR_ONLY_LESSONS, hubLesson, hubLessonsForGrade } from '../englishHub.ts';

const L = (u: string) => `kbl-g6-eng-${/^u[1-4]_/.test(u) ? 's1' : 's2'}-nccd-${u}`;
const FIRST = ['u1_l1', 'u2_l1', 'u3_l1', 'u4_l1'].map(L);
const sentencesOf = (id: string) => unitSentences(grammarUnit(id)!);
const rows = (u: string, topic: string) => sentencesOf(L(u)).filter(x => x.patternId === topic);
const ids = () => G6_ITEM_LESSONS.map(l => l.lessonId);
const pair = (x: { choose: { right: string; wrong: string } | null }) => `${x.choose!.right}|${x.choose!.wrong}`;
const norm = (s: string) => s.toLowerCase().replace(/[^a-z]/g, '');

/** topic: [size, kind] — the kind is pinned per sub-topic, so a meaning item cannot appear outside the topics meant for it. */
const SIZES: Record<string, Record<string, [number, 'form' | 'meaning']>> = {
  [L('u1_l1')]: { 'habit-vs-now-markers': [12, 'meaning'], 'present-simple-questions-negatives': [8, 'form'], 'present-continuous': [8, 'form'], 'state-verbs': [12, 'form'] },
  [L('u2_l1')]: { 'could-couldnt': [8, 'form'], 'had-to': [12, 'form'], 'adverbs-more-ly': [8, 'form'], 'short-and-irregular-adverbs': [12, 'form'] },
  [L('u3_l1')]: { who: [5, 'form'], where: [5, 'form'], 'that-which': [5, 'form'], when: [5, 'form'], 'past-continuous-form': [10, 'form'], 'past-continuous-questions-negatives': [10, 'form'] },
  [L('u4_l1')]: { 'have-has-participle': [8, 'form'], 'already-just-yet': [12, 'form'], 'sense-verbs-adjective': [12, 'form'], 'taste-like': [8, 'form'] },
};

/** The book's own Scope and sequence line per unit (see the plan's table); the test below reads the book back. */
const STATEMENTS: Record<string, string> = {
  [L('u1_l1')]: "Present simple and Present continuous; State verbs — e.g. I play volleyball after school. I'm sitting straight now. He prefers doing photography.",
  [L('u2_l1')]: "could/couldn't, had to/didn't have to; Comparative adverbs — e.g. We could write. We had to use a pen. It takes photos better.",
  [L('u3_l1')]: 'Relative pronouns; Past continuous — e.g. A stadium is a place where you can watch sports matches. What was she doing when it started to rain?',
  [L('u4_l1')]: "Present perfect with already, just and yet; Sense verbs — e.g. I've just swept the floor. It smells delicious.",
};

const bookText = (sem: 's1' | 's2') => {
  const d = JSON.parse(readFileSync(new URL(`../data/extracted/g6-eng-${sem}-student-book.json`, import.meta.url), 'utf8'));
  return norm(d.text.slice(3, 5).map((p: { text?: string }) => p.text ?? '').join(' '));
};

describe('Grade 6 authored lessons', () => {
  it('are the hub lessons in order, unsigned and offered to nobody', () => {
    assert.deepEqual(ids(), FIRST);
    for (const id of ids()) {
      assert.ok(hubLesson(id), id);
      assert.equal(hubLesson(id)!.grade, 6, id);
      assert.equal(grammarUnit(id)!.reviewedBy, null, id);
      assert.equal(offeredGrammar(id), null, id);
    }
  });

  it('leave the Grade 6 hub alone: eight lessons with words, none grammar-only', () => {
    assert.equal(hubLessonsForGrade(6).length, 8);
    for (const l of hubLessonsForGrade(6)) {
      assert.equal(!!l.grammarOnly, false, l.id);
      assert.equal(GRAMMAR_ONLY_LESSONS.includes(l.id), false, l.id);
    }
  });

  it("carry the book's statement for that lesson id", () => {
    for (const l of G6_ITEM_LESSONS) assert.equal(l.statement, STATEMENTS[l.lessonId], l.lessonId);
  });

  it("quote only grammar points and examples that are in that semester's scope and sequence", () => {
    for (const l of G6_ITEM_LESSONS) {
      const book = bookText(l.lessonId.includes('-s1-') ? 's1' : 's2');
      const [points, examples] = l.statement.split(' — e.g. ');
      assert.ok(points && examples, l.lessonId);
      for (const p of points.split('; ')) assert.ok(book.includes(norm(p)), `${l.lessonId}: point «${p}» is not in the book`);
      for (const e of examples.split(/(?<=[.?!])\s+/)) assert.ok(book.includes(norm(e)), `${l.lessonId}: example «${e}» is not in the book`);
    }
  });

  it('are 4 lessons and 160 items, 12 of them meaning-decided', () => {
    assert.equal(G6_ITEM_LESSONS.length, 4);
    assert.equal(G6_ITEM_LESSONS.reduce((n, l) => n + sentencesOf(l.lessonId).length, 0), 160);
    assert.equal(grammarUnitsForGrade(6).length, 4);
    const meaning = ids().flatMap(id => sentencesOf(id)).filter(x => x.kind === 'meaning').length;
    assert.equal(meaning, 12);
    assert.equal(meaning, Object.values(SIZES).flatMap(s => Object.values(s)).filter(([, k]) => k === 'meaning').reduce((n, [size]) => n + size, 0));
  });

  it('give 40 items a lesson in the pinned sub-topic sizes and kinds', () => {
    for (const [id, sizes] of Object.entries(SIZES)) {
      const s = sentencesOf(id);
      assert.equal(s.length, 40, id);
      for (const [topic, [size, kind]] of Object.entries(sizes)) {
        const own = s.filter(x => x.patternId === topic);
        assert.equal(own.length, size, `${id} ${topic}`);
        assert.ok(own.every(x => x.kind === kind), `${id} ${topic} must be ${kind}`);
      }
      assert.deepEqual([...new Set(s.map(x => x.patternId))].sort(), Object.keys(sizes).sort(), id);
    }
  });

  it('are buildable, picture-free, unique, digit-free and never a Yes or No', () => {
    for (const id of ids()) {
      const s = sentencesOf(id);
      const seen = new Set<string>();
      for (const x of s) {
        assert.ok(x.tokens.length >= 2 && x.tokens.length <= 9, `${id} ${x.text}`);
        assert.equal(x.build!.prompt, null, x.text);
        assert.equal(x.picture, null);
        assert.equal(x.yesNo, null);
        assert.ok(!/\d/.test(x.text), x.text);
        assert.ok(x.kind === 'form' || x.kind === 'meaning', x.text);
        assert.ok(!seen.has(x.text), `duplicate ${x.text}`);
        seen.add(x.text);
      }
      for (const x of s) assert.ok(!seen.has(x.claim!.falseText), `twin of «${x.text}» is a true sentence`);
    }
  });

  it('have a distractor that differs and a silent twin that differs from the sentence', () => {
    for (const id of ids()) for (const x of sentencesOf(id)) {
      assert.notEqual(x.choose!.right, x.choose!.wrong, x.text);
      assert.notEqual(x.claim!.falseText, x.text, x.text);
      assert.equal(x.claim!.voiced, false, x.text);
    }
  });

  it('copy no sentence of the Grade 5, 8, 9 or 10 authored lessons', () => {
    const other = new Set([...G5_ITEM_LESSONS, ...G8_ITEM_LESSONS, ...G9_ITEM_LESSONS, ...G10_ITEM_LESSONS].flatMap(l => l.items.map(i => norm(i.text))));
    for (const id of ids()) for (const x of sentencesOf(id)) assert.ok(!other.has(norm(x.text)), `${id}: «${x.text}» is already another grade's sentence`);
  });

  it('contain no capitalised name (only a sentence start, I, a family word or a place)', () => {
    const ok = new Set(['I', "I'm", "I'd", "I'll", "I've", 'Dad', 'Mum', 'TV', 'Jordan', 'Amman', 'Aqaba', 'Petra', 'Irbid', 'Sun', 'Moon', 'Earth', 'Mars', 'Saturday', 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays', 'Sundays', 'English', 'French', 'Arabic']);
    for (const id of ids()) for (const x of sentencesOf(id)) {
      x.tokens.forEach((t, i) => {
        const word = t.replace(/[.,?!]+$/, '');
        const startsSentence = i === 0 || /[.?!]$/.test(x.tokens[i - 1]);
        if (/^[A-Z]/.test(word) && !startsSentence) assert.ok(ok.has(word), `${id}: «${x.text}» has «${word}»`);
      });
    }
  });

  // ── Unit 1: Present simple and continuous, state verbs ─────────────────────────────────────────────
  it('decide the Simple against the Continuous by a habit word or a now word, never «after school», «always», «today» or a bare «now»', () => {
    const habit = /\b(every|usually|often|rarely|on (Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)days)\b/i;
    const now = /(Look!|Listen!|\bright now\b|\bat the moment\b)/i;
    const r = rows('u1_l1', 'habit-vs-now-markers');
    assert.equal(r.filter(x => habit.test(x.text)).length, 6);
    assert.equal(r.filter(x => now.test(x.text)).length, 6);
    for (const x of r) {
      assert.ok(habit.test(x.text) !== now.test(x.text), `exactly one kind of marker: ${x.text}`);
      assert.ok(!/\b(always|this week|after school|today|tonight)\b/i.test(x.text), x.text);
    }
  });

  it('test only state verbs whose progressive is plainly wrong, and never love, hate or have', () => {
    for (const x of rows('u1_l1', 'state-verbs')) {
      assert.ok(/\b(know|knows|prefer|prefers|like|likes|want|wants|need|needs|own|owns|understand|understands|believe|believes)\b/i.test(x.choose!.right), x.text);
      assert.ok(/\b(knowing|preferring|liking|wanting|needing|owning|understanding|believing)\b/i.test(x.choose!.wrong), `${x.text}: the distractor is a progressive`);
      assert.ok(!/\b(love|loves|hate|hates|have|has|loving|hating|having)\b/i.test(x.text + ' ' + x.claim!.falseText), x.text);
    }
  });

  it('never use «is read» or «are read» (a grammatical passive) in a Unit 1 twin', () => {
    for (const x of sentencesOf(L('u1_l1'))) assert.ok(!/\b(is|are|am) read\b/i.test(x.claim!.falseText), x.text);
  });

  // ── Unit 2: could, had to, comparative adverbs ─────────────────────────────────────────────────────
  it('never offer «more badly», which real English accepts', () => {
    for (const x of sentencesOf(L('u2_l1'))) assert.ok(!/\bmore badly\b/i.test(x.text + ' ' + x.claim!.falseText), x.text);
  });

  it('keep must and have to out of the could and had-to sub-topics', () => {
    for (const x of [...rows('u2_l1', 'could-couldnt'), ...rows('u2_l1', 'had-to')]) assert.ok(!/\b(must|mustn't)\b/i.test(x.text), x.text);
  });

  // ── Unit 3: relative pronouns, past continuous ─────────────────────────────────────────────────────
  it('pair each relative word only with a word that cannot stand there, and never offer which or that as a distractor', () => {
    const PAIRS: Record<string, [RegExp, RegExp]> = {
      who: [/^who$/, /^(where|when)$/],
      where: [/^where$/, /^(who|when)$/],
      'that-which': [/^(that|which)$/, /^(who|where)$/],
      when: [/^when$/, /^who$/],
    };
    for (const [topic, [right, wrong]] of Object.entries(PAIRS)) {
      for (const x of rows('u3_l1', topic)) {
        assert.ok(right.test(x.choose!.right), `${topic}: ${x.text}`);
        assert.ok(wrong.test(x.choose!.wrong), `${topic}: ${x.text}`);
      }
    }
  });

  it('never offer «was read» or «were read» in a Unit 3 twin', () => {
    for (const x of sentencesOf(L('u3_l1'))) assert.ok(!/\b(was|were) read\b/i.test(x.claim!.falseText), x.text);
  });

  // ── Unit 4: present perfect with already, just, yet; sense verbs ───────────────────────────────────
  it('pair already, just and yet only as already/yet, just/yet and yet/just, never with «hasn\'t … already»', () => {
    const OK = new Set(['already|yet', 'just|yet', 'yet|just']);
    for (const x of rows('u4_l1', 'already-just-yet')) {
      assert.ok(OK.has(pair(x)), `${x.text}: ${pair(x)}`);
      assert.ok(!/\b(hasn't|haven't|hadn't)\b[^.?!]*\balready\b/i.test(x.text + ' ' + x.claim!.falseText), x.text);
      if (x.choose!.right === 'yet') assert.ok(/n't|\?$/.test(x.text), `${x.text}: yet sits in a negative or a question`);
    }
  });

  it('give a sense verb an adjective, with its -ly adverb as the distractor, never good or well or an intensifier', () => {
    for (const x of rows('u4_l1', 'sense-verbs-adjective')) {
      assert.ok(/ly$/.test(x.choose!.wrong), `${x.text}: the distractor is an adverb`);
      assert.ok(!/\b(good|well|terribly|really|awfully|extremely|badly)\b/i.test(x.text + ' ' + x.claim!.falseText), x.text);
      assert.ok(/\b(smell|smells|taste|tastes|feel|feels|look|looks|sound|sounds)\b/i.test(x.text), x.text);
    }
  });

  it('never offer «of» or «as» against «like» in the taste-like sub-topic', () => {
    for (const x of rows('u4_l1', 'taste-like')) assert.ok(!/^(of|as|the same as)$/.test(x.choose!.wrong), x.text);
  });

  it('send true sentences to the audio list and no twin', () => {
    const spoken = new Set(allGrammarSpoken());
    for (const id of ids()) for (const x of sentencesOf(id)) {
      assert.ok(spoken.has(x.text), x.text);
      assert.ok(!spoken.has(x.claim!.falseText) || sentencesOf(id).some(y => y.text === x.claim!.falseText), `voiced twin ${x.claim!.falseText}`);
    }
  });

  it('are in GRAMMAR_UNITS under Grade 6', () => {
    for (const id of ids()) assert.ok(GRAMMAR_UNITS.some(u => u.lessonId === id), id);
    assert.equal(grammarUnitsForGrade(6).length, ids().length);
  });
});

describe('the Grade 6 teacher form', () => {
  const html = renderGrammarReviewHtml(6);
  const docs = (name: string) => readFileSync(new URL(`../../../../docs/${name}`, import.meta.url), 'utf8');
  it('equals the committed form and sheet', () => {
    assert.equal(docs('english-grammar-g6-review.html'), html);
    assert.equal(docs('english-grammar-g6-sheet.md'), renderGrammarSheet(6));
  });
  it("prints each lesson's book statement and the first check, the lesson id without a grade prefix, and a kind for every item", () => {
    for (const l of G6_ITEM_LESSONS) assert.ok(html.includes(l.statement.replace(/'/g, '&#39;')) || html.includes(l.statement), l.lessonId);
    assert.ok(html.includes('تأكدوا أولًا'));
    assert.ok(html.includes('الكلمات خارج قوائم المفردات'));
    assert.equal(html.split('class="unit"').length - 1, 4);
    assert.ok(html.includes('الصف السادس'));
    assert.ok(html.includes('>s1-nccd-u1_l1<'), 'the id shown without its kbl-g6-eng- prefix');
    assert.ok(html.includes('>s1-nccd-u4_l1<'));
    assert.ok(!html.includes('>kbl-g6-'), 'no un-stripped id');
    assert.equal((html.match(/<span class="kind kind-meaning"/g) ?? []).length, 12);
    assert.equal((html.match(/<span class="kind kind-form"/g) ?? []).length, 148);
  });
  it('names both semesters in its lead', () => {
    assert.ok(html.includes('الفصلان الأول والثاني'));
  });
  it('lists every sentence', () => {
    for (const id of ids()) for (const x of sentencesOf(id)) assert.ok(html.includes(x.text.replace(/'/g, '&#39;')) || html.includes(x.text), x.text);
  });
  it('never glues «و» to an English word in its printed text', () => {
    const text = html.replace(/<[^>]+>/g, '');
    const glued = text.match(/[ء-ي]و[A-Za-z]|(^|\s)و[A-Za-z]/g) ?? [];
    assert.deepEqual(glued, []);
  });
  it('leaves the other grades alone', () => {
    for (const g of [1, 2, 3, 4, 5, 8, 9, 10]) assert.equal(docs(`english-grammar-g${g}-review.html`), renderGrammarReviewHtml(g), `grade ${g}`);
  });
});
```

Also in `lib/curriculum/src/__tests__/englishAudioPlan.test.ts` (existing; line 51 title and line 59): change the title `'voices every grammar string only Grade 5, 8, 9 or 10 uses in the teen register'` to `'voices every grammar string only Grade 5, 6, 8, 9 or 10 uses in the teen register'`, `[5, 8, 9, 10].includes(g)` to `[5, 6, 8, 9, 10].includes(g)`, and the final message `Grade 5/8/9/10` to `Grade 5/6/8/9/10`.

- [ ] **Step 2: Run them to verify they fail.**

Run: `cd lib/curriculum && env -u R2_ACCESS_KEY_ID -u R2_BUCKET -u R2_ENDPOINT -u R2_SECRET_ACCESS_KEY node --experimental-strip-types --test src/__tests__/englishGrammarG6Items.test.ts src/__tests__/englishGrammarG6.test.ts`
Expected: FAIL (cannot find module `../englishGrammarG6Items.ts`).

- [ ] **Step 3: Create the data file with the first four lessons.**

`lib/curriculum/src/englishGrammarG6Items.ts` starts with a header comment in the style of `englishGrammarG8Items.ts` (what a distractor is, `form` / `meaning`, nine words, no names, `statement` is the book's own scope-and-sequence line, imports only types from the engine; spec path `docs/superpowers/specs/2026-12-25-english-corner-grammar-g6-design.md`), then:

```ts
import type { GrammarItem } from './englishGrammar.ts';

type Row = [text: string, answer: string, distractor: string];
const items = (topic: string, kind: GrammarItem['kind'], rows: Row[]): GrammarItem[] =>
  rows.map(([text, answer, distractor]) => ({ topic, kind, text, answer, distractor }));

const L = (s: string) => `kbl-g6-eng-${s}`;

export const G6_ITEM_LESSONS: { lessonId: string; statement: string; items: GrammarItem[] }[] = [
  {
    lessonId: L('s1-nccd-u1_l1'),
    statement: "Present simple and Present continuous; State verbs — e.g. I play volleyball after school. I'm sitting straight now. He prefers doing photography.",
    items: [
      // one comment per sub-topic stating what decides the answer, as in englishGrammarG8Items.ts
      ...items('habit-vs-now-markers', 'meaning', [ /* 12 rows: [text, answer, distractor] */ ]),
      ...items('present-simple-questions-negatives', 'form', [ /* 8 rows */ ]),
      ...items('present-continuous', 'form', [ /* 8 rows */ ]),
      ...items('state-verbs', 'form', [ /* 12 rows */ ]),
    ],
  },
  // u2_l1, u3_l1, u4_l1 in the same way, statements verbatim from the table above
];
```

Fill every `rows` array with the real sentences (the comments above only show where rows go; none may be left empty), following the contract tables and the authoring rules. Lesson order is the order of the contract tables. Statements are copied from the "What the books say" table.

- [ ] **Step 4: Create the units file.**

`lib/curriculum/src/englishGrammarG6.ts`:

```ts
/**
 * Grade 6 grammar for the English corner: the authored lessons, one per unit and each attached to the unit's own hub
 * lesson (spec: docs/superpowers/specs/2026-12-25-english-corner-grammar-g6-design.md), each a unit of hand-written items
 * from `englishGrammarG6Items.ts`. Nothing is pictured. Every unit ships `reviewedBy: null`: offered to nobody until a
 * teacher signs the printed form (`docs/english-grammar-g6-review.html`). `NOT_COVERED_G6` is what the form says is left out.
 *
 * Imports only types from the engine, and the hub (which does not import the engine): `englishGrammar.ts` imports this file.
 */
import type { GrammarUnit } from './englishGrammar.ts';
import { G6_ITEM_LESSONS } from './englishGrammarG6Items.ts';
import { hubLessonsForGrade } from './englishHub.ts';

const HUB_ORDER = new Map(hubLessonsForGrade(6).map((l, i) => [l.id, i]));

const UNITS_G6: GrammarUnit[] = G6_ITEM_LESSONS.map(l => ({ lessonId: l.lessonId, reviewedBy: null, patterns: [], slots: {}, items: l.items }) satisfies GrammarUnit);

/** In the book's order, so the sheet reads unit by unit. */
export const GRAMMAR_UNITS_G6: GrammarUnit[] = [...UNITS_G6].sort((a, b) => HUB_ORDER.get(a.lessonId)! - HUB_ORDER.get(b.lessonId)!);

const SHARED = [
  'لا صور ولا «نعم أم لا» في هذا الدرس: الجملة تُحدِّد الصيغة، والأسئلة عن القواعد لا عن المعلومات.',
  '«صح أم خطأ» صامت عمدًا: الجملة الخاطئة غير سليمة لغويًا فلا نُسمعها. «اختر الكلمة» و«رتّب الجملة» يقرآن الجملة الصحيحة بعد الإجابة.',
];

const L = (s: string) => `kbl-g6-eng-${s}`;

/** What a Grade 6 lesson does not cover, and why — printed on the teacher's form. One bullet per item, no `"`, `&`, `<` or `>`. */
export const NOT_COVERED_G6: Record<string, string[]> = {
  [L('s1-nccd-u1_l1')]: [
    ...SHARED,
    'نقطتا الكتاب: المضارع البسيط مقابل المستمر، وأفعال الحالة. المقابلة بين البسيط والمستمر تحسمها كلمة في الجملة: every day أو usually أو on Saturdays للعادة، وLook! أو Listen! أو right now أو at the moment للحظة الحالية. لم نستخدم after school ولا always ولا this week ولا today ولا now وحدها لأنها تقبل الصيغتين.',
    'أفعال الحالة تُختبر بأفعال لا تُستعمل مستمرة في الإنجليزية المعيارية فقط (know و prefer و like و want و need و own)؛ لم نستخدم love ولا hate ولا have لأن لها استعمالات مستمرة مقبولة.',
  ],
  [L('s1-nccd-u2_l1')]: [
    ...SHARED,
    "could و couldn't و had to و didn't have to مع المصدر بلا to بعد could؛ الخيارات الخاطئة كلها في الشكل (could to write وdidn't had to). لم نستخدم must ولا have to في هذا الدرس لأن الاختيار بينها وبين had to يقبل أكثر من إجابة.",
    'ظروف المقارنة: more + ظرف بـ ly (more quickly) والقصيرة (faster و harder) والشاذة (better و worse). لم نستخدم more badly لأنها مقبولة في الإنجليزية، ولا مقارنات بـ as … as.',
  ],
  [L('s1-nccd-u3_l1')]: [
    ...SHARED,
    'who للأشخاص و where للأماكن و that أو which للأشياء و when بعد كلمة وقت (the time when)؛ الخيار الخاطئ دائمًا كلمة لا تصلح مكانها (who لشيء، where لشخص). لم نستخدم which لشخص ولا that بعد اسم مكان لأن الإنجليزية تقبلهما في بعض الجمل.',
    'الماضي المستمر: was أو were مع -ing؛ الخيارات الخاطئة في المطابقة (I were) وغياب be وترتيب السؤال. لا اختيار بينه وبين الماضي البسيط في هذا الدرس لأن للجملة أحيانًا أكثر من صيغة صحيحة.',
  ],
  [L('s1-nccd-u4_l1')]: [
    ...SHARED,
    "المضارع التام: have أو has مع التصريف الثالث؛ الخيار الخاطئ فعل مصدر أو مطابقة خاطئة (She have). already و just في الإثبات و yet في النفي والسؤال، والأزواج المستعملة فقط already مقابل yet و just مقابل yet و yet مقابل just؛ لم نستخدم hasn't … already لأنها مقبولة.",
    'أفعال الحواس بعد صفة (smells delicious) والخيار الخاطئ الظرف (deliciously)؛ لم نستخدم good ولا well، ولا ظروف التوكيد مثل terribly و really، لأن هذه الأفعال تقبلها بمعنى آخر.',
  ],
};
```

(Task 2 adds the other four lessons' notes: see Task 2, Step 4.)

- [ ] **Step 5: Register the units in the engine.**

In `lib/curriculum/src/englishGrammar.ts`: add `import { GRAMMAR_UNITS_G6 } from './englishGrammarG6.ts';` after the `GRAMMAR_UNITS_G5` import (line 23) and change line 380 to `…, ...GRAMMAR_UNITS_G5, ...GRAMMAR_UNITS_G6, ...GRAMMAR_UNITS_G8, ...GRAMMAR_UNITS_G9, ...GRAMMAR_UNITS_G10];`.

- [ ] **Step 6: Wire the form.**

In `lib/curriculum/src/englishGrammarReview.ts`: add `import { NOT_COVERED_G6 } from './englishGrammarG6.ts';` and `import { G6_ITEM_LESSONS } from './englishGrammarG6Items.ts';` right after the `G5_ITEM_LESSONS` import; the `NOT_COVERED` map (line 46) gains `6: NOT_COVERED_G6,` between `5` and `8`; line 201's lookup becomes `[...G5_ITEM_LESSONS, ...G6_ITEM_LESSONS, ...G8_ITEM_LESSONS, ...G9_ITEM_LESSONS, ...G10_ITEM_LESSONS]`.

Insert this entry in `GRADE_COPY` immediately before the `  8: {` entry (line 431):

```ts
  6: {
    title: 'مراجعة قواعد الصف السادس',
    eyebrow: 'إقرأ · ركن اللغة الإنجليزية · الصف السادس',
    lead: (total, units) => `هذه مراجعة قواعد الصف السادس، الفصلان الأول والثاني: ${AR_DIGITS(units)} ${units > 10 ? 'درسًا' : 'دروس'}، درس لكل وحدة من وحدات الكتاب، وفي كل درس نقطتا القواعد اللتان يذكرهما جدول المحتوى (Scope and sequence) لتلك الوحدة. كُتبت الجمل واحدةً واحدة، ولكل جملة إجابتها الصحيحة وخيار مموِّه. الكتاب لا يعطي جمل تمارين، فكل جملة هنا كتبناها نحن، وتُراجَع هنا قبل أي ظهور لها. أغلب الجمل يختبر الشكل (مطابقة الفعل للفاعل، المصدر بعد الفعل المساعد، ترتيب الكلمات)، وبعضها يختبر الاختيار بين صيغتين بكلمة في الجملة نفسها (المضارع البسيط والمستمر، علامات المستقبل، must و can't)، فنوع المموِّه مطبوع لكل جملة: <b>form</b> غير سليم لغويًا، و <b>meaning</b> سليم لكن كلمة في الجملة نفسها تستبعده. لا صور في أي درس. <b>لن يرى الطلاب أي درس قبل أن توافقوا عليه</b>، وتظهر الأنشطة داخل أول درس مفردات في الوحدة، فلا يُضاف درس جديد إلى فهرس الركن.`,
    acts: `
      <div class="act"><b>اختر الكلمة</b>جملة فيها فراغ، وخياران: الإجابة الصحيحة أمام المموِّه، مثل <span dir="ltr">plays / is playing</span> أو <span dir="ltr">since / for</span>.</div>
      <div class="act"><b>رتّب الجملة</b>كلمات الجملة مبعثرة، ويرتّبها الطالب بالنقر. حتى ٩ كلمات.</div>
      <div class="act"><b>صح أم خطأ</b>تُعرض الجملة نفسها، أو توأمها الخاطئ باستبدال الإجابة بالمموِّه. <b>هذا النشاط صامت:</b> لا يُسمَع فيه أي جملة، صحيحة أو خاطئة، حتى لا يسمع الطالب إنجليزية خاطئة ولا يدل الصمت على الجواب.</div>
    `,
    checks: [
      'هل الجملة صحيحة لغويًا، وبالصيغة التي يدرّسها الكتاب؟',
      'هل نقطتا القواعد في كل درس تطابقان ما يذكره الكتاب لوحدته في جدول المحتوى؟ (يقول الكتاب بالإنجليزية في أول كل وحدة، وجداول القواعد في الصفحتين ٥٨ و٥٩.)',
      'في الجمل من نوع meaning: هل الكلمة المحدِّدة في الجملة تستبعد المموِّه فعلًا؟ وهل يمكن أن يقبل طالب جيد المموِّه؟',
      'هل أي مموِّه من نوع form مقبول أحيانًا في صفك؟',
      'في دروس المضارع البسيط والمستمر، والمضارع التام (already و just و yet و since و for)، وجمل المستقبل والشرط وجمل التخمين (must و can\'t): هل الجمل واضحة دون سياق أوسع؟',
      'في «الكلمات خارج قوائم المفردات»: وافقوا على الكلمات المناسبة للصف السادس واشطبوا الباقي.',
      'هل طول الجمل مناسب لـ «رتّب الجملة»؟',
    ],
    // YESNO_CSS is what styles the false twin (`.yn`) and the not-covered list; without it the twin wraps one word per line.
    extraCss: YESNO_CSS + `
  .kind { font-family: var(--latin); font-size: .82rem; border-radius: 6px; padding: 1px 8px; border: 1px solid var(--rule); }
  .kind-form { background: var(--wrong-bg); color: var(--wrong); }
  .kind-meaning { background: var(--tint); color: var(--teal); }
  .topic-row th { text-align: start; background: var(--tint); font-family: var(--latin); font-weight: 600; }
  .lesson-id { font-family: var(--latin); font-size: .8rem; color: var(--muted); font-weight: 400; }` + PRINT_FIT_CSS,
  },
```

In `lib/curriculum/scripts/grammar-sheet.ts`, line 28's grade list becomes `[1, 2, 3, 4, 5, 6, 8, 9, 10]`, and the header comment's «for Grades 1 to 5, 9 and 10» becomes «for Grades 1 to 6, 8, 9 and 10» (and its file list gains `src/englishGrammarG6.ts, src/englishGrammarG6Items.ts`).

- [ ] **Step 7: Generate the Grade 6 documents.**

Run: `pnpm --filter @workspace/curriculum run grammar-sheet`
Then `git status --short docs/` must show only the two new Grade 6 files as untracked and **no other** docs file modified (if another grade's form or sheet changes, stop and report).

- [ ] **Step 8: Run the tests and the type check.**

Run: `cd lib/curriculum && env -u R2_ACCESS_KEY_ID -u R2_BUCKET -u R2_ENDPOINT -u R2_SECRET_ACCESS_KEY node --experimental-strip-types --test "src/**/__tests__/**/*.test.ts"` and `npx tsc --noEmit -p .`
Expected: all pass, typecheck clean. Fix any failing item (a rule violation names the sentence). If an existing test outside the files named in this plan fails because it enumerates grades, change only that enumeration and say so in the report.

- [ ] **Step 9: Commit.**

```bash
git add lib/curriculum/src/englishGrammarG6Items.ts lib/curriculum/src/englishGrammarG6.ts lib/curriculum/src/englishGrammar.ts lib/curriculum/src/englishGrammarReview.ts lib/curriculum/scripts/grammar-sheet.ts lib/curriculum/src/__tests__/englishGrammarG6Items.test.ts lib/curriculum/src/__tests__/englishGrammarG6.test.ts lib/curriculum/src/__tests__/englishAudioPlan.test.ts docs/english-grammar-g6-review.html docs/english-grammar-g6-sheet.md
git diff --cached --stat
git commit -m "English corner: Grade 6 grammar, the four Semester 1 lessons (hidden until signed)"
```
(with the two trailer lines in the message)

---

### Task 2: Semester 2 lessons u5_l1, u6_l1, u7_l1, u8_l1, and the totals

**Files:**
- Modify: `lib/curriculum/src/englishGrammarG6Items.ts`, `lib/curriculum/src/englishGrammarG6.ts`
- Modify tests: `…/englishGrammarG6Items.test.ts`, `…/englishGrammarG6.test.ts`
- Regenerate: `docs/english-grammar-g6-review.html`, `docs/english-grammar-g6-sheet.md`

**Interfaces:**
- Consumes: Task 1's `G6_ITEM_LESSONS`, `GRAMMAR_UNITS_G6`, `NOT_COVERED_G6`, the `items` helper, the test file's `L`, `rows`, `pair`, `SIZES`, `STATEMENTS`.
- Produces: all eight lessons (320 items, 32 meaning); the form and sheet for all eight; `hubLessonsForGrade(6)` unchanged.

- [ ] **Step 1: Update the tests so they fail.**

In `englishGrammarG6.test.ts`: `IDS` becomes `['u1_l1', 'u2_l1', 'u3_l1', 'u4_l1', 'u5_l1', 'u6_l1', 'u7_l1', 'u8_l1'].map(L)`.

In `englishGrammarG6Items.test.ts`:

1. Add `const REST = ['u5_l1', 'u6_l1', 'u7_l1', 'u8_l1'].map(L);` and the order test becomes `assert.deepEqual(ids(), [...FIRST, ...REST]);`.
2. Add to `SIZES`:

```ts
  [L('u5_l1')]: { 'too-adjective': [8, 'form'], 'adjective-enough': [12, 'form'], 'passive-is-are': [12, 'form'], 'passive-by-agent': [8, 'form'] },
  [L('u6_l1')]: { 'someone-something-somewhere': [8, 'form'], 'any-no-pronouns': [12, 'form'], 'should-shouldnt': [8, 'form'], 'must-need-to': [12, 'form'] },
  [L('u7_l1')]: { 'since-for': [12, 'form'], 'how-long-have': [8, 'form'], 'future-markers': [8, 'meaning'], 'future-continuous-form': [12, 'form'] },
  [L('u8_l1')]: { 'may-might-could': [8, 'form'], 'must-cant-deduction': [12, 'meaning'], 'if-clause': [6, 'form'], 'will-clause': [8, 'form'], 'if-negatives-questions': [6, 'form'] },
```

3. Add to `STATEMENTS` the four Semester 2 statements, verbatim from the table.
4. Totals test: title «are 8 lessons and 320 items, 32 of them meaning-decided»; `G6_ITEM_LESSONS.length === 8`, items `320`, `grammarUnitsForGrade(6).length === 8`, meaning `32` (still equal to the pinned sum).
5. Add these guards (inside the first `describe`, before «send true sentences»):

```ts
  // ── Unit 5: too, enough, present passive ───────────────────────────────────────────────────────────
  it('put too before an adjective and enough after it, with «too much» or «enough» before it as the distractor, never «very» or «much too»', () => {
    for (const x of rows('u5_l1', 'too-adjective')) {
      assert.equal(x.choose!.right, 'too', x.text);
      assert.ok(/^(too much|enough)$/.test(x.choose!.wrong), x.text);
    }
    for (const x of rows('u5_l1', 'adjective-enough')) {
      assert.ok(/^\w+ enough$/.test(x.choose!.right), `${x.text}: the answer is adjective + enough`);
      assert.ok(/^enough \w+$/.test(x.choose!.wrong), `${x.text}: the distractor is enough + adjective`);
    }
    for (const x of sentencesOf(L('u5_l1'))) assert.ok(!/\b(much too|very)\b/i.test(x.text + ' ' + x.claim!.falseText), x.text);
  });

  it('never use «is read» or «are read» in a passive sentence or twin', () => {
    for (const x of sentencesOf(L('u5_l1'))) assert.ok(!/\b(is|are|am) read\b/i.test(x.text + ' ' + x.claim!.falseText), x.text);
  });

  it('keep «by» in the passive-by-agent answer and distractor, so the preposition is never the thing swapped', () => {
    for (const x of rows('u5_l1', 'passive-by-agent')) {
      assert.ok(/ by$/.test(x.choose!.right) && / by$/.test(x.choose!.wrong), x.text);
    }
  });

  // ── Unit 6: indefinite pronouns, should, must, need to ─────────────────────────────────────────────
  it('test a some- compound only through its singular verb', () => {
    for (const x of rows('u6_l1', 'someone-something-somewhere')) {
      assert.ok(/\b(someone|somebody|something|somewhere)\b/i.test(x.text), x.text);
      assert.ok(!/n't|\?$/.test(x.text), `${x.text}: a positive statement`);
    }
  });

  it('answer an any- compound in a negative sentence against its no- twin, and never offer a some- word', () => {
    for (const x of rows('u6_l1', 'any-no-pronouns')) {
      assert.ok(/^(anyone|anybody|anything|anywhere)$/.test(x.choose!.right), x.text);
      assert.ok(/^(no one|nobody|nothing|nowhere)$/.test(x.choose!.wrong), x.text);
      assert.ok(/n't|\bnot\b|\bnever\b/i.test(x.text), `${x.text}: a negative sentence`);
    }
    for (const x of sentencesOf(L('u6_l1'))) assert.ok(!/^(someone|somebody|something|somewhere)$/.test(x.choose!.wrong), x.text);
  });

  it('keep have to out of the must and need-to sub-topic', () => {
    for (const x of rows('u6_l1', 'must-need-to')) assert.ok(!/\bhave to\b/i.test(x.text), x.text);
  });

  // ── Unit 7: since, for, future arrangements ────────────────────────────────────────────────────────
  it('swap since and for only, in a present perfect, with no ago, weekday, month or meal', () => {
    for (const x of rows('u7_l1', 'since-for')) {
      assert.ok(pair(x) === 'since|for' || pair(x) === 'for|since', `${x.text}: ${pair(x)}`);
      assert.ok(/\b(have|has|haven't|hasn't)\b|'ve\b/i.test(x.text), `${x.text}: a present perfect`);
      assert.ok(!/\b(ago|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|January|February|March|April|May|June|July|August|September|October|November|December|breakfast|lunch|dinner)\b/i.test(x.text), x.text);
    }
  });

  it('keep how long in a present perfect question, with no did or do twin', () => {
    for (const x of rows('u7_l1', 'how-long-have')) {
      assert.ok(/^How long\b/.test(x.text), x.text);
      assert.ok(!/^How long (did|do|does)\b/i.test(x.claim!.falseText), x.text);
    }
  });

  it('decide a future arrangement by tomorrow or next …, with a past simple or present perfect distractor, never a present simple', () => {
    const marker = /\b(tomorrow|next (week|month|year|summer|Friday|weekend))\b/i;
    const pastOrPerfect = /^([a-z]+ed|flew|went|saw|ate|took|met|came|ran|swam|bought|did|had|made|sat|got|gave|wrote|drove|rode|sang|began|(have|has) [a-z]+)$/;
    for (const x of rows('u7_l1', 'future-markers')) {
      assert.ok(marker.test(x.text), x.text);
      assert.ok(!/\bon (Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day\b/i.test(x.text), `${x.text}: on <weekday> is not a marker`);
      assert.ok(pastOrPerfect.test(x.choose!.wrong), `${x.text}: «${x.choose!.wrong}» is not a past simple or present perfect`);
    }
  });

  it('give a future-arrangement sentence a be form, an -ing form and a future time', () => {
    for (const x of rows('u7_l1', 'future-continuous-form')) {
      assert.ok(/\b(am|is|are|Am|Is|Are|aren't|isn't)\b|'m\b|'re\b|'s\b/.test(x.text), x.text);
      assert.ok(/\b(tomorrow|tonight|next \w+|on (Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day|this (weekend|evening|afternoon))\b/i.test(x.text), x.text);
    }
  });

  // ── Unit 8: may/might/could, must/can't, first conditional ─────────────────────────────────────────
  it('never use would anywhere in the Unit 8 lesson', () => {
    for (const x of sentencesOf(L('u8_l1'))) assert.ok(!/\bwould\b/i.test(x.text + ' ' + x.claim!.falseText), x.text);
  });

  it('decide must against can\'t by a clue before «so», and use only those two words', () => {
    for (const x of rows('u8_l1', 'must-cant-deduction')) {
      assert.ok(pair(x) === "must|can't" || pair(x) === "can't|must", `${x.text}: ${pair(x)}`);
      assert.ok(/,\s*so\b/i.test(x.text), `${x.text}: a clue, then so`);
    }
  });

  it('keep will or won\'t in the will-clause distractor, so it is never a grammatical zero conditional', () => {
    for (const x of rows('u8_l1', 'will-clause')) {
      assert.ok(/^(will|won't)\b/.test(x.choose!.right), x.text);
      assert.ok(/\b(will|won't)\b/.test(x.choose!.wrong), `${x.text}: «${x.choose!.wrong}» must keep will or won't`);
    }
    for (const x of rows('u8_l1', 'if-clause')) assert.ok(/\bif\b/i.test(x.text), x.text);
  });
```

6. Form test: unit count `8`, kind counts `kind-meaning` `32` and `kind-form` `288`; add `>s2-nccd-u5_l1<` and `>s2-nccd-u8_l1<` to the id assertions.

- [ ] **Step 2: Run them to verify they fail.**

Run the two test files as in Task 1, Step 2.
Expected: FAIL (the four lessons are missing).

- [ ] **Step 3: Add the four lessons.**

Append the four lessons to `G6_ITEM_LESSONS` in `englishGrammarG6Items.ts` in the contract order, with real rows for every sub-topic. Statements verbatim from the table.

- [ ] **Step 4: Add the four notes.**

Add to `NOT_COVERED_G6` in `englishGrammarG6.ts` (same style, no `"&<>`, no glued «و»):

```ts
  [L('s2-nccd-u5_l1')]: [
    ...SHARED,
    'too قبل الصفة (too plain) و enough بعدها (formal enough)؛ الخيار الخاطئ too much قبل الصفة أو enough قبلها. لم نستخدم very ولا much too لأن الإنجليزية تقبلهما.',
    'المبني للمجهول المضارع: am أو is أو are مع التصريف الثالث (made of و used for و worn by)؛ الخيار الخاطئ فعل مصدر أو مطابقة خاطئة، وفي صفوف by يبقى by في الإجابة والمموِّه معًا. لم نستخدم read لأن is read تصح مبنيًا للمجهول.',
  ],
  [L('s2-nccd-u6_l1')]: [
    ...SHARED,
    'مع someone و something و somewhere يأتي الفعل مفردًا، والخيار الخاطئ جمعه. الاختيار بين some و any في الجمل المثبتة غير مشمول لأن السياق يقبل أحدهما أحيانًا.',
    "any في الجمل المنفية والخيار الخاطئ no المنفية مرتين (aren't going nowhere)؛ و should و must و need to مع المصدر بلا to (should take لا should to take). لم نستخدم have to مع must لأن الاختيار بينهما يقبل أكثر من إجابة.",
  ],
  [L('s2-nccd-u7_l1')]: [
    ...SHARED,
    'since مع نقطة زمنية (since I was five) و for مع مدة (for ten years)؛ التبديل بينهما خطأ دائمًا. لم نستخدم ago ولا اسم يوم أو شهر ولا وجبة (for lunch) لأن إحدى الصيغتين تصح فيها.',
    'علامات المستقبل (tomorrow و next week) تستبعد الماضي في صفوف meaning. لم نستخدم on Saturday لأن الماضي يقبلها، ولا نستخدم المضارع البسيط مموِّهًا لأنه مقبول في المواعيد المحددة.',
  ],
  [L('s2-nccd-u8_l1')]: [
    ...SHARED,
    "may و might و could مع المصدر بلا to؛ وفي صفوف must و can't تحسم الصيغةَ جملةُ الدليل قبل so، ولا نستخدم may أو might أو could مموِّهًا هنا لأنها تقبل الدليل نفسه.",
    'الجملة الشرطية الأولى: if مع المضارع البسيط و will مع المصدر في النتيجة. لم نستخدم would ولا المضارع البسيط في جملة النتيجة لأنهما شرطيان آخران مقبولان.',
  ],
```

- [ ] **Step 5: Regenerate the documents and run everything.**

Run: `pnpm --filter @workspace/curriculum run grammar-sheet`, then the full curriculum suite and `npx tsc --noEmit -p .` as in Task 1, Step 8. `git status --short docs/` must show only the two Grade 6 files modified.
Expected: all pass; the Grade 6 form lists eight lessons.

- [ ] **Step 6: Commit.**

```bash
git add lib/curriculum/src/englishGrammarG6Items.ts lib/curriculum/src/englishGrammarG6.ts lib/curriculum/src/__tests__/englishGrammarG6Items.test.ts lib/curriculum/src/__tests__/englishGrammarG6.test.ts docs/english-grammar-g6-review.html docs/english-grammar-g6-sheet.md
git diff --cached --stat
git commit -m "English corner: Grade 6 grammar, the four Semester 2 lessons and the totals"
```
(with the two trailer lines in the message)

---

### Task 3: The app plays them, and the form looks right

**Files:**
- Create: `artifacts/mobile/services/__tests__/englishGrammarG6ItemGames.test.ts`

**Interfaces:**
- Consumes: `grammarUnit`, `unitSentences`, `allGrammarSpoken` (`@workspace/curriculum/englishGrammar`); `buildChooseRound`, `buildSentenceRound`, `buildTrueFalseRound`, `grammarActivityAvailable`, `isSentenceBuilt`, `isSilentTrueFalse` (`../englishHub/games.ts`); `makeRng`.
- Produces: the app-side pin that Choose, Build and True or false are offered on all eight lessons, Yes or No on none, True or false silent.

- [ ] **Step 1: Write the test.**

`cp artifacts/mobile/services/__tests__/englishGrammarG8ItemGames.test.ts artifacts/mobile/services/__tests__/englishGrammarG6ItemGames.test.ts`, then edit with the Edit tool: the header comment («The eight authored Grade 6 lessons on the app side (spec: docs/superpowers/specs/2026-12-25-english-corner-grammar-g6-design.md): Choose, Build and True or false on hand-written items, no Yes or No, and a True or false that plays no sound. Each lives on the unit's existing words lesson; none is grammar-only.»), the lesson list, `assert.equal(LESSONS.length, 8)`, and every `Grade 8` in a describe or test title becomes `Grade 6`:

```ts
const LESSONS = ['u1_l1', 'u2_l1', 'u3_l1', 'u4_l1', 'u5_l1', 'u6_l1', 'u7_l1', 'u8_l1']
  .map(s => `kbl-g6-eng-${/^u[1-4]_/.test(s) ? 's1' : 's2'}-nccd-${s}`);
```

Everything else (rounds, silence, the audio list) stays.

- [ ] **Step 2: Run it.**

Run: `cd artifacts/mobile && node --experimental-strip-types --test services/__tests__/englishGrammarG6ItemGames.test.ts` (use the mobile package's own `pnpm test` line if this form fails to resolve `@workspace/curriculum`; the Grade 8 file shows the working form).
Expected: PASS (the data exists after Task 2).

- [ ] **Step 3: Browser check with temporary sign-offs.**

Run `pnpm run dev:mobile:web` (note the port it listens on), and in a browser at 390 px width, in Arabic and in English:
1. Edit `reviewedBy` of **two** Grade 6 units (one from each semester, e.g. `u1_l1` and `u7_l1`) in `lib/curriculum/src/englishGrammarG6.ts` to a local value with a comment `// LOCAL CHECK` (Edit tool; the units are built from `UNITS_G6`, so set it in the `.map` for those two ids).
2. Confirm: the Grade 6 index lists the same eight lessons before and after the edit; a signed lesson's page shows its grammar row with only Choose, Build and True or false, and an unsigned one shows none; a `meaning` sentence (u1 or u7) renders in Choose; no horizontal scroll; the lesson's words activities are unchanged.
3. Restore with `git checkout lib/curriculum/src/englishGrammarG6.ts` and confirm `grep -rc "LOCAL CHECK" lib/curriculum/src artifacts/mobile` is 0 everywhere. If the browser check cannot be run in the sandbox, say so in the report rather than skipping silently.

- [ ] **Step 4: Commit.**

```bash
git add artifacts/mobile/services/__tests__/englishGrammarG6ItemGames.test.ts
git diff --cached --stat
git commit -m "English corner: Grade 6 grammar is played correctly in the app"
```
(with the two trailer lines in the message)

---

### Task 4: Verify, document

**Files:**
- Modify: `docs/status-log.md`, `STATUS.md`, `docs/superpowers/specs/2026-12-25-english-corner-grammar-g6-design.md`

- [ ] **Step 1: Run what CI runs.**

`pnpm run typecheck`; curriculum `test` (with the `R2_*` variables unset as in Global Constraints) and `verify` (`pnpm --filter @workspace/curriculum run verify`); mobile `pnpm test`; api-server `pnpm build` then `pnpm test`. Every one passes except `r2.test.ts` if it fails here with and without this change. If `pnpm run typecheck` shows expo-router typed-route errors for screens this change does not touch, the gitignored `artifacts/mobile/.expo/types/router.d.ts` is stale: regenerate it by briefly running `CI=1 EXPO_OFFLINE=1 timeout 60 npx expo start --web --port 8099` in `artifacts/mobile`. Also confirm: `git diff origin/main -- lib/curriculum/src/englishHub.ts` is empty; `git diff origin/main --stat` lists no app source file, no server file, no schema or migration; `grep -rc "LOCAL CHECK" lib/curriculum/src artifacts/mobile` is 0 everywhere.

- [ ] **Step 2: Write up.**

Add an entry at the **top** of `docs/status-log.md` titled «Grade 6 grammar (both semesters) in the English corner — built, shown to nobody yet» with today's date, following the Grade 8 entry's structure («Grade 8 grammar (Semester 1) in the English corner — built, shown to nobody yet»): what was built (8 lessons, 320 items, 32 meaning / 288 form, one grammar lesson per unit attached to the unit's existing hub lesson, no hub change, the form and sheet); the sub-topics and sizes per lesson; **the nine refinements of the spec** and any sub-topic whose size or kind changed during the build and why; how the statements were checked (scope-and-sequence pages of the extracted student books, read back by a test); what was verified (the suites, the browser check or the reason it was not run) and what was **not** (no teacher has read any item, no child has played a round, no audio has been generated); the known limits (Grade 7 not in the hub; Welcome-unit grammar not covered; Grade 6 has no per-lesson statements, so the form quotes the unit's scope-and-sequence line); and what comes next (a teacher signs the printed form `docs/english-grammar-g6-review.html`, then a PR sets `reviewedBy` per lesson with a «ما الجديد» entry; then the audio for the grammar sentences and the speech check). Add one line at the top of `STATUS.md` «Recent changes» (`- <date> — Grade 6 grammar (both semesters) in the English corner — built, shown to nobody yet`), drop the oldest line if the list then holds 31, and bump «The log has N sections» (currently 423) by one. Set the spec's status line to «built; awaiting teacher sign-off».

- [ ] **Step 3: Commit and report.**

```bash
git add docs/status-log.md STATUS.md docs/superpowers/specs/2026-12-25-english-corner-grammar-g6-design.md
git diff --cached --stat
git commit -m "English corner: Grade 6 grammar write-up"
```
(with the two trailer lines in the message)

The controller then merges `origin/main`, resolves any `STATUS.md` / `docs/status-log.md` conflict (keep both sides, newest first), pushes, updates draft PR #1765's title and body (no «ما الجديد» entry: nothing is visible until a unit is signed), and waits for the user to say "merge it".
