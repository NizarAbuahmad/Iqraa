# Question bank — «ورقة عمل» (PR 2d) design

Parent designs: `2026-12-17-question-bank-design.md` («Teacher flow», item 3) and `2026-12-17-question-bank-quiz-export-design.md` (PR 2c,
draft #1736), whose approach and rules this PR repeats for the worksheet. The generator-result «احفظ في بنكي» button, homework and
matching rows are **not** in 2d.

## Goal

On the bank screen a teacher ticks questions and presses «ورقة عمل». A worksheet made from them opens in the existing worksheet
screen, where the teacher already prints, exports, shares, saves and shows the answer key.

## Approach: reuse "reopen a saved worksheet"

`app/ai-tools/worksheet.tsx` opens a saved material through `?savedId=…` (`getItem`, then `JSON.parse(item.content) as WorksheetOutput`).
2d builds a `WorksheetOutput` from the ticked rows, saves it with `saveItem({ type: 'worksheet', … })` and navigates to
`/ai-tools/worksheet?savedId=<id>&lessonId=<kb id>`. No change to the worksheet screen, the export code or the API.

## The converter (`services/questionBankWorksheet.ts`, pure)

`bankRowsToWorksheet(rows, { lang, pairLang, title })` → `{ worksheet: WorksheetOutput | null, skipped: { id, reason }[], eligible }`.

It reuses the per-row rules of `questionBankQuiz.ts` — it calls `quizQuestionFromBank` and maps its result — so the two papers can never
disagree about which rows are usable, why a row is skipped, or what its key is. Skip reasons and `uniformSkipReason` are the quiz's.

| from a converted quiz question | worksheet question |
|---|---|
| `text` (with the screen's answer space appended for short answer, and for fill-blank only if its stem has no blank, as the offline generator guards it; none for MC / true-false) | `text` |
| `options` (MC and true/false) | `options` |
| `correctAnswer` | `answer` and the matching `answerKey` entry |
| `points`, `visual` | `points`, `visual` |

- Sections: one per type present, in `QUIZ_TYPE_ORDER`; `type` is that type; titles are the worksheet's own section titles
  (`sectionTitleAr/En` wording, with the section's total points). Questions keep their order within a section.
- `answerKey`: `{ num, answer }` numbered across sections in paper order. **No `solution`**: the bank holds no working and none is invented.
- `instructions`: a short plain line (no «مثال محلول» wording, which would promise an example the paper does not have).
- Never set: `workedExample`, `fromBank`, `lessonId`, `lesson`, `shortfall`, `sources`, `lab`.

## The screen

Same standalone-only rule as 2c (no `evaluationId`): a second bar button «ورقة عمل (n من m)» next to «ورقة اختبار». Eligibility is the same
set, so both buttons show the same n; the skipped line stays one line (the reasons are the quiz's). It builds with the same `lang`
(`contentLang(subject id, uiLang)`, what `worksheet.tsx` computes as `outLang`), the same `pairLang`, the same carried-lesson topic and
title language, the same saved-id ref (keyed by paper content, so a quiz and a worksheet of the same rows do not collide: the key
includes the type), `saveItem({ type: 'worksheet', title, subject, grade, topic, language, content, formState })`, then
`router.push('/ai-tools/worksheet', { savedId, lessonId, gradeIdx, subjectIdx, topic })`. `formState` carries what `worksheet.tsx` saves
(`gradeIdx`, `subjectIdx`, `topic`, `lessonId`). Both actions share one press latch so the two papers cannot be made at once.

## Honesty and limits

- No provenance mark, as in 2c. A bank-made worksheet is an ordinary saved worksheet; editing it never touches the bank.
- Multi-select, multi-blank, matching and open types never reach a worksheet (matching has a native worksheet format; deliberately left
  for a later PR).
- The reopened worksheet's form shows its defaults; the header badge reflects the last generation on the device. As in 2c, `worksheet.tsx`
  does not read a saved paper's `language`, so an English UI over an Arabic bank can show English chrome around Arabic stems.
- No «ما الجديد» entry: the card is hidden and the flag is off.

## Testing

Converter unit tests (reuse of the quiz rules, sections and their order, answer space on short answer (fill-blank only if its stem has no blank), never MC / true-false, key numbering and
text, `points`, `visual`, no forbidden fields, nothing-converts, source pin); locale keys with exact strings; a screen source-pin test with
mutations; the real-API browser run (ticked mixed rows → worksheet in the right order, key correct, English UI, dark, reopened from
«ملفاتي», export sheet and print preview); status-log entry.
