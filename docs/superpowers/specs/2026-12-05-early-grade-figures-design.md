# Built-in diagrams for Grade 1–3 maths (number line, ten frame, hundred chart, fact triangle) — design

2026-12-05. **Status: sections 1–6 approved by the owner in conversation; this document awaits the owner's review.**

## Why

A teacher review of the maths content for grades 1, 2, 3, 4 and 7 (`رياضيات.xlsx`) kept asking for pictures the
generated worksheets, quizzes and slides do not have: a number line with jumps, a ten frame, a hundred chart,
the related-facts triangle. Today a Grade 1–3 clause tells the model to draw anything visual with «★ ★ ★» and
never refer to «الصورة».

The book's own figures are a different problem (step 4, not here): they are crops of the printed book, attached
by hand and never by a generator. Production worksheets and quizzes come from the live model
(`AI_LIVE_MODE=true`), so a diagram that only the offline bank can draw would never reach a teacher. The
diagrams therefore have to be **data the model emits and the server gates**, drawn by the app.

## Decisions taken with the owner

- **First slice: "Grade 1 core"** — four kinds: number line with jump arrows, ten frame, hundred chart, fact
  triangle.
- **Grades 1–3 maths**, in worksheet, homework, quiz, slides (`prompt-slides`) and lesson explanation
  (`lesson-teaching`). Not lesson plans, activities, infographics, **not exams**.
- **Approach A:** extend `lib/figure`'s `Figure` union with the new kinds and use it on every surface (the
  alternative, a second parallel drawing system, was rejected).
- **Word export:** planned as an embedded SVG with a PNG copy; built as a text description line (deviation 3
  below).

## 1. The four kinds, as data

`Figure = FunctionGraph | VectorsFigure | NumberLine | TenFrame | HundredChart | FactTriangle`.

| Kind | Data | Draws |
|---|---|---|
| `number-line` | `from`, `to` (span 5–20 with `step` 1, or up to 100 with `step` 10), `step`, optional `start` (dot), optional `jumps: [{from, by}]` (≤ 10, ±, every jump must land on the line) | Numbered ticks, start dot, curved arrows labelled «+3» |
| `ten-frame` | `frames`: 1 or 2, each `{filled, added}` with `filled + added ≤ 10` | 2×5 dots; `added` in a second colour for «make 10» |
| `hundred-chart` | `startRow`, `rows` (a window of 1–10 rows), `hidden` (≤ 10 blank cells), `shaded` (≤ 20 tinted cells), `arrows` (≤ 6 moves of ±1 or ±10) | The chart, blanks, tints, arrows |
| `fact-triangle` | `top`, `left`, `right`, `hidden` corner | «مثلث العلاقات»; the gate refuses `top ≠ left + right` |

Architecture:

- Each new kind has **one layout function** in `lib/figure` returning pixel primitives (lines, arcs, circles,
  rectangles, text). The SVG drawer (PDF, Word, PPTX, admin review) and the on-screen drawer (`FigureView`,
  react-native-svg) only paint that list.
- The existing graph and vectors code in `figureSvg` / `FigureView` is untouched, so nothing that works today
  changes.
- Digits are Latin in the data and Arabic-Indic only at display time. The number line runs left to right in
  both languages.
- `resolveFigure` stays the one gate: it refuses a figure whole and never repairs it. A refused figure leaves
  the question text alone. Labels stay 1–3 letters; every number has a bound in `FIGURE_LIMITS`, from which the
  prompt text is generated.

## 2. One figure, two views — nothing in a question gives the answer away

The model writes one complete figure. The drawer chooses a **view**:

- **question view** — a student's paper or screen, and a slide that asks a question;
- **answer view** — the answer key, worked example and explanation slides.

Blanking happens when the figure is drawn, not in the prompt, so a figure that contains the answer can never
show it in a question.

| Kind | Question view | Answer view |
|---|---|---|
| `number-line` | Range, start dot and jump arrows drawn; the tick where the last jump lands loses its number and shows an empty box «□». A figure with no jumps is a plain line (for "draw the jumps" questions). | Everything, landing number in the answer colour |
| `ten-frame` | Dots as given; no total is ever printed | Same plus the total under the frame |
| `hundred-chart` | `hidden` cells blank; any cell an arrow lands on is also blank | Blanks filled in the answer colour |
| `fact-triangle` | The `hidden` corner is an empty box; the gate requires exactly one hidden corner for a question figure | The missing number filled in |

The alt text is built per view and the question view never names a blanked number.

Gate checks that hold in every view: jumps and arrows land inside the line or chart; the triangle's top equals
left + right; blank, shaded and jump counts stay within their limits.

Known limit: a question whose **text** states its answer («5 + 3 = 8، ارسم القفزات») is a prompt problem the
figure code cannot catch.

## 3. How each surface carries and draws a figure

