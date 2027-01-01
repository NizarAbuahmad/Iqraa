# English corner: Grade 8 Semester 2 grammar — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give ten Grade 8 Semester 2 lessons grammar activities built from 400 hand-written items (40 a lesson), nine attached to their existing hub lessons and one (`u9_l4`) a new grammar-only hub lesson, every unit hidden until a teacher signs it off.

**Architecture:** Everything the Grade 6 and Grade 8 Semester 1 work built is reused unchanged: the authored-items engine (`GrammarUnit.items`, `unitSentences`, `kind: 'form' | 'meaning'`, silent True or false, `buildCap(8)` = 9), the grammar-only hub mechanism (`GRAMMAR_ONLY_LESSONS`, `hubLessonVisible`) and the generalised teacher form (`englishGrammarReview.ts`). New: a data file `englishGrammarG8S2Items.ts`; the existing `englishGrammarG8.ts` also builds the Semester 2 units and notes; Grade 8's one teacher form now covers both semesters.

**Tech Stack:** TypeScript, `node --test` (curriculum and mobile suites), the `grammar-sheet` script.

**Spec:** `docs/superpowers/specs/2027-01-01-english-corner-grammar-g8-s2-design.md` (approved 2027-01-01, draft PR #1848). Models: `docs/superpowers/plans/2026-12-25-english-corner-grammar-g6.md` and `…/2026-11-27-english-corner-grammar-g8-s1.md`; the files `lib/curriculum/src/englishGrammarG8Items.ts`, `englishGrammarG8.ts`, `englishGrammarG6Items.ts` and their tests.

## Global Constraints

- All ten units ship `reviewedBy: null`; no sign-off is ever committed (browser checks use temporary local sign-offs set with the Edit tool and restored with `git checkout <file>`; `grep -rc "LOCAL CHECK" lib/curriculum/src artifacts/mobile` must be 0 everywhere at the end).
- **`lib/curriculum/src/englishHub.ts` changes in exactly one way:** `GRAMMAR_ONLY_LESSONS` gains `'kbl-g8-eng-s2-nccd-u9_l4'` (Task 4) and its doc comment is updated. Grade 8 goes from 58 to 59 hub lessons.
- The Grade 1–6, 9 and 10 grammar sheets and forms and the four reading forms stay byte-identical (tests pin them). The Grade 8 sheet and form are regenerated and grow from 10 to 20 lessons; the Semester 1 pages keep their content.
- Every sentence is 9 words or fewer (`buildCap(8)` is 9), so Build always takes it whole.
- A distractor is `form` (ungrammatical in standard English) or `meaning` (grammatical but excluded by a word in the sentence itself). Never a form real English accepts. **`meaning` items exist only in three sub-topics:** `u7_l4` `future-marker` (14), `u9_l1` `mustnt-vs-dont-have-to` (14), `u10_l3` `perfect-vs-past-simple` (12): 40 `meaning` and 360 `form` in all.
- True or false on authored items is silent; false twins are never voiced (`allGrammarSpoken` omits them).
- No real or book-character name in any sentence; a family word (`Mum`, `Dad`) or a Jordanian place name (`Amman`, `Aqaba`, `Petra`, `Irbid`) is fine. Nothing religious, political or sensitive. No digits in a sentence.
- Arabic not-covered notes and form copy: no `"`, `&`, `<` or `>` in a note (the form does not escape runs); write the Arabic conjunction «و» with a space before an English word, never glued. A note printed on the form must be literally true of the data (a reviewer checks each claim against the rows).
- Extensionless relative imports do not work under `node --test`: use explicit `.ts`.
- No `sed -i`/`perl -pi` on source; use the Edit or Write tool. `git diff --stat` must show no `Bin N -> M bytes` line; new files must have no NUL bytes.
- Stage named paths only (never `git add -A` or `.`) and check `git diff --cached --stat` before each commit.
- Commits end with the two attribution trailer lines given in the session's instructions (`Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01D1TReadGL7F7nC91Wxx8ez`); no other model identifier appears in any file, commit message or PR.
- The Latin product name is «Iqrra» in copy; repo and package names stay Iqraa.
- Work on branch `ccr-d9db5f6c-mgwkuo` (draft PR #1848, which already holds the spec). Do not push from a subagent; the controller pushes.
- With the sandbox's `R2_*` variables set, `r2.test.ts` fails by design: run the curriculum suite with `env -u R2_ACCESS_KEY_ID -u R2_BUCKET -u R2_ENDPOINT -u R2_SECRET_ACCESS_KEY`. Never print or read any `.env` file or environment value.
- No «ما الجديد» entry in this change (nothing is visible until a unit is signed); the PR body says so.
- Do not run the audio generator (`english-audio`) in any mode.

## File Structure

- **Create `lib/curriculum/src/englishGrammarG8S2Items.ts`:** `G8S2_ITEM_LESSONS` (ten entries in hub order), a header comment, the `items(topic, kind, rows)` helper and `L(s)` = `` `kbl-g8-eng-s2-nccd-${s}` ``. Imports only types from the engine. Built lesson by lesson across Tasks 1–5.
- **Modify `lib/curriculum/src/englishGrammarG8.ts`:** build `UNITS_G8` from `[...G8_ITEM_LESSONS, ...G8S2_ITEM_LESSONS]` (the existing hub-order sort then puts Semester 1 before Semester 2); `NOT_COVERED_G8` gains one entry per Semester 2 lesson; the header comment names Semester 2.
- **Modify `lib/curriculum/src/englishGrammarReview.ts`:** import `G8S2_ITEM_LESSONS` and add it to the statement lookup in `renderAuthoredUnit` (line 205); reword `GRADE_COPY[8]` (line 459) for both semesters.
- **Modify `lib/curriculum/src/englishHub.ts`:** Task 4 only (see Global Constraints).
- **`lib/curriculum/src/englishGrammar.ts` and `lib/curriculum/scripts/grammar-sheet.ts` need no change** (Grade 8 is already in both).
- **Tests:** create `lib/curriculum/src/__tests__/englishGrammarG8S2Items.test.ts` and `artifacts/mobile/services/__tests__/englishGrammarG8S2ItemGames.test.ts`; update `…/englishGrammarG8.test.ts`, `…/englishGrammarG8Items.test.ts` (both semesters) and `…/englishHub.test.ts` (Task 4).
- **Generated:** `docs/english-grammar-g8-review.html`, `docs/english-grammar-g8-sheet.md` (regenerated each content task).
- **Docs:** top of `docs/status-log.md`, `STATUS.md` «Recent changes» line (and the log's section count), the spec's status line.

## What the books say, and how it is quoted

Each lesson's `statement` is `objectives[0]` of its lesson in `lib/curriculum/src/data/iqra_curriculum_g8_eng_sem2.json`, verbatim (a test reads it back). Straight apostrophes:

| Lesson | `statement` |
| --- | --- |
| `kbl-g8-eng-s2-nccd-u6_l1` | `I can use comparative and superlative adjectives to talk about people and objects.` |
| `kbl-g8-eng-s2-nccd-u6_l4` | `I can use too and (not) enough to talk about the quantity of something.` |
| `kbl-g8-eng-s2-nccd-u7_l1` | `I can use going to to talk about future intentions and plans.` |
| `kbl-g8-eng-s2-nccd-u7_l4` | `I can use the Present Continuous to talk about future plans and arrangements.` |
| `kbl-g8-eng-s2-nccd-u8_l1` | `I can use will/won't to make predictions about the future.` |
| `kbl-g8-eng-s2-nccd-u8_l3` | `I can use adverbs to talk about the way we do things.` |
| `kbl-g8-eng-s2-nccd-u9_l1` | `I can use must, mustn't, have to, don't have to to talk about necessity.` |
| `kbl-g8-eng-s2-nccd-u9_l4` | `I can use should and shouldn't to give an opinion or advice.` |
| `kbl-g8-eng-s2-nccd-u10_l1` | `I can use the Present Perfect to talk about experiences.` |
| `kbl-g8-eng-s2-nccd-u10_l3` | `I can use the Present Perfect to talk about past events that are important now.` |

## Refinements of the spec (they implement the spec's own rule, «never a distractor real English accepts»)

The spec's table names the traps; planning the rows showed a few more, so the contract below is slightly tighter than the spec in these places. Each is listed in the final report to the user.

1. **`u8_l3` `irregular-adverbs`** tests `well` / `good` and `fast` / `fastly` (8 + 6). `early` / `earlily` was dropped in the build: `earlily` is a listed word meaning «early». `hard` is not tested: its only distractor is `hardly`, a real word the spec bans (`hardly` appears nowhere in the lesson).
2. **`u9_l4` and `u8_l1`: the answer is never the modal.** Replacing `Should` (or `will`) by `Do` (or nothing) turns a true question into another grammatical one («Should I take…?» → «Do I take…?»). So the answer is the verb after the modal (`take` against `takes`) or `will`/`won't` + verb (`will rain` against `will rains`), and the twin always keeps the modal.
3. **`u10_l3` `already-just-yet`:** allowed pairs are exactly already/yet, just/yet and yet/just (spec rule 5). An `already` or `just` answer sits in a positive statement (no `?`, no negation) so that «Have you already…?» never appears; a `yet` answer is the last word of a negative sentence or a question, so that «hasn't just arrived» (grammatical) is never the twin.
4. **`u10_l1` `irregular-participles`** uses only the pairs in the guard's map (seen/saw, been/was, eaten/ate, gone/went, done/did, written/wrote, taken/took, ridden/rode, flown/flew, driven/drove, known/knew, given/gave, spoken/spoke, broken/broke, chosen/chose, worn/wore, grown/grew, thrown/threw, drawn/drew, fallen/fell); `got`, `forgot`, `drank`, `sang`, `swam`, `began` are out because the wrong form is attested in some varieties. `ever` and `never` are never swapped (spec rule 5).
5. **`u6_l1`:** `short-er-est` uses only the one-syllable adjectives in the guard's list (so `more tall` is plainly wrong and no adjective takes both forms); `more-most` only the long adjectives in its list; `irregular` pairs `better`/`worse`/`best`/`worst` with `gooder`, `goodest`, `badder`, `baddest`, `worser`, `more better`, `most best`, `more worse`, `most worst` (never `more good`, `more bad`, `farther`, `further`). A comparative row has `than`, a superlative row has `the`.
6. **`u6_l4`:** a `too much` / `too many` row puts the noun directly after the answer (uncountable list for `much`, plural for `many`); `enough-noun` sets `enough` + noun against `enough of` + the bare noun (noun + `enough` is archaic but grammatical, so it is never the distractor) and never uses `time`, `room`, `money`, `space`, `reason`, `courage`; `too-enough-adjective` is 6 rows `adjective enough` / `enough adjective` and 6 rows `too adjective` / `too much adjective`; never `very` or `much too`.
7. **`u8_l3` `adjective-or-adverb`:** the answer is the adjective, before a noun (`a careful driver`) or after `is/are/was/were/am`; never after a linking verb (`look`, `feel`, `seem`, `smell`, `taste`, `sound`), where the adverb is also grammatical.

## The content contract (Tasks 1 to 5)

Sub-topics, sizes and kinds (each lesson sums to 40; 400 in all; 40 `meaning`, 360 `form`). The sub-topic name is the item's `topic` and is printed on the teacher's form. The example rows only show the shape (`text` / answer / distractor); write your own and vary subjects, verbs and nouns inside a sub-topic.

**`u6_l1` (Unit 6) — comparative and superlative adjectives**

| Sub-topic | What decides the answer, allowed distractors | Example rows |
| --- | --- | --- |
| `short-er-est` 14 form | A one-syllable adjective (list in the guard), comparative or superlative; distractor `more`/`most` + adjective. A comparative row has `than`; a superlative row has `the`. | `This room is colder than mine.` / colder / more cold · `She is the tallest girl in class.` / tallest / most tall |
| `more-most` 14 form | A long adjective (list in the guard); answer `more`/`most` + adjective; distractor adjective + `er`/`est`. | `This film is more interesting than that one.` / more interesting / interestinger · `It is the most expensive shop in town.` / most expensive / expensivest |
| `irregular` 12 form | `better`, `worse`, `best`, `worst`; distractors per refinement 5. | `The weather is worse today than yesterday.` / worse / worser · `She is the best player in our team.` / best / goodest |

**`u6_l4` (Unit 6) — too and (not) enough**

| Sub-topic | What decides the answer, allowed distractors | Example rows |
| --- | --- | --- |
| `too-much-many` 14 form | Refinement 6: `too much` + uncountable noun, `too many` + plural noun, nothing between; the twin swaps them. | `There is too much traffic on this road.` / too much / too many · `We have too many books in our bag.` / too many / too much |
| `enough-noun` 14 form | `enough` + noun, positive, negative or question; distractor `enough of` + the bare noun (noun + `enough` is archaic but grammatical, so it is never used). | `We have enough chairs for everyone.` / enough chairs / enough of chairs · `There isn't enough water in the bottle.` / enough water / enough of water |
| `too-enough-adjective` 12 form (6 + 6) | Six rows `adjective enough` against `enough adjective`; six rows `too adjective` against `too much adjective`. | `She is tall enough to reach it.` / tall enough / enough tall · `The box is too heavy to lift.` / too heavy / too much heavy |

**`u7_l1` (Unit 7) — going to**

| Sub-topic | What decides the answer, allowed distractors | Example rows |
| --- | --- | --- |
| `be-going-to` 14 form | `am/is/are/isn't/aren't` + `going to`, agreeing with the subject; distractor the wrong be (the three tokens stay together). Never `will`, never `gonna`. | `We are going to visit Petra.` / are going to / is going to |
| `going-to-verb` 12 form | The bare verb after `going to`; distractor `-s`, `-ing`, `-ed`, an irregular past, or `to` + verb. The verb is an action (never `going to school`, `bed`, `work`). | `She is going to buy a new bag.` / buy / buys · `They are going to play tennis.` / play / to play |
| `questions-negatives` 14 form | Questions (`Are you going to…?`) and negatives (`isn't going to`); distractor the wrong be or `Do`/`Does`/`don't`/`doesn't` with `going to` (ungrammatical). | `Are you going to play football?` / Are / Do · `He isn't going to come today.` / isn't / doesn't |

**`u7_l4` (Unit 7) — Present Continuous for future plans**

| Sub-topic | What decides the answer, allowed distractors | Example rows |
| --- | --- | --- |
| `form` 14 form | `am/is/are` + `-ing` + a future time (`tomorrow`, `tonight`, `next …`, `on Saturday`, `this weekend`). Distractors: the wrong be, a missing be (`I meeting`), `am meet`. **Never a bare present simple** (`I meet Dad tomorrow` is grammatical for an arrangement). | `I am meeting Dad tomorrow.` / am meeting / meeting · `They are cooking dinner tonight.` / are cooking / is cooking |
| `questions-negatives` 12 form | `Am/Is/Are` + subject + `-ing`; `isn't/aren't/am not` + `-ing`, each with a future time. Distractor the wrong be or `Do`/`don't` with an `-ing` verb. | `Are you visiting your aunt tomorrow?` / Are / Do · `We aren't travelling next week.` / aren't / don't |
| `future-marker` 14 meaning | Answer `am/is/are` + `-ing`; distractor a past simple or a present perfect; `tomorrow` or `next week/month/year/summer/Friday/weekend` is in the sentence. Never `on Saturday`, never a present simple. | `We are flying to Aqaba tomorrow.` / are flying / flew · `She is visiting her granny next week.` / is visiting / visited |

**`u8_l1` (Unit 8) — will / won't**

| Sub-topic | What decides the answer, allowed distractors | Example rows |
| --- | --- | --- |
| `will-form` 14 form | `will` + bare verb; the distractor keeps `will` and spoils the verb (`-s`, `to`, `-ing`, `-ed`, irregular past). Never `would`, `going to` or a present simple. | `It will rain tomorrow.` / will rain / will rains · `I think she will win the game.` / will win / will wins |
| `wont` 12 form | `won't` + bare verb; the distractor keeps `won't`. | `It won't be cold tonight.` / won't be / won't being |
| `will-questions` 14 form | Refinement 2: the answer is the verb after `will` in a question; distractor the spoiled verb. | `Will it rain tomorrow?` / rain / rains · `What will you do next year?` / do / does |

**`u8_l3` (Unit 8) — adverbs of manner**

| Sub-topic | What decides the answer, allowed distractors | Example rows |
| --- | --- | --- |
| `ly-forms` 14 form | A `-ly` adverb after an action verb; distractor the adjective. Never `hardly`, `lately`, `nearly`, `friendly`, `early`. | `He drives carefully.` / carefully / careful · `She speaks quietly in class.` / quietly / quiet |
| `irregular-adverbs` 14 form | Refinement 1: `well` / `good` (8), `fast` / `fastly` (6); `early` / `earlily` is not used (`earlily` is a listed word). | `She sings well.` / well / good · `He runs fast.` / fast / fastly |
| `adjective-or-adverb` 12 form | Refinement 7: the adjective before a noun or after be; distractor the `-ly` adverb. | `She is a careful driver.` / careful / carefully · `The test was easy.` / easy / easily |

**`u9_l1` (Unit 9) — must, mustn't, have to, don't have to**

| Sub-topic | What decides the answer, allowed distractors | Example rows |
| --- | --- | --- |
| `must-forms` 12 form | `must`/`mustn't` + bare verb; answer the verb; distractor `to` + verb, `-s`, `-ing`, `-ed`. | `You must wear a helmet.` / wear / to wear · `We mustn't shout in the library.` / shout / shouting |
| `have-to-forms` 14 form | `have to`, `has to`, `don't/doesn't have to`, `Do/Does … have to`; distractor the wrong have/has, do/does, or a spoiled verb. No `must` in the row. | `She has to wake up early.` / has / have · `Does he have to work today?` / Does / Do · `He doesn't have to pay.` / doesn't / don't |
| `mustnt-vs-dont-have-to` 14 meaning | A clause stating the reason, then `, so`, then `mustn't` or `don't have to` + verb. The answer is the one the clause forces; the distractor is the other. Only these two words appear as answer or distractor. | `It is free, so you don't have to pay.` / don't have to / mustn't · `The paint is wet, so you mustn't touch it.` / mustn't / don't have to |

**`u9_l4` (Unit 9, grammar-only) — should and shouldn't**

| Sub-topic | What decides the answer, allowed distractors | Example rows |
| --- | --- | --- |
| `should-form` 14 form | `should` + bare verb; answer the verb; distractor `to` + verb, `-s`, `-ing`, `-ed`. | `You should drink more water.` / drink / to drink |
| `shouldnt` 12 form | `shouldn't` + bare verb; same distractors. | `You shouldn't eat too much sugar.` / eat / eats |
| `should-questions` 14 form | `Should` + subject + verb, and wh-words + `should`; answer the verb (refinement 2). | `Should I take an umbrella?` / take / takes · `What should we bring tomorrow?` / bring / brings |

**`u10_l1` (Unit 10) — Present Perfect for experiences**

| Sub-topic | What decides the answer, allowed distractors | Example rows |
| --- | --- | --- |
| `have-has-participle` 14 form (8 agreement + 6 spoiled participle) | Agreement rows: `have`/`has` against each other; spoiled rows: a regular participle against its base verb. | `I have visited Aqaba.` / have / has · `They have visited the castle.` / visited / visit |
| `irregular-participles` 14 form | Refinement 4: a participle from the map against its past simple. | `I have seen that film.` / seen / saw · `She has eaten all the bread.` / eaten / ate |
| `ever-never-form` 12 form | A sentence with `ever` (question) or `never` (statement); the twin keeps it and spoils the form (agreement or base verb); `ever` and `never` are never swapped. | `Has she ever ridden a horse?` / Has / Have · `We have never visited Irbid.` / visited / visit |

**`u10_l3` (Unit 10) — Present Perfect for past events that matter now**

| Sub-topic | What decides the answer, allowed distractors | Example rows |
| --- | --- | --- |
| `already-just-yet` 14 form | Refinement 3. | `I have just finished my homework.` / just / yet · `She has already eaten lunch.` / already / yet · `Have you finished the book yet?` / yet / just |
| `result-now` 14 form | A present perfect and a clause with `so`, `but` or `now` that states the result now; distractor the wrong have/has or a spoiled participle. | `She has hurt her foot, so she is resting.` / has / have |
| `perfect-vs-past-simple` 12 meaning | A finished-past marker (`yesterday`, `last night/week/month/year/summer/Friday`, `ago`) in the sentence; answer the past simple, distractor `have`/`has` + the participle agreeing with the subject. No `already`, `just`, `ever`, `never`, `yet`. | `She lost her bag yesterday.` / lost / has lost · `We visited Petra last year.` / visited / have visited |

Authoring rules, every item:

1. Nine words or fewer; one grammar point; what decides the answer is in the sentence.
2. In a `meaning` sub-topic the distractor is grammatical but a marker in the sentence rules it out (a reviewer must be able to say which word excludes it). If you cannot write the pinned number of such items for a sub-topic without a distractor that could fit real English, write fewer and **report the shortfall** instead of padding.
3. A `form` distractor is ungrammatical in standard English **in every plausible reading of the twin**: no word that can also be a noun or another part of speech (`had work`), no collective noun that takes a plural verb (`the class do`), no progressive an English speaker also says (`are you wanting`), no imperative reading (`Somebody call…`), no sentence that reads as a caption with a missing `be`, no place-dependent word («here»), and `for` is never read as «because». If a teacher could dispute a row, note it in your report.
4. `answer` appears exactly once as whole words, case-sensitive; trailing punctuation stays in `text` (the engine moves it to the distractor).
5. No name; no repeated `text` within the lesson or across the ten lessons; a twin (the sentence with the distractor in place) must never equal another true sentence of the lesson; no `text` equal (ignoring case and punctuation) to a sentence in the Grade 5, 6, 8 (Semester 1), 9 or 10 authored lessons (a test checks).
6. A question item whose distractor is a grammatical question in another word order is not written; the twin must be ungrammatical.
7. Vocabulary from the unit's own words and plain school words; few words outside the function-word list (they print on the form for the teacher). No digits.
8. Spread the rows: different subjects, verbs and nouns inside a sub-topic; no two rows that differ only in one noun.

Item helper (copy it into the new data file): `items(topic, kind, rows)` with `type Row = [text: string, answer: string, distractor: string]`.

---

### Task 1: Wiring, the new test file, and Unit 6 (u6_l1, u6_l4)

**Files:**
- Create: `lib/curriculum/src/englishGrammarG8S2Items.ts`, `lib/curriculum/src/__tests__/englishGrammarG8S2Items.test.ts`
- Modify: `lib/curriculum/src/englishGrammarG8.ts`, `lib/curriculum/src/englishGrammarReview.ts`, `lib/curriculum/src/__tests__/englishGrammarG8.test.ts`, `lib/curriculum/src/__tests__/englishGrammarG8Items.test.ts`
- Generate: `docs/english-grammar-g8-review.html`, `docs/english-grammar-g8-sheet.md`

**Interfaces:**
- Consumes: `GrammarItem`, `GrammarUnit` (`englishGrammar.ts`), `hubLessonsForGrade`, `hubLesson`, `unitSentences`, `grammarUnit`, `grammarUnitsForGrade`, `allGrammarSpoken`, `offeredGrammar`, `renderGrammarSheet`, `renderGrammarReviewHtml`.
- Produces: `G8S2_ITEM_LESSONS: { lessonId: string; statement: string; items: GrammarItem[] }[]` (2 entries now, 10 after Task 5); `GRAMMAR_UNITS_G8` (S1 then S2, hub order); `NOT_COVERED_G8` with Semester 2 keys; the new test file's `L`, `ALL`, `BUILT`, `SIZES`, `sentencesOf`, `rows`, `ids`, `pair`, `norm` (later tasks extend `BUILT` and add guard `it`s).

- [ ] **Step 1: Write the failing test file.**

Create `lib/curriculum/src/__tests__/englishGrammarG8S2Items.test.ts` with exactly this content:

```ts
/**
 * Grade 8 Semester 2 grammar on the authored lessons (docs/superpowers/specs/2027-01-01-english-corner-grammar-g8-s2-design.md):
 * the lessons, their book statements, the item rules and the audio list. The wrongness of a distractor and the force of a
 * marker are a teacher's call on the printed form; these tests only catch a malformed item and the traps the plan names.
 * BUILT lists the lessons written so far (each task appends its own, in hub order); SIZES pins all ten.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GRAMMAR_UNITS, allGrammarSpoken, grammarUnit, grammarUnitsForGrade, offeredGrammar, unitSentences } from '../englishGrammar.ts';
import { G8S2_ITEM_LESSONS } from '../englishGrammarG8S2Items.ts';
import { G5_ITEM_LESSONS } from '../englishGrammarG5Items.ts';
import { G6_ITEM_LESSONS } from '../englishGrammarG6Items.ts';
import { G8_ITEM_LESSONS } from '../englishGrammarG8Items.ts';
import { G9_ITEM_LESSONS } from '../englishGrammarG9Items.ts';
import { G10_ITEM_LESSONS } from '../englishGrammarG10Items.ts';
import { GRAMMAR_ONLY_LESSONS, hubLesson } from '../englishHub.ts';

const dataFile = () => JSON.parse(readFileSync(new URL('../data/iqra_curriculum_g8_eng_sem2.json', import.meta.url), 'utf8'));
const L = (s: string) => `kbl-g8-eng-s2-nccd-${s}`;

/** Every lesson of the plan, in hub order. BUILT is the prefix written so far. */
const ALL = ['u6_l1', 'u6_l4', 'u7_l1', 'u7_l4', 'u8_l1', 'u8_l3', 'u9_l1', 'u9_l4', 'u10_l1', 'u10_l3'];
const BUILT = ['u6_l1', 'u6_l4'];

/** topic: [size, kind] — the kind is pinned per sub-topic, so a meaning item cannot appear outside the topics meant for it. */
const SIZES: Record<string, Record<string, [number, 'form' | 'meaning']>> = {
  u6_l1: { 'short-er-est': [14, 'form'], 'more-most': [14, 'form'], irregular: [12, 'form'] },
  u6_l4: { 'too-much-many': [14, 'form'], 'enough-noun': [14, 'form'], 'too-enough-adjective': [12, 'form'] },
  u7_l1: { 'be-going-to': [14, 'form'], 'going-to-verb': [12, 'form'], 'questions-negatives': [14, 'form'] },
  u7_l4: { form: [14, 'form'], 'questions-negatives': [12, 'form'], 'future-marker': [14, 'meaning'] },
  u8_l1: { 'will-form': [14, 'form'], wont: [12, 'form'], 'will-questions': [14, 'form'] },
  u8_l3: { 'ly-forms': [14, 'form'], 'irregular-adverbs': [14, 'form'], 'adjective-or-adverb': [12, 'form'] },
  u9_l1: { 'must-forms': [12, 'form'], 'have-to-forms': [14, 'form'], 'mustnt-vs-dont-have-to': [14, 'meaning'] },
  u9_l4: { 'should-form': [14, 'form'], shouldnt: [12, 'form'], 'should-questions': [14, 'form'] },
  u10_l1: { 'have-has-participle': [14, 'form'], 'irregular-participles': [14, 'form'], 'ever-never-form': [12, 'form'] },
  u10_l3: { 'already-just-yet': [14, 'form'], 'result-now': [14, 'form'], 'perfect-vs-past-simple': [12, 'meaning'] },
};

const sentencesOf = (id: string) => unitSentences(grammarUnit(id)!);
const rows = (u: string, topic: string) => sentencesOf(L(u)).filter(x => x.patternId === topic);
const ids = () => G8S2_ITEM_LESSONS.map(l => l.lessonId);
const pair = (x: { choose: { right: string; wrong: string } | null }) => `${x.choose!.right}|${x.choose!.wrong}`;
const norm = (s: string) => s.toLowerCase().replace(/[^a-z]/g, '');
/** The words of a true sentence, lower-cased and without end punctuation. */
const wordsOf = (text: string) => text.split(/\s+/).map(w => w.replace(/[.,?!]+$/, '').toLowerCase());

describe('Grade 8 Semester 2 authored lessons', () => {
  it('are the hub lessons in order, unsigned and offered to nobody', () => {
    assert.deepEqual(BUILT, ALL.slice(0, BUILT.length), 'BUILT is a prefix of the ten lessons, in hub order');
    assert.deepEqual(ids(), BUILT.map(L));
    for (const id of ids()) {
      assert.ok(hubLesson(id), id);
      assert.equal(hubLesson(id)!.grade, 8, id);
      assert.equal(grammarUnit(id)!.reviewedBy, null, id);
      assert.equal(offeredGrammar(id), null, id);
    }
  });

  it('make only the should and shouldn\'t lesson grammar-only, and the rest lessons with words', () => {
    const grammarOnly = (id: string) => id === L('u9_l4');
    for (const id of ids()) {
      assert.equal(!!hubLesson(id)!.grammarOnly, grammarOnly(id), id);
      assert.equal(GRAMMAR_ONLY_LESSONS.includes(id), grammarOnly(id), id);
    }
  });

  it("carry the book's own statement for that lesson id", () => {
    for (const l of G8S2_ITEM_LESSONS) {
      const key = l.lessonId.replace(/^.*-nccd-/, '');
      const lesson = dataFile().units.flatMap((u: any) => u.lessons).find((x: any) => x.id === key);
      assert.equal(lesson?.objectives?.[0], l.statement, l.lessonId);
    }
  });

  it('are 40 items a lesson, and the meaning-decided ones are exactly the pinned ones', () => {
    assert.equal(G8S2_ITEM_LESSONS.length, BUILT.length);
    const all = ids().flatMap(id => sentencesOf(id));
    assert.equal(all.length, 40 * BUILT.length);
    assert.equal(grammarUnitsForGrade(8).length, G8_ITEM_LESSONS.length + BUILT.length);
    const pinnedMeaning = BUILT.flatMap(u => Object.values(SIZES[u]!)).filter(([, k]) => k === 'meaning').reduce((n, [size]) => n + size, 0);
    assert.equal(all.filter(x => x.kind === 'meaning').length, pinnedMeaning);
  });

  it('give 40 items a lesson in the pinned sub-topic sizes and kinds', () => {
    for (const u of BUILT) {
      const id = L(u);
      const s = sentencesOf(id);
      assert.equal(s.length, 40, id);
      for (const [topic, [size, kind]] of Object.entries(SIZES[u]!)) {
        const own = s.filter(x => x.patternId === topic);
        assert.equal(own.length, size, `${id} ${topic}`);
        assert.ok(own.every(x => x.kind === kind), `${id} ${topic} must be ${kind}`);
      }
      assert.deepEqual([...new Set(s.map(x => x.patternId))].sort(), Object.keys(SIZES[u]!).sort(), id);
    }
  });

  it('are buildable, picture-free, unique, digit-free and never a Yes or No', () => {
    const seenAll = new Set<string>();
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
        assert.ok(!seenAll.has(norm(x.text)), `${x.text} is in another Semester 2 lesson too`);
        seen.add(x.text);
        seenAll.add(norm(x.text));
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

  it('copy no sentence of the Grade 5, 6, 8 (Semester 1), 9 or 10 authored lessons', () => {
    const other = new Set([...G5_ITEM_LESSONS, ...G6_ITEM_LESSONS, ...G8_ITEM_LESSONS, ...G9_ITEM_LESSONS, ...G10_ITEM_LESSONS].flatMap(l => l.items.map(i => norm(i.text))));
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

  // ── u6_l1: comparative and superlative adjectives ──────────────────────────────────────────────────
  it('u6_l1: short adjectives take -er/-est against more/most, from a list with no adjective that takes both', () => {
    const SHORT = new Set(['tall', 'short', 'cold', 'fast', 'big', 'long', 'old', 'young', 'small', 'cheap', 'warm', 'cool', 'hot', 'slow', 'high', 'low', 'new', 'thin', 'wide', 'safe', 'large', 'strong', 'weak', 'dark', 'deep', 'light', 'hard']);
    for (const x of rows('u6_l1', 'short-er-est')) {
      assert.ok(/^\w+(er|est)$/.test(x.choose!.right), `${x.text}: the answer is an -er or -est form`);
      assert.ok(/^(more|most) \w+$/.test(x.choose!.wrong), `${x.text}: the distractor is more or most + adjective`);
      const base = x.choose!.right.replace(/(est|er)$/, '');
      assert.ok(SHORT.has(base) || SHORT.has(base.slice(0, -1)) || SHORT.has(base + 'e'), `${x.text}: «${base}» is not in the short-adjective list`);
    }
  });

  it('u6_l1: long adjectives take more/most against a doubled -er/-est form, from a list', () => {
    const LONG = new Set(['expensive', 'beautiful', 'interesting', 'dangerous', 'comfortable', 'difficult', 'important', 'popular', 'delicious', 'exciting', 'boring', 'crowded', 'useful', 'famous', 'modern']);
    for (const x of rows('u6_l1', 'more-most')) {
      assert.ok(/^(more|most) \w+$/.test(x.choose!.right), x.text);
      const adj = x.choose!.right.split(' ')[1]!;
      assert.ok(LONG.has(adj), `${x.text}: «${adj}» is not in the long-adjective list`);
      assert.ok(x.choose!.wrong.startsWith(adj) && /(er|est)$/.test(x.choose!.wrong), `${x.text}: the distractor is the adjective + er/est`);
    }
  });

  it('u6_l1: irregular forms are set against doubled forms, never farther or further', () => {
    const WRONG = new Set(['gooder', 'goodest', 'badder', 'baddest', 'worser', 'more better', 'most best', 'more worse', 'most worst']);
    for (const x of rows('u6_l1', 'irregular')) {
      assert.ok(/^(better|best|worse|worst)$/.test(x.choose!.right), x.text);
      assert.ok(WRONG.has(x.choose!.wrong), `${x.text}: «${x.choose!.wrong}»`);
    }
    for (const x of sentencesOf(L('u6_l1'))) assert.ok(!/\b(farther|further|farthest|furthest)\b/i.test(x.text + ' ' + x.claim!.falseText), x.text);
  });

  it('u6_l1: a comparative has «than» and a superlative has «the»', () => {
    for (const x of sentencesOf(L('u6_l1'))) {
      const r = x.choose!.right;
      const comparative = /^more\b/.test(r) || /er$/.test(r) || r === 'worse';
      assert.ok(comparative ? /\bthan\b/i.test(x.text) : /\bthe\b/i.test(x.text), x.text);
    }
  });

  // ── u6_l4: too and (not) enough ─────────────────────────────────────────────────────────────────────
  it('u6_l4: «too much» goes before an uncountable noun and «too many» before a plural, with nothing between', () => {
    const UNCOUNT = new Set(['water', 'traffic', 'homework', 'noise', 'rice', 'bread', 'milk', 'cheese', 'sugar', 'salt', 'rain', 'snow', 'music', 'pollution', 'smoke', 'dust', 'sand', 'information', 'furniture', 'luggage', 'advice', 'juice', 'butter', 'meat', 'oil', 'heat']);
    const PLURAL = new Set(['people', 'children', 'men', 'women', 'feet', 'teeth', 'mice']);
    for (const x of rows('u6_l4', 'too-much-many')) {
      assert.ok(pair(x) === 'too much|too many' || pair(x) === 'too many|too much', `${x.text}: ${pair(x)}`);
      const t = wordsOf(x.text);
      const i = t.findIndex((w, k) => w === 'too' && (t[k + 1] === 'much' || t[k + 1] === 'many'));
      assert.ok(i >= 0, x.text);
      const noun = t[i + 2] ?? '';
      if (t[i + 1] === 'much') assert.ok(UNCOUNT.has(noun), `${x.text}: «${noun}» is not in the uncountable list`);
      else assert.ok(/s$/.test(noun) || PLURAL.has(noun), `${x.text}: «${noun}» is not a plural`);
    }
  });

  it('u6_l4: «enough» goes before the noun, swapped in the twin, and never with a noun that says «time enough»', () => {
    for (const x of rows('u6_l4', 'enough-noun')) {
      assert.ok(/^enough \w+$/.test(x.choose!.right), x.text);
      assert.equal(x.choose!.wrong, x.choose!.right.split(' ').reverse().join(' '), x.text);
      assert.ok(!/\b(time|room|money|space|reason|courage)\b/i.test(x.text), x.text);
    }
  });

  it('u6_l4: the adjective rows are six «adjective enough» and six «too adjective», never «very» or «much too»', () => {
    const r = rows('u6_l4', 'too-enough-adjective');
    const enoughRows = r.filter(x => /^\w+ enough$/.test(x.choose!.right) && x.choose!.wrong === `enough ${x.choose!.right.split(' ')[0]}`);
    const tooRows = r.filter(x => /^too \w+$/.test(x.choose!.right) && x.choose!.wrong === `too much ${x.choose!.right.split(' ')[1]}`);
    assert.equal(enoughRows.length, 6);
    assert.equal(tooRows.length, 6);
    for (const x of sentencesOf(L('u6_l4'))) assert.ok(!/\b(very|much too)\b/i.test(x.text + ' ' + x.claim!.falseText), x.text);
  });

  // ── the audio list and the registry ─────────────────────────────────────────────────────────────────
  it('send true sentences to the audio list and no twin', () => {
    const spoken = new Set(allGrammarSpoken());
    for (const id of ids()) for (const x of sentencesOf(id)) {
      assert.ok(spoken.has(x.text), x.text);
      assert.ok(!spoken.has(x.claim!.falseText) || sentencesOf(id).some(y => y.text === x.claim!.falseText), `voiced twin ${x.claim!.falseText}`);
    }
  });

  it('are in GRAMMAR_UNITS under Grade 8', () => {
    for (const id of ids()) assert.ok(GRAMMAR_UNITS.some(u => u.lessonId === id), id);
  });
});
```

Update the two existing Grade 8 test files so they cover both semesters (they must still pass with only two Semester 2 lessons built, so every count is derived from the data):

In `lib/curriculum/src/__tests__/englishGrammarG8.test.ts`: add `import { G8S2_ITEM_LESSONS } from '../englishGrammarG8S2Items.ts';` and change the `IDS` line to

```ts
const IDS = [
  ...['u1_l1', 'u1_l3', 'u2_l1', 'u2_l3', 'u3_l1', 'u3_l4', 'u4_l1', 'u4_l3', 'u5_l1', 'u5_l4'].map(s => `kbl-g8-eng-s1-nccd-${s}`),
  ...G8S2_ITEM_LESSONS.map(l => l.lessonId),
];
```

In `lib/curriculum/src/__tests__/englishGrammarG8Items.test.ts`: import `G8S2_ITEM_LESSONS` from `'../englishGrammarG8S2Items.ts'`, then (keeping every other line) change:
1. the test «are 10 lessons and 400 items…»: `assert.equal(grammarUnitsForGrade(8).length, 10);` becomes `assert.equal(grammarUnitsForGrade(8).length, 10 + G8S2_ITEM_LESSONS.length);`;
2. «are in GRAMMAR_UNITS under Grade 8»: `assert.equal(grammarUnitsForGrade(8).length, ids().length);` becomes `assert.equal(grammarUnitsForGrade(8).length, ids().length + G8S2_ITEM_LESSONS.length);`;
3. in «the Grade 8 teacher form», define `const BOTH = [...G8_ITEM_LESSONS, ...G8S2_ITEM_LESSONS];` and `const allSentences = () => BOTH.flatMap(l => sentencesOf(l.lessonId));`, then: the statement loop runs over `BOTH`; the unit count is `10 + G8S2_ITEM_LESSONS.length`; add `assert.ok(html.includes('>s2-nccd-u6_l1<'));`; the two kind counts become `allSentences().filter(x => x.kind === 'meaning').length` and `allSentences().filter(x => x.kind === 'form').length`; the test «names Semester 1 in its lead» becomes «names both semesters in its lead» asserting `html.includes('الفصلان الأول والثاني')` (and nothing else); «lists every sentence» iterates `allSentences()`.

- [ ] **Step 2: Run them to verify they fail.**

Run: `cd lib/curriculum && env -u R2_ACCESS_KEY_ID -u R2_BUCKET -u R2_ENDPOINT -u R2_SECRET_ACCESS_KEY node --experimental-strip-types --test src/__tests__/englishGrammarG8S2Items.test.ts src/__tests__/englishGrammarG8.test.ts src/__tests__/englishGrammarG8Items.test.ts`
Expected: FAIL (cannot find module `../englishGrammarG8S2Items.ts`).

- [ ] **Step 3: Create the data file with the first two lessons.**

`lib/curriculum/src/englishGrammarG8S2Items.ts` starts with a header comment in the style of `englishGrammarG8Items.ts` (what a distractor is, `form` / `meaning`, nine words, no names, `statement` is the book's own `objectives[0]`, imports only types from the engine; spec path `docs/superpowers/specs/2027-01-01-english-corner-grammar-g8-s2-design.md`), then:

```ts
import type { GrammarItem } from './englishGrammar.ts';

type Row = [text: string, answer: string, distractor: string];
const items = (topic: string, kind: GrammarItem['kind'], rows: Row[]): GrammarItem[] =>
  rows.map(([text, answer, distractor]) => ({ topic, kind, text, answer, distractor }));

const L = (s: string) => `kbl-g8-eng-s2-nccd-${s}`;

export const G8S2_ITEM_LESSONS: { lessonId: string; statement: string; items: GrammarItem[] }[] = [
  {
    lessonId: L('u6_l1'),
    statement: 'I can use comparative and superlative adjectives to talk about people and objects.',
    items: [
      // one comment per sub-topic stating what decides the answer, as in englishGrammarG8Items.ts
      ...items('short-er-est', 'form', [ /* 14 rows: [text, answer, distractor] */ ]),
      ...items('more-most', 'form', [ /* 14 rows */ ]),
      ...items('irregular', 'form', [ /* 12 rows */ ]),
    ],
  },
  // u6_l4 in the same way (statement verbatim from the table)
];
```

Fill every `rows` array with real sentences following the contract tables and the authoring rules (the comments only show where rows go; none may be left empty).

- [ ] **Step 4: Extend the units file.**

In `lib/curriculum/src/englishGrammarG8.ts`: add `import { G8S2_ITEM_LESSONS } from './englishGrammarG8S2Items.ts';` after the `G8_ITEM_LESSONS` import; change the header comment's first sentence to «the authored Semester 1 and Semester 2 lessons (specs: …g8-s1-design.md, …g8-s2-design.md)»; change `UNITS_G8` to `[...G8_ITEM_LESSONS, ...G8S2_ITEM_LESSONS].map(…)` (same body); add `const L2 = (s: string) => `kbl-g8-eng-s2-nccd-${s}`;` after `L`; and add to `NOT_COVERED_G8` (after the `u5_l4` entry) these two entries (each keeps `...SHARED` first; write the notes so every claim is literally true of your rows, adjusting the wording if needed):

```ts
  [L2('u6_l1')]: [...SHARED, 'الصفات القصيرة تأخذ er و est (taller و the tallest) والطويلة تأخذ more و most (more expensive)؛ الخيار الخاطئ في الأولى more أو most قبل الصفة القصيرة، وفي الثانية er أو est بعد الصفة الطويلة. لم نستخدم صفات تقبل الصيغتين مثل clever و quiet و simple و happy.', 'الصيغ الشاذة better و worse و best و worst مقابل gooder و badder وما شابههما من صيغ غير مقبولة. لم نستخدم farther ولا further، ولا more good أو more bad لأنهما تقبلان في بعض الجمل. في جمل المقارنة كلمة than وفي جمل التفضيل كلمة the.'],
  [L2('u6_l4')]: [...SHARED, 'too much مع اسم غير معدود و too many مع جمع، والاسم يلي الكلمتين مباشرة؛ الخيار الخاطئ هو الأخرى. enough قبل الاسم (enough chairs لا chairs enough)، وبعد الصفة (tall enough)، و too قبل الصفة مقابل too much. لم نستخدم very ولا much too.', 'لم نستخدم أسماء مثل time و room و money لأن enough تأتي بعدها في تعبيرات ثابتة (time enough).'],
```

- [ ] **Step 5: Wire the form.**

In `lib/curriculum/src/englishGrammarReview.ts`: add `import { G8S2_ITEM_LESSONS } from './englishGrammarG8S2Items.ts';` right after the `G8_ITEM_LESSONS` import (line 24); add `...G8S2_ITEM_LESSONS` after `...G8_ITEM_LESSONS` in the statement lookup (line 205). In `GRADE_COPY[8]` (line 459) replace `lead` with

```ts
    lead: (total, units) => `هذه مراجعة قواعد الصف الثامن، الفصلان الأول والثاني: ${AR_DIGITS(units)} ${units > 10 ? 'درسًا' : 'دروس'} كُتبت جملها واحدةً واحدة، لكل جملة إجابتها الصحيحة وخيار مموِّه. الكتاب يعطي هدفًا لكل درس دون جمل نموذجية، فكل جملة هنا كتبناها نحن، وتُراجَع هنا قبل أي ظهور لها. أغلب الجمل يختبر الشكل (مطابقة الفعل للفاعل، did مع المصدر، much أو many، will مع المصدر، have أو has مع التصريف الثالث)، وبعضها يختبر الاختيار بين صيغتين بكلمة في الجملة (المضارع البسيط والمستمر، الماضي البسيط، can أو can't، mustn't أو don't have to، الماضي البسيط والمضارع التام)، فنوع المموِّه مطبوع لكل جملة: <b>form</b> غير سليم لغويًا، و <b>meaning</b> سليم لكن كلمة في الجملة نفسها تستبعده. لا صور في أي درس. <b>لن يرى الطلاب أي درس قبل أن توافقوا عليه</b>، ودرسا الماضي البسيط (الأسئلة والنفي) و should و shouldn't لا مفردات لهما، فلا يظهران في الركن إلا بعد توقيعكم. هذه الورقة تعرض كل جملة يمكن أن تظهر للطالب، ${AR_DIGITS(total)} جملة.`,
```

and add to `checks` (after the `can و can't` item) `'في دروس الفصل الثاني (المقارنة، going to، will، must، should، المضارع التام): هل الجمل واضحة دون سياق أوسع؟',`. Leave everything else in the entry as is.

- [ ] **Step 6: Generate the documents.**

Run: `pnpm --filter @workspace/curriculum run grammar-sheet`
Then `git status --short docs/` must show **only** `docs/english-grammar-g8-review.html` and `docs/english-grammar-g8-sheet.md` modified and nothing else (if another grade's form or sheet changes, stop and report).

- [ ] **Step 7: Run the tests and the type check.**

Run: `cd lib/curriculum && env -u R2_ACCESS_KEY_ID -u R2_BUCKET -u R2_ENDPOINT -u R2_SECRET_ACCESS_KEY node --experimental-strip-types --test "src/**/__tests__/**/*.test.ts"` and `npx tsc --noEmit -p .`
Expected: all pass, typecheck clean. Fix any failing item (a rule violation names the sentence): **fix the row, not the guard**. If a guard is itself mistaken about a legitimate row, say so in the report. If an existing test outside the files named in this plan fails because it enumerates Grade 8 lessons, change only that enumeration and say so.

- [ ] **Step 8: Commit.**

```bash
git add lib/curriculum/src/englishGrammarG8S2Items.ts lib/curriculum/src/englishGrammarG8.ts lib/curriculum/src/englishGrammarReview.ts lib/curriculum/src/__tests__/englishGrammarG8S2Items.test.ts lib/curriculum/src/__tests__/englishGrammarG8.test.ts lib/curriculum/src/__tests__/englishGrammarG8Items.test.ts docs/english-grammar-g8-review.html docs/english-grammar-g8-sheet.md
git diff --cached --stat
git commit -m "English corner: Grade 8 Semester 2 grammar, wiring and Unit 6 (hidden until signed)"
```
(with the two trailer lines in the message)

---

### Task 2: Unit 7 (u7_l1, u7_l4)

**Files:**
- Modify: `lib/curriculum/src/englishGrammarG8S2Items.ts`, `lib/curriculum/src/englishGrammarG8.ts`, `lib/curriculum/src/__tests__/englishGrammarG8S2Items.test.ts`
- Regenerate: `docs/english-grammar-g8-review.html`, `docs/english-grammar-g8-sheet.md`

**Interfaces:**
- Consumes: Task 1's `G8S2_ITEM_LESSONS`, `NOT_COVERED_G8`, `L2`, `items`, the test file's `BUILT`, `rows`, `pair`, `sentencesOf`, `L`.
- Produces: lessons `u7_l1`, `u7_l4` (80 more items; 14 `meaning`); the test helpers `IRREG_PAST` and `spoiled` that Tasks 3 and 4 reuse.

- [ ] **Step 1: Extend the tests so they fail.**

In `englishGrammarG8S2Items.test.ts`: `BUILT` becomes `['u6_l1', 'u6_l4', 'u7_l1', 'u7_l4']`. Add after `wordsOf`:

```ts
/** Irregular past forms the guards treat as «spoiled» after to / will / should (never read, put, cut, hit: the same as the base). */
const IRREG_PAST = new Set(['went', 'saw', 'ate', 'took', 'met', 'came', 'ran', 'swam', 'bought', 'did', 'had', 'made', 'sat', 'got', 'gave', 'wrote', 'drove', 'rode', 'sang', 'began', 'flew', 'spoke', 'left', 'won', 'lost', 'knew', 'broke', 'chose', 'wore', 'grew', 'threw', 'drew', 'fell']);
/** A verb form that cannot follow «to», «will» or «should»: -s, -ing, -ed, an irregular past, or «to» + verb. */
const spoiled = (w: string) => /^(to \w+|\w+s|\w+ing|\w+ed)$/.test(w) || IRREG_PAST.has(w);
```

and add these guards before the «audio list and the registry» block:

```ts
  // ── u7_l1: going to ─────────────────────────────────────────────────────────────────────────────────
  it('u7_l1: every sentence has «going to» and none has will, would or gonna', () => {
    for (const x of sentencesOf(L('u7_l1'))) {
      assert.ok(/\bgoing to\b/.test(x.text), x.text);
      assert.ok(!/\b(will|won't|would|gonna)\b|'ll/i.test(x.text + ' ' + x.claim!.falseText), x.text);
    }
  });

  it('u7_l1: a be-going-to answer is a be form with «going to», set against the wrong be', () => {
    const BE = /^(am|is|are|isn't|aren't) going to$/;
    for (const x of rows('u7_l1', 'be-going-to')) {
      assert.ok(BE.test(x.choose!.right) && BE.test(x.choose!.wrong), `${x.text}: ${pair(x)}`);
    }
  });

  it('u7_l1: the going-to-verb answer is the verb right after «going to», spoiled in the twin, and never a place or a noun', () => {
    for (const x of rows('u7_l1', 'going-to-verb')) {
      const m = /\bgoing to (\w+)/.exec(x.text);
      assert.equal(m?.[1], x.choose!.right, x.text);
      assert.ok(!/^(school|bed|work|town|class|the|a|an|my|his|her|our|their|your|it|him|them|me|us)$/.test(x.choose!.right), x.text);
      assert.ok(spoiled(x.choose!.wrong), `${x.text}: «${x.choose!.wrong}» is not a spoiled verb`);
    }
  });

  it('u7_l1: a question or a negative keeps «going to» and never swaps a grammatical present simple in', () => {
    for (const x of rows('u7_l1', 'questions-negatives')) {
      assert.ok(/^(Am|Is|Are)\b|\b(isn't|aren't|am not)\b/.test(x.text), `${x.text}: a question or a negative with be`);
      assert.ok(/\bgoing to\b/.test(x.claim!.falseText), `${x.text}: the twin keeps «going to»`);
    }
  });

  // ── u7_l4: Present Continuous for future plans ──────────────────────────────────────────────────────
  const FUTURE = /\b(tomorrow|tonight|next (week|month|year|summer|Friday|weekend|Saturday|Sunday)|this (weekend|evening|afternoon)|on (Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day)\b/i;

  it('u7_l4: every sentence has a future time and an -ing verb, and never «going to»', () => {
    for (const x of sentencesOf(L('u7_l4'))) {
      assert.ok(FUTURE.test(x.text), `${x.text}: a future time`);
      assert.ok(/\b\w+ing\b/.test(x.text), `${x.text}: an -ing verb`);
      assert.ok(!/\bgoing to\b|\bwill\b|\bwon't\b/i.test(x.text + ' ' + x.claim!.falseText), x.text);
    }
  });

  it('u7_l4: the form twin is a wrong be, a missing be or be + a bare verb, never a bare present simple', () => {
    for (const x of rows('u7_l4', 'form')) {
      assert.ok(/^(am|is|are) \w+ing$/.test(x.choose!.right), `${x.text}: ${pair(x)}`);
      assert.ok(/^(\w+ing|(am|is|are) \w+)$/.test(x.choose!.wrong), `${x.text}: «${x.choose!.wrong}» could be a grammatical present simple`);
    }
  });

  it('u7_l4: a question or a negative is set against the wrong be or a do form with an -ing verb', () => {
    for (const x of rows('u7_l4', 'questions-negatives')) {
      assert.ok(/^(Am|Is|Are)\b|\b(isn't|aren't|am not)\b/.test(x.text), `${x.text}: a question or a negative with be`);
    }
  });

  it('u7_l4: a future-marker sentence has tomorrow or next …, answers am/is/are + -ing against a past simple or present perfect, never «on Saturday»', () => {
    const marker = /\b(tomorrow|next (week|month|year|summer|Friday|weekend))\b/i;
    const past = /^(\w+ed|went|saw|ate|took|met|came|ran|swam|bought|did|had|made|sat|got|gave|wrote|drove|rode|sang|began|flew|spoke|left|won|lost|knew|broke|chose|wore|grew|threw|drew|fell|(have|has) \w+)$/;
    for (const x of rows('u7_l4', 'future-marker')) {
      assert.ok(marker.test(x.text), x.text);
      assert.ok(!/\bon (Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day\b/i.test(x.text), `${x.text}: «on <weekday>» is not a marker`);
      assert.ok(/^(am|is|are) \w+ing$/.test(x.choose!.right), `${x.text}: ${pair(x)}`);
      assert.ok(past.test(x.choose!.wrong), `${x.text}: «${x.choose!.wrong}» is not a past simple or present perfect`);
    }
  });
```

(`FUTURE` is a module-level `const` declared inside the `describe` callback before its first use; place it at the top of the u7_l4 block as shown.)

- [ ] **Step 2: Run to verify they fail.**

Run the three test files as in Task 1, Step 2. Expected: FAIL (the lessons are missing).

- [ ] **Step 3: Add the two lessons.**

Append `u7_l1` and `u7_l4` to `G8S2_ITEM_LESSONS` (statements verbatim from the table, sub-topics and sizes from the contract) with real rows for every sub-topic.

- [ ] **Step 4: Add the two notes.**

Add to `NOT_COVERED_G8` in `englishGrammarG8.ts` (each starts with `...SHARED`; write the claims so they are true of your rows):

```ts
  [L2('u7_l1')]: [...SHARED, 'am أو is أو are مع going to ثم الفعل بصيغة المصدر؛ الخيارات الخاطئة: be لا يطابق الفاعل، أو -s أو -ing أو -ed أو to قبل الفعل، أو Do بدل be في السؤال والنفي. لا مقابلة مع will ولا gonna، ولا going to بمعنى الذهاب إلى مكان (going to school).'],
  [L2('u7_l4')]: [...SHARED, 'المضارع المستمر للمستقبل: am أو is أو are مع -ing وكلمة زمن مستقبل (tomorrow و next week)؛ الخيارات الخاطئة: be لا يطابق الفاعل أو غياب be أو الفعل المصدر بعد be. لم نستخدم المضارع البسيط مموِّهًا لأنه مقبول للمواعيد المحددة.', 'في صفوف meaning تستبعد كلمة tomorrow أو next … صيغة الماضي البسيط أو المضارع التام؛ والخيار الخاطئ سليم من حيث الشكل، وهو حكم يراجعه المعلم. لم نستخدم on Saturday لأن الماضي يقبلها.'],
```

- [ ] **Step 5: Regenerate, run everything, commit.**

Run `pnpm --filter @workspace/curriculum run grammar-sheet` (`git status --short docs/` must show only the two Grade 8 files modified), then the full curriculum suite and `npx tsc --noEmit -p .` as in Task 1, Step 7. Expected: all pass.

```bash
git add lib/curriculum/src/englishGrammarG8S2Items.ts lib/curriculum/src/englishGrammarG8.ts lib/curriculum/src/__tests__/englishGrammarG8S2Items.test.ts docs/english-grammar-g8-review.html docs/english-grammar-g8-sheet.md
git diff --cached --stat
git commit -m "English corner: Grade 8 Semester 2 grammar, Unit 7 (hidden until signed)"
```
(with the two trailer lines in the message)

---

### Task 3: Unit 8 (u8_l1, u8_l3)

**Files:**
- Modify: `lib/curriculum/src/englishGrammarG8S2Items.ts`, `lib/curriculum/src/englishGrammarG8.ts`, `lib/curriculum/src/__tests__/englishGrammarG8S2Items.test.ts`
- Regenerate: `docs/english-grammar-g8-review.html`, `docs/english-grammar-g8-sheet.md`

**Interfaces:**
- Consumes: Task 2's `spoiled`, `IRREG_PAST`, `L2`, `BUILT`, and the earlier helpers.
- Produces: lessons `u8_l1`, `u8_l3` (80 more items).

- [ ] **Step 1: Extend the tests so they fail.**

`BUILT` gains `'u8_l1', 'u8_l3'`. Add before the «audio list and the registry» block:

```ts
  // ── u8_l1: will / won't ─────────────────────────────────────────────────────────────────────────────
  it('u8_l1: every sentence and twin keeps will or won\'t, and none has would, going to or a contraction', () => {
    for (const x of sentencesOf(L('u8_l1'))) {
      assert.ok(/\b(will|won't)\b/i.test(x.text), x.text);
      assert.ok(/\b(will|won't)\b/i.test(x.claim!.falseText), `the twin of «${x.text}» must keep will or won't`);
      assert.ok(!/\b(would|gonna)\b|going to|'ll/i.test(x.text + ' ' + x.claim!.falseText), x.text);
    }
  });

  it('u8_l1: will-form and wont answer will/won\'t + verb and spoil the verb, keeping the modal', () => {
    for (const x of [...rows('u8_l1', 'will-form'), ...rows('u8_l1', 'wont')]) {
      const [rm, rv] = x.choose!.right.split(' ');
      const [wm, wv] = x.choose!.wrong.split(' ');
      assert.ok(/^(will|won't)$/.test(rm!) && rv, `${x.text}: ${pair(x)}`);
      assert.equal(wm, rm, `${x.text}: the twin keeps «${rm}»`);
      assert.ok(spoiled(x.choose!.wrong.slice(rm!.length + 1)), `${x.text}: «${x.choose!.wrong}» does not spoil the verb`);
    }
    for (const x of rows('u8_l1', 'will-form')) assert.equal(x.choose!.right.split(' ')[0], 'will', x.text);
    for (const x of rows('u8_l1', 'wont')) assert.equal(x.choose!.right.split(' ')[0], "won't", x.text);
  });

  it('u8_l1: a will-question answers the verb, never the modal, and spoils it', () => {
    for (const x of rows('u8_l1', 'will-questions')) {
      assert.ok(!/^(will|Will|won't)$/.test(x.choose!.right), `${x.text}: the answer is the verb, not the modal`);
      assert.ok(/\?$/.test(x.text), x.text);
      assert.ok(spoiled(x.choose!.wrong), `${x.text}: «${x.choose!.wrong}»`);
    }
  });

  // ── u8_l3: adverbs of manner ────────────────────────────────────────────────────────────────────────
  const adjectiveOf = (adverb: string) => [adverb.slice(0, -2), adverb.slice(0, -3) + 'y', adverb.slice(0, -1) + 'e', adverb.slice(0, -1)];

  it('u8_l3: no sentence or twin has hardly, lately, nearly, friendly or a linking verb', () => {
    for (const x of sentencesOf(L('u8_l3'))) {
      assert.ok(!/\b(hardly|lately|nearly|friendly|daily|likely|lovely|lively|lonely|ugly|silly|only)\b/i.test(x.text + ' ' + x.claim!.falseText), x.text);
      assert.ok(!/\b(look|looks|looked|feel|feels|felt|seem|seems|seemed|smell|smells|taste|tastes|sound|sounds|get|gets|become|becomes|stay|stays|keep|keeps)\b/i.test(x.text), `${x.text}: a linking verb`);
    }
  });

  it('u8_l3: an ly-forms answer is an -ly adverb set against its adjective', () => {
    for (const x of rows('u8_l3', 'ly-forms')) {
      assert.ok(/^\w+ly$/.test(x.choose!.right), x.text);
      assert.ok(adjectiveOf(x.choose!.right).includes(x.choose!.wrong), `${x.text}: «${x.choose!.wrong}» is not the adjective of «${x.choose!.right}»`);
    }
  });

  it('u8_l3: the irregular adverbs are well/good (8) and fast/fastly (6)', () => {
    const r = rows('u8_l3', 'irregular-adverbs');
    const count = (p: string) => r.filter(x => pair(x) === p).length;
    assert.equal(count('well|good'), 8);
    assert.equal(count('fast|fastly'), 6);
  });

  it('u8_l3: an adjective-or-adverb answer is the adjective, right after «a/an» or a be form, with the adverb as the twin', () => {
    for (const x of rows('u8_l3', 'adjective-or-adverb')) {
      const adj = x.choose!.right;
      assert.ok(!/ly$/.test(adj) || adj === 'early', `${x.text}: the answer is the adjective`);
      assert.ok(adjectiveOf(x.choose!.wrong).includes(adj), `${x.text}: «${x.choose!.wrong}» is not the adverb of «${adj}»`);
      assert.ok(new RegExp(`\\b(a|an|is|are|was|were|am) (not )?${adj}\\b`).test(x.text), `${x.text}: the adjective follows a/an or a be form`);
    }
  });
```

- [ ] **Step 2: Run to verify they fail.** As in Task 1, Step 2 (FAIL: the lessons are missing).

- [ ] **Step 3: Add the two lessons.** Append `u8_l1` and `u8_l3` with real rows for every sub-topic.

- [ ] **Step 4: Add the two notes** to `NOT_COVERED_G8` (each starts with `...SHARED`; true of your rows):

```ts
  [L2('u8_l1')]: [...SHARED, 'will و won\'t مع المصدر؛ الخيار الخاطئ يُبقي will أو won\'t ويُفسد الفعل (will rains و will to rain و won\'t being). في الأسئلة الجواب هو الفعل لا will، لأن حذف will أو استبدالها بـ do يعطي سؤالًا سليمًا آخر. لم نستخدم المضارع البسيط ولا going to ولا would.'],
  [L2('u8_l3')]: [...SHARED, 'ظروف الحال بـ ly (carefully) والخيار الخاطئ الصفة (careful)؛ والشاذة well و fast و early مقابل good و fastly و earlily. لم نستخدم hard لأن خيارها الخاطئ hardly كلمة حقيقية بمعنى آخر، ولا lately ولا nearly لأن لهما معنى مختلفًا.', 'في صفوف الصفة أو الظرف تأتي الصفة قبل اسم أو بعد be، والخيار الخاطئ الظرف. لم نستخدم أفعالًا رابطة مثل look و feel و seem لأنها تقبل الصفة والظرف بمعنيين مختلفين.'],
```

- [ ] **Step 5: Regenerate, run everything, commit.** As in Task 2, Step 5, with the commit message «English corner: Grade 8 Semester 2 grammar, Unit 8 (hidden until signed)» and the same staged paths.

---

### Task 4: Unit 9 (u9_l1, u9_l4) and the grammar-only hub lesson

**Files:**
- Modify: `lib/curriculum/src/englishGrammarG8S2Items.ts`, `lib/curriculum/src/englishGrammarG8.ts`, `lib/curriculum/src/englishHub.ts`, `lib/curriculum/src/__tests__/englishGrammarG8S2Items.test.ts`, `lib/curriculum/src/__tests__/englishHub.test.ts`
- Regenerate: `docs/english-grammar-g8-review.html`, `docs/english-grammar-g8-sheet.md`

**Interfaces:**
- Consumes: the earlier helpers (`spoiled`, `IRREG_PAST`, `wordsOf`, `pair`, `rows`).
- Produces: lessons `u9_l1`, `u9_l4` (80 more items; 14 `meaning`); `GRAMMAR_ONLY_LESSONS` contains `kbl-g8-eng-s2-nccd-u9_l4`; Grade 8 has 59 hub lessons.

- [ ] **Step 1: Extend the tests so they fail.**

In `englishGrammarG8S2Items.test.ts`, `BUILT` gains `'u9_l1', 'u9_l4'`, and add before the «audio list and the registry» block:

```ts
  // ── u9_l1: must, mustn't, have to, don't have to ───────────────────────────────────────────────────
  it('u9_l1: no sentence or twin has needn\'t, should, ought or had to', () => {
    for (const x of sentencesOf(L('u9_l1'))) assert.ok(!/\b(needn't|should|shouldn't|ought|had to|will have to)\b/i.test(x.text + ' ' + x.claim!.falseText), x.text);
  });

  it('u9_l1: a must-forms answer is the verb after must or mustn\'t, spoiled in the twin', () => {
    for (const x of rows('u9_l1', 'must-forms')) {
      assert.ok(/\b(must|mustn't)\b/.test(x.text) && !/\bhave to\b/i.test(x.text), x.text);
      assert.ok(!/^(must|mustn't)$/.test(x.choose!.right), `${x.text}: the answer is the verb`);
      assert.ok(spoiled(x.choose!.wrong), `${x.text}: «${x.choose!.wrong}»`);
    }
  });

  it('u9_l1: a have-to-forms sentence has have to, has to, or Do/Does … have to, and no must', () => {
    for (const x of rows('u9_l1', 'have-to-forms')) {
      assert.ok(/\b(have|has) to\b/i.test(x.text), x.text);
      assert.ok(!/\b(must|mustn't)\b/i.test(x.text + ' ' + x.claim!.falseText), x.text);
    }
  });

  it('u9_l1: a mustn\'t-or-don\'t-have-to sentence has a reason clause, «, so», and only those two answers', () => {
    for (const x of rows('u9_l1', 'mustnt-vs-dont-have-to')) {
      assert.ok(pair(x) === "don't have to|mustn't" || pair(x) === "mustn't|don't have to", `${x.text}: ${pair(x)}`);
      const [reason, result] = x.text.split(/,\s*so\s/);
      assert.ok(reason && result, `${x.text}: a clause, then «, so»`);
      assert.ok(result!.includes(x.choose!.right), `${x.text}: the answer is after «so»`);
    }
  });

  // ── u9_l4: should and shouldn't ─────────────────────────────────────────────────────────────────────
  it('u9_l4: every sentence has should or shouldn\'t and none has must, have to, ought or need', () => {
    for (const x of sentencesOf(L('u9_l4'))) {
      assert.ok(/\b(should|shouldn't)\b/i.test(x.text), x.text);
      assert.ok(!/\b(must|mustn't|have to|has to|ought|need|needn't)\b/i.test(x.text + ' ' + x.claim!.falseText), x.text);
    }
  });

  it('u9_l4: the answer is the verb, never should or an auxiliary, and the twin spoils it', () => {
    for (const x of sentencesOf(L('u9_l4'))) {
      assert.ok(!/^(should|shouldn't|do|does|did|is|are|am)$/i.test(x.choose!.right), `${x.text}: the answer is the verb, not an auxiliary`);
      assert.ok(!/^(do|does|did)$/i.test(x.choose!.wrong), `${x.text}: a do twin can be a grammatical question`);
      assert.ok(spoiled(x.choose!.wrong), `${x.text}: «${x.choose!.wrong}»`);
    }
  });

  it('u9_l4: a should-question is a question and a shouldn\'t row has shouldn\'t', () => {
    for (const x of rows('u9_l4', 'should-questions')) assert.ok(/\?$/.test(x.text), x.text);
    for (const x of rows('u9_l4', 'shouldnt')) assert.ok(/\bshouldn't\b/.test(x.text), x.text);
  });
```

In `englishHub.test.ts`: add `'kbl-g8-eng-s2-nccd-u9_l4',` after `'kbl-g8-eng-s1-nccd-u5_l4',` in `GRAMMAR_ONLY` (line 270), and in the title of the test at line 275 change «twenty-three lessons are grammar-only (one in Grade 8, seven in Grade 9;» to «twenty-four lessons are grammar-only (two in Grade 8, seven in Grade 9;».

- [ ] **Step 2: Run to verify they fail.**

Run the curriculum files as before plus `src/__tests__/englishHub.test.ts`. Expected: FAIL (the lessons and the hub entry are missing).

- [ ] **Step 3: Add the hub entry.**

In `lib/curriculum/src/englishHub.ts`: append to `GRAMMAR_ONLY_LESSONS`, after the `'kbl-g8-eng-s1-nccd-u5_l4'` entry:

```ts
  // Grade 8 semester 2's should and shouldn't lesson: a grammar lesson with no Word List of its own.
  'kbl-g8-eng-s2-nccd-u9_l4',
```

and in the doc comment above the list change «and Grade 8's Past Simple questions lesson» to «and two Grade 8 lessons (Semester 1's Past Simple questions and Semester 2's should and shouldn't)» (keep the rest of the sentence). Nothing else in `englishHub.ts` changes.

- [ ] **Step 4: Add the two lessons.** Append `u9_l1` and `u9_l4` with real rows for every sub-topic.

- [ ] **Step 5: Add the two notes** to `NOT_COVERED_G8` (each starts with `...SHARED`; true of your rows):

```ts
  [L2('u9_l1')]: [...SHARED, 'must و mustn\'t مع المصدر بلا to، و have to و has to و don\'t have to و doesn\'t have to؛ الخيارات الخاطئة: to بعد must، أو -s أو -ing، ومطابقة have و has، و do و does في السؤال.', 'في صفوف meaning جملة قبل so تبيّن السبب (It is free, so …) فتحسم mustn\'t (ممنوع) أو don\'t have to (غير مطلوب)، والخيار الآخر سليم من حيث الشكل، وهو حكم يراجعه المعلم. لم نستخدم needn\'t ولا should ولا had to.'],
  [L2('u9_l4')]: [...SHARED, 'هذا الدرس بلا أنشطة كلمات أو قراءة لأنه بلا مفردات؛ لن يظهر للطلاب إلا بعد توقيعكم.', 'should و shouldn\'t مع المصدر بلا to؛ الخيارات الخاطئة: to أو -s أو -ing أو -ed بعد should. الجواب دائمًا الفعل لا should، لأن استبدال should بـ do في السؤال يعطي سؤالًا سليمًا آخر (Do I take an umbrella?). لم نستخدم must ولا have to.'],
```

- [ ] **Step 6: Regenerate, run everything, commit.**

Run `pnpm --filter @workspace/curriculum run grammar-sheet` (only the two Grade 8 docs change), then the full curriculum suite and `npx tsc --noEmit -p .`. Expected: all pass, including the hub tests (`grade 8 offers both semesters…` now also contains `u9_l4`; the «every grammar-only lesson has a grammar unit» test covers it).

```bash
git add lib/curriculum/src/englishGrammarG8S2Items.ts lib/curriculum/src/englishGrammarG8.ts lib/curriculum/src/englishHub.ts lib/curriculum/src/__tests__/englishGrammarG8S2Items.test.ts lib/curriculum/src/__tests__/englishHub.test.ts docs/english-grammar-g8-review.html docs/english-grammar-g8-sheet.md
git diff --cached --stat
git commit -m "English corner: Grade 8 Semester 2 grammar, Unit 9 and a grammar-only should lesson (hidden until signed)"
```
(with the two trailer lines in the message)

---

### Task 5: Unit 10 (u10_l1, u10_l3) and the totals

**Files:**
- Modify: `lib/curriculum/src/englishGrammarG8S2Items.ts`, `lib/curriculum/src/englishGrammarG8.ts`, `lib/curriculum/src/__tests__/englishGrammarG8S2Items.test.ts`
- Regenerate: `docs/english-grammar-g8-review.html`, `docs/english-grammar-g8-sheet.md`

**Interfaces:**
- Consumes: the earlier helpers.
- Produces: all ten lessons (400 items, 40 `meaning`); the form and sheet for all 20 Grade 8 lessons.

- [ ] **Step 1: Extend the tests so they fail.**

`BUILT` becomes `ALL` (write out the ten ids in the array literal as `['u6_l1', …, 'u10_l3']`). Add before the «audio list and the registry» block:

```ts
  // ── u10: the Present Perfect ────────────────────────────────────────────────────────────────────────
  const PART_TO_PAST: Record<string, string> = { seen: 'saw', been: 'was', eaten: 'ate', gone: 'went', done: 'did', written: 'wrote', taken: 'took', ridden: 'rode', flown: 'flew', driven: 'drove', known: 'knew', given: 'gave', spoken: 'spoke', broken: 'broke', chosen: 'chose', worn: 'wore', grown: 'grew', thrown: 'threw', drawn: 'drew', fallen: 'fell' };
  const AUX = /^(have|has|Have|Has|haven't|hasn't)$/;

  it('u10_l1: no sentence or twin has got, forgot, drank, sang, swam or began', () => {
    for (const x of sentencesOf(L('u10_l1'))) assert.ok(!/\b(got|gotten|forgot|forgotten|drank|drunk|sang|sung|swam|swum|began|begun)\b/i.test(x.text + ' ' + x.claim!.falseText), x.text);
  });

  it('u10_l1: a have-has-participle row is either an agreement swap or a regular participle against its base verb', () => {
    for (const x of rows('u10_l1', 'have-has-participle')) {
      const agreement = AUX.test(x.choose!.right) && AUX.test(x.choose!.wrong);
      const base = x.choose!.wrong;
      const regular = x.choose!.right === base + 'ed' || x.choose!.right === base + 'd' || x.choose!.right === base.slice(0, -1) + 'ied';
      assert.ok(agreement || regular, `${x.text}: ${pair(x)}`);
      assert.ok(/\b(have|has|haven't|hasn't)\b/i.test(x.text), x.text);
    }
    const r = rows('u10_l1', 'have-has-participle');
    assert.equal(r.filter(x => AUX.test(x.choose!.right)).length, 8);
    assert.equal(r.filter(x => !AUX.test(x.choose!.right)).length, 6);
  });

  it('u10_l1: an irregular participle is set only against its own past simple, from the approved map', () => {
    for (const x of rows('u10_l1', 'irregular-participles')) assert.equal(PART_TO_PAST[x.choose!.right], x.choose!.wrong, `${x.text}: ${pair(x)}`);
  });

  it('u10_l1: an ever-never row keeps ever or never in the twin, never swaps them, and spoils an agreement or a participle', () => {
    for (const x of rows('u10_l1', 'ever-never-form')) {
      assert.ok(/\b(ever|never)\b/.test(x.text), x.text);
      assert.ok(/\b(ever|never)\b/.test(x.claim!.falseText), `the twin of «${x.text}» must keep ever or never`);
      assert.ok(pair(x) !== 'ever|never' && pair(x) !== 'never|ever', x.text);
      const agreement = AUX.test(x.choose!.right) && AUX.test(x.choose!.wrong);
      const base = x.choose!.wrong;
      const regular = x.choose!.right === base + 'ed' || x.choose!.right === base + 'd' || x.choose!.right === base.slice(0, -1) + 'ied' || PART_TO_PAST[x.choose!.right] === base;
      assert.ok(agreement || regular, `${x.text}: ${pair(x)}`);
    }
  });

  it('u10_l3: already, just and yet only as already/yet, just/yet and yet/just; already and just in a positive statement, yet last', () => {
    const OK = new Set(['already|yet', 'just|yet', 'yet|just']);
    for (const x of rows('u10_l3', 'already-just-yet')) {
      assert.ok(OK.has(pair(x)), `${x.text}: ${pair(x)}`);
      assert.ok(/\b(have|has|haven't|hasn't)\b|'ve\b/i.test(x.text), `${x.text}: a present perfect`);
      assert.ok(!/\b(hasn't|haven't)\b[^.?!]*\balready\b/i.test(x.text + ' ' + x.claim!.falseText), x.text);
      if (x.choose!.right === 'yet') {
        assert.ok(/n't|\?$/.test(x.text), `${x.text}: yet sits in a negative or a question`);
        assert.equal(wordsOf(x.text).slice(-1)[0], 'yet', `${x.text}: yet is the last word`);
      } else {
        assert.ok(!/\?$|n't|\bnot\b|\bnever\b/i.test(x.text), `${x.text}: already and just sit in a positive statement`);
      }
    }
  });

  it('u10_l3: a result-now sentence is a present perfect with a clause that states the result now', () => {
    for (const x of rows('u10_l3', 'result-now')) {
      assert.ok(/\b(has|have)\b/.test(x.text), x.text);
      assert.ok(/\b(so|but|now)\b/i.test(x.text), `${x.text}: the result clause`);
      assert.ok(!/\b(yesterday|last \w+|ago|already|just|yet|ever|never)\b/i.test(x.text), x.text);
    }
  });

  it('u10_l3: a perfect-vs-past-simple sentence has a finished-past marker and answers the past simple against have/has + the same participle', () => {
    const marker = /\b(yesterday|last (night|week|month|year|summer|Friday)|ago)\b/i;
    for (const x of rows('u10_l3', 'perfect-vs-past-simple')) {
      assert.ok(marker.test(x.text), x.text);
      assert.ok(!/\b(already|just|yet|ever|never)\b/i.test(x.text), x.text);
      const [aux, part] = x.choose!.wrong.split(' ');
      assert.ok(/^(have|has)$/.test(aux!) && part, `${x.text}: ${pair(x)}`);
      assert.ok(part === x.choose!.right || PART_TO_PAST[part!] === x.choose!.right, `${x.text}: «${part}» is not the participle of «${x.choose!.right}»`);
      const subject = x.tokens[0]!.toLowerCase();
      assert.ok(/^(he|she|it|i|you|we|they)$/.test(subject), `${x.text}: starts with a pronoun`);
      assert.equal(aux, /^(he|she|it)$/.test(subject) ? 'has' : 'have', `${x.text}: the twin's auxiliary agrees`);
    }
  });

  it('are complete: ten lessons, 400 items, 40 of them meaning-decided', () => {
    assert.equal(G8S2_ITEM_LESSONS.length, 10);
    assert.deepEqual(BUILT, ALL);
    const all = ids().flatMap(id => sentencesOf(id));
    assert.equal(all.length, 400);
    assert.equal(all.filter(x => x.kind === 'meaning').length, 40);
    assert.equal(all.filter(x => x.kind === 'form').length, 360);
    assert.equal(grammarUnitsForGrade(8).length, 20);
  });
```

- [ ] **Step 2: Run to verify they fail.** As before (FAIL: the lessons are missing).

- [ ] **Step 3: Add the two lessons.** Append `u10_l1` and `u10_l3` with real rows for every sub-topic (the last two lessons: after them `G8S2_ITEM_LESSONS` holds exactly the ten, in the order of `ALL`).

- [ ] **Step 4: Add the two notes** to `NOT_COVERED_G8` (each starts with `...SHARED`; true of your rows):

```ts
  [L2('u10_l1')]: [...SHARED, 'المضارع التام للخبرات: have أو has مع التصريف الثالث (have visited و has seen)، و ever في السؤال و never في الإثبات. لم نبدّل ever بـ never لأن Have you never …? سليمة أيضًا. الخيارات الخاطئة: مطابقة have و has، والفعل المصدر بدل التصريف الثالث، والماضي البسيط بدل التصريف الثالث في الأفعال الشاذة (have saw).', 'لم نستخدم got و forgot ولا drank و sang و swam و began، لأن الصيغة الثانية تُسمع بدل الثالثة في بعض اللهجات الإنجليزية.'],
  [L2('u10_l3')]: [...SHARED, 'already و just في الإثبات و yet في آخر جملة منفية أو سؤال؛ الأزواج المستعملة فقط already مقابل yet و just مقابل yet و yet مقابل just. لم نستخدم hasn\'t … already ولا Have you already …? لأنهما مقبولتان، ولا already أو just مع الماضي البسيط لأن الإنجليزية الأمريكية تقبل ذلك.', 'جمل النتيجة الحالية (She has hurt her foot, so she is resting) خياراتها الخاطئة في الشكل.', 'في صفوف meaning كلمة زمن منتهٍ (yesterday أو last week أو ago) تستبعد المضارع التام والخيار الخاطئ سليم من حيث الشكل، وهو حكم يراجعه المعلم.'],
```

- [ ] **Step 5: Regenerate, run everything, commit.**

Run `pnpm --filter @workspace/curriculum run grammar-sheet` (only the two Grade 8 docs change; the form now lists 20 lessons), then the full curriculum suite and `npx tsc --noEmit -p .`. Expected: all pass.

```bash
git add lib/curriculum/src/englishGrammarG8S2Items.ts lib/curriculum/src/englishGrammarG8.ts lib/curriculum/src/__tests__/englishGrammarG8S2Items.test.ts docs/english-grammar-g8-review.html docs/english-grammar-g8-sheet.md
git diff --cached --stat
git commit -m "English corner: Grade 8 Semester 2 grammar, Unit 10 and the totals (hidden until signed)"
```
(with the two trailer lines in the message)

---

### Task 6: The app plays them, and the form looks right

**Files:**
- Create: `artifacts/mobile/services/__tests__/englishGrammarG8S2ItemGames.test.ts`

**Interfaces:**
- Consumes: `grammarUnit`, `unitSentences`, `allGrammarSpoken` (`@workspace/curriculum/englishGrammar`); `buildChooseRound`, `buildSentenceRound`, `buildTrueFalseRound`, `grammarActivityAvailable`, `isSentenceBuilt`, `isSilentTrueFalse` (`../englishHub/games.ts`); `makeRng`.
- Produces: the app-side pin that Choose, Build and True or false are offered on all ten lessons, Yes or No on none, True or false silent.

- [ ] **Step 1: Write the test.**

`cp artifacts/mobile/services/__tests__/englishGrammarG8ItemGames.test.ts artifacts/mobile/services/__tests__/englishGrammarG8S2ItemGames.test.ts`, then edit the copy with the Edit tool: the header comment («The ten authored Grade 8 Semester 2 lessons on the app side (spec: docs/superpowers/specs/2027-01-01-english-corner-grammar-g8-s2-design.md): … The should and shouldn't lesson (u9_l4) is grammar-only, with no words.»), the `describe` title («Grade 8 Semester 2 authored lessons in the app»), and

```ts
const LESSONS = ['u6_l1', 'u6_l4', 'u7_l1', 'u7_l4', 'u8_l1', 'u8_l3', 'u9_l1', 'u9_l4', 'u10_l1', 'u10_l3']
  .map(s => `kbl-g8-eng-s2-nccd-${s}`);
```

Everything else (rounds, silence, the audio list) stays.

- [ ] **Step 2: Run it.**

Run: `cd artifacts/mobile && node --import ./scripts/registerTestAlias.mjs --import ./scripts/preloadAppHelp.mjs --import ./scripts/preloadNoMockLatency.mjs --experimental-strip-types --test services/__tests__/englishGrammarG8S2ItemGames.test.ts`
Expected: PASS (the data exists after Task 5). If that line cannot resolve `@workspace/curriculum`, use the mobile package's own `pnpm test` line; the Grade 8 Semester 1 file shows the working form.

- [ ] **Step 3: Browser check with temporary sign-offs.**

Run `pnpm run dev:mobile:web` (note the port it prints) and check at 390 px width, in Arabic and in English:
1. In `lib/curriculum/src/englishGrammarG8.ts` set `reviewedBy` for **two** Semester 2 units to a local value (Edit tool, with a comment `// LOCAL CHECK`): `u6_l1` (a lesson with words) and `u9_l4` (the grammar-only lesson). The units are built by the `.map` over the item lessons, so set it there for those two ids.
2. Confirm: the Grade 8 index lists `u9_l4` only when signed (and not while unsigned; opening its URL says «lesson not found» while unsigned); a signed lesson's page shows its grammar row with only Choose, Build and True or false, and an unsigned one shows none; `u9_l4`, signed, shows grammar cards only (no word activities); a `meaning` sentence renders in Choose (sign off `u7_l4` too for this); no horizontal scroll.
3. Restore with `git checkout lib/curriculum/src/englishGrammarG8.ts` and confirm `grep -rc "LOCAL CHECK" lib/curriculum/src artifacts/mobile` is 0 everywhere. If the browser check cannot be run in the sandbox, say so in the report rather than skipping silently.

- [ ] **Step 4: Commit.**

```bash
git add artifacts/mobile/services/__tests__/englishGrammarG8S2ItemGames.test.ts
git diff --cached --stat
git commit -m "English corner: Grade 8 Semester 2 grammar is played correctly in the app"
```
(with the two trailer lines in the message)

---

### Task 7: Verify, document

**Files:**
- Modify: `docs/status-log.md`, `STATUS.md`, `docs/superpowers/specs/2027-01-01-english-corner-grammar-g8-s2-design.md`

- [ ] **Step 1: Run what CI runs.**

`pnpm run typecheck`; curriculum `test` (with the `R2_*` variables unset as in Global Constraints) and `verify` (`pnpm --filter @workspace/curriculum run verify`); mobile `pnpm test` (silent until it finishes, minutes); api-server `pnpm build` then `pnpm test`. Every one passes. `python -X utf8 test_equations.py` in `artifacts/math-verifier` cannot run in this sandbox (no sympy): say so.

- [ ] **Step 2: Write up.**

Add an entry at the **top** of `docs/status-log.md` titled «Grade 8 grammar (Semester 2) in the English corner — built, shown to nobody yet» with today's date, following the Grade 6 entry's structure (the top entry of the log today): what was built (ten lessons, 400 items, 40 `meaning` and 360 `form`, the sub-topic sizes), the grammar-only `u9_l4` and Grade 8 at 59 hub lessons, the form now covering both semesters (20 lessons), the refinements of the spec (from this plan's list), what was and was not verified (tests, browser check or why not), known limits (every row is ours and unsigned; the 25 other Semester 2 lessons get no grammar activity; no audio recorded), and how to switch a lesson on. Add a one-line entry at the top of `STATUS.md` «Recent changes» (keep the list at its 30-entry length by dropping the oldest) and bump the «log has N sections» count after re-reading the current number on `origin/main`. In the spec, change the status line to «implemented (PR #1848)».

- [ ] **Step 3: Commit and report.**

```bash
git add docs/status-log.md STATUS.md docs/superpowers/specs/2027-01-01-english-corner-grammar-g8-s2-design.md
git diff --cached --stat
git commit -m "English corner: Grade 8 Semester 2 grammar write-up"
```
(with the two trailer lines in the message)

The controller then merges `origin/main`, resolves any `STATUS.md` / `docs/status-log.md` conflict (keep both sides, newest first), pushes, updates draft PR #1848's title and body (no «ما الجديد» entry: nothing is visible until a unit is signed), and waits for the user to say "merge it".
