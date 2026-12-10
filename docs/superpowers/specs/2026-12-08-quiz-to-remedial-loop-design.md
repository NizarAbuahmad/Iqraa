# Quiz → class results → remedial worksheet — design

2026-12-08. **Status: design agreed with the owner in conversation. Link 1 (send a quiz to a class) is built in the PR that carries this spec; Link 2 (the remedial worksheet) is built in PR 2 (branch `claude/remedial-worksheet-1`), where five points below differ from the first draft and say so.**

## Why

Worksheets and quizzes are the most used tools. Both are strong at *making* a paper (three levels, worked
examples, SymPy-verified maths keys, edit and regenerate, PDF/Word/slides). What happens **after** the paper
is thin:

- The quiz screen (`/ai-tools/quiz`) is a dead end for data. It exports, or projects in class mode
  (`buildDeckFromQuiz`, answered with printed أ ب ج د cards). Nothing a student answers comes back. Only an
  Evaluation collects answers and produces results.
- A worksheet can already be sent to a class (`POST /evaluations/from-worksheet`). A quiz cannot.
- The results screen's «ورقة عمل» button (`ClassGaps`, `app/evaluations/[id]/results.tsx`) opens a generic
  worksheet on the weakest objective's lesson. It does not know which questions failed or which wrong option the
  class chose, although the answer-diagnosis tally (`modules/assessment/distractors.ts`, 2026-12-06) now computes
  exactly that.

Goal: close the **teach → test → reteach** loop. A teacher makes a quiz, sends it to a class, sees where the class
went wrong, and in one tap gets a worksheet aimed at those mistakes.

## Decisions taken with the owner

- **Start with quiz → remedial worksheet** (the second of three directions offered; trust outside maths and
  per-question editing are separate pieces of work).
- **Answers come back digitally.** The quiz is sent to a class as an ordinary exam that students take on their
  own devices or through `/take/CODE`. In-class hand counts and photo scanning of quiz papers are later,
  separate additions; the data shape here does not block them.
- **Remedial worksheet: approach B.** The request carries code-computed facts (the stems of questions the class
  missed and the wrong option most students picked), and the model writes new items on those patterns. Not the
  coarse lesson-only worksheet (approach A) and not a bank-only offline draw (approach C).
- **Two PRs, one spec.** Link 1 (send a quiz) ships first and is useful alone. Link 2 (targeted worksheet) follows.

## Not in scope

Wide-scope quizzes (several lessons) in the first PR; hand-count or scan input; remedial *quizzes* (worksheets
only); diagnosing written, numeric or multi-select answers (the tally only counts single-answer multiple choice
and true/false); storing the remedial request; anything a student or parent sees; any change to grading, scoring
or the gaps panel's existing numbers; the AI diagnosis card (`GapDiagnosis`) and its `DIAGNOSE_ENABLED` flag.

## Design

### Link 1 — send a quiz to a class

**One converter, two front doors.** `convertWorksheet` (`modules/assessment/fromWorksheet.ts`) already holds the
fail-closed rules for what is marked automatically. A second copy for quizzes would drift. So the quiz is
adapted to `WorksheetInput` and goes through the same function:

| Quiz question | Becomes | Why |
| --- | --- | --- |
| `true_false` (options exactly `صح`/`خطأ` or `True`/`False`, key one of them — `normalizeQuiz` guarantees this) | `true_false`, auto-marked | the worksheet rule for a two-option truth pair |
| `multiple_choice`, 3–10 options, key matching one | `multiple_choice`, auto-marked, counted by the distractor tally | the worksheet rule |
| `fill_blank` whose text carries a blank marker (a run of 3+ underscores) | `short_answer`, teacher-marked | the worksheet converter appends its own «الإجابة: {{1}}» box, so an inline `____` would show the student two blanks. `BLANK_LINE` only catches a line that is *only* a blank, not a blank inside a sentence like «س + ٣ = ____», so the adapter marks such a question itself |
| `fill_blank` with no blank marker and a plain-number key | `fill_blank`, auto-marked | the worksheet rule |
| a choice question the converter cannot mark (a `multiple_choice` whose key matches no option or that has fewer than three options; a `true_false` whose key is not one of its known words) | `short_answer`, teacher-marked (a practical task for Grade 1), key + explanation as the model answer; **the adapter keeps the options in the prompt so the student can still answer** (lettered أ. ب. ج. … / A. B. C. …), and a `true_false` statement gets the hint «(صح / خطأ)» / «(True / False)» | a quiz question's options live only in `options`, never in `text`, so without this the student would see a bare stem with nothing to choose from; the adapter does it after conversion, from the source question, and does not copy the converter's matching rules |
| `short_answer`, or anything that matches no rule | `short_answer`, teacher-marked, key + explanation as the model answer — **except** a `short_answer` whose key is a plain number and which has no options, which `convertWorksheet` marks automatically as a `fill_blank`, exactly as it does on a worksheet | a wrong automatic mark is worse than a question waiting for a person; the adapter reuses the worksheet's rules rather than adding a second set |
| any question with no key | the whole send is refused (400 `missingKey`) | inventing a key is the one thing worse than asking |

The one change to the shared converter is additive: `WorksheetInput` questions gain an optional
`teacherMarked: true`, which `convertWorksheet` honours by emitting a `short_answer` (or, for Grade 1, a practical
task) whatever the key looks like. Worksheets never set it, so their output is unchanged; the existing
`fromWorksheet` tests are the proof. The quiz adapter sets it for the blank-marker case above.

A multiple-choice question whose key is a bare letter (`ب`, `b`) rather than the option text is resolved to that
option **by the adapter** before conversion, only when no option's text already matches the key. A multiple-choice
question with fewer than three options falls to teacher-marked, as on a worksheet, with its options written into the prompt.

The quiz's `explanation` travels as the worksheet answer-key `solution`, so it reaches the teacher-marked model
answer. It is not shown in the question; it reaches a student only inside that model answer, in the post-close
answer review, when the teacher releases results and turns solutions on — as for a worksheet.

**Server.** `POST /evaluations/from-quiz`, next to `from-worksheet` in `routes/evaluations.ts`, with
`modules/assessment/quizRequest.ts` rebuilding the body field by field (the quiz is JSON the teacher may have
edited, so nothing in it is trusted; same 50-question ceiling and the same caps as `worksheetRequest.ts`). It
reuses the route's checks and transaction: the objective exists and its book is evaluable, the class is the
caller's (404 otherwise), Grade 1 keeps to its types, every converted question passes its registry `validate`,
the default level scale exists. The evaluation is stored as a **draft** with `generator: "quiz"` and
`generationParams: { fromQuiz: true }`. `generator` is a text column typed in TypeScript only
(`lib/db/src/schema/evaluations.ts`), so adding `"quiz"` to the union needs no migration, as `"worksheet"` did;
`pnpm --filter @workspace/db run generate` must still print no change, and CI's "migrations match schema" confirms it.
`instantFeedback: true`, as for a worksheet: it is practice, and the teacher can turn it off. The reply is
`{ evaluation, autoMarked, teacherMarked }`.

**Verification honesty.** The quiz screen's «تم التحقق» badges are per question and live on the phone. None of
that is sent. The server stores no `verified` claim from the client, and the exam's own key checks apply as for
any teacher-created evaluation. Never copy a badge across (CLAUDE.md: `verified` means the verifier confirmed it).

**App.**
- `services/quizAssignment.ts` (pure): `quizSendPayload(quiz)` trims the quiz to what the server reads. The adapter
  (bare-letter key resolution, the inline-blank rule) is on the server in `modules/assessment/fromQuiz.ts`, because
  nothing the phone sends is trusted. There is no `canSendQuiz`: a wide-scope quiz is excluded the way a worksheet
  with no lesson is — the caller passes no `lessonId` and the sheet says why. It reuses `classesForSend` and
  `lessonObjectivesForSend` from `services/worksheetAssignment.ts`; they are not copied.