| Surface | Stored as | Checked by |
|---|---|---|
| Worksheet / homework question | `WorksheetQuestion.visual` | the server as it tidies the model's reply, and again before the pool stores it |
| Quiz question | `QuizQuestion.visual` | `normalizeQuiz` |
| Slide | new `VisualBlock` kind `{ kind: 'figure', figure }` (in `KNOWN_VISUAL_KINDS`, beside `plot` and `chart`) | the server's slide clean-up and `polishDeck` |

`visual` is separate from `WorksheetQuestion.figure`, the hand-attached book picture. An unknown kind is skipped
by every renderer, as today. Editing a question's text **drops** its visual (as `bodyAfterEdit` does for exams
and `worksheetEdits.ts` does for working).

| Where | View |
|---|---|
| Worksheet / quiz screens, student's assigned worksheet | question view; answer-key panel uses answer view |
| PDF / print (HTML) | questions: question view; answer key: answer view |
| Presenter | question view until the reveal, then answer view (reuses `visualOnReveal`) |
| PowerPoint | question view on the question slide; answer view wherever the export already prints the answer (`visualForExport`); inserted as an SVG image |
| Lesson explanation deck | answer view on concept and worked-example slides |

Side effect, accepted: concept/worked-example `visual`s (graphs, vectors) that only student explanation cards
draw today will now also appear on teachers' decks. They are already gated.

**Word** builds from plain text. `docx` embeds an SVG only with a PNG fallback; on a phone a PNG needs a
rendered view. Plan: embed the SVG (Word 2016+), render the PNG copy in the browser on web; any renderer that
cannot draw a figure prints its question-view description in a box (e.g. «خط أعداد من ٠ إلى ٢٠، يبدأ عند ٥،
وعليه ثلاث قفزات»). To be checked in real Word and in LibreOffice.

## 4. Prompts and cache keys

- Applies to Grade 1–3 **maths** (`clauseGradeOf` ≠ null and `subjectOf` = mathematics) for `worksheet`,
  `homework`, `quiz`, `prompt-slides`, `lesson-teaching`. Exams keep accepting only graphs and vectors.
- New `earlyFigureFormatAr/En()` in `figurePrompt.ts`, built like `figureFormatAr/En`: every limit from
  `FIGURE_LIMITS`, every example tested against the gate, and the instruction "give the whole figure; the app
  hides the answer from the student".
- The Grade 1–3 «★ ★ ★ / never refer to the picture» line changes **for maths only**: if one of the four
  drawings shows it, put it in `visual`, and write the question so it still works without the drawing; anything
  else stays ★ symbols or words. Arabic, science and English keep today's wording byte for byte.
- If the gate drops a figure and the text points at it («خط الأعداد الآتي», «في الشكل»), the question is
  removed and the existing quiz/worksheet top-up replaces it. Any other refused figure leaves its question.
