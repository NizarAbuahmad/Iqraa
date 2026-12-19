# Question bank — «احفظ في بنكي» on generator results (PR 2e) design

Parent designs: `2026-12-17-question-bank-design.md` («Teacher flow»: «احفظ في بنكي» appears on each question in the generator results and
the evaluation editor), PR 2b (the evaluation-editor button, shipped in #1721), PRs 2c / 2d (the bank → quiz / worksheet converters,
#1736 / #1739). This is the other direction for the two generators that make questions: a quiz or worksheet the teacher just generated.

## Goal

A teacher who likes a generated quiz or worksheet can keep its questions in their own bank — the whole paper at once, or one question — and
find them again, filed under the lesson, on the bank screen.

## Approach: use the write route that already exists

`POST /question-bank/questions` already accepts `{ from: 'content', origin: 'saved_from_paper', lessonId, question }`
(`parseSaveBody`, `rebuildQuestion`, `saveToBank`): the server rebuilds every field from a whitelist, ignores any client-sent key basis, and a
paper's question is stored as `ai_unchecked` (never «تم التحقق»: the server cannot vouch for it), private to the caller, with the duplicate
check returning 200 «already there». **No API change.** The client gets a pure converter and one client method.

## The converter (`services/questionBankFromPaper.ts`, pure)

The inverse of `questionBankQuiz.ts` / `questionBankWorksheet.ts`: a `QuizQuestion` or `WorksheetQuestion` → the `question` object
`rebuildQuestion` reads (`type`, `body`, `expectedAnswer`, `difficulty`, `marks`), or a skip reason.

| paper question | bank question | converts when |
|---|---|---|
| multiple choice (`text`, `options[]`, answer text) | `multiple_choice`: `body {stem, options:[{id,text}]}`, `expectedAnswer {optionIds:[id of the option equal to the answer]}` | ≥ 2 distinct non-empty options and exactly one equals the answer text |
| true/false (`options` = the pair, answer one of them) | `true_false`: `body {statement}`, `expectedAnswer {value}` | the answer is exactly one of the two pair words (ar or en) |
| fill-blank | `fill_blank`: `body {template}` with one `{{1}}` where the paper shows its blank, `expectedAnswer {blanks:[{accept:[answer]}]}` | the paper text holds exactly one run of underscores and the answer is non-empty |
| short answer / word problem | `short_answer`: `body {prompt}`, `expectedAnswer {modelAnswer}` | non-empty text and answer; a worksheet's appended answer space («الإجابة: ____») is removed from the prompt |
| anything else (match, order, spot-error, graph, draw, a paper from the bank) | — | skipped: `type` |

- `marks` = the question's points (positive, at most the server's limit, else skipped `marks`); `difficulty` = the screen's own tier
  (`easy`→`basic`, `medium`→`standard`, `hard`→`advanced`); a paper made of mixed tiers carries the screen's picker value.
- A question that came from the bank (`bq-` ids on a quiz, or a flag the 2c/2d converters set; the implementer reads what marks a bank
  paper) is skipped: it is already there. A question with a figure/`visual` is skipped in this PR (the server's `rebuildQuestion` drops
  `visual`, and a saved question without its figure would read wrong).
- The converter never sets a key basis, a verification flag or an origin beyond `saved_from_paper`.

## The client method

`questionBankApi.saveContent({ lessonId, question })` → `{ item, created }` (201 / 200 both resolve), beside `saveFromEvaluationQuestion`,
same error class and codes.

## The screens (quiz and worksheet generators only)

- **Gating.** Rendered only when the bank is on (`useQuestionBankStatus` three-state: not while loading or failed or off) and the screen holds
  the picked lesson's KB id (`usePickedLesson`'s id — never re-derived from the title, CLAUDE.md). No lesson id → no button.
- **Whole paper:** «احفظ أسئلة الورقة في بنكي» in the result's action row. It converts every question, saves them one by one (sequential,
  one latch), and answers with one toast: how many were saved, how many were already there, how many could not go in. Any single failure
  is counted, never aborts the rest.
- **One question:** a small «احفظ في بنكي» on each question card, with the saved state remembered per question for the session (a second tap
  says «محفوظ من قبل», it does not post again).
- Both honest about what they save: the toast and the card say the question is saved to «أسئلتي» — never «تم التحقق» — and the bank screen
  will show it with its normal «غير متحقق منه» badge.
- A paper opened from the bank (2c / 2d) or reopened from «ملفاتي» that holds bank questions offers nothing for those questions.

## Limits (recorded in the status log)

Matching / order / spot-error / graph / draw questions and anything with a figure never reach the bank from a paper; difficulty is the
screen's, not per question; a saved question is not linked to the paper it came from (`origin_ref` is the server's); marks and difficulty
can't be edited after saving (a later screen); still behind `QUESTION_BANK_ENABLED` and the hidden Tools card — no «ما الجديد» entry.

## Testing

Converter tests (each row of the table, each skip, answer-space removal, round-trip: a bank row → 2c quiz question → this converter gives an
equivalent bank question for every converting type; same for 2d), the client method (fake `apiFetch`: body shape, 201/200, error codes), a
screen source-pin test with mutations for both screens (gating, lesson id carried, no key-basis claim, latch, no `palette`), locale keys with
exact strings, a real-API browser run (generate a quiz and a worksheet offline, save one question and the whole paper, see them on the
bank screen as «غير متحقق منه» and «لي», second press says already there, flag off hides it), status-log entry.
