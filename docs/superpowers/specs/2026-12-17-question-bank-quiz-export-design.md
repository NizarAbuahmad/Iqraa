# Question bank — «ورقة اختبار» (PR 2c) design

Parent design: `docs/superpowers/specs/2026-12-17-question-bank-design.md` («Teacher flow», item 3). PR 2b shipped the bank screen and
the evaluation-editor buttons (draft PR #1721). This is the quiz half of "add to a quiz or worksheet"; the worksheet export and the
save button on generator results are **not** in 2c.

## Goal

A teacher on the bank screen ticks questions and presses «ورقة اختبار». A quiz made from them opens in the existing quiz screen,
where the teacher already prints, exports, shares, saves and shows the answer key.

## Approach: reuse "reopen a saved quiz"

`app/ai-tools/quiz.tsx` already opens a saved material through `?savedId=…` (`getItem`, then `JSON.parse(item.content) as QuizOutput`).
2c builds a `QuizOutput` from the ticked rows, saves it with the existing `saveItem({ type: 'quiz', … })` (`services/workspace.ts`),
and navigates to `/ai-tools/quiz?savedId=<id>&lessonId=<kb id>`. No change to the quiz screen, the export code or the API.

## The converter (`services/questionBankQuiz.ts`, pure, no React Native imports)

`bankRowsToQuiz(rows, { lang, title })` → `{ quiz: QuizOutput | null, skipped: { id, reason }[] }`.

A row converts only when it can be a quiz question without guessing; otherwise it is skipped with a reason code:

| bank type | quiz question | converts when |
|---|---|---|
| `multiple_choice` | `text` = `body.stem`; `options` = option texts in order; `correctAnswer` = the text of the one option whose id is in `expectedAnswer.optionIds` | not `multiSelect`; ≥ 2 options with distinct non-empty texts; exactly one correct id that exists |
| `true_false` | `text` = `body.statement`; `options` = `['صح','خطأ']` (ar) / `['True','False']` (en); `correctAnswer` = the first for `value === true`, the second for `false` | `expectedAnswer.value` is a boolean |
| `fill_blank` | `text` = `showBlanks(body.template)`; `correctAnswer` = the first accepted answer | exactly one blank with ≥ 1 accepted answer |
| `short_answer` | `text` = `body.prompt`; `correctAnswer` = `expectedAnswer.modelAnswer` | non-empty prompt and model answer |
| anything else | — | skipped, reason `type` |

- `points` = the row's `marks`; `totalPoints` = their sum. `duration` = `max(10, ceil(n × 2 / 5) × 5)` minutes (the quiz screen only
  offers a duration picker at generation time; the teacher can't edit it after, so it is derived and stated here).
- Questions are grouped by `QUIZ_TYPE_ORDER` (`lib/exam-paper`), stable within a type; ids are `bq-1…`.
- `body.visual` (already in the figure gate's canonical form) is carried as `QuizQuestion.visual`.
- `explanation` is `''` for all four types (the bank has no separate explanation); the plan's Task 1 checks that the quiz screen and
  exports print nothing odd for an empty explanation.
- **Provenance:** none is added to a quiz question. `fromBank` is **never** set (it means the offline bank, not this one), and the
  quiz carries no badges. A paper's absent flag is read by the screens as "nobody reviewed this answer", so a `verified` bank row is
  understated, never overstated. `lessonId` is not set per question (the quiz-level `lessonId` rides in the route).
- **Paper language follows the rows, not the UI (since the PR 2c review).** `quizLanguageForRows(rows)` returns `'ar'` when at least half
  of the rows' main text (stem / statement / template / prompt, the field the converter reads for the type) contains Arabic script
  (`/[\u0600-\u06FF]/`, so maths notation with Arabic words counts), else `'en'`; no rows gives `'en'`. The screen uses it for the
  converter's `lang` (the true/false pair), the saved `language` and the title, because the maths and chemistry bank is Arabic and an
  English-UI teacher must not get an «English» paper with Arabic stems.
- **Skip reasons:** `type`, `multi_select`, `options`, `key`, `blanks`, `text`, and `marks` (a missing, zero, negative or non-finite
  mark; it used to fold into `key`). The screen's skipped line names the reason only when every skipped row shares it
  (`uniformSkipReason`, correct singular/dual/plural agreement); with mixed reasons it uses a neutral line. It is not shown when nothing
  is eligible: then only «لا يمكن وضع أي من الأسئلة المختارة في ورقة اختبار» shows.
- Nothing is converted from the question text: `questionText` isolation (bidi) is applied by the quiz screen as for any quiz.

## The screen (`app/ai-tools/question-bank.tsx`)

- In **standalone mode only** (no `evaluationId`), the bottom bar shows «ورقة اختبار (٧ من ٩)» beside «أضف إلى تقييم»: the eligible
  count of the ticked rows out of all ticked. Pick mode (opened from an evaluation) shows no quiz action.
- Disabled when no ticked row is eligible. When some are skipped, a one-line notice says how many can't go in and, when they all share one
  reason, why (a neutral line otherwise).
- Press: convert → `saveItem({ type: 'quiz', title, subject, grade, topic, language, content: JSON.stringify(quiz), formState })` →
  `router.push('/ai-tools/quiz', { savedId, lessonId, … })`. `formState` carries `gradeIdx`, `subjectIdx`, `topic` of the picked lesson
  so the quiz screen reopens on the right scope (`readIndexParam` falls back safely for the pickers it does not set). The language is
  `contentLang(subject id, uiLang)` exactly as the quiz screen computes it. A latch guards double presses; a failure shows a `qb*`
  message and keeps the selection.
- A paper is built from the current lesson only; the selection is already cleared on a lesson change.
- Still behind `QUESTION_BANK_ENABLED` and the hidden Tools card: no «ما الجديد» entry.

## Out of scope

Worksheet export, «احفظ في بنكي» on generator results, editing quiz question provenance, any change to `quiz.tsx`, exports or the API.

## Testing

Converter unit tests (every type, every skip reason, order, marks, the duration rule, visual carry, `fromBank` absent); source pins with
mutations for the screen change; a real-API browser run: tick, «ورقة اختبار», land in the quiz screen with the right paper, export it, reopen
it from «موادي».

## Known limits (record in the status log)

Multi-select, multi-blank, matching and the open types never reach a quiz; the paper carries no per-question key provenance; the
duration is derived; a quiz made from the bank is an ordinary saved quiz (editing it in «موادي» does not touch the bank).