- New `EARLY_FIGURE_VERSION` in `generationKey.ts`, joined to the key only for those kinds at Grade 1–3 maths,
  like `EARLY_MATH_WORDING_VERSION` (PR #1616). Those pools regenerate on first request; every other key is
  unchanged. Students' approved explanations are read by lesson and do not move until an admin approves new ones.

## 5. The offline bank (demo mode and live fallback)

`RemoteAIService` falls back to the mock when a live request fails, so the bank must draw too.

- A `lib/math-practice` item gains optional `visual`; the offline worksheet/quiz builders copy it to the
  question and the class deck builder turns it into a `figure` slide visual. `eq`, duplicate detection and the
  key are unchanged.
- A family draws only in variants where the question view really hides the answer:
  - number line: `line_add`, `line_sub`, `number_line_g2`, `nearest_ten_g1` (not "which number did she start
    from?", since the question view blanks the landing, not the start);
  - ten frame: `make_ten`, `addMakeTen`, `subMakeTen`, `count_*` (1–10);
  - hundred chart: `number_chart`, `skip_g1`, `before_after_g1`, `tens_add_g1`;
  - fact triangle: `related_g1`, `related_g3`.
- The mock `lesson-teaching` for a Grade 1–3 maths lesson takes its worked example's figure from the same family.
- Bank figures pass the same `resolveFigure` gate.

## As built (2026-12-07) — where the code differs from sections 1–5

Phases 1–4 and 6 are built; **section 4 (prompts and cache keys) is not** — it waits for PR #1616. Until it
lands no live model is offered the four drawings, so live generation does not emit them; the offline bank,
the gate, every renderer and the explanation deck are in place.

1. **Ten frame.** `added` dots are the child's blank: the question view draws them as empty cells, the
   answer view fills them in the answer colour. The total is never printed in the question view.
2. **Fact triangle** carries `op: 'add' | 'mul'` (top = left + right, or top = left × right), so Grade 3
   multiplication families can draw it. The gate checks whichever applies.
3. **Word / text.** v1 prints a «الشكل: …» description line (the question-view alt text) in the Word and plain-text
   exports. It does not embed an image; the SVG/PNG embed in section 3 is a follow-up.
4. **Offline bank: five families**, not the list in section 5: `line_add`/`line_sub`, `number_chart`,
   `make_ten`, `related_g1`/`related_g3` and `nearest_ten_g1`. `skip_g1`, `before_after_g1`, `tens_add_g1`,
   `number_line_g2` and `count_*` stay text-only. Pick lists of `make_ten`, `related_*` and `nearest_ten_g1`
   grew by one variant each, so seeded draws of those families moved.
5. **PowerPoint** draws native shapes (lines, boxes, ellipses, freeform arcs, one text box per label) from the
   same `layoutEarly` primitives, not an SVG image, so a teacher can edit a number.
6. **A worked example's figure** is gated as a `question` figure, because the slide is attempt-then-reveal; the
   answer view appears on reveal.
7. **`usesEarlyFigures`** decides on `clauseGradeOf` and `subjectOf` (Grade 1–3 maths in a kind whose prompt
   offers figures), not on `hasEarlyMathWording`, which is #1616's. Task 12 may tighten it.
8. **Offline explanation** stays text-only: there is no offline `lesson-teaching` generator, and its
   solved items exist only for Grade 10.

## 6. Testing

Following the repo's test globs: api-server `src/**/__tests__/**/*.test.ts`, mobile `services/__tests__/`
only, `lib/*/src/__tests__`.

**`lib/figure`**
- Gate: each kind accepts its examples and refuses every bound (span, counts, off-line jump, triangle sum,
  duplicate/misspelt labels, NaN/Infinity/huge numbers, extra keys), refused whole, never repaired
  (`gate.test.ts`, `adversarial.test.ts` style).
- Layout is deterministic and primitives stay inside the viewport.
- **Reveal rule, the load-bearing test:** for every kind, render the question view and assert its SVG text and
  alt text contain neither the blanked value nor the answer, while the answer view does; including a figure
  built to leak (answer in a label, jump landing on a shaded cell).
- Latin digits in data, Arabic-Indic only in the drawn text; the number line is left-to-right under RTL.
- Existing graph and vectors output is byte-identical (golden), so nothing that works today moved.

**`lib/math-practice`**
- Every flagged family × many seeds: the visual passes `resolveFigure`, its question view does not contain the
  item's answer, and variants listed as text-only carry none.
- Items' `eq`/`answer`/`wrongs` for the same seeds are unchanged; `devLoadOrder.test.ts` still passes (no new
  import cycle).

**`artifacts/api-server`**
- Worksheet, homework and quiz normalisation keep a valid visual, drop an invalid one with its question text
  intact, and remove a question whose text points at a dropped figure (then the top-up replaces it).
- Prompt tests: examples in `earlyFigureFormat*` pass the gate and quote `FIGURE_LIMITS`; the maths clause for
  grades 1–3 offers `visual`; the ★ line is unchanged for Arabic, science, English, Grade 4 and Grade 10;
  exams still list only graphs and vectors.
- Key tests (as `firstGradePrompts.test.ts`): keys move for the five kinds at Grade 1–3 maths; keys for Arabic,
  Grade 4, Grade 10, lesson plans, activities and exams are pinned equal.
- Existing suites (`mountOrder`, `llmGeneratorPromptPin`, `systemDbFiles`) pass unchanged.

**`artifacts/mobile`**
- `deckVisuals`: `figure` is a known kind; unknown kinds are still skipped; question vs answer view by
  `visualOnReveal`/`visualForExport`.
- Editing a question drops its visual; HTML export prints question view in the paper and answer view in the key;
  PPTX embeds an SVG image on the right slides; Word embeds SVG+PNG or the description box.
- A «ما الجديد» entry (`whatsNew.test.ts` checks keys, date and roles).

**Manual, before merging (not in CI)**
- Web build, phone and desktop, light and dark, RTL: all four kinds in a worksheet, quiz, presenter and
  explanation deck.
- Open the Word and PPTX files in real Word/PowerPoint and LibreOffice.
- Generate a handful of live Grade 1–3 papers and **read each question and check each key** (CLAUDE.md), plus
  confirm the pool regenerated and an old Arabic key did not.

## Out of scope

Exams; grades 4+ (the Grade 4 book figures are a separate, detached problem); book-figure matching for grades
1, 2, 3 and 7 (step 4); the empty «التقدير» deck, which needs the stored artifact or a regeneration.

## Risks

- A model that writes a question whose text depends on a figure the gate then drops: handled by removing and
  topping up, bounded by the existing top-up call.
- Word rendering differs by version: mitigated by the description-box fallback; verified manually only.
- The pool restart overlaps PR #1616's; both together cost one regeneration per pooled artifact.
