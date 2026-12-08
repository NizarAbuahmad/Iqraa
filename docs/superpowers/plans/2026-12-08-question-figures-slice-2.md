# Question figures, slice 2 — plane shapes — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Worksheet and quiz questions about a rectangle, a triangle, a right triangle or a circle carry a drawing of it, with the given lengths printed and the unknown shown only as a letter, drawn by code and keyed by code.

**Architecture:** A new `shape` kind in the `Figure` union (`lib/figure`: gate, layout to the existing `Drawing` primitives, SVG, alt text, answer-agreement and giveaway guards), offline families hooked into six existing bank lessons behind the slice-1a request-level `figures` opt-in, and the live path generalised from "angles" to "figure kinds for this topic" behind the same `QUESTION_FIGURES_LIVE` flag. Everything slice 1a built for `visual` (storage, edits, exports, deck, send payload, student re-gate) is kind-generic and is reused, not rebuilt.

**Tech Stack:** TypeScript; `lib/figure`, `lib/math-practice`, `artifacts/api-server`, `artifacts/mobile`.

**Spec:** `docs/superpowers/specs/2026-12-06-question-figures-design.md` (§1 kinds, §3 generators, Risks). Slices 1a/1b (`docs/superpowers/plans/2026-12-06-question-figures-slice-1a.md`, `2026-12-07-question-figures-slice-1b.md`, branch `claude/busy-shannon-bm62hn`, draft PR #1629) are the base.

## What this plan decides that the spec left open

The spec says exact parameter shapes and the lessons served are "for the plan, listed from the curriculum, not guessed". Decided here:

- **Scope: plane shapes only.** `rectangle`, `triangle` (base + height), `right-triangle` (two legs + hypotenuse), `circle` (radius or diameter). **Cuboid and cylinder are not in this slice**: the spec itself says to cut them first if an oblique projection with dashed hidden edges does not read well at worksheet size, and nothing here needs them. They become slice 2b, planned after a teacher has looked at these four.
- **Lessons served** (from `lib/math-practice/src/geometry.ts`, by template id): `perimeter` and `area_rect` (Grades 3–4, rectangle); `area_triangle` (Grade 6, triangle and right triangle by legs); `pythagoras` (Grade 8, right triangle); `circle_circumference` and `circle_area` (Grade 7, circle). Other geometry lessons are untouched.
- **The drawing is to scale and says so by construction.** Every length carries its `value` (used for the proportions of the drawing), and a `show` of `given` (prints «٥ سم»), `unknown` (prints only a letter or «؟») or `none` (prints nothing). As with the angles in 1a, an unknown's size can be estimated by eye or ruler; the gate stops it being *printed*, not being measured.
- **At most one unknown per figure, at least one given.** A question asks one thing; a figure with nothing given is not a question.

## Global Constraints

- Maths stays Latin in data (`x`, Latin digits); Arabic digits and «س» are produced only at draw time by `mathText` (`drawing.ts`). Arabic stems say «س» where the figure draws it (1a ruling).
- **`verified` / `check` / `verificationSource` are never set** on a figure question or its key: bank figure items are `computed`, live ones carry no verification claim (spec §3, CLAUDE.md).
- **The giveaway rule is the central risk (spec):** a given printed in a drawing is allowed; an unknown's value is never printed; a bare-number key that equals a printed given with nothing producing it is dropped (`shapeLeaksAnswer`); a bare-number key that disagrees with the unknown is dropped (`shapeAnswerAgrees`). A test per kind must *try* to print an unknown's value.
- The gate **fails whole and never repairs**. Hostile payloads (wrong types, NaN, huge numbers, extra keys, `__proto__`) return `null`.
- Figures stay under `FIGURE_LIMITS.maxBytes` (1500) and nothing imports `react-native`.
- Figures are **opt-in per request** (`AIRequest.figures`, set only by the worksheet and quiz screens) and, on the live path, behind `QUESTION_FIGURES_LIVE` — both exactly as slice 1a built them. With the flag off, every live prompt, pool key and stored output is byte-identical to today.
- A default offline draw is byte-identical to today (`rng` untouched when `figures` is off).
- No `sed -i` / `perl -pi` on source; named-path `git add`; explicit `.ts` import extensions in `lib/*` tests; mobile tests cannot import `react-native`/`expo-*`; no import cycles.
- A change users can see adds a «ما الجديد» entry (new id, dated the day it merges); the write-up goes at the TOP of `docs/status-log.md`; web entry bundle ceiling 23 MiB.
- Commit trailers: `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01VikuhcstQ8bp2xfmQdMNHb`. PR stays a draft; push only to `claude/busy-shannon-bm62hn`.

## The parameter shape (used by every task)

```ts
export type ShapeUnit = 'cm' | 'm';
/** One length. `value` sizes the drawing; `show` decides what is printed. */
export type Len = { value: number; show: 'given' | 'unknown' | 'none'; letter?: string };
export type ShapeFigure =
  /** w along the bottom, h up the right side; vertices A,B,C,D from bottom-left, counter-clockwise. */
  | { kind: 'shape'; shape: 'rectangle'; unit: ShapeUnit; w: Len; h: Len; vertices?: string[] }
  /** base along the bottom; height dashed from the apex with a right-angle mark; foot = % along the base (0–100, default 50). Vertices: bottom-left, bottom-right, apex. */
  | { kind: 'shape'; shape: 'triangle'; unit: ShapeUnit; base: Len; height: Len; foot?: number; vertices?: string[] }
  /** legs a (horizontal) and b (vertical), right angle at the bottom-left, hypotenuse c. Vertices: bottom-left (right angle), bottom-right, top. */
  | { kind: 'shape'; shape: 'right-triangle'; unit: ShapeUnit; a: Len; b: Len; c: Len; vertices?: string[] }
  /** the radius or the diameter drawn as a segment from/through the centre. */
  | { kind: 'shape'; shape: 'circle'; unit: ShapeUnit; measure: 'radius' | 'diameter'; len: Len; center?: string };
```
Gate rules (all in `FIGURE_LIMITS`): `value` an integer 1–100; for rectangle/triangle/right-triangle the ratio of the two main dimensions ≤ 6; right-triangle needs `a² + b² === c²` exactly; `show: 'unknown'` needs `letter` = one `A–Z a–z` letter or `?` and every other `show` must have no `letter`; at most one unknown in the figure and at least one given; `unit` in the set; `foot` an integer 0–100; `vertices`, when present, is exactly 4 / 3 / 3 distinct `isLabel` strings, none equal to the unknown's letter; `center` an `isLabel`. Anything else (including unknown keys on the figure) → `null`.

## File Structure

- `lib/figure/src/types.ts`, `limits.ts`, `gate.ts`, `index.ts` (wire-up); new `shape.ts` (resolve, agree, leak), `shapeLayout.ts` (layout), `alt.ts`, `svg.ts` (dispatch) + tests.
- `lib/math-practice/src/shapesFigure.ts` (new), `geometry.ts` (six hooks) + tests.
- `artifacts/api-server/src/lib/figurePrompt.ts`, `prompts.ts`, `generationKey.ts`, `routes/generate.ts` (predicate rename and kinds) + tests.
- `artifacts/mobile` — consumers verified with shape fixtures; `whatsNew.ts`, `i18n.ts`; `docs/status-log.md`.

---

### Task 1: `lib/figure` — the `shape` kind

**Files:**
- Create: `lib/figure/src/shape.ts`, `lib/figure/src/shapeLayout.ts`
- Modify: `lib/figure/src/types.ts` (add `ShapeUnit`, `Len`, `ShapeFigure`; add `ShapeFigure` to `Figure`), `lib/figure/src/limits.ts` (shape limits), `lib/figure/src/gate.ts` (`resolveFigure` dispatches `kind: 'shape'`), `lib/figure/src/angles.ts` (`figureAnswerAgrees` / `figureLeaksAnswer` delegate for `shape`; keep their angle behaviour byte-for-byte), `lib/figure/src/alt.ts`, `lib/figure/src/svg.ts`, `lib/figure/src/index.ts`
- Test: `lib/figure/src/__tests__/shape.test.ts`, `shapeLayout.test.ts`, additions to `alt.test.ts`, `svg.test.ts`, `adversarial.test.ts`

**Interfaces:**
- Consumes: `Drawing`, `Prim`, `mathText`, `isLabel`, `isRec`, `isNum`, `Box`/`Pt` from `geometry.ts`, `resolveFigure` (slice 1a/1b).
- Produces: `resolveShape(raw: Rec): ShapeFigure | null`; `shapeAnswerAgrees(f: ShapeFigure, answer: string): boolean`; `shapeLeaksAnswer(f: ShapeFigure, answer: string): boolean`; `layoutShape(f: ShapeFigure, box: { w: number; h: number }, lang: 'ar' | 'en'): Drawing`; `resolveFigure` now returns `ShapeFigure` for a valid one; `figureSvg`, `figureAltText` handle it.

- [ ] **Step 1: Write the failing tests** (`shape.test.ts`; fixtures as exported consts so later tasks can import them):
  - Fixtures: `RECT = { kind:'shape', shape:'rectangle', unit:'cm', w:{value:8,show:'given'}, h:{value:5,show:'given'} }`; `TRI = { kind:'shape', shape:'triangle', unit:'cm', base:{value:10,show:'given'}, height:{value:6,show:'unknown',letter:'x'} }`; `RT = { kind:'shape', shape:'right-triangle', unit:'cm', a:{value:6,show:'given'}, b:{value:8,show:'given'}, c:{value:10,show:'unknown',letter:'x'} }`; `CIRCLE = { kind:'shape', shape:'circle', unit:'cm', measure:'radius', len:{value:7,show:'given'} }`.
  - Gate accepts each fixture (`deepEqual` to itself) and each with `vertices`/`center`/`foot`; refuses: value 0, 101, 2.5, NaN, a string; ratio 7 (`w:{value:7}`, `h:{value:1}`); `a:6,b:8,c:11`; `unknown` with no letter; `unknown` with letter `'12'`, `'ab'`, `'٣'`; a `given` that carries a `letter`; two unknowns; zero givens; `unit:'km'`; `foot:101`, `foot:50.5`; `vertices` of the wrong length, duplicates, or containing the unknown's letter; an extra top-level key; `shape:'cuboid'`; a body over `maxBytes`.
  - **Giveaway test per spec:** for 300 random valid figures of each shape that contain an unknown, `layoutShape(f, {w:300,h:200}, lang)` for both languages has **no text primitive** containing the unknown Len's `value` as a digit run (strip bidi isolates, compare Latin and Arabic-Indic digits), and `figureAltText(f, lang)` does not contain it either (allow the same number if it equals a printed given's value — the test excludes those cases explicitly and asserts the exclusion count is < 20 %).
  - Agreement: `shapeAnswerAgrees(TRI, '6')` true, `('7')` false, `('٦')` true, `('6 سم')` true (units tolerated like angles' `°`), `('الجواب ستة')` true (words cannot be judged); a figure with no unknown agrees with anything. Leak: `shapeLeaksAnswer(RECT, '8')` true (a printed given, nothing produces it); `(RECT,'40')` false; `(TRI,'6')` false (the unknown produces it); `(TRI,'10')` true; words → false.
  - Layout (`shapeLayout.test.ts`): every primitive coordinate finite and inside the box for 4 box sizes × both languages × 200 random figures; the right-triangle has a right-angle mark primitive and the triangle a dashed height; circle has a path or dots forming the circle and a segment; proportions follow the values (e.g. a 8×4 rectangle is twice as wide as tall within 2 %); text labels do not overlap each other (bounding boxes from the text widths, reuse `widthOf`/`placeText` ideas in `drawing.ts`).
  - Alt text (both languages): names the shape, each given length with its unit, and says an unknown is unknown and marked by its letter, never its value.
  - Adversarial (`adversarial.test.ts`): 200 mutated near-valid objects never throw and never resolve unless they satisfy every rule (property: `resolveFigure(x)` non-null ⇒ re-resolving its own output is `deepEqual`).
  - Regression: all existing angles/graph/vector tests unchanged and passing (192 before this task).
- [ ] **Step 2: Run** `cd lib/figure && pnpm test` — FAIL.
- [ ] **Step 3: Implement.** Keep `angles.ts` behaviour exactly: `figureAnswerAgrees`/`figureLeaksAnswer` gain one `if (figure.kind === 'shape') return shapeAnswerAgrees(figure, answer)` / `shapeLeaksAnswer` before their angles-only early return; share `numberIn` by moving it to a leaf (`numberIn.ts`) imported by both files — no import cycle. `layoutShape` draws to scale inside the box with a margin for labels; lengths print as `mathText(\`${value} ${unit}\`)` with the unit as «سم»/«م» in Arabic and `cm`/`m` in English (never mix: the unit is part of the printed run); an unknown prints `mathText(letter)` (`?` → «؟» in Arabic); a right angle prints a small square; a triangle's height is dashed with a square at its foot; vertices print as given. Reuse `Prim` (`line`, `path`, `text`, `dot`) — a circle is a `path` (two arcs). Add no new primitive type.
- [ ] **Step 4: Run** `pnpm test` in `lib/figure` (all pass; report before/after), then `pnpm run typecheck` at the root.
- [ ] **Step 5: Commit** `lib/figure: the shape kind — rectangle, triangle, right triangle, circle` (named paths, trailers).

---

### Task 2: `lib/math-practice` — the shape families

**Files:**
- Create: `lib/math-practice/src/shapesFigure.ts`
- Modify: `lib/math-practice/src/geometry.ts` (six hooks, each `figures && rng() < p` like `complement` at `geometry.ts:709`, before any other `rng` use so a default draw is unchanged)
- Test: `lib/math-practice/src/__tests__/shapesFigure.test.ts`

**Interfaces:**
- Consumes: `ShapeFigure`, `resolveFigure`, `shapeAnswerAgrees`, `shapeLeaksAnswer` (Task 1); `Draft`, `Ctx`, `int`, `pick`, `wrongsFrom`, `numWrongs`, `PI`/`piOpts` helpers already in `geometry.ts`.
- Produces: `shapeFigureDraft(rng: Rng, diff: D, family: ShapeFamily): Draft` with `ShapeFamily = 'rect_perimeter' | 'rect_area' | 'rect_missing' | 'triangle_area' | 'triangle_height' | 'pythagoras_hyp' | 'pythagoras_leg' | 'circle_circumference' | 'circle_area'` (an item's `visual` is the figure; `answer` is computed from the figure's own lengths; `eq` is a unique string per parameter set so de-duplication works).

**Families (exact):**
- Hooks: `perimeter` and `area_rect` (grade ≥ 3; rectangle sides 2–12 cm in Grade 3, 4–25 in Grade 4 — use the template's own `m`); `triangleArea` (Grade 6); `pyth` (Grade 8); `circumference` and `circleArea` (Grade 7).
- `rect_perimeter`: figure w,h `given`; stem ar `ما محيط المستطيل المرسوم في الشكل؟` en `What is the perimeter of the rectangle in the figure?`; answer `2(w+h)`.
- `rect_area`: same figure; `ما مساحة المستطيل في الشكل؟`; answer `w·h`. (Grade 3's template counts unit squares; the hook applies to the `k` values that already ask an area of a rectangle with given sides only.)
- `rect_missing`: `w` given, `h` unknown `'x'`; stem states the perimeter in words: ar `محيط المستطيل في الشكل P سم. ما قيمة س؟` en `The perimeter of the rectangle in the figure is P cm. What is x?`; answer `h`. (P is in the stem, the sides are in the picture.)
- `triangle_area`: base and height given (base·height even; reuse the template's `bb` rule); apex foot random in 20–80; `ما مساحة المثلث في الشكل؟`; answer `bb·h/2`. `triangle_height`: base given, height unknown `'x'`, area in the stem; answer `h`.
- `pythagoras_hyp`: right triangle, legs given from the template's TRIPLES, `c` unknown `'x'`; `ما قيمة س؟`/`Find x.`; answer `c`. `pythagoras_leg`: hypotenuse and one leg given, the other leg unknown; answer that leg. (Order of which leg is horizontal is random.)
- `circle_circumference` / `circle_area`: radius or diameter given (`measure` random); stems `ما محيط الدائرة في الشكل؟ (اترك الإجابة بدلالة π)` / `ما مساحة الدائرة في الشكل؟ (اترك الإجابة بدلالة π)`; answers use the template's own `PI(...)` formatting and its `piOpts` wrong options. Circle answers are not bare numbers, so the agreement/leak guards do not apply (they pass).
- Wrong options: reuse the template's own distractor builders (`pos`, `piOpts`) fed with the family's values, so every distractor is a plausible slip and never equals the answer.
- `Draft` fields: `eq` unique per (family, parameters); no `check`, no `verified`.

- [ ] **Step 1: Write the failing tests.** Over 300 seeds × every family × difficulties × both languages: (1) `resolveFigure(draft.visual)` deep-equals `draft.visual` (the gate accepts every figure the bank draws); (2) the answer is recomputed **from the figure's own numbers** (not the draft's variables) and equals the draft's answer — a switch on `family` for each formula; for `pythagoras_*` check `a²+b²=c²` from the figure; (3) for bare-number answers `shapeAnswerAgrees(visual, answer)` is true and `shapeLeaksAnswer` false; (4) the correct answer is among the options exactly once and no distractor equals it; (5) the stem contains no Arabic-Indic digit and in English no Arabic script, and — for the families whose stem prints a number (`rect_missing`, `triangle_height`: P and the area) — that number is not any figure given; (6) the unknown's `letter` is `'x'` and the Arabic stem says «س» wherever the English says x (the figure draws «س»); (7) default draws unchanged: for each hooked template, `make({rng, diff, grade})` without `figures` yields a deep-equal item to the draw before this task for 200 seeds (store the expected via `git stash`-free means: compare against a reference run recorded in the test from the pre-change generator — write the reference by calling the template through its pre-change code path is impossible, so instead assert `rng` call-count equality: wrap the rng, run with and without the hook module loaded… the simple form is to assert the item has no `visual` and that the same seed gives the same item as the same seed with `figures: false` explicitly); (8) with `figures: true`, 30–50 % of draws of each hooked template carry a `visual` over 400 seeds; (9) `eq` is unique across 300 seeds of one family at least 80 % of the time (the bank de-duplicates by it); (10) no item carries `check` or `verified`.
- [ ] **Step 2: Run** `cd lib/math-practice && pnpm test` — FAIL.
- [ ] **Step 3: Implement** `shapesFigure.ts` and the six hooks. Read each template first; add the figure branch only where its stem's numbers can live in the picture. `devLoadOrder.test.ts` must still pass (leaf imports only).
- [ ] **Step 4: Run** `pnpm test` in `lib/math-practice` (before/after counts; baseline 1576) and the root typecheck.
- [ ] **Step 5: Commit** `math-practice: shape figures for rectangle, triangle, Pythagoras and circle lessons`.

---

### Task 3: API — the live path for shapes

**Files:**
- Modify: `artifacts/api-server/src/lib/figurePrompt.ts` (generalise `wantsAnglesFigures` to `figureKindsFor(b)` + `wantsFigures(b)`; add `shapeFormatEn()/Ar()`; keep `anglesFormat*` unchanged), `artifacts/api-server/src/lib/prompts.ts` (4 sites), `artifacts/api-server/src/lib/generationKey.ts`, `artifacts/api-server/src/routes/generate.ts`
- Test: `artifacts/api-server/src/lib/__tests__/` (`anglesFigurePrompt.test.ts` stays passing unchanged; new `shapeFigurePrompt.test.ts`, additions to `figuresKey.test.ts`, `visualSanitize.test.ts`)

**Interfaces:**
- Consumes: `FIGURE_LIMITS`, `resolveFigure`, `figureAnswerAgrees`, `figureLeaksAnswer` (Task 1); the flag `isQuestionFiguresLiveOn()`.
- Produces: `figureKindsFor(b): ('angles' | 'shape')[]` (empty unless maths + `figures === true` + flag on); `wantsFigures(b): boolean` = `figureKindsFor(b).length > 0`; `wantsAnglesFigures` is **kept as an exported alias** of `figureKindsFor(b).includes('angles')` so slice 1a's tests and call sites compile unchanged where they mean "angles".
- Topic rules: angles — the existing `/زاو|زوا|angle/i`; shape — `/مستطيل|مربع|مثلث|دائرة|دائره|محيط|مساحة|مساحه|فيثاغورس|rectangle|triangle|circle|perimeter|area|pythagor/i` and **not** the angles topic alone; a topic matching both gets both clauses.

- [ ] **Step 1: Write the failing tests.** (1) flag off → `figureKindsFor` is `[]` for every body, and all four prompts (worksheet/quiz × ar/en) are **byte-identical to the slice-1a head** for a shape topic (assert by reproducing the 1a prompt builder output: the test imports the prompt function and compares the string to the same call with `figures` stripped — and `llmGeneratorPromptPin.test.ts` passes unchanged); (2) flag on, maths, `figures: true`, topic «مساحة المثلث» → kinds `['shape']`, the prompt contains the shape clause once and not the angles clause; topic «العلاقات بين الزوايا» → `['angles']` and its prompt is unchanged from 1a; a topic matching both → both clauses; non-maths / `figures: false` / `figures: 'true'` → none; (3) the shape clause is **generated from `FIGURE_LIMITS`** (change a limit in the test via the exported constant's copy — or assert the clause text contains the limit values) and shows one worked example per shape in the exact JSON the gate accepts (the test feeds each example through `resolveFigure` and expects non-null); it says «one drawing per question, as `visual`, never in the text, never naming a textbook figure; the unknown has `show: "unknown"` and a letter; never put the unknown's value in the stem»; (4) the pool key includes `figures: true` iff `wantsFigures` (so flag-off and non-figure requests keep their exact key); (5) sanitize: with the predicate true a model-supplied shape `visual` passes the gate and is kept; a shape whose key disagrees (`TRI` with answer `7`) or leaks (`RECT` with answer `8`) is dropped while the question stays; with the predicate false every `visual` is stripped (as 1a); JSON-number keys are coerced with `String()` (1a fix) — covered for shape too.
- [ ] **Step 2: Run** `cd artifacts/api-server && pnpm build && pnpm test` — FAIL.
- [ ] **Step 3: Implement.** Rename call sites to `wantsFigures` where they mean "any figure" (prompt clause site picks clauses by kind; sanitize and pool key use `wantsFigures`). Do not touch `anglesFormat*`' text. `generationShape.ts` needs no change if it dispatches through `figureAnswerAgrees`/`figureLeaksAnswer` (verify; the exam path, `questionVisual.ts` and `llmGenerator.ts` rule 9, already accept any kind `resolveFigure` knows — assert with one test that an exam question carrying a shape `visual` passes through).
- [ ] **Step 4: Run** the api-server build + full test (baseline 3208) and root typecheck.
- [ ] **Step 5: Commit** `api: live shape drawings, behind QUESTION_FIGURES_LIVE like angles`.

---

### Task 4: Mobile — every consumer draws, prints and edits a shape

**Files:**
- Modify only if a test below fails: `artifacts/mobile/services/visualAlt.ts`, `services/exportHtml.ts`, `services/exportText.ts`, `services/worksheetEdits.ts`, `services/quizEdits.ts`, `services/classDeck.ts`, `services/worksheetAssignment.ts`, `components/ui/QuestionVisual.tsx`, `components/ui/DrawingView.tsx`
- Test: new `artifacts/mobile/services/__tests__/shapeConsumers.test.ts`; extend `exportVisualConsumers.test.ts` fixtures where it enumerates kinds

**Interfaces:** Consumes the kind-generic `visual` plumbing of slice 1a and the Task 1 fixtures (`RECT`, `TRI`, `RT`, `CIRCLE`) — import them with a relative `.ts` path from `lib/figure/src/__tests__/shape.test.ts` (or re-declare identical literals; keep them equal). Produces nothing new.

- [ ] **Step 1: Write the tests** (red first if any consumer is angle-specific): for each of the four fixtures on a worksheet question **and** a quiz question: (a) `questionVisualHTML`/`buildWorksheetHTML`/`buildQuizHTML` print an `<svg` with the figure's alt text as `<title>`/`aria-label`, answers on and off, Arabic and English (the Arabic svg text contains «سم» and Arabic-Indic digits, the English `cm` and Latin digits; an unknown prints «س» / `x` or «؟» / `?` and never its value); (b) the text export prints the alt line under the stem (`figureAltText`), never the unknown's value; (c) a text, option or answer edit drops `visual` (1a rule) — and for a draw-format question nothing changes; (d) `worksheetSendPayload` carries the shape `visual` and the server-side `studentVisual` re-gate keeps it (import the API function if reachable from a mobile test is not possible — then assert the payload only); (e) the class deck question slide carries the alt line; (f) a corrupted shape (value 0) renders nothing and does not throw in HTML, text and `QuestionVisual`'s pure helper; (g) the handout/quiz slide planners (`planQuestionSlides`) count a shape figure as a drawing exactly like an angles figure (no clipped question over 20 random papers mixing both kinds).
- [ ] **Step 2: Run** `cd artifacts/mobile && pnpm test` focused files — note which fail.
- [ ] **Step 3: Fix** only what fails, in the file that owns it, smallest change; a figure kind must never be special-cased by name outside `lib/figure` (grep `'angles'` in the touched files before and after; the count outside `lib/figure` and the two tests must not grow).
- [ ] **Step 4: Run** the full mobile suite (baseline 10150), root typecheck, `build:web` and `scripts/check-web-bundle-size.mjs dist 23`.
- [ ] **Step 5: Commit** `mobile: shape drawings reach every consumer a drawing already reaches`.

---

### Task 5: Entry, look, write-up, verification

**Files:** `artifacts/mobile/services/whatsNew.ts` + `i18n.ts`, `docs/status-log.md` (TOP), tests as needed.

- [ ] **Step 1: «ما الجديد».** A new entry `question-figures-shapes` (never change the id), dated the day it merges (2026-12-08 now; re-date at merge), roles/route as the 1a entry, no `toolId`. Arabic copy for a native read: title «رسومات الأشكال في أوراق العمل والاختبارات»; body «صارت أسئلة المستطيل والمثلث والدائرة ونظرية فيثاغورس تأتي مع رسم للشكل عليه الأطوال المعطاة، ويظهر المجهول حرفًا فقط. الرسم مبنيّ بالحاسوب ومفتاح الإجابة محسوب منه.» English alongside. `whatsNew.test.ts` passes.
- [ ] **Step 2: Look**, as a teacher, in a browser (`pnpm run dev:mobile:web`, never with `CI=1`; API with `AI_LIVE_MODE=false`; Playwright, `deviceScaleFactor: 2`, screenshots into the scratchpad): generate ≥ 60 worksheets and quizzes across the six lessons (Grades 3, 4, 6, 7, 8), Arabic and English, light and dark. For each family read the stem against the figure and **check each answer key yourself** (area, perimeter, missing side, hypotenuse, circumference/area in π). Check: labels do not overlap each other or the shape; the unknown shows a letter only; units read right to left correctly («٥ سم»); the right-angle mark and the dashed height are visible; on print/PDF the figure sits beside the stem and before the options, no question split across a page; the figure's proportions match its numbers. Record the screenshots' full paths in the report. A real defect found here is fixed minimally with a test and its own commit; subjective polish is described and left.
- [ ] **Step 3: Write-up** at the TOP of `docs/status-log.md` (style of the 1a/1b entries): what was built, what was and was not verified (name the checks that ran), the pre-ship note — `QUESTION_FIGURES_LIVE` now covers shape drawings too, so the real-model sample that must be generated and read before the flag is turned on must include shape papers (state this plainly; offline drawings are live in production today, live ones are not) — and the limits: cuboid/cylinder deferred to slice 2b; six lessons only; to-scale unknowns can be measured by ruler; Grade 10 geometry unchanged; carried-over limits from 1a/1b that still apply.
- [ ] **Step 4: Full verification** on the final tree, each count reported: root typecheck; `lib/figure` (baseline 192), `lib/math-practice` (1576), `lib/curriculum` test + `verify`; `api-server` `pnpm build` then `pnpm test` (3208); `mobile` `pnpm test` (10150); `python -X utf8 test_equations.py` in `artifacts/math-verifier`; `build:web` + the bundle-size check.
- [ ] **Step 5: Commit** `Shape drawings: entry and write-up`.

---

## Self-review

- **Spec coverage:** kind + gate + layout + SVG + alt (T1); offline family per lesson group, answers computed from the figure's own numbers, `computed` not `verified` (T2); live prompt from `FIGURE_LIMITS`, one `visual` per question, `figureConsistentWith`-style agreement (T3, via `shapeAnswerAgrees`); screens, print, exports, edits (T4, generic); «ما الجديد», teacher-style look, write-up (T5). Giveaway tests per kind (T1, T2). Cuboid/cylinder explicitly deferred per the spec's own risk note.
- **Placeholder scan:** none; Task 2's test item 7 states its assertion and its fallback form explicitly; Task 4 is conditional on tests failing by design.
- **Type consistency:** `Len`/`ShapeFigure` fields are the ones every task reads (`w,h,base,height,foot,a,b,c,measure,len,center,vertices,unit,show,letter`); `shapeAnswerAgrees`/`shapeLeaksAnswer` are the names Task 3 reaches through `figureAnswerAgrees`/`figureLeaksAnswer`; `wantsAnglesFigures` is kept as an alias so 1a's call sites and tests keep compiling.