- `SendToClassSheet` is the one generic sheet; `SendWorksheetSheet` and `SendQuizSheet` are thin wrappers.
  `components/ui/SendQuizSheet.tsx`, the twin of `SendWorksheetSheet`: pick the class (the lesson's grade/subject
  first, none hidden), pick the one objective (preselected when the lesson has one), send, then show the
  auto/teacher split the server returned. It has no text input, so no `KeyboardSafeView`.
- A «أرسل للصف» action on the quiz screen's results beside the export and class-mode buttons, and in the saved
  material viewer where «أرسل للصف» already sits for worksheets (`app/workspace/view.tsx`). `createEvaluationFromQuiz`
  in `services/evaluations.ts`.
- A quiz with no lesson id, or a wide-scope quiz, cannot be sent; the sheet says why (the worksheet's «no lesson
  id» rule). A wide-scope quiz is not sendable and the sheet says so (`sendQuizNoLesson`); there is no «اختبار عدّة دروس: قريبًا» line. `evaluation_questions.objective_id` is per question, so
  lifting the wide-scope limit later is a UI and mapping change, not a schema one.

### Link 2 — the targeted remedial worksheet

**What the model is told.** The results screen already loads `GET /evaluations/:id/insights`, whose
`distractors` payload (`ClassTally`) holds, per objective, the tallied questions with `stem`, `sat`, `correct`,
`options` and `topDistractor`. From it the app picks, for the weakest objective only:

- questions where `correct / sat` is below 50% and `sat` ≥ 3, worst first, at most **4**; and
- for each, the stem and the text of its top wrong option when it is a `candidate` (≥ 3 students and ≥ 25%).

This is all computed by code from the tally. No student id, name or count of any named person is in it; the
module never sees one (`distractors.ts`). Stems and option text are cut to 300 characters. If no question
qualifies, the button stays what it is today (an objective-level worksheet) and nothing new is sent.
**As built:** the facts also need `classBigEnough` (at least 8 finished papers): `remedialFactsFor`
(`services/remedialFacts.ts`) returns nothing for a smaller class, so a small class gets today's button.

**Request.** *As built, there is no `buildRemedialWorksheetRequest`.* The hand-off is `remedialWorksheetParams` in
`services/lessonPrep.ts`: it takes the objective's lesson by **id** (never the title), gives the lesson's own
subject and grade as picker indices, and adds a `remedial` route param (`encodeRemedialParam`). The worksheet
screen reads that param once at mount and `buildWorksheetRequest` (`services/generatorRequests.ts`) carries it. A new
optional request field, `remedial: { stem; wrongChoice? }[]` (max 4), carries the facts.

**Privacy and the pool.** A request carrying `remedial` is derived from one class's results, so it must never be
pooled or served to another teacher. *As built, three locks, not one:* (1) the client sends `contextSource:
'teacher'` only when facts are present; (2) `POST /generate/worksheet` re-parses `remedial` with `parseRemedial`
(`lib/remedial.ts`, which rebuilds each field and drops the rest) and forces `contextSource: "teacher"` whenever
any survive; (3) `lib/generationKey.ts` treats any request whose parsed `remedial` is non-empty as unshareable
even with an empty `additionalContext`, and keys it on a `remedialHash`. A request with `remedial` is therefore
never answered from, or stored into, `ai_artifacts`. `generationKey.test.ts` pins the key-level lock; the route's
own lock has no route-level test (`generateContent` cannot be stubbed there).

