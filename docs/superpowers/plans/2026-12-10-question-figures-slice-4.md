# Question figures, slice 4 — data charts — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Worksheet and quiz questions about reading a pictograph, a bar chart, a dot plot or a stem-and-leaf plot carry a drawing built from the question's own data, so the stem no longer types the data out («★★★» in a sentence): the drawing *is* the data, and the stem never also states a number the student is asked to read.

**Architecture:** One new kind in the `Figure` union, `chart` (`lib/figure`: gate, layout to the existing `Prim`s, SVG, alt text, answer-agreement guard), with four modes — `bar`, `picto`, `dot`, `stem-leaf` — then offline families hooked into the existing statistics templates behind the slice-1a request-level `figures` opt-in, and the live path extended from "angles / shape / number-line / counters" to also pick `chart` by topic, behind the same `QUESTION_FIGURES_LIVE` flag. Everything slices 1a–3 built for `visual` (storage, edits, exports, deck, send payload, student re-gate) is kind-generic and is reused, not rebuilt.

**Tech Stack:** TypeScript; `lib/figure`, `lib/math-practice`, `artifacts/api-server`, `artifacts/mobile`.

**Spec:** `docs/superpowers/specs/2026-12-06-question-figures-design.md` (§1 kinds — «charts at 8 categories and 40 data points» —, §3 generators, Risks). Slices 1a, 1b, 2, 3 (`docs/superpowers/plans/…`) are the base, on branch `claude/busy-shannon-bm62hn`, draft PR #1629.

## What this plan decides that the spec left open

- **Four modes, nothing else.** `bar` (vertical columns on a labelled scale), `picto` (rows of symbols with a key «★ = ٢»), `dot` (dots stacked over a number axis), `stem-leaf`. **Not in this slice:** line graph, double bar, histogram, box plot, pie/sector, scatter, tally marks — the lessons exist (G5 line/double-bar, G6 sector, G8 quartiles, G9 histogram, G10 scatter, G2 tally) but each is its own drawing and none is a spec-listed chart; they are parked for a slice 4b after a teacher has looked at these four.
- **Lessons served** (title → bank template, found by reading `lib/math-practice/src`; the bank maps by lesson TITLE through `topicFor`, not by id):
  - Grade 1 «تمثيل البيانات بالصور» / «تفسير بيانات ممثلة بالصور» → `picto_read_g1` (`early.ts`, stem types «★★★» today).
  - Grade 2 «تمثيل البيانات بالصور» / «تفسير البيانات الممثلة بالصور» → `read_data_g12`, picture kinds only (`stats.ts` `readData`).
  - Grade 3 «تمثيل البيانات بالأعمدة» / «تفسير البيانات الممثلة بالأعمدة» and Grade 4 «تمثيل البيانات بالأعمدة» → `read_data_g34`, the bar kinds (kind 8 and 9, which today describe a bar «in words with no data in the stem»; the drawing makes them answerable).
  - Grade 4 «تمثيل البيانات بالنقاط» → `dot_plot_g4` (`stats.ts`; dots typed as «●●» today).
  - Grade 7 «التمثيل بالساق والورقة» → `stem_leaf` (`stats.ts`; the stem already prints a text plot).
  - No other lesson is touched. Mean / median / mode / range from a plain list, frequency tables, G6–G10 data lessons have no chart and keep their stems.
