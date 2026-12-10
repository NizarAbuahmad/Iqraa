# Drawn figures in worksheets and quizzes — design

2026-12-06. Approved in chat (scope, figure kinds, «ارسم», approach). Answers a Grade 1–10 maths
teacher's review of the generated material. Sub-project 1 of two:
- sub-project 1 (this spec): figures in **worksheets and quizzes**;
- sub-project 2 (own spec, later): the same figures on **lesson-deck slides**.

## Why

The teacher's review, in two findings:

1. The AI is strong on arithmetic and algebra and weak on geometry and graphing. It explains a figure in
   words, or pastes the book's picture without using it.
2. The platform has no way to put a drawing in a worksheet or a short quiz, although some lessons cannot be
   understood or solved without one: a circle, a triangle's sides, a cuboid; the number line and the picture
   in Grade 1–2 addition and subtraction; bar charts, dot plots and stem-and-leaf in every grade's graphing
   lesson.

The teacher marked the Grade 7 lesson «العلاقات بين الزوايا» as the worst example: a lesson built on drawing
angles and the relations between them, served with book pages and purely verbal questions. The screenshot
that came with the review shows the worksheet screen with the «ارسم» chip (and «وصل», «رتّب الخطوات»,
«أين الخطأ؟») greyed out under «غير متاح لهذا الدرس: لا توجد في البنك أسئلة كافية لهذا النوع».

Two exported decks (Grade 1 «الآحاد والعشرات», 14 slides; Grade 7 «العلاقات بين الزوايا», 18 slides) show the
same gap on slides, which sub-project 2 takes: the angles deck's three «من كتاب الطالب» slides are whole book
pages, its quick checks and closing questions are text only, and its «تدريب موجّه» / «تدريب مستقل» slides
carry no task; the Grade 1 deck has no bundle or counter picture at all, and its homework refers to «الصورة
المرفقة», which does not exist.

## Where we start (checked 2026-12-06)

- **`lib/figure`** (`@workspace/figure`) already holds the pattern this spec extends: a `Figure` union
  (`function-graph`, `vectors` — `types.ts`), a gate that refuses a figure outside its limits whole
  (`resolveFigure`, `FIGURE_LIMITS` — `gate.ts`), a layout (`geometry.ts`), a standalone SVG string
  (`figureSvg` — `svg.ts`, written for exports with no React), alt text (`alt.ts`) and
  `figureConsistentWith`, which ties a drawing to the answer check.
- **Exam questions** can carry `body.visual` (API: `questionVisual.ts`, `llmGenerator.ts` rule 9;
  app: `QuestionVisual` → `FigureView`). Live path only, maths only, function graphs and vectors only. An
  edit to a question's wording or key removes its drawing (`bodyAfterEdit`).
- **Worksheet questions** (`WorksheetQuestion`, `services/ai/AIService.ts`) have `figure?` (a *book* figure a
  teacher attaches by hand, never set by a generator) and `format?` (match / order / spot-error / graph).
  **Quiz questions** (`QuizQuestion`) have neither. Neither carries a `visual`.
- **«ارسم»** is the `graph` format: a coordinate grid with the expressions to plot
  (`services/ai/worksheetFormats.ts`). It is unavailable for any lesson whose bank has no graphable item,
  which is nearly every geometry and Grade 1–6 lesson.
- **Labels cannot hold values** (`LABEL` in `gate.ts`): 1–3 letters, optionally a digit or prime. That is what
  stops a drawing giving the answer away, and it also means today's gate cannot draw «m∠1 = 30°».

## Approach

**Parametric figures, drawn by code, keyed by code.** A figure is a small set of parameters (angle measures,
side lengths, data values). A gate validates it, code lays it out and draws it, and — where the family is
code-generated — code computes the answer from the same parameters, so figure, wording and key cannot
disagree.

Rejected:
- *The model writes raw SVG.* It cannot be gated, Arabic labels break, the drawing can contradict the key
  and the unknown can be drawn in.
- *A library of pre-drawn images.* The numbers cannot vary, so every worksheet on a lesson shows the same
  picture; and the book's own figures are already attachable by hand.

## Design

### 1. Figure kinds

Added to the `Figure` union, each with its own gate, layout, SVG and alt text. Every kind is small and
declares its own limits in `FIGURE_LIMITS`. `resolveFigure` returns `null` for a kind this build does not
know (the union is open on purpose).