**Prompts, in two places** (CLAUDE.md: a structure lives on the offline path and the live one).
- Live: `worksheetPromptAr/En` (`artifacts/api-server/src/lib/prompts.ts`) gain a clause, printed only when
  `b.remedial` is non-empty. It says: write **new** questions, not copies, that practise the idea each stem tests;
  where a wrong choice is given, include at least one question whose wrong answer is that mistake; do not mention
  the class, the students or "your last quiz". A request without `remedial` is byte-for-byte what it is today,
  pinned like `llmGeneratorPromptPin.test.ts`. *As built:* the clause is printed for a worksheet only, never for
  homework, and `fixtures/worksheetPromptBaseline.json` pins the no-`remedial` prompt byte for byte, so the
  prompt version is not bumped.
- Offline (`generateWorksheet`, `services/ai/generators.ts`): with live AI off there is nothing that can aim at a
  misconception, so it ignores `remedial` and returns the ordinary worksheet for the objective. The screen says
  so (the existing provenance badge, `aiProvenance.ts`, plus a one-line note) rather than imply it is targeted.
  The honest label matters more than a fake effect.
- Keys: a maths remedial worksheet goes through the existing verifier like any other.

**Screen.** In `ClassGaps`, the «ورقة عمل» button routes to `/ai-tools/worksheet` with the picker params as
today, and, when facts exist, a `remedial` param. The worksheet screen shows a short banner «ورقة علاجية: تركّز على
أخطاء الصف» and stores the request with the saved material so a reopened sheet still says what it was for.
The teacher can clear the banner to get the plain worksheet.
*As built: one button, not two.* `ClassGaps` keeps a single button: when the weakest objective has facts it reads
«ورقة علاجية على أخطاء الصف» and carries the `remedial` param; otherwise it is today's «ورقة عمل» button. The
banner is `components/generator/RemedialBanner.tsx`, not shown for homework; clearing it is screen state only. It
also carries a one-line note when the last generation on the screen was the offline mock.

## Delivery

| PR | Scope | Ships alone? |
| --- | --- | --- |
| 1 | `from-quiz` route, `quizRequest.ts`, adapter, `SendQuizSheet`, quiz-screen and viewer entry, «ما الجديد» | yes: a teacher can send a quiz and see results today |
| 2 | `remedial` field, prompt clause (both languages), offline fallback + note, `ClassGaps` wiring, banner, «ما الجديد» | yes, but only useful after PR 1 or on exams |