- **A chart prints the scale, never a datum as a label.** `bar` prints axis ticks and gridline numbers (the scale: a given) but **no value on a bar** — reading the bar against the scale is the skill; `picto` prints the key («★ = ٢») and no counts; `dot` prints the axis labels; `stem-leaf` prints stems and leaves (the data itself is the figure) under the header «الساق | الورقة» and **no worked key line** (a composed «٢|٣ = ٢٣» would be a datum). The gate has no option to print values.
- **No unknowns in a chart.** Every question about a chart reads, compares or computes from it; a chart carries no unknown letter. The giveaway rule here is therefore the **stem**: it must not state a number that the figure draws as the thing to read («كم عدد القطط؟» — never «القطط ٤ فكم…»).
- **Alt text never states data** (as counters): it names the kind, the categories, the key / scale / axis range («تمثيل بالأعمدة لأربع فئات: …، تدريج الأعمدة ٢») and **never a value, count or leaf**. The cost, stated in the write-up: a student who cannot see the figure needs the question read aloud.
- **Category names** are the only free text in a figure: 1–14 characters of Arabic or Latin letters and single spaces, **no digit, no operator, no punctuation** (a name must not be able to carry a number); distinct within a chart; names of a `bar` chart at most 8 characters (a column is about 40 px wide).
- **Limits** (all in `FIGURE_LIMITS`): `bar` 2–6 columns (a deviation from the spec's 8: Arabic names need a column ≥ 40 px at the 262 px minimum box — ruling R-A), values integers 0–100, each a multiple of `step` (`step` ∈ 1, 2, 5, 10, 20, 25, 50), at most 10 gridline intervals, not all zero; `picto` 2–8 rows, `n` 0–10 per row, `each` ∈ 1, 2, 5, 10, total symbols ≤ 40, symbol `star|circle|square`; `dot` axis `to − from ≤ 12`, integers 0–100, one count per axis value (0–8), total dots 1–40; `stem-leaf` 2–8 rows, stems consecutive increasing integers 0–99, leaves digits 0–9 sorted ascending, at most 10 per row, total 1–40.
- **Answers are checked against what the figure determines, fail-closed** — a bare-number key must be a quantity the data determines (list below) or the live path drops the **drawing** (question and key stay). `chart` has no leak guard: nothing printed is a datum except in `stem-leaf` and `dot`, where the data is the drawing and the key is by definition read off it.
- **Offline stems:** a figure question's stem contains **no number equal to a datum or a bar/row value**; a threshold the question asks about («فوق العدد ٣» on a dot plot) is an axis value and is allowed. Tested over seeded draws.
- **`chart` data is not teacher-editable** (the spec's open point): an edit to the stem, an option or the answer drops the drawing, as for every kind.

## Global Constraints

- Maths stays Latin in data; Arabic digits are produced only at draw time by `mathText` (`drawing.ts`). A printed value goes through `mathText`; a category name (Arabic letters) goes through it too so bidi isolates are right.
- **`verified` / `check` / `verificationSource` are never set** on a figure question or its key (spec §3, CLAUDE.md).
- The gate **fails whole and never repairs.** Hostile payloads (wrong types, NaN, non-integers, `-0`, huge numbers, extra keys, `__proto__` as an own key, a digit or operator in a name, duplicate names, unsorted leaves) return `null`. Figures stay under `FIGURE_LIMITS.maxBytes` (1500) and nothing imports `react-native`.
- Offline: opt-in per request (`AIRequest.figures`, set only by the worksheet and quiz screens); a default draw is **byte-identical** to today (`rng` untouched when `figures` is off — pinned by a golden **recorded from the unmodified templates before any hook is edited**, as slices 2 and 3; `stats.ts` has no golden today, `earlyGolden` covers only `early.ts` templates already hooked). Live: behind `QUESTION_FIGURES_LIVE`; with it off every prompt, pool key and stored output is byte-identical to today (the existing pin tests pass unchanged).
- A figure kind is never special-cased by name outside `lib/figure` (grep `'angles'` / `'shape'` / `'counters'` in non-test mobile and api code before and after; the count must not grow, except the topic table in `figurePrompt.ts`).
- No `sed -i` / `perl -pi`; named-path `git add`; explicit `.ts` import extensions in `lib/*` tests; mobile tests cannot import `react-native`/`expo-*`; no import cycles (`lib/math-practice` `devLoadOrder.test.ts` stays green); `lib/figure` stays a leaf.
- A user-visible change adds a «ما الجديد» entry (new id `question-figures-charts`, dated the day it merges); the write-up goes at the TOP of `docs/status-log.md`; web entry bundle ceiling 23 MiB.
- Commit trailers: `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01VikuhcstQ8bp2xfmQdMNHb`. PR stays a draft; push only to `claude/busy-shannon-bm62hn`.

## The parameter shapes (used by every task)

```ts
export type ChartName = string; // 1–14 chars: Arabic/Latin letters and single spaces only; no digit, operator or punctuation; distinct within a chart

export type ChartFigure =
  | { kind: 'chart'; mode: 'bar';
      step: number;                                  // 1, 2, 5, 10, 20, 25 or 50: the gridline spacing
      items: { name: ChartName; value: number }[] }  // 2–6; value integer 0..100, a multiple of step; max value / step <= 10; not all zero; names <= 8 chars
  | { kind: 'chart'; mode: 'picto';
      symbol: 'star' | 'circle' | 'square';
      each: number;                                  // 1, 2, 5 or 10: what one symbol stands for (printed in the key)
      items: { name: ChartName; n: number }[] }      // 2–8; n integer 0..10; total n 1..40
  | { kind: 'chart'; mode: 'dot';
      from: number; to: number;                      // integers 0..100, 1 <= to - from <= 12; every axis value is labelled
      counts: number[] }                             // length to - from + 1; each integer 0..8; total 1..40
  | { kind: 'chart'; mode: 'stem-leaf';
      rows: { stem: number; leaves: number[] }[] };  // 2–8 rows; stems integers 0..99, consecutive and increasing; leaves digits 0..9 non-decreasing, <= 10 per row; total leaves 1..40
```
Gate rules (all constants in `FIGURE_LIMITS`): everything above, plus unknown keys on any object ⇒ `null`; `mode`/`symbol`/`step`/`each` from their sets; names as above.

What each chart *determines* (the keys it can agree with, bare numbers only; every list includes **the number of categories / rows** and **pairwise differences and sums of the item values**):
- `bar`: each `value`, Σ values, max, min, max − min, mean when it is an integer, the number of items, `step`.
- `picto`: each `n × each`, each `n`, `each`, Σ `n × each`, Σ `n`, max / min / range of `n × each`, the number of rows.
- `dot`: each count `counts[i]`, each axis value that has at least one dot, the total number of dots, the mode value(s), the median (may end in .5), min value, max value, range, mean (to at most one decimal), the number of distinct values, differences and sums of counts.
- `stem-leaf`: each row's leaf count, the total number of values, each datum `10·stem + leaf`, min, max, range, the mode, the median (may end in .5), the mean (to at most one decimal), the number of stems.
A key spelled in words, with more than one «=», or not a number is not judged and keeps the drawing (as for every kind); `-0` and non-finite numbers never agree.

## File Structure

- `lib/figure/src/types.ts`, `limits.ts`, `gate.ts`, `index.ts`, `alt.ts`, `svg.ts` (dispatch); new `chart.ts` (gate, `chartAnswerAgrees`, `chartLeaksAnswer` that always returns `false` and says why), `chartLayout.ts` (`layoutChart`, one function per mode); `angles.ts` `figureAnswerAgrees`/`figureLeaksAnswer` delegate; tests; shared fixtures in `lib/figure/src/__tests__/chartGen.ts` (seeded generators, as `shapeGen.ts` / `lineGen.ts`).
- `lib/math-practice/src/chartFigure.ts` (new), hooks in `early.ts` (`picto_read_g1`) and `stats.ts` (`readData`, `dot_plot_g4`, `stem_leaf`), tests, goldens.
- `artifacts/api-server/src/lib/figurePrompt.ts`, `generationKey.ts` (comment only expected) + tests.
- `artifacts/mobile` — the `earlyConsumers.test.ts` pattern for the new kind; `whatsNew.ts`, `i18n.ts`; `docs/status-log.md`.

---

### Task 1: `lib/figure` — the `chart` kind, modes `bar` and `picto`

**Files:**
- Create: `lib/figure/src/chart.ts` (`resolveChart`, `chartAnswerAgrees`, `chartLeaksAnswer`), `lib/figure/src/chartLayout.ts` (`layoutChart`, `layoutBar`, `layoutPicto`), `lib/figure/src/__tests__/chartGen.ts` (exported fixtures `BAR_FRUIT`, `BAR_SPARSE`, `PICTO_PETS`, `PICTO_TWO` and a seeded `randomBar(seed)` / `randomPicto(seed)`), `__tests__/chart.test.ts`, `__tests__/chartLayout.test.ts`
- Modify: `types.ts` (add `ChartFigure` to `Figure`), `limits.ts`, `gate.ts` (route `kind:'chart'` to `resolveChart`), `angles.ts` (`figureAnswerAgrees` / `figureLeaksAnswer` dispatch), `alt.ts`, `svg.ts`, `index.ts` exports, and the minimal routing in `artifacts/mobile/components/ui/FigureView.tsx` / `DrawingView.tsx` (as slices 2–3: three lines)

**Interfaces:**
- Consumes: the `Drawing` / `Prim` model, `mathText`, `FIGURE_LIMITS`, `resolveFigure`, the shape/number-line modules as the pattern (read `numberLine.ts` and `numberLineLayout.ts` first: key reading `answerNumber`, `numberIn`, the fail-closed structure, `-0` refusal).
- Produces: `resolveChart(raw): ChartFigure | null` (rebuilds output from an allow-list, never repairs); `layoutChart(f, box?): Drawing` (only the existing `Prim` types — rects are `path`, symbols are `path`/`dot`); `chartAnswerAgrees(f, answer): boolean`; `chartLeaksAnswer(f, answer): boolean` (always `false`, with a comment saying a chart prints scale and never a datum as a label); the alt text; `FIGURE_LIMITS.chart*` constants; fixtures for later tasks.

- [ ] **Step 1: Write the failing tests.** Gate: every fixture resolves unchanged; each limit boundary (1 / 7 items for bar, 2 / 9 for picto, step 3, value not a multiple of step, 11 intervals, all-zero bar, `each` 3, `n` 11, total symbols 41) is refused; hostile payloads (wrong types, `NaN`, `-0`, `1.5`, strings, extra keys at every level, own `__proto__` key built with `JSON.parse`, arrays-as-objects) → `null`; names: a digit («س٣»/«a1»), an operator, a leading/trailing/double space, 15 chars, 9 chars in a bar, a duplicate, an empty string → `null`; output is a fresh object (mutating the input afterwards does not change it); under `maxBytes` for the largest legal figure. Agreement: per mode, a key from every item of the determined list passes, a near-miss («value + 1») fails, a key in words / with two «=» / `-0` is not judged (passes, except `-0` and non-finite which fail). Layout: no throw for 200 seeded random figures; every text and shape inside the box; no two text prims overlap; bars are in the left-to-right order of `items` in both languages (nothing mirrored) and each bar's height is proportional to `value / (step × intervals)` within 1 px; the gridline labels are the scale and **no text prim holds an item's value unless it is also a gridline label** (the scale may coincide with a value); a `picto` row holds exactly `n` symbol paths, the key line prints `each`, and **no text prim holds any `n`** (unless equal to `each` or a row count printed nowhere — assert the set of printed numbers is exactly `{each}`); Arabic svg digits Arabic-Indic and English Latin. Alt: names the kind and the categories and states the scale / key, and **contains no item value or count** (try every value, in digits and as Arabic number words for 0–10, as slice 3's alt test did).
- [ ] **Step 2: Run** `cd lib/figure && pnpm test` — FAIL (suite fails to load: look for `not ok` lines).
- [ ] **Step 3: Implement** gate, layout, svg, alt, dispatch, the three-line `FigureView`/`DrawingView` routing, and the exports. Bars: fill from the existing accent via the same `path` fill the shapes use; gridlines `line` prims (dashed light); scale labels at each gridline; names under the columns at a font that fits 40 px (prefer the shared `fitText` helper if one exists — read `shapeLayout.ts`).
- [ ] **Step 4: Run** `lib/figure` tests (baseline **623**), the root `pnpm run typecheck`.
- [ ] **Step 5: Commit** `lib/figure: the chart kind — bar charts and pictographs`.

---

### Task 2: `lib/figure` — the `chart` kind, modes `dot` and `stem-leaf`

**Files:**
- Modify: `lib/figure/src/chart.ts`, `chartLayout.ts` (`layoutDot`, `layoutStemLeaf`), `limits.ts`, `alt.ts`, `__tests__/chartGen.ts` (add `DOT_QUIZ`, `DOT_SPARSE`, `STEM_AGES`, `STEM_EMPTY_ROW`, `randomDot(seed)`, `randomStem(seed)`), `chart.test.ts`, `chartLayout.test.ts`

**Interfaces:**
- Consumes: Task 1's `resolveChart` structure and fixtures, `chartAnswerAgrees` shape.
- Produces: the same functions, now covering all four modes; the determined sets above for `dot` and `stem-leaf`.

- [ ] **Step 1: Write the failing tests.** Gate: `dot` — span 13 refused, counts length mismatch, a count 9, total 0 / 41, `from > to`, non-integers; `stem-leaf` — one row, nine rows, non-consecutive stems, a stem 100, a leaf 10 or -1, unsorted leaves, 11 leaves in a row, total 41, an empty set of leaves in every row; empty rows in the middle are legal. Agreement per mode from the lists above — in particular a `stem-leaf` median of an even count ending in .5 (key «٢٣٫٥» is read through the existing `answerNumber`; check what it accepts and test both «23.5» and «23,5» spellings it understands) and `dot` mode with a tie; a near-miss fails. Layout: dots at the axis positions with the right stack heights (count of dot prims at x equals `counts[i]`); axis labelled at every integer; stem-leaf header «الساق | الورقة» / "Stem | Leaf", stems left of a rule, leaves in ascending order left to right, a row's leaves count equals `leaves.length`, **no composed value printed** (the set of printed numbers is exactly the stems and the leaf digits); no overlap; fits 262 px with 10 leaves in a row; Arabic digits in Arabic, Latin in English. Alt: no count, no leaf, no value; states the axis range for `dot` and the number of stems for `stem-leaf`.
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `lib/figure` tests (report the count) and root typecheck.
- [ ] **Step 5: Commit** `lib/figure: the chart kind — dot plots and stem-and-leaf`.

---

### Task 3: `lib/math-practice` — offline chart families for the five lessons

**Files:**
- Create: `lib/math-practice/src/chartFigure.ts` (`chartFigureDraft(rng, diff, family): Draft`; families below), `lib/math-practice/src/__tests__/chartFigure.test.ts`, `__tests__/chartGolden.ts` and `fixtures/chartGolden.json` (the golden, **recorded in its own first commit from the unmodified templates, before any hook is edited**)
- Modify: `lib/math-practice/src/early.ts` (`picto_read_g1` hook), `lib/math-practice/src/stats.ts` (`readData` picture and bar kinds, `dot_plot_g4`, `stem_leaf`), `topicKit.ts` only if `Ctx.figures` needs nothing new (it already exists)

**Interfaces:**
- Consumes: Task 1–2 fixtures and `resolveFigure`; slice 3's `numberLineFigure.ts` / `countersFigure.ts` (read both: the `{ figure, stem, answer, options }` draft shape, `LINE_FIGURE_P`-style constant, how options/distractors are built, how `eq`-uniqueness is kept, how the hook is the first draw of a template).
- Produces: families `picto_count`, `picto_most` (G1–G2), `picto_diff`, `picto_total` (G2), `bar_value`, `bar_most`, `bar_diff`, `bar_total` (G3–G4), `dot_count`, `dot_mode`, `dot_total` (G4), `stem_count`, `stem_total`, `stem_extreme` (smallest or largest value), `stem_mode`, `stem_median` (G7). Each builds `{ figure, stem, answer, working? }` from one parameter set, the answer computed from the figure's own numbers and **a multiple-choice option set with exactly one option equal to the key** (distractors drawn from the figure's own neighbours: an adjacent bar's value, the wrong operation, a miscounted symbol). Hook: `figures && rng() < CHART_FIGURE_P` (0.4) as the **first statement** of each hooked template or branch (read each template first: `readData` is one factory with many kinds — hook only the picture kinds and bar kinds 8 and 9 by branching on the kind **after** it is chosen only if that does not consume `rng` earlier than today; otherwise hook the factory and return `undefined` for the kinds that stay as words, drawing nothing extra, and state which in the report).

- [ ] **Step 1: Record the golden first (own commit, no behaviour change).** A hash fixture over `[item, next rng()]` for 200 seeds × each template to be hooked (`picto_read_g1`, `read_data_g12`, `read_data_g34`, `dot_plot_g4`, `stem_leaf`) × the grades each serves × tiers × (word, non-word) using the unmodified code; generate twice and diff — byte-identical; commit as `math-practice: golden draw for the statistics templates the chart figures hook into`.
- [ ] **Step 2: Write the failing tests.** Per family: 200 seeded draws → the figure passes `resolveFigure` unchanged; the answer is recomputed **independently by arithmetic in the test** (not through `chartAnswerAgrees`) from the figure and equals the key; exactly one option equals the key; the stem contains **no number equal to any value/count/leaf of the figure** (a threshold that is an axis value is the one exception, named per family); stem and options never contain «★», «●» or typed marks; the English variant is the same; `figures` off → byte-identical (the golden test); a draw with `figures: true` is never `verified`, has no `check`; every family appears at least once over 200 seeds for each grade it serves; no figure of a `dot`/`stem-leaf` has all rows equal in a way that makes two options equal; `diff` (easy/medium/hard) only changes sizes within the limits (easy: 3–4 items, small values; hard: 6 items, `each` 2 or 5, bigger spreads).
- [ ] **Step 3: Implement** the families and the hooks.
- [ ] **Step 4: Run** `lib/math-practice` tests (baseline **1643**) including `devLoadOrder`, root typecheck, and the golden.
- [ ] **Step 5: Commit** `math-practice: chart figures for the Grade 1–7 data lessons`.

---

### Task 4: API — the live path for charts

**Files:**
- Modify: `artifacts/api-server/src/lib/figurePrompt.ts` (`FigureKind` + `"chart"`, `figureKindsFor`, `chartFormatAr/En` clauses built from `FIGURE_LIMITS`, worked examples from the Task 1–2 fixtures — one per mode that passes `resolveFigure`), `generationKey.ts` (comment only expected), tests
- Test: new `chartFigurePrompt.test.ts` in the style of `earlyFigurePrompt.test.ts`; additions to `figuresKey.test.ts` and `llmGeneratorVisual.test.ts`

**Interfaces:**
- Consumes: `FIGURE_LIMITS`, `resolveFigure`, `figureAnswerAgrees` (Tasks 1–2), `isQuestionFiguresLiveOn`, `wantsFigures`; slice 3's `figureKindsFor` and its grade reader.
- Produces: `figureKindsFor(b)` also returns `"chart"` when maths + `figures === true` + flag on + the topic matches `/التمثيل بالأعمدة|الأعمدة|بالصور|الممثلة بالصور|بالنقاط|الساق والورقة|bar (graph|chart)|pictograph|picture graph|dot plot|stem.and.leaf/i` **and does not match** `/المزدوج|الخطوط|المدرج|القطاع|الانتشار|الصندوق|double bar|line graph|histogram|pie|scatter|box plot/i` (those are other drawings and a single-series chart would contradict the lesson); no grade gate (topic only, like shapes). `figureClausesAr/En` append the chart clause **last** (order angles, shape, number-line, counters, chart). The clause tells the model: one drawing per question as `visual`, never inside its text, never naming a book figure; names short Arabic words without digits; **the stem must not state the data or any number the student reads from the drawing**; the key must be a quantity the drawing determines (the list above); the exact limits (generated from `FIGURE_LIMITS`: `bar` ≤ 6 columns and the step/multiple rule, `picto` ≤ 8 rows, `dot` span, `stem-leaf` consecutive stems and sorted leaves); `stem-leaf` has no key line; `bar` has no value labels.

- [ ] **Step 1: Write the failing tests.** Flag off → every prompt (worksheet/quiz × ar/en) and the pool key are byte-identical to the slice-3 head (the existing pin tests pass unchanged); flag on, maths, `figures:true`: a Grade 3 «تمثيل البيانات بالأعمدة» topic → includes `chart`, a Grade 5 «التمثيل بالأعمدة المزدوجة» topic → does **not**, «التمثيل بالخطوط» / «المدرج التكراري» / «القطاعات الدائرية» → not, G4 «تمثيل البيانات بالنقاط» → `chart`, G7 «التمثيل بالساق والورقة» → `chart`, G1 «تمثيل البيانات بالصور» → `chart` and (slice 3 regexes unchanged) nothing else claimed by an unrelated tail; a Grade 1 line topic still gets exactly what slice 3 gave; non-maths / `figures !== true` → none; each clause is generated from `FIGURE_LIMITS` (**loop over every limit the clause prints; changing it changes the clause**), carries one worked example per mode that passes `resolveFigure`, and states the stem rule, the no-digit-in-names rule and the determined-quantity rule in both languages; the pool key has `figures: true` iff `wantsFigures`; sanitize: a valid chart `visual` passes and is kept; a bare-number key the chart does not determine drops the drawing and keeps the question and key; JSON-number keys coerce with `String()`; the exam generator (`llmGenerator.ts`) still accepts only `function-graph` and `vectors` and drops a chart with the existing reason string; hostile `__proto__` test built with `JSON.parse`.
- [ ] **Step 2: Run** `cd artifacts/api-server && pnpm build && pnpm test` — FAIL.
- [ ] **Step 3: Implement.** Verify `gatedVisual` (`generationShape.ts`) dispatches through `figureAnswerAgrees` / `figureLeaksAnswer` with no change.
- [ ] **Step 4: Run** the api-server build + full test (baseline **3268**) and root typecheck.
- [ ] **Step 5: Commit** `api: live chart drawings for the data lessons, behind QUESTION_FIGURES_LIVE`.

---

### Task 5: Mobile — every consumer draws, prints and edits `chart`

**Files:**
- Test: new `artifacts/mobile/services/__tests__/chartConsumers.test.ts`, modelled on `earlyConsumers.test.ts` and `shapeConsumers.test.ts` (read both; import fixtures from `lib/figure/src/__tests__/chartGen.ts`)
- Modify only if a test fails: the consumer file that owns the failing behaviour (`visualAlt.ts`, `exportHtml.ts`, `exportText.ts`, `worksheetEdits.ts`, `quizEdits.ts`, `classDeck.ts`, `worksheetAssignment.ts`, `QuestionVisual.tsx`, `DrawingView.tsx`, `FigureView.tsx`)

**Interfaces:** Consumes the kind-generic `visual` plumbing and Task 1–2 fixtures; produces nothing new.

- [ ] **Step 1: Write the tests** for every fixture of every mode, worksheet **and** quiz, ar/en, answers on/off: (a) `buildWorksheetHTML`/`buildQuizHTML` print exactly one `.q-visual` svg whose `aria-label` equals `figureAltText`; Arabic svg text nodes use Arabic-Indic digits (scale, axis, stems, leaves, key) and **no Latin digit**; English the reverse; **the set of numbers printed in the svg text is exactly the scale / key / axis / stems+leaves for the mode and never an item value that is not part of them**; the category names appear; (b) the text export prints the alt line under the stem and never a value, count or leaf, answers on and off; (c) a text/option/answer edit drops `visual`, a points-only edit keeps it, a draw-format question next to one is unchanged; (d) `worksheetSendPayload` carries the figure and the real `studentVisual` keeps it (corrupted → `null`); (e) the class-deck question slide and `buildGameDeckFromQuiz` carry the stem plus the alt line; (f) a corrupted figure of each mode (a duplicate name, a digit in a name, an unsorted leaf, an off-step bar value) renders nothing and does not throw in HTML, text and both slide builders; (g) `planQuestionSlides` / the handout planner counts the chart as a drawing exactly like angles (no clipped question over 20 seeded random papers mixing angles, shape, number-line, counters, chart and none; planner page sizes equal those of the angles-only twin).
- [ ] **Step 2: Run** the new file — note which fail (expected: none; if a consumer is kind-specific, fix it). Because a first-run all-green file proves little, **mutate once** in a scratch copy (make a value print as a label; add a digit to a name) and confirm the relevant test fails, then discard the mutation.
- [ ] **Step 3: Fix** only what fails, in the file that owns it; a kind is never special-cased by name outside `lib/figure`.
- [ ] **Step 4: Run** the full mobile suite (baseline **10287** pass, 10 skipped), root typecheck, and — only if a non-test file changed — `build:web` and the bundle-size check (baseline entry **15.06 MiB**).
- [ ] **Step 5: Commit** `mobile: chart drawings reach every consumer a drawing already reaches`.

---

### Task 6: Entry, look, write-up, verification

**Files:** `artifacts/mobile/services/whatsNew.ts` + `i18n.ts`, `docs/status-log.md` (TOP), tests as needed.

- [ ] **Step 1: «ما الجديد».** A new entry `question-figures-charts` (never change the id), dated 2026-12-08 (re-dated at merge), roles/route as the earlier entries, no `toolId`. Arabic (a teacher's register, read aloud before committing): title «رسوماتٌ بيانية في أوراق العمل والاختبارات»; body: the questions about the pictograph, the bars, the dots and the stem-and-leaf plot in the statistics lessons now carry a drawing built from the question's own data, so the question text no longer types the numbers out; the drawing is made by code and the answer key is computed from it. English alongside. `whatsNew.test.ts` passes.
- [ ] **Step 2: Look**, as a teacher, in the running web app (`pnpm run dev:mobile:web`, never `CI=1`; the API mocked at the network layer as slices 2–3 did; Playwright, `deviceScaleFactor: 2`, screenshots into the scratchpad with full paths in the report): ≥ 60 worksheets and quizzes across the five lessons, Arabic and English, light and dark, phone and desktop. **View the screenshots yourself** (slice 3 viewed only 18 of ~200) — at least one per family per theme per language, and every extreme: 6 columns with 8-character names, 8 picto rows of 10 symbols, a dot plot at the 12-span with 8 dots stacked, a stem-and-leaf with 8 rows and a 10-leaf row. For each family read the stem against the figure and **check each answer key yourself**. Check: the stem never states a datum; no value printed on a bar; names legible and not clipped; scale readable; symbols countable; dots stacked cleanly; leaves ascending and aligned; nothing mirrored in Arabic; print/PDF: figure beside the stem, before the options, no question split across a page. A real defect → fix minimally with a test and its own commit; subjective polish → describe and leave.
- [ ] **Step 3: Write-up** at the TOP of `docs/status-log.md` (style of the slice 3 entry): what was built; what was and was not verified (name the checks that ran); the pre-ship note — `QUESTION_FIGURES_LIVE` now also covers charts, so the real-model sample read before the flag is turned on must include **chart papers for each of the five lessons** (offline drawings are live in production today, live ones are not); and the limits: alt text deliberately omits data (a student who cannot see the figure needs the question read aloud); `bar` ≤ 6 columns (spec said 8, ruling R-A); no value labels on bars, no worked key on stem-and-leaf; values drawn to scale and readable by ruler; the figure payload holds the data (as 1a–3); key spellings the guard does not read keep the drawing; live stems rest on the prompt alone; the sanitizer is not per kind; line graph, double bar, histogram, box plot, pie, scatter and tally are not in this slice; carried-over limits from 1a–3.
- [ ] **Step 4: Full verification** on the final tree, each count reported: root typecheck; `lib/figure` (623), `lib/math-practice` (1643), `lib/curriculum` test + `verify`; `api-server` `pnpm build` then `pnpm test` (3268); `mobile` `pnpm test` (10287 pass); `python -X utf8 test_equations.py` in `artifacts/math-verifier` (124); `build:web` + the bundle-size check (15.06 MiB); `not ok` lines checked.
- [ ] **Step 5: Commit** `Chart drawings: entry and write-up`.

---

## Self-review

- **Spec coverage:** `chart` (bar, pictograph, dot plot, stem-and-leaf) with gate, layout, SVG, alt, answer agreement (T1–2); offline families that read a bar, a count and a stem-and-leaf median, with answers computed from the figure's own numbers, `computed` not `verified` (T3); live prompt from `FIGURE_LIMITS`, one `visual` per question, key agreement (T4); screens, print, exports, edits (T5, generic); «ما الجديد», teacher-style look, write-up (T6). "Build a table from a picture" (spec §3) is deferred with the other non-listed charts; the 8-category cap is narrowed to 6 for `bar` (R-A, stated). The spec's giveaway risk is the stem rule, tested offline (T3) and stated in the live clause (T4) and the write-up; the gate has no value-label option so a chart cannot print a datum as a label.
- **Placeholder scan:** none; Task 3 names the one structural unknown (`readData` is a multi-kind factory) and the rule for hooking it without moving the rng stream.
- **Type consistency:** `ChartFigure` fields (`mode`, `step`, `items.name/value/n`, `symbol`, `each`, `from`, `to`, `counts`, `rows.stem/leaves`) are the ones every task reads; `chartAnswerAgrees` / `chartLeaksAnswer` are reached through `figureAnswerAgrees` / `figureLeaksAnswer` by Task 4; fixtures live in `chartGen.ts` (import from there, not from a `*.test.ts`).