| Kind | Draws | Typical lesson |
|---|---|---|
| `angles` | two intersecting lines; a line with a ray (adjacent, straight line); a right angle split in two — arcs, letters, given measures | Grade 7 «العلاقات بين الزوايا» |
| `shape` | triangle, quadrilateral, circle (radius, diameter, chord), cuboid, cylinder — letters, tick marks, given lengths | Grades 4–10 geometry, area and volume |
| `number-line` | a line with marks, a start point and jump arcs | Grade 1–2 addition and subtraction |
| `counters` | tens-and-ones bundles, ten-frames, groups of objects with some crossed out | Grade 1–2 place value, addition and subtraction |
| `chart` | bar chart, pictograph, dot plot, stem-and-leaf, from the data in the question | graphing lessons, every grade |

Shared rules, enforced in the gate and pinned by tests:
- **Never repaired.** A figure outside the limits is refused whole; the question shows words alone.
- **Givens and unknowns.** A figure separates `givens` (values the student needs, printed: «٣٠°», «٥ سم»,
  a bar's height) from `unknowns` (printed only as a letter or «؟»). The gate refuses a figure that prints an
  unknown's value, and the label rule (1–3 letters) still applies to every label. A given printed in a
  figure is allowed because it is part of the question; the answer is never in the figure.
- **Latin maths, Arabic display.** Parameters are numbers and latin letters; Arabic digits and letters
  (`س`) are produced at draw time only (CLAUDE.md, *Conventions*).
- **Digits next to operators.** Any printed value that mixes digits and operators goes through
  `forceLtr` / `displayLtr`; each kind is checked in a browser, RTL, light and dark.
- **Bounded size.** Counters cap at 20 objects a group; charts at 8 categories and 40 data points; shapes
  take lengths on a fixed grid. A figure stays under `maxBytes`.
- **Alt text** for every kind, so the figure is described when it cannot be seen.

### 2. Questions carry a drawing

- `visual?: Figure` is added to `WorksheetQuestion` and `QuizQuestion`. It is distinct from the existing
  `figure` (a book picture a teacher attaches).
- The app draws it with `FigureView`; print and PDF use `figureSvg` through `buildWorksheetHTML` and the quiz
  HTML builder, beside the question and before its options; the key prints the same figure, with the answer
  marked where the kind has one (a finished «ارسم» drawing, the unknown angle's arc highlighted).
- **An edit drops the drawing.** Changing a question's text, options or answer removes its `visual`
  (`worksheetEdits.ts`, as `bodyAfterEdit` does for exams, and as a worksheet's working is already dropped):
  a drawing that may no longer match is worse than none.
- **Stored and shared papers.** A saved worksheet or quiz stores `visual` with the question. A shared
  artifact (`ai_artifacts`) is only stored when every drawing passes the gate (`assertUsableGeneration`),
  and a student-facing read re-gates it, as `studentView.ts` does for exams. The pool's variant key does not
  change; a paper made before this change simply has no drawing.
- **Exam questions** (API) already carry `visual`; the new kinds ride the same door, with the same gate and
  the same «a drawing inside `body` is ignored» rule.

### 3. Generators

Offline and live must agree (CLAUDE.md: a format lives in two places), so each is specified.

**Offline (the bank).** New figure-bearing families in `lib/math-practice`, one per lesson group:
- angle relations: find a vertical, supplementary, complementary or adjacent angle; solve for `x` in
  `(3x+5)°` and `50°` setups (the Grade 7 lesson in the screenshot);
- triangle, circle and cuboid questions: label the parts, find a missing side, perimeter, area, volume;
- number-line and counter questions for Grades 1–2;
- charts: read a bar, a count, a stem-and-leaf's median, build a table from a picture.

Each family builds `{ figure, stem, answer, working }` from one parameter set, so the answer is computed from
the same numbers the figure draws. These items are `computed`, not `verified`: nothing has *checked* them,
and the badge «تم التحقق» is never set from a code-computed key (CLAUDE.md, *Things that have bitten
before*). `steps.test.ts`'s rule stays: a family needs at least two solved items before it can be studied.

**Live (`/generate/worksheet`, `/generate/quiz`).** `figurePrompt.ts` describes the new kinds from
`FIGURE_LIMITS` (so it cannot drift from the gate) and the exam prompt's rule is mirrored for worksheets and
quizzes: a question may carry **one** `visual` when it is about a figure, never inside the question body,
never naming a textbook figure. The model supplies parameters, the gate validates them, and
`figureConsistentWith` is extended where the relation is checkable (supplementary angles sum to 180°,
vertical angles are equal, a chart's totals). A figure that cannot be checked is still drawn, and the
question carries no verification claim. The count enforcement and repeat replacement for quizzes and the
top-up for worksheets are unchanged; a figure never counts as an extra question.

### 4. «ارسم» becomes real

- A new `draw` worksheet format: the student completes a blank grid, a number line or a partly drawn figure
  **on paper**. `format.kind` gains `draw` with a `visual` for the blank, and the key carries the finished
  figure. Marking stays with the teacher; nothing is auto-checked and nothing is claimed verified.
- The chip enables whenever the lesson has a draw-capable family (`pickForFormat` consults the new
  families), not only when a graphable item exists. «غير متاح لهذا الدرس» still shows when it has none.
- The existing coordinate `graph` format is kept as one draw family.

### 5. What does not change

- `verified` and `verificationSource` semantics; the math-verifier; `SERVED_STATUSES`.
- The book-figure picker and the appendix, which stay a teacher's choice.
- Exam question order, marks and the counting rules.
- The deck generators (sub-project 2).

## Delivery

Four vertical slices, each one a PR that works end to end: figure kind → gate → offline family → live prompt
→ screen → print/PDF → key → «ما الجديد» entry. This is deliberate: the teacher can review each kind in the
app before the next one is built, and a slice that turns out wrong costs one PR, not four.

1a. **Angles in worksheets and quizzes** (`angles`, the Grade 7 lesson and the shared plumbing: `visual`
   on worksheet and quiz questions, print and text exports, edit-drops-drawing, gating on store and on
   read). The answer key does not repeat the figure yet.
1b. **«ارسم»** (the `draw` format, the chip enabled by `pickForFormat`, the finished figure printed in the
   key). Split from 1a because it touches the format machinery on both sides (offline blueprint and live
   prompt) and would double a PR whose drawing the teacher should review first.
2. **Plane and solid shapes** (`shape`).
3. **Number line and counters** (`number-line`, `counters`; Grades 1–2).
4. **Data charts** (`chart`).

Slices 1a and 1b carry the cross-cutting work, so slices 2–4 are each "a kind, a family, a prompt clause, a test".

## Risks and open points

- **The giveaway rule is the central risk.** A given printed in a drawing is correct; an unknown printed in
  it ruins the question. The gate's refusal of a printed unknown, and a test per kind that tries to print one,
  are not optional.
- **A pooled paper multiplies a bad drawing.** A well-formed but wrong figure is served to every teacher who
  asks for the lesson (CLAUDE.md, *A shared artifact makes every generator bug everybody's bug*). The gate
  catches a malformed figure only; «بلّغ عن مشكلة» is still the way back out, and live-model figures that
  `figureConsistentWith` cannot check should not enter the shared pool until a teacher has reviewed a sample.
- **Drawing cannot be judged by tests.** Layout (overlapping labels, arcs on a narrow angle, a cuboid's
  hidden edges) needs a screenshot per kind, in both languages and both themes. Slice acceptance includes a
  teacher-style look at the rendered worksheet, not only green tests.
- **Cuboid and cylinder** need an oblique projection with dashed hidden edges; if that does not read well at
  worksheet size it ships as the first thing cut from slice 2 rather than as a poor drawing.
- **Grade 1–2 counters** must not be mistaken for decoration: the count in the drawing is the question's
  data, so the stem never also states the number the student is asked to count.
- **Tests and bundle.** `lib/figure` tests run under `node --test` with `.ts` import extensions; new files
  import nothing from `react-native`. The package is small, so the web entry bundle (ceiling 23 MiB) is not
  at risk, and `check-web-bundle-size.mjs` still runs.
- **Not decided here, for the plan:** exact parameter shapes per kind; which Grade 1–10 lessons each family
  serves first (to be listed from the curriculum, not guessed); whether `chart` data may be teacher-edited in
  the question editor.