Both are API + web + app changes, so a merge deploys `iqraa-api` and `iqraa-web`. Neither needs a schema migration.
PR 2 changes `prompts.ts`: the pin test is updated in the same PR and says which prompt text changed. Each PR adds
its write-up to the top of `docs/status-log.md`, and a «ما الجديد» entry dated the day it merges (PR 1's entry opens
the quiz screen; PR 2's opens the results screen, for roles including `teacher`).

## Testing

PR 1
- `fromQuiz` adapter, pure: each type lands as the table says (including an inline-blank fill-in, which must be
  teacher-marked and must not gain a second «{{1}}» box); worksheets convert exactly as before; bare-letter key
  resolved; no key → `missingKey`;
  a wide-scope quiz is not sendable; options never carry the `explanation` into the student body; a choice question that falls to the teacher keeps its options (or the «(صح / خطأ)» hint) in the prompt.
- Route tests alongside `fromWorksheet`'s: 400 on a malformed body, 404 on another teacher's class, 400 on an
  unevaluable objective, 201 with the auto/teacher counts; a stored quiz question has no `verified` field; the
  evaluation is `generator: "quiz"`, draft, `instantFeedback`.
- A DB test over both quiz sources: one quiz from the offline generator (`quizOnce`) and one shaped like a live
  reply through `normalizeQuiz`, each sent and read back. The tally then sees the multiple-choice questions.
- Mobile: `quizAssignment.test.ts` in `services/__tests__/`.

PR 2
- *As built* (there is no `buildRemedialWorksheetRequest`), three functions are tested, in
  `remedialFacts.test.ts`, `lessonPrep.test.ts` and `generatorRequests.test.ts`:
  - `remedialFactsFor`: a missed question is under half right with at least 3 sat, worst first; caps at 4 and cuts
    to 300 characters; a class too small for a pattern (`classBigEnough` false: fewer than `MIN_CLASS_PAPERS`, 8, finished papers), no tally, or another objective gives `[]`;
    an item carries only `stem` and `wrongChoice` (no id, name or count).
  - `remedialWorksheetParams`: the params carry the objective's own `lessonId` and its picker indices, not a title
    lookup, plus the facts as one `remedial` param; it is `null` for no facts or an unknown objective.
  - `buildWorksheetRequest`: without facts there is no `remedial` key and `contextSource` is `'curriculum'`; with
    them it carries `remedial` and `contextSource` is `'teacher'`.
- Pool: a `remedial` request is `contextSource: 'teacher'` and bypasses the pool both ways. *As built, this is pinned
  at the generation-key level, not the route:* `generationKey.test.ts` checks that a request with parsed `remedial`
  is unshareable even with no `additionalContext`, and that a request without it keeps its keys. There is no
  route-level test of `/generate/worksheet` (`generateContent` cannot be stubbed there), so the route's own forcing of
  `contextSource` is covered by reading, not by a test.
- Prompt pin: no `remedial` → unchanged text; with it → the clause appears in Arabic and English, and says "new
  questions, not copies".
- Offline path: `remedial` is ignored and the result is the ordinary worksheet (a test names this so it is not
  mistaken for a bug).
- Read the generated worksheet's questions and keys by eye on a real maths and a real chemistry result before
  merging (CLAUDE.md: a model's Arabic reads fluently either way). The first live remedial paper has never been
  written by a model; say so in the write-up if it is still true.

Before either PR: `pnpm run typecheck`; api-server `pnpm build` then `pnpm test`; mobile `pnpm test`.

## Risks and known limits

- **Wide-scope quizzes cannot be sent yet.** Many teachers build a unit or semester quiz. This is the first thing
  to lift once PR 1 is in use; the per-question `objective_id` already allows it.
- **The tally covers only multiple choice and true/false.** A quiz heavy in written questions gives thin remedial
  facts; fill-blank and short answers still count toward the objective gap but not toward a specific stem.
- **A small class gives no pattern.** Under 8 finished papers there is no `pattern`, so facts may be empty and the
  button falls back to today's generic worksheet. That is deliberate, not a fault.
- **The remedial prompt is untested against a live model** until PR 2 is checked by reading real output. The model
  may paraphrase a missed stem too closely; the clause forbids copying, and the check above is how that is judged.
- **A quiz edited after students sat it** can leave old answers under an option id that no longer matches; they
  fall into `other` in the tally, as in answer diagnosis. A published exam's questions are locked by the existing
  evaluation lock, so this needs a teacher edit between publishing and a retake.
- **Spend.** A remedial worksheet is one ordinary worksheet generation under the existing per-user and global
  budgets; there is no new cap, and it is never pooled, so each costs a model call.

## Files expected to change

API: `routes/evaluations.ts`; new `modules/assessment/quizRequest.ts`; `lib/db/src/schema/evaluations.ts` (the
`generator` union only); `lib/prompts.ts`; `routes/generate.ts` (force `contextSource` when `remedial`).
App: new `services/quizAssignment.ts`, `components/ui/SendQuizSheet.tsx`; `services/evaluations.ts`,
`services/lessonPrep.ts`, `services/generatorRequests.ts`, `services/ai/AIService.ts` (the `remedial` field),
`services/ai/generators.ts` (offline note), `app/ai-tools/quiz.tsx`, `app/ai-tools/worksheet.tsx`,
`app/workspace/view.tsx`, `app/evaluations/[id]/results.tsx`, `services/whatsNew.ts`, strings in both languages.
Docs: `docs/status-log.md`.
